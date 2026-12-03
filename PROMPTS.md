# AutoDev (PS 08) — Key Engineering Prompts (`PROMPTS.md`)

1. **Architecture & Spec Alignment**
   - Prompt: *"Inspect PS08_AutoDev_Daily_AI_Code_Push_System.pdf and design SPEC.md covering MongoDB models (users, projects, tasks, runs, runlogs, locks), API response contracts, Patch JSON schema, and 4-member ownership."*
   - Outcome: Produced `SPEC.md`, `.env.example`, and workspace layout (`api/`, `worker/`, `web/`).

2. **Database Models & RBAC Middleware (Person 1)**
   - Prompt: *"Create Mongoose models for User, Project, Task, Run, RunLog (30-day TTL), Lock (unique projectId + TTL), and PlatformSettings, plus JWT auth and Owner/Reviewer/Admin RBAC middleware matching the PS08 permission matrix."*
   - Outcome: Implemented `api/src/models/*` and `api/src/middlewares/auth.middleware.js`.

3. **Task Backlog & Cycle Validation (Person 1)**
   - Prompt: *"Build GET/PUT/PATCH /projects/:id/tasks with Zod validation, DFS dependency cycle detection returning the cycle path, and tasks.json serialization."*
   - Outcome: Implemented `api/src/services/tasks.service.js` and `api/src/routes/tasks.routes.js`.

4. **Patch Validator & Safety Guardrails (Person 2)**
   - Prompt: *"Define a Zod schema for structured patch JSON (create/replace/edit ops). Implement validateAndPreviewPatch() and applyValidatedPatch(): reject path traversal, forbidden paths, over-limit diffs, multi-match edits, secret patterns, and flag trivial tests."*
   - Outcome: Implemented `worker/src/patch.js`, `worker/src/redact.js`, and unit tests in `worker/test/worker.test.js`.

5. **Context Builder & Gemini LLM Client (Person 2)**
   - Prompt: *"Build context.js to gather conventions, file tree, filesHint, and keyword-matched files within a 24k token budget. Build llm.js to call Gemini with JSON output, 1 repair retry on invalid JSON, costPaise calculation, and AI backlog drafting."*
   - Outcome: Implemented `worker/src/context.js` and `worker/src/llm.js`.

6. **Sandboxed Checks & Core Agent Runner (Person 2 & Person 1)**
   - Prompt: *"Build checks.js using execa with a stripped clean environment and hard process-tree timeout. Build runner.js executing PICK -> CONTEXT -> GENERATE -> APPLY -> VERIFY -> RETRY (max 2) -> PUSH -> PR with SSE event streaming and finally-block lock release."*
   - Outcome: Implemented `worker/src/checks.js` and `worker/src/runner.js`.

7. **GitHub Encryption, ExtraHeader Push, PRs & Cron Scheduler (Person 3)**
   - Prompt: *"Build crypto.service.js (AES-256-GCM), git.js (fresh clone and push via http.extraHeader, autodev/<id>-<slug> branch, AutoDev Bot + Co-authored-by, Octokit PR), HMAC webhook handler, and node-cron daily scheduler."*
   - Outcome: Implemented `api/src/services/crypto.service.js`, `worker/src/git.js`, `api/src/routes/webhooks.routes.js`, and `worker/src/scheduler.js`.

8. **Dark Terminal-Meets-Dashboard Frontend (Person 4)**
   - Prompt: *"Build a responsive React + Vite + Tailwind UI (#0D1117 / #161B22 / #7C3AED) covering all 9 PS08 routes: Landing, Projects, Connect Repo, Task Board with AI Backlog & JSON preview, Runs, Run Detail with SSE live logs and side-by-side DiffViewer, Settings, Analytics, and Admin."*
   - Outcome: Implemented `web/src/pages/*` and `web/src/components/*`.

9. **Demo Seed Data & Standalone Target Repo**
   - Prompt: *"Create api/scripts/seed.js (1 admin, 2 owners, 1 reviewer, 2 projects, 15 tasks, 10 runs with logs) and a standalone Express + node:test target repository with tasks.json for live PR demonstrations."*
   - Outcome: Implemented `api/scripts/seed.js` and `demo-target-repo/`.
