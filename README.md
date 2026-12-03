# AutoDev — PS 08 | Daily AI Code Push System

## Team
| Name | Email | GitHub Role | Primary Responsibility |
| :--- | :--- | :--- | :--- |
| Member 1 (Team Lead) | `ayushmang06@gmail.com` | Backend + Core Engine | Express API, Mongoose schemas, auth/RBAC, project locking, cycle validation, seed & integration |
| Member 2 | `riyamangal16@gmail.com` | AI Engine + Worker | Context builder, Gemini structured patch JSON, Zod patch validator, clean-env runner, retry loop |
| Member 3 | `ayushgoswami.10062006@gmail.com` | GitHub + Scheduler | AES-256-GCM PAT crypto, Octokit PRs, `simple-git` extraHeader push, `tasks.json` sync, webhooks, `node-cron` |
| Member 4 | `rinkushakya2360@gmail.com` | Frontend + UI/UX | React + Vite dark console, Projects, Task Board, SSE Run Console, Side-by-Side Diff Viewer, Analytics, Admin |

## Live Links
- Repository: https://github.com/cryptoujjwal07/B.TECH_ICP_IB_PS-08.git
- Frontend (local): http://localhost:5173
- Backend (local): http://localhost:5000/api/v1
- Demo Video: `<add YouTube / Google Drive link after recording>`

## Tech Stack
- **Frontend:** React 18, Vite, Tailwind CSS, React Router, Lucide React, Recharts
- **Backend:** Node.js (ESM), Express, Mongoose, Zod, bcryptjs, jsonwebtoken, Helmet, CORS, express-rate-limit
- **Worker & Git:** Google Gemini REST API (`gemini-2.5-flash`), `execa`, `simple-git`, `@octokit/rest`, `diff`, `node-cron`, `cron-parser`
- **Database:** MongoDB

## Features
- [x] P0: Signup / Login with bcrypt + JWT + Owner / Reviewer / Admin RBAC
- [x] P0: GitHub PAT connection (AES-256-GCM encrypted) + repo & permission check
- [x] P0: `tasks.json` editor with Zod validation, dependency cycle detection, and repo sync
- [x] P0: Priority & dependency-aware task picker with ineligibility explanations
- [x] P0: Token-budgeted context builder & Gemini structured JSON patch generator (+ 1 JSON repair attempt)
- [x] P0: Patch validator (path traversal jail, forbidden paths, maxFiles/maxLines, exact search/replace, secret scan)
- [x] P0: Clean-env child process execution with hard timeout + max 2 retries (`NEEDS_HUMAN` fallback)
- [x] P0: Git automation (`autodev/<taskId>-<slug>`, `AutoDev Bot` + `Co-authored-by`, Octokit PR, `PR_ONLY` / `DRY_RUN`)
- [x] P0: Daily `node-cron` scheduler, per-project `Lock` (TTL), global & per-project kill switches
- [x] P0: Live SSE log console, vertical step timeline, unified/side-by-side diff viewer
- [x] P1: AI Backlog Generator (`POST /projects/:id/tasks/generate`)
- [x] P1: GitHub HMAC SHA-256 webhook handler (`POST /webhooks/github`)
- [x] P1: Project Analytics dashboard (success rate, retries, cost in paise)
- [x] P2: Heuristic warning for trivial tests (`expect(true)`) & opt-in `AUTO_MERGE_IF_GREEN`
- [x] P1: Cron + IANA timezone validation, authenticated next-run preview, and scheduler startup guard
- [ ] P1: Docker container sandbox (`dockerode`) — see Known Limitations

## Architecture
```text
React Dashboard (web/)
   │  REST + JWT + SSE (/api/v1/runs/:runId/stream)
   ▼
Express API (api/) ◄────► MongoDB (users, projects, tasks, runs, runlogs, locks)
   │  Acquires Lock & triggers executeRun()
   ▼
AutoDev Worker (worker/)
   ├── picker.js   → Pick highest-priority eligible TODO task
   ├── context.js  → Clone into temp workspace & build token-budgeted context
   ├── llm.js      → Gemini JSON patch + 1 repair retry + costPaise
   ├── patch.js    → Zod schema, path jail, limits, secret scan, apply
   ├── checks.js   → Clean-env execa (install/lint/test/build) + timeout + redaction
   └── git.js      → Branch autodev/<id>-<slug>, push via extraHeader, open PR
```

## Local Setup
1. Clone the repository and install dependencies:
   ```bash
   git clone https://github.com/cryptoujjwal07/B.TECH_ICP_IB_PS-08.git
   cd B.TECH_ICP_IB_PS-08
   npm install
   ```
2. Configure environment variables:
   ```bash
   cp .env.example .env
   # Fill MONGO_URI, JWT_SECRET, TOKEN_ENC_KEY (64 hex chars), and GEMINI_API_KEY
   ```
3. Seed realistic demo data and start the API + worker scheduler:
   ```bash
   npm run seed
   npm run dev:api
   ```
4. In a second terminal, start the React frontend:
   ```bash
   npm run dev:web
   ```
5. Run worker safety & picker unit tests:
   ```bash
   npm run test:worker
   ```

## Test Credentials (Seeded)
- **Admin:** `admin@demo.com` / `Admin@123` (role: `ADMIN`)
- **Owner:** `owner@demo.com` / `Owner@123` (role: `USER`)
- **Owner 2:** `owner2@demo.com` / `Owner@123` (role: `USER`)
- **Reviewer:** `reviewer@demo.com` / `Reviewer@123` (role: `USER`)

## Backlog Health Insights

The Task Board includes a read-only backlog health report. It summarizes completion, ready-to-start work, blocked tasks, dependency coverage, and task priority distribution. It also flags missing descriptions, acceptance criteria, file hints, unfinished prerequisites, and high-priority work that needs human attention. The report is calculated from the current task list and never changes task data. Project owners and reviewers with project access can view it from the Task Board.

## Schedule Preview
Project owners can preview the next five executions from **Project Settings → Schedule Preview** before saving a cron expression. The API validates both the cron expression and IANA timezone and returns ISO-8601 timestamps. Invalid stored schedules are skipped safely during scheduler initialization instead of crashing job registration.

## API Documentation
Import `postman_collection.json` from the repository root into Postman. All endpoints live under `/api/v1` and return `{ success: true, data }` or `{ success: false, error: { code, message } }`.

## Known Limitations
- **Process Sandboxing (P0 fallback):** Verification commands (`install`, `lint`, `test`, `build`) run in a separate OS child process (`execa`) with a stripped environment (no server secrets), working-directory `cwd`, and hard process-tree timeout rather than an isolated Docker container (`dockerode`). Adding a Docker container runner would prevent kernel/network-level escapes by untrusted npm postinstall scripts.
- **In-Process Job Queue:** Runs execute asynchronously in the API Node process protected by MongoDB TTL `locks` and a global concurrency counter rather than a separate Redis + BullMQ worker cluster.
