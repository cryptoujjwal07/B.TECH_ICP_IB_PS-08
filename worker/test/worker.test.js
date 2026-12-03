import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { validateAndPreviewPatch, applyValidatedPatch } from '../src/patch.js';
import { pickNextTask, explainTaskIneligibility } from '../src/picker.js';
import { redactText } from '../src/redact.js';
import { computeNextRunAt, validateSchedule } from '../src/scheduler.js';

test('picker selects lowest priority then taskId and respects dependsOn and open PR', () => {
  const tasks = [
    { taskId: 'T-003', priority: 1, status: 'TODO', dependsOn: ['T-001'], attempts: 0 },
    { taskId: 'T-002', priority: 2, status: 'TODO', dependsOn: [], attempts: 0 },
    { taskId: 'T-001', priority: 1, status: 'IN_REVIEW', dependsOn: [], attempts: 1, prNumber: 14 },
    { taskId: 'T-004', priority: 2, status: 'TODO', dependsOn: [], attempts: 0 },
  ];

  const picked = pickNextTask(tasks, 2);
  assert.equal(picked.taskId, 'T-002');

  const map = new Map(tasks.map((t) => [t.taskId, t]));
  assert.match(explainTaskIneligibility(tasks[0], map, 2), /Waiting on dependencies: T-001/);
  assert.match(explainTaskIneligibility(tasks[2], map, 2), /Waiting for PR review/);
});

test('patch validator rejects path traversal, forbidden paths, multi-match edits, limits, and secrets', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'autodev-patch-test-'));
  try {
    await fs.mkdir(path.join(tmpDir, 'src'), { recursive: true });
    await fs.writeFile(path.join(tmpDir, 'src', 'app.js'), 'const a = 1;\nconst a = 1;\n', 'utf8');

    // Path traversal
    await assert.rejects(
      validateAndPreviewPatch(
        {
          taskId: 'T-1',
          summary: 'escape',
          operations: [{ op: 'create', path: '../evil.js', content: 'x' }],
        },
        tmpDir
      ),
      /Path traversal/
    );

    // Forbidden path
    await assert.rejects(
      validateAndPreviewPatch(
        {
          taskId: 'T-1',
          summary: 'env',
          operations: [{ op: 'create', path: '.env', content: 'SECRET=1' }],
        },
        tmpDir
      ),
      /Forbidden path/
    );

    // Multi-match edit
    await assert.rejects(
      validateAndPreviewPatch(
        {
          taskId: 'T-1',
          summary: 'dup',
          operations: [{ op: 'edit', path: 'src/app.js', search: 'const a = 1;', replace: 'const b = 2;' }],
        },
        tmpDir
      ),
      /matched multiple times/
    );

    // Max files limit
    await assert.rejects(
      validateAndPreviewPatch(
        {
          taskId: 'T-1',
          summary: 'too many files',
          operations: [
            { op: 'create', path: 'src/1.js', content: '1' },
            { op: 'create', path: 'src/2.js', content: '2' },
          ],
        },
        tmpDir,
        { maxFiles: 1, maxLines: 100 }
      ),
      /exceeding limit/
    );

    // Secret scan
    await assert.rejects(
      validateAndPreviewPatch(
        {
          taskId: 'T-1',
          summary: 'secret',
          operations: [
            { op: 'create', path: 'src/key.js', content: 'const k = "ghp_1234567890123456789012345";' },
          ],
        },
        tmpDir
      ),
      /Secret scan failed/
    );

    // Valid patch + trivial test warning
    const valid = await validateAndPreviewPatch(
      {
        taskId: 'T-1',
        summary: 'add health test',
        operations: [
          {
            op: 'create',
            path: 'tests/health.test.js',
            content: 'test("ok", () => expect(true).toBe(true));',
          },
        ],
      },
      tmpDir
    );
    assert.equal(valid.trivialTestWarning, true);
    await applyValidatedPatch(valid, tmpDir);
    const written = await fs.readFile(path.join(tmpDir, 'tests', 'health.test.js'), 'utf8');
    assert.match(written, /expect\(true\)/);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test('redactText masks tokens and secret patterns', () => {
  const input = 'Cloning with ghp_abcdef1234567890abcdef1234567890 and Bearer mysecrettoken123';
  const out = redactText(input, ['mycustomsecret']);
  assert.equal(out.includes('ghp_'), false);
  assert.equal(out.includes('mysecrettoken123'), false);
});


test('scheduler validates cron expressions and IANA timezones', () => {
  const valid = validateSchedule('0 2 * * *', 'Asia/Kolkata', {
    count: 3,
    currentDate: new Date('2026-12-01T00:00:00.000Z'),
  });

  assert.equal(valid.valid, true);
  assert.equal(valid.nextRuns.length, 3);
  assert.ok(valid.nextRuns[0] instanceof Date);
  assert.ok(valid.nextRuns[1] > valid.nextRuns[0]);
  assert.ok(valid.nextRuns[2] > valid.nextRuns[1]);

  const invalidCron = validateSchedule('not-a-cron', 'Asia/Kolkata');
  assert.equal(invalidCron.valid, false);
  assert.match(invalidCron.errors.join(' '), /Cron expression/);

  const invalidTimezone = validateSchedule('0 2 * * *', 'Mars/Olympus');
  assert.equal(invalidTimezone.valid, false);
  assert.match(invalidTimezone.errors.join(' '), /Unknown timezone/);
  assert.equal(computeNextRunAt('invalid', 'Asia/Kolkata'), null);
});
