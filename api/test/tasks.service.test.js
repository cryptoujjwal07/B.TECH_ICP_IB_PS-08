import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeTaskBacklog } from '../src/services/tasks.service.js';

const makeTask = (overrides = {}) => ({
  taskId: 'T-001',
  title: 'Implement API',
  description: 'Create the project API',
  acceptance: ['Endpoint returns a project'],
  priority: 2,
  dependsOn: [],
  filesHint: ['api/src/routes/projects.routes.js'],
  status: 'TODO',
  ...overrides,
});

test('backlog analyzer reports an empty backlog without throwing', () => {
  const report = analyzeTaskBacklog([]);
  assert.equal(report.score, 0);
  assert.equal(report.summary.total, 0);
  assert.equal(report.summary.completionPercent, 0);
  assert.deepEqual(report.findings, []);
});

test('backlog analyzer calculates completion and ready tasks', () => {
  const report = analyzeTaskBacklog([
    makeTask({ taskId: 'T-001', status: 'DONE' }),
    makeTask({ taskId: 'T-002', dependsOn: ['T-001'] }),
    makeTask({ taskId: 'T-003', dependsOn: ['T-002'] }),
  ]);
  assert.equal(report.summary.completionPercent, 33);
  assert.equal(report.summary.readyToStart, 1);
  assert.equal(report.summary.dependencyCount, 2);
  assert.equal(report.summary.completedDependencies, 1);
});

test('backlog analyzer flags missing task context and acceptance criteria', () => {
  const report = analyzeTaskBacklog([makeTask({ description: '', acceptance: [], filesHint: [] })]);
  const codes = report.findings.map((finding) => finding.code);
  assert.ok(codes.includes('MISSING_DESCRIPTION'));
  assert.ok(codes.includes('MISSING_ACCEPTANCE'));
  assert.ok(codes.includes('MISSING_FILE_HINTS'));
});

test('backlog analyzer highlights high-priority tasks needing human attention', () => {
  const report = analyzeTaskBacklog([makeTask({ status: 'NEEDS_HUMAN', priority: 1 })]);
  const finding = report.findings.find((item) => item.code === 'HIGH_PRIORITY_AT_RISK');
  assert.equal(finding.severity, 'critical');
  assert.equal(report.summary.blocked, 1);
});

test('backlog analyzer reports unfinished prerequisites for TODO tasks', () => {
  const report = analyzeTaskBacklog([
    makeTask({ taskId: 'T-001', status: 'IN_PROGRESS' }),
    makeTask({ taskId: 'T-002', dependsOn: ['T-001'] }),
  ]);
  const finding = report.findings.find((item) => item.code === 'DEPENDENCIES_PENDING');
  assert.match(finding.message, /T-001/);
  assert.equal(report.summary.readyToStart, 0);
});

test('backlog analyzer sorts critical findings before warnings and info', () => {
  const report = analyzeTaskBacklog([
    makeTask({ taskId: 'T-003', status: 'NEEDS_HUMAN', priority: 1 }),
    makeTask({ taskId: 'T-001', description: '' }),
    makeTask({ taskId: 'T-002', filesHint: [] }),
  ]);
  assert.equal(report.findings[0].severity, 'critical');
  assert.equal(report.findings.at(-1).severity, 'info');
});
