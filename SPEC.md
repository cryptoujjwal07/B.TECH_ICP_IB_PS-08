# AutoDev — PS 08 Technical Specification (`SPEC.md`)

## 1. Team Ownership & Git Branch Plan
Repo: `https://github.com/cryptoujjwal07/B.TECH_ICP_IB_PS-08.git`

| Role | Member Email | Branch | Owned Scope |
| :--- | :--- | :--- | :--- |
| **Person 1 — Team Lead** | `ayushmang06@gmail.com` | `feature/core-api` | `api/src/models/*`, `api/src/middlewares/*`, `api/src/routes/auth.routes.js`, `projects.routes.js`, `tasks.routes.js`, `admin.routes.js`, `api/src/services/lock.service.js`, `api/src/services/tasks.service.js`, `api/scripts/seed.js` |
| **Person 2 — AI Engine + Worker** | `riyamangal16@gmail.com` | `feature/agent-worker` | `worker/src/picker.js`, `context.js`, `llm.js`, `patch.js`, `checks.js`, `redact.js`, `runner.js` |
| **Person 3 — GitHub & Scheduler** | `ayushgoswami.10062006@gmail.com` | `feature/github-cron` | `api/src/services/crypto.service.js`, `api/src/services/github.service.js`, `api/src/routes/github.routes.js`, `webhooks.routes.js`, `worker/src/git.js`, `worker/src/scheduler.js` |
| **Person 4 — Frontend + UI/UX** | `rinkushakya2360@gmail.com` | `feature/dashboard-ui` | `web/src/pages/*`, `web/src/components/*`, `web/src/context/*`, `web/src/lib/api.js` |

## 2. Database Collections (MongoDB / Mongoose)
- `users`: `name`, `email`, `passwordHash`, `role` (`USER | ADMIN`), `githubTokenEnc`, `githubLogin`
- `projects`: `ownerId`, `reviewers[]`, `repo { owner, name, baseBranch }`, `schedule { cron, tz }`, `commands { install, lint, test, build }`, `limits { maxFiles, maxLines, timeoutSec, maxRetries, forbiddenPaths[] }`, `autonomy` (`PR_ONLY | AUTO_MERGE_IF_GREEN | DRY_RUN`), `model`, `paused`, `nextRunAt`, `tasksPath`, `dailyBudgetPaise`
- `tasks`: `projectId`, `taskId` (unique per project), `title`, `description`, `acceptance[]`, `priority`, `dependsOn[]`, `filesHint[]`, `status` (`TODO | IN_PROGRESS | IN_REVIEW | DONE | NEEDS_HUMAN | BLOCKED`), `attempts`, `prNumber`, `branch`, `lastRunId`, `comments[]`
- `runs`: `projectId`, `taskId`, `trigger` (`SCHEDULE | MANUAL`), `status` (`QUEUED | RUNNING | SUCCEEDED | FAILED | NEEDS_HUMAN | CANCELLED | SKIPPED`), `steps[{ name, status, startedAt, ms, logRef }]`, `attempts`, `diffStats { files, additions, deletions }`, `diffText`, `changedFiles[]`, `contextFiles[]`, `aiSummary`, `testOutput`, `tokens { in, out }`, `costPaise`, `prUrl`, `prNumber`, `branch`, `error`
- `runlogs`: `runId`, `seq`, `stream` (`stdout | stderr | system`), `line`, `at` (TTL 30 days)
- `locks`: `projectId` (unique), `runId`, `expiresAt` (TTL)
- `platformsettings`: singleton for `maxRunsPerDay`, `maxTokensPerDay`, `maxConcurrentRuns`, `globalKillSwitch`

## 3. Structured Patch JSON Schema (Zod)
```json
{
  "taskId": "T-001",
  "summary": "Short description of changes",
  "operations": [
    { "op": "create", "path": "src/example.js", "content": "..." },
    { "op": "replace", "path": "src/other.js", "content": "..." },
    { "op": "edit", "path": "src/app.js", "search": "exact text", "replace": "new text" }
  ],
  "confidence": 0.9,
  "notes": "Optional implementation notes"
}
```

## 4. API Response Contract (`/api/v1`)
- Success: `{ "success": true, "data": ..., "message": "..." }`
- Error: `{ "success": false, "error": { "code": "...", "message": "...", "details": [...] } }`
- Pagination: `?page=1&limit=20&sort=-createdAt&search=...` -> `{ items, page, limit, total, totalPages }`
