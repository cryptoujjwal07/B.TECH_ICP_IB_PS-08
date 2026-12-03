import { execa } from 'execa';
import { redactText } from './redact.js';

/**
 * Builds a minimal clean environment for executing untrusted repo commands.
 * Strips all API keys, DB URIs, JWT secrets, and GitHub tokens.
 */
function buildCleanEnv() {
  const clean = {
    NODE_ENV: 'test',
    CI: 'true',
    PATH: process.env.PATH || '',
  };

  if (process.platform === 'win32') {
    if (process.env.SystemRoot) clean.SystemRoot = process.env.SystemRoot;
    if (process.env.ComSpec) clean.ComSpec = process.env.ComSpec;
    if (process.env.PATHEXT) clean.PATHEXT = process.env.PATHEXT;
    if (process.env.TEMP) clean.TEMP = process.env.TEMP;
    if (process.env.TMP) clean.TMP = process.env.TMP;
    if (process.env.USERPROFILE) clean.USERPROFILE = process.env.USERPROFILE;
  } else {
    clean.HOME = process.env.HOME || '/tmp';
    clean.TMPDIR = process.env.TMPDIR || '/tmp';
  }

  return clean;
}

export async function runSandboxedCommand({
  command,
  cwd,
  timeoutSec = 120,
  secrets = [],
  onLog,
}) {
  if (!command || !command.trim()) {
    return { skipped: true, ok: true, output: '' };
  }

  await onLog('system', `$ ${command}`);

  const lines = [];
  const child = execa(command, {
    cwd,
    shell: true,
    env: buildCleanEnv(),
    extendEnv: false,
    timeout: timeoutSec * 1000,
    killSignal: 'SIGTERM',
    forceKillAfterDelay: 3000,
    reject: false,
    all: true,
  });

  const handleChunk = async (streamName, chunk) => {
    const text = chunk.toString('utf8');
    for (const rawLine of text.split(/\r?\n/)) {
      if (!rawLine) continue;
      const safe = redactText(rawLine, secrets);
      lines.push(safe);
      await onLog(streamName, safe);
    }
  };

  if (child.stdout) {
    child.stdout.on('data', (d) => handleChunk('stdout', d));
  }
  if (child.stderr) {
    child.stderr.on('data', (d) => handleChunk('stderr', d));
  }

  const result = await child;
  // Wait briefly for stream flush
  await new Promise((r) => setTimeout(r, 50));

  if (result.timedOut) {
    const msg = `Command timed out after ${timeoutSec}s and was terminated: ${command}`;
    await onLog('stderr', msg);
    lines.push(msg);
    return {
      skipped: false,
      ok: false,
      exitCode: result.exitCode ?? 124,
      timedOut: true,
      output: lines.slice(-150).join('\n'),
    };
  }

  const ok = result.exitCode === 0;
  return {
    skipped: false,
    ok,
    exitCode: result.exitCode ?? 1,
    timedOut: false,
    output: lines.slice(-150).join('\n'),
  };
}

export async function runVerificationSuite({
  commands = {},
  cwd,
  timeoutSec = 120,
  secrets = [],
  onLog,
  onlyInstallFirst = false,
}) {
  const ordered = onlyInstallFirst
    ? [['install', commands.install]]
    : [
        ['install', commands.install],
        ['lint', commands.lint],
        ['test', commands.test],
        ['build', commands.build],
      ];

  const outputs = [];
  for (const [label, cmd] of ordered) {
    if (!cmd || !cmd.trim()) continue;
    await onLog('system', `Running ${label} check...`);
    const res = await runSandboxedCommand({
      command: cmd,
      cwd,
      timeoutSec,
      secrets,
      onLog,
    });
    outputs.push(`[${label}] (exit ${res.exitCode ?? 0})\n${res.output}`);
    if (!res.ok) {
      return {
        ok: false,
        failedStage: label,
        output: outputs.join('\n\n').split('\n').slice(-150).join('\n'),
      };
    }
  }

  return {
    ok: true,
    failedStage: null,
    output: outputs.join('\n\n').split('\n').slice(-150).join('\n'),
  };
}
