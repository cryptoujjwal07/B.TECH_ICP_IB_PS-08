import fs from 'fs/promises';
import path from 'path';
import simpleGit from 'simple-git';
import { Octokit } from '@octokit/rest';

function slugify(text) {
  return String(text || 'task')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'change';
}

function buildAuthHeader(token) {
  const basic = Buffer.from(`x-access-token:${token}`).toString('base64');
  return `AUTHORIZATION: basic ${basic}`;
}

export async function cloneRepoFresh({
  owner,
  repo,
  baseBranch = 'main',
  token,
  workspaceDir,
}) {
  await fs.rm(workspaceDir, { recursive: true, force: true });
  await fs.mkdir(workspaceDir, { recursive: true });

  const cleanUrl = `https://github.com/${owner}/${repo}.git`;
  const git = simpleGit();

  const cloneArgs = [
    '-c',
    `http.extraHeader=${buildAuthHeader(token)}`,
    'clone',
    '--depth',
    '20',
    '--branch',
    baseBranch,
    cleanUrl,
    workspaceDir,
  ];

  await git.raw(cloneArgs);
  return workspaceDir;
}

export async function commitPushAndCreatePR({
  workspaceDir,
  owner,
  repo,
  baseBranch = 'main',
  token,
  task,
  ownerName,
  ownerEmail,
  summary,
  changedFiles = [],
  testOutput = '',
  retries = 0,
  costPaise = 0,
  trivialTestWarning = false,
  autonomy = 'PR_ONLY',
}) {
  const branch = `autodev/${task.taskId}-${slugify(task.title)}`;
  const git = simpleGit(workspaceDir);

  await git.addConfig('user.name', 'AutoDev Bot');
  await git.addConfig('user.email', 'autodev-bot@users.noreply.github.com');

  await git.checkoutLocalBranch(branch);
  await git.add('.');

  const status = await git.status();
  if (status.files.length === 0) {
    throw new Error('No file changes to commit after applying patch');
  }

  const commitTitle = `feat(${task.taskId}): ${task.title}`;
  const coAuthor = ownerName && ownerEmail ? `\n\nCo-authored-by: ${ownerName} <${ownerEmail}>` : '';
  const commitBody = `${summary}\n\nTask: ${task.taskId} — ${task.title}${coAuthor}`;

  await git.commit([commitTitle, commitBody]);

  // Push using extraHeader so token is never embedded in remote URL or git config
  await git.raw([
    '-c',
    `http.extraHeader=${buildAuthHeader(token)}`,
    'push',
    '-u',
    'origin',
    branch,
  ]);

  const octokit = new Octokit({ auth: token });
  const prBody = [
    `## AutoDev Summary`,
    summary,
    ``,
    `### Task`,
    `- **ID:** \`${task.taskId}\``,
    `- **Title:** ${task.title}`,
    `- **Priority:** ${task.priority}`,
    ``,
    `### Files Changed (${changedFiles.length})`,
    ...changedFiles.map((f) => `- \`${f}\``),
    ``,
    `### Verification`,
    `- **Retries used:** ${retries}`,
    `- **Token cost:** ₹${(costPaise / 100).toFixed(2)} (${costPaise} paise)`,
    trivialTestWarning
      ? `- ⚠️ **Warning:** Heuristic detected potentially trivial test assertions — please review tests carefully.`
      : `- ✅ Verification checks passed`,
    ``,
    `<details><summary>Check Output (tail)</summary>`,
    ``,
    '```text',
    (testOutput || 'No output').slice(-3000),
    '```',
    `</details>`,
  ].join('\n');

  const { data: pr } = await octokit.pulls.create({
    owner,
    repo,
    title: commitTitle,
    head: branch,
    base: baseBranch,
    body: prBody,
  });

  // P2 Bonus: AUTO_MERGE_IF_GREEN (explicit opt-in)
  let autoMerged = false;
  if (autonomy === 'AUTO_MERGE_IF_GREEN') {
    try {
      await octokit.pulls.merge({
        owner,
        repo,
        pull_number: pr.number,
        merge_method: 'squash',
      });
      autoMerged = true;
    } catch {
      // Leave open for human review if branch protection / checks prevent instant merge
    }
  }

  return {
    branch,
    prNumber: pr.number,
    prUrl: pr.html_url,
    autoMerged,
  };
}

export async function syncTasksJsonToRepo({
  owner,
  repo,
  baseBranch = 'main',
  tasksPath = 'tasks.json',
  token,
  tasksPayload,
  authorName = 'AutoDev Bot',
}) {
  const octokit = new Octokit({ auth: token });
  const contentB64 = Buffer.from(JSON.stringify(tasksPayload, null, 2), 'utf8').toString('base64');

  let existingSha;
  try {
    const { data } = await octokit.repos.getContent({
      owner,
      repo,
      path: tasksPath,
      ref: baseBranch,
    });
    if (!Array.isArray(data) && data.sha) {
      existingSha = data.sha;
    }
  } catch (err) {
    if (err.status !== 404) throw err;
  }

  await octokit.repos.createOrUpdateFileContents({
    owner,
    repo,
    path: tasksPath,
    message: `chore(tasks): sync ${tasksPath} from AutoDev (${authorName})`,
    content: contentB64,
    branch: baseBranch,
    sha: existingSha,
  });
}

export async function fetchTasksJsonFromRepo({
  owner,
  repo,
  baseBranch = 'main',
  tasksPath = 'tasks.json',
  token,
}) {
  const octokit = new Octokit({ auth: token });
  const { data } = await octokit.repos.getContent({
    owner,
    repo,
    path: tasksPath,
    ref: baseBranch,
  });
  if (Array.isArray(data) || !data.content) {
    throw new Error(`${tasksPath} is not a file in ${owner}/${repo}`);
  }
  const raw = Buffer.from(data.content, 'base64').toString('utf8');
  return JSON.parse(raw);
}

export async function checkPullRequestStatus({ owner, repo, prNumber, token }) {
  const octokit = new Octokit({ auth: token });
  const { data: pr } = await octokit.pulls.get({
    owner,
    repo,
    pull_number: prNumber,
  });
  return {
    state: pr.state,
    merged: Boolean(pr.merged),
    mergeableState: pr.mergeable_state,
  };
}
