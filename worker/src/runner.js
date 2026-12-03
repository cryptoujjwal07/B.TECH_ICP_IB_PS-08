import fs from 'fs/promises';
import path from 'path';
import { EventEmitter } from 'events';
import { pickNextTask } from './picker.js';
import { buildRepoContext } from './context.js';
import { generatePatchWithLLM } from './llm.js';
import { validateAndPreviewPatch, applyValidatedPatch } from './patch.js';
import { runVerificationSuite } from './checks.js';
import { cloneRepoFresh, commitPushAndCreatePR, checkPullRequestStatus } from './git.js';
import { redactText } from './redact.js';

// Global SSE event bus keyed by runId string
export const runEventBus = new EventEmitter();
runEventBus.setMaxListeners(100);

let activeGlobalRuns = 0;

export function getActiveRunCount() {
  return activeGlobalRuns;
}

const STEP_NAMES = ['PICK', 'CONTEXT', 'GENERATE', 'APPLY', 'VERIFY', 'RETRY', 'PUSH', 'PR'];

function createInitialSteps() {
  return STEP_NAMES.map((name) => ({
    name,
    status: 'PENDING',
    startedAt: null,
    ms: 0,
    detail: '',
  }));
}

export async function executeRun({
  runId,
  projectId,
  trigger = 'MANUAL',
  models,
  env,
  decryptToken,
}) {
  const { Project, Task, Run, RunLog, Lock, User, PlatformSettings } = models;
  const runKey = String(runId);

  let lockAcquired = false;
  let seq = 0;
  let workspaceDir = null;
  let selectedTask = null;
  let githubToken = '';

  const emitEvent = (event, payload) => {
    runEventBus.emit(runKey, { event, data: payload });
  };

  const appendLog = async (stream, rawLine) => {
    const secrets = [env.geminiApiKey, env.jwtSecret, env.tokenEncKey, githubToken].filter(Boolean);
    const line = redactText(String(rawLine || ''), secrets);
    seq += 1;
    const entry = { runId, seq, stream, line, at: new Date() };
    await RunLog.create(entry);
    emitEvent('log', entry);
  };

  const updateStep = async (runDoc, stepName, status, detail = '', startedAt = null) => {
    const step = runDoc.steps.find((s) => s.name === stepName);
    if (!step) return;
    if (status === 'RUNNING') {
      step.startedAt = new Date();
    } else if (startedAt) {
      step.ms = Math.max(0, Date.now() - new Date(startedAt).getTime());
    } else if (step.startedAt) {
      step.ms = Math.max(0, Date.now() - new Date(step.startedAt).getTime());
    }
    step.status = status;
    if (detail) step.detail = detail;
    await runDoc.save();
    emitEvent('step', { steps: runDoc.steps, status: runDoc.status });
  };

  try {
    activeGlobalRuns += 1;
    const run = await Run.findById(runId);
    if (!run) throw new Error('Run record not found');

    const project = await Project.findById(projectId);
    if (!project) throw new Error('Project not found');

    const settings = (await PlatformSettings.findOne({ key: 'global' })) || {};
    if (settings.globalKillSwitch || project.paused || project.disabledByAdmin) {
      run.status = 'CANCELLED';
      run.error = 'Execution blocked because project or global kill switch is active';
      run.finishedAt = new Date();
      await run.save();
      await appendLog('system', run.error);
      emitEvent('done', { status: run.status });
      return run;
    }

    // Check daily project budget
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const todayRuns = await Run.find({
      projectId: project._id,
      createdAt: { $gte: startOfDay },
    }).select('costPaise');
    const spentToday = todayRuns.reduce((sum, r) => sum + (r.costPaise || 0), 0);
    if (spentToday >= (project.dailyBudgetPaise || env.defaultDailyBudgetPaise)) {
      run.status = 'SKIPPED';
      run.error = `Daily AI budget (${project.dailyBudgetPaise} paise) exceeded`;
      run.finishedAt = new Date();
      await run.save();
      await appendLog('system', run.error);
      emitEvent('done', { status: run.status });
      return run;
    }

    // Acquire per-project lock
    try {
      await Lock.create({
        projectId: project._id,
        runId: run._id,
        expiresAt: new Date(Date.now() + 1000 * 60 * 15),
      });
      lockAcquired = true;
    } catch (err) {
      if (err?.code === 11000) {
        run.status = 'CANCELLED';
        run.error = 'Another run is already holding the project lock';
        run.finishedAt = new Date();
        await run.save();
        emitEvent('done', { status: run.status });
        return run;
      }
      throw err;
    }

    run.status = 'RUNNING';
    run.trigger = trigger;
    run.dryRun = project.autonomy === 'DRY_RUN';
    run.startedAt = new Date();
    run.steps = createInitialSteps();
    await run.save();

    const owner = await User.findById(project.ownerId).select('+githubTokenEnc');
    if (!owner || !owner.githubTokenEnc) {
      throw new Error('Project owner has no connected GitHub token');
    }
    githubToken = decryptToken(owner.githubTokenEnc);

    // Sync any open IN_REVIEW PR statuses from GitHub before picking
    const inReviewTasks = await Task.find({
      projectId: project._id,
      status: 'IN_REVIEW',
      prNumber: { $ne: null },
    });
    for (const t of inReviewTasks) {
      try {
        const prInfo = await checkPullRequestStatus({
          owner: project.repo.owner,
          repo: project.repo.name,
          prNumber: t.prNumber,
          token: githubToken,
        });
        if (prInfo.merged) {
          t.status = 'DONE';
          await t.save();
          await appendLog('system', `Synced PR #${t.prNumber} (${t.taskId}) -> DONE (merged)`);
        } else if (prInfo.state === 'closed') {
          t.status = 'TODO';
          t.prNumber = null;
          t.prUrl = null;
          await t.save();
          await appendLog('system', `Synced PR (${t.taskId}) -> TODO (closed without merge)`);
        }
      } catch {
        // Non-fatal if PR check fails
      }
    }

    // STEP 1: PICK
    await updateStep(run, 'PICK', 'RUNNING');
    const allTasks = await Task.find({ projectId: project._id });
    const maxRetries = project.limits?.maxRetries ?? 2;
    selectedTask = pickNextTask(allTasks, maxRetries + 1);

    if (!selectedTask) {
      await updateStep(run, 'PICK', 'SKIPPED', 'No eligible task found');
      run.status = 'SKIPPED';
      run.error = 'No eligible TODO task (all remaining tasks are completed, blocked, in review, or waiting on dependencies)';
      run.finishedAt = new Date();
      await run.save();
      await appendLog('system', run.error);
      emitEvent('done', { status: run.status });
      return run;
    }

    selectedTask.status = 'IN_PROGRESS';
    selectedTask.lastRunId = run._id;
    await selectedTask.save();

    run.taskId = selectedTask.taskId;
    run.taskTitle = selectedTask.title;
    await run.save();
    await appendLog('system', `Picked task ${selectedTask.taskId}: ${selectedTask.title} (priority ${selectedTask.priority})`);
    await updateStep(run, 'PICK', 'SUCCEEDED', `${selectedTask.taskId}: ${selectedTask.title}`);

    // STEP 2: CLONE & CONTEXT
    await updateStep(run, 'CONTEXT', 'RUNNING');
    workspaceDir = path.join(env.workspaceDir, `${project._id}_${run._id}`);
    await appendLog('system', `Cloning ${project.repo.owner}/${project.repo.name} (${project.repo.baseBranch}) into isolated workspace...`);

    try {
      await cloneRepoFresh({
        owner: project.repo.owner,
        repo: project.repo.name,
        baseBranch: project.repo.baseBranch,
        token: githubToken,
        workspaceDir,
      });
    } catch (cloneErr) {
      const msg = redactText(cloneErr.message || '', [githubToken]);
      if (/401|403|Authentication failed|Bad credentials/i.test(msg)) {
        project.paused = true;
        project.pausedReason = 'GitHub token authentication failed (auto-paused)';
        await project.save();
        await appendLog('stderr', `Token error: ${msg}. Project auto-paused.`);
      }
      throw new Error(`Clone failed: ${msg}`);
    }

    const context = await buildRepoContext(workspaceDir, selectedTask, project.conventions);
    run.contextFiles = context.sentFiles;
    await run.save();
    await appendLog(
      'system',
      `Built context: ${context.sentFiles.length} files (~${context.estimatedTokens} tokens)`
    );
    await updateStep(run, 'CONTEXT', 'SUCCEEDED', `${context.sentFiles.length} files (~${context.estimatedTokens} tokens)`);

    // Helper loop for GENERATE -> APPLY -> VERIFY -> RETRY
    let attempt = 0;
    let retryContext = null;
    let lastValidated = null;
    let lastTestOutput = '';
    let verificationPassed = false;

    while (attempt <= maxRetries) {
      // Check if project paused mid-run
      const freshProj = await Project.findById(project._id);
      if (freshProj?.paused) {
        run.status = 'CANCELLED';
        run.error = 'Run cancelled by kill switch';
        run.finishedAt = new Date();
        selectedTask.status = 'TODO';
        await selectedTask.save();
        await run.save();
        await appendLog('system', 'Kill switch triggered — stopping run cleanly.');
        emitEvent('done', { status: run.status });
        return run;
      }

      // GENERATE
      await updateStep(run, 'GENERATE', 'RUNNING');
      await appendLog('system', `Attempt ${attempt + 1}/${maxRetries + 1}: Calling Gemini (${project.model || env.geminiModel})...`);

      const llmRes = await generatePatchWithLLM({
        apiKey: env.geminiApiKey,
        model: project.model || env.geminiModel,
        task: selectedTask,
        context,
        retryContext,
        rates: {
          inRatePaisePer1k: settings.inRatePaisePer1k,
          outRatePaisePer1k: settings.outRatePaisePer1k,
        },
      });

      run.tokens.in += llmRes.tokensIn;
      run.tokens.out += llmRes.tokensOut;
      run.costPaise = Math.round((run.costPaise + llmRes.costPaise) * 100) / 100;
      run.aiSummary = llmRes.patch.summary;
      await run.save();
      await appendLog(
        'system',
        `AI generated ${llmRes.patch.operations.length} operation(s): ${llmRes.patch.summary}`
      );
      await updateStep(run, 'GENERATE', 'SUCCEEDED', llmRes.patch.summary);

      // APPLY
      await updateStep(run, 'APPLY', 'RUNNING');
      try {
        lastValidated = await validateAndPreviewPatch(
          llmRes.patch,
          workspaceDir,
          project.limits
        );
        await applyValidatedPatch(lastValidated, workspaceDir);
      } catch (patchErr) {
        await updateStep(run, 'APPLY', 'FAILED', patchErr.message);
        await appendLog('stderr', `Patch validation/apply rejected: ${patchErr.message}`);

        // Limits/secret errors escalate immediately to NEEDS_HUMAN
        if (/exceeding limit|Forbidden path|Secret scan failed|Path traversal/i.test(patchErr.message)) {
          selectedTask.status = 'NEEDS_HUMAN';
          selectedTask.attempts += 1;
          selectedTask.humanReason = patchErr.message;
          await selectedTask.save();
          run.status = 'NEEDS_HUMAN';
          run.attempts = attempt + 1;
          run.error = patchErr.message;
          run.finishedAt = new Date();
          await run.save();
          emitEvent('done', { status: run.status });
          return run;
        }
        throw patchErr;
      }

      run.diffStats = lastValidated.diffStats;
      run.diffText = lastValidated.diffText;
      run.changedFiles = lastValidated.changedFiles;
      run.trivialTestWarning = lastValidated.trivialTestWarning;
      await run.save();

      await appendLog(
        'system',
        `Applied patch to ${lastValidated.diffStats.files} file(s) (+${lastValidated.diffStats.additions}/-${lastValidated.diffStats.deletions})`
      );
      if (lastValidated.trivialTestWarning) {
        await appendLog('system', '⚠️ Heuristic warning: generated test contains potentially trivial assertions');
      }
      await updateStep(
        run,
        'APPLY',
        'SUCCEEDED',
        `${lastValidated.diffStats.files} files (+${lastValidated.diffStats.additions}/-${lastValidated.diffStats.deletions})`
      );

      // VERIFY
      await updateStep(run, 'VERIFY', 'RUNNING');
      const verify = await runVerificationSuite({
        commands: project.commands,
        cwd: workspaceDir,
        timeoutSec: project.limits?.timeoutSec ?? 120,
        secrets: [githubToken, env.geminiApiKey],
        onLog: appendLog,
      });

      lastTestOutput = verify.output;
      run.testOutput = verify.output;
      await run.save();

      if (verify.ok) {
        await updateStep(run, 'VERIFY', 'SUCCEEDED', 'All configured checks passed');
        if (attempt === 0) {
          await updateStep(run, 'RETRY', 'SKIPPED', 'Passed on first attempt');
        } else {
          await updateStep(run, 'RETRY', 'SUCCEEDED', `Fixed after ${attempt} retry`);
        }
        verificationPassed = true;
        break;
      }

      await updateStep(run, 'VERIFY', 'FAILED', `Failed at ${verify.failedStage}`);
      await appendLog('stderr', `Verification failed at stage: ${verify.failedStage}`);

      if (attempt >= maxRetries) {
        await updateStep(run, 'RETRY', 'FAILED', 'Max retries exhausted');
        break;
      }

      attempt += 1;
      run.attempts = attempt;
      await updateStep(run, 'RETRY', 'RUNNING', `Retry ${attempt}/${maxRetries}`);
      await appendLog('system', `Retrying (${attempt}/${maxRetries}) with failing output...`);

      // Refresh context after failed patch so edits target current workspace files
      retryContext = {
        previousDiff: lastValidated.diffText.slice(0, 6000),
        failureOutput: verify.output,
      };
    }

    if (!verificationPassed) {
      selectedTask.status = 'NEEDS_HUMAN';
      selectedTask.attempts += 1;
      selectedTask.humanReason = `Checks failed after ${maxRetries} retries`;
      await selectedTask.save();

      run.status = 'NEEDS_HUMAN';
      run.attempts = attempt;
      run.error = `Verification failed after ${maxRetries} retries; code was NOT pushed.`;
      run.finishedAt = new Date();
      await run.save();
      await appendLog('system', 'Stopped safely: task marked NEEDS_HUMAN. No code pushed.');
      emitEvent('done', { status: run.status });
      return run;
    }

    // STEP 7 & 8: PUSH & PR (unless DRY_RUN)
    if (project.autonomy === 'DRY_RUN') {
      await updateStep(run, 'PUSH', 'SKIPPED', 'DRY_RUN mode');
      await updateStep(run, 'PR', 'SKIPPED', 'DRY_RUN mode');
      selectedTask.status = 'TODO';
      await selectedTask.save();

      run.status = 'SUCCEEDED';
      run.finishedAt = new Date();
      await run.save();
      await appendLog('system', 'DRY_RUN complete: checks passed, diff saved, nothing pushed.');
      emitEvent('done', { status: run.status });
      return run;
    }

    await updateStep(run, 'PUSH', 'RUNNING');
    await updateStep(run, 'PR', 'RUNNING');
    await appendLog('system', 'Creating branch, committing, pushing, and opening GitHub PR...');

    const prRes = await commitPushAndCreatePR({
      workspaceDir,
      owner: project.repo.owner,
      repo: project.repo.name,
      baseBranch: project.repo.baseBranch,
      token: githubToken,
      task: selectedTask,
      ownerName: owner.name,
      ownerEmail: owner.email,
      summary: lastValidated.patch.summary,
      changedFiles: lastValidated.changedFiles,
      testOutput: lastTestOutput,
      retries: attempt,
      costPaise: run.costPaise,
      trivialTestWarning: lastValidated.trivialTestWarning,
      autonomy: project.autonomy,
    });

    await updateStep(run, 'PUSH', 'SUCCEEDED', prRes.branch);
    await updateStep(run, 'PR', 'SUCCEEDED', `PR #${prRes.prNumber}`);

    selectedTask.status = prRes.autoMerged ? 'DONE' : 'IN_REVIEW';
    selectedTask.branch = prRes.branch;
    selectedTask.prNumber = prRes.prNumber;
    selectedTask.prUrl = prRes.prUrl;
    selectedTask.attempts += 1;
    await selectedTask.save();

    run.status = 'SUCCEEDED';
    run.branch = prRes.branch;
    run.prNumber = prRes.prNumber;
    run.prUrl = prRes.prUrl;
    run.finishedAt = new Date();
    await run.save();

    await appendLog('system', `Opened PR #${prRes.prNumber}: ${prRes.prUrl}`);
    emitEvent('done', { status: run.status, prUrl: prRes.prUrl });
    return run;
  } catch (err) {
    const safeErr = redactText(err?.message || 'Unknown error', [
      githubToken,
      env.geminiApiKey,
    ]);
    try {
      const runDoc = await Run.findById(runId);
      if (runDoc && runDoc.status !== 'CANCELLED' && runDoc.status !== 'NEEDS_HUMAN') {
        runDoc.status = 'FAILED';
        runDoc.error = safeErr;
        runDoc.finishedAt = new Date();
        await runDoc.save();
      }
      if (selectedTask && selectedTask.status === 'IN_PROGRESS') {
        selectedTask.status = 'TODO';
        await selectedTask.save();
      }
      await appendLog('stderr', `Run failed: ${safeErr}`);
      emitEvent('done', { status: 'FAILED', error: safeErr });
    } catch {
      // ignore secondary persistence error
    }
    return null;
  } finally {
    activeGlobalRuns = Math.max(0, activeGlobalRuns - 1);
    if (lockAcquired) {
      await Lock.deleteOne({ projectId, runId }).catch(() => {});
    }
    if (workspaceDir) {
      await fs.rm(workspaceDir, { recursive: true, force: true }).catch(() => {});
    }
  }
}
