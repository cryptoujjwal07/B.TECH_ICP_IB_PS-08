import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import mongoose from 'mongoose';
import { connectDB } from '../src/config/db.js';
import { createApp } from '../src/server.js';

let server;
let baseUrl;

test.before(async () => {
  await connectDB();
  const app = createApp();
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}/api/v1`;
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
  await mongoose.disconnect();
});

test('API health, seeded login, RBAC, projects, tasks cycle detection, and analytics', async () => {
  // 1. Health
  const healthRes = await fetch(`${baseUrl}/health`);
  assert.equal(healthRes.status, 200);
  const health = await healthRes.json();
  assert.equal(health.success, true);

  // 2. Owner login
  const loginRes = await fetch(`${baseUrl}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'owner@demo.com', password: 'Owner@123' }),
  });
  assert.equal(loginRes.status, 200);
  const loginData = await loginRes.json();
  const ownerToken = loginData.data.accessToken;
  assert.ok(ownerToken);

  // 3. Projects list
  const projRes = await fetch(`${baseUrl}/projects`, {
    headers: { Authorization: `Bearer ${ownerToken}` },
  });
  assert.equal(projRes.status, 200);
  const projData = await projRes.json();
  assert.ok(projData.data.items.length >= 1);
  const projectId = projData.data.items[0]._id;

  // 4. Tasks list + cycle rejection
  const tasksRes = await fetch(`${baseUrl}/projects/${projectId}/tasks`, {
    headers: { Authorization: `Bearer ${ownerToken}` },
  });
  assert.equal(tasksRes.status, 200);
  const tasksData = await tasksRes.json();
  assert.ok(tasksData.data.items.length >= 5);

  const cycleRes = await fetch(`${baseUrl}/projects/${projectId}/tasks`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${ownerToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      tasks: [
        { taskId: 'A', title: 'Task A', dependsOn: ['B'], priority: 1, status: 'TODO' },
        { taskId: 'B', title: 'Task B', dependsOn: ['A'], priority: 2, status: 'TODO' },
      ],
    }),
  });
  assert.equal(cycleRes.status, 400);
  const cycleJson = await cycleRes.json();
  assert.equal(cycleJson.error.code, 'DEPENDENCY_CYCLE');

  // 5. Analytics & Runs
  const analyticsRes = await fetch(`${baseUrl}/projects/${projectId}/analytics`, {
    headers: { Authorization: `Bearer ${ownerToken}` },
  });
  assert.equal(analyticsRes.status, 200);

  const runsRes = await fetch(`${baseUrl}/projects/${projectId}/runs`, {
    headers: { Authorization: `Bearer ${ownerToken}` },
  });
  assert.equal(runsRes.status, 200);
  const runsJson = await runsRes.json();
  assert.ok(runsJson.data.items.length >= 1);

  // 6. RBAC: Owner cannot access /admin/limits
  const forbiddenAdmin = await fetch(`${baseUrl}/admin/limits`, {
    headers: { Authorization: `Bearer ${ownerToken}` },
  });
  assert.equal(forbiddenAdmin.status, 403);

  // 7. Admin login & /admin/limits
  const adminLogin = await fetch(`${baseUrl}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'admin@demo.com', password: 'Admin@123' }),
  });
  const adminToken = (await adminLogin.json()).data.accessToken;
  const adminLimits = await fetch(`${baseUrl}/admin/limits`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(adminLimits.status, 200);
});
