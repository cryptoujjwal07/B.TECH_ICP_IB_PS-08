import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { env } from './config/env.js';
import { connectDB } from './config/db.js';
import { errorHandler, sendSuccess } from './utils/errors.js';
import authRoutes from './routes/auth.routes.js';
import githubRoutes from './routes/github.routes.js';
import projectsRoutes from './routes/projects.routes.js';
import tasksRoutes from './routes/tasks.routes.js';
import runsRoutes from './routes/runs.routes.js';
import webhooksRoutes from './routes/webhooks.routes.js';
import adminRoutes from './routes/admin.routes.js';
import { Project } from './models/Project.js';
import { Task } from './models/Task.js';
import { Run } from './models/Run.js';
import { Lock } from './models/Lock.js';
import { User } from './models/User.js';
import { PlatformSettings } from './models/PlatformSettings.js';
import { decryptSecret } from './services/crypto.service.js';
import { initScheduler } from '../../worker/src/scheduler.js';

export function createApp() {
  const app = express();

  app.use(helmet({ crossOriginResourcePolicy: false }));
  app.use(
    cors({
      origin: [env.clientUrl, 'http://localhost:5173', 'http://127.0.0.1:5173'],
      credentials: true,
    })
  );

  // Capture raw body for GitHub HMAC webhook verification
  app.use(
    express.json({
      limit: '2mb',
      verify: (req, _res, buf) => {
        req.rawBody = buf;
      },
    })
  );

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 60,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      error: { code: 'RATE_LIMITED', message: 'Too many auth attempts; try again later' },
    },
  });

  const aiRunLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      error: { code: 'RATE_LIMITED', message: 'Rate limit reached for AI/run actions' },
    },
  });

  app.get('/api/v1/health', (_req, res) => {
    sendSuccess(res, { status: 'ok', service: 'autodev-api' });
  });

  app.use('/api/v1/auth', authLimiter, authRoutes);
  app.use('/api/v1/github', githubRoutes);
  app.use('/api/v1/projects', projectsRoutes);
  app.use('/api/v1/projects/:id/tasks/generate', aiRunLimiter);
  app.use('/api/v1/projects/:id/tasks', tasksRoutes);
  app.use('/api/v1/projects/:id/runs', aiRunLimiter);
  app.use('/api/v1', runsRoutes);
  app.use('/api/v1/webhooks', webhooksRoutes);
  app.use('/api/v1/admin', adminRoutes);

  app.use((_req, res) => {
    res.status(404).json({
      success: false,
      error: { code: 'NOT_FOUND', message: 'API route not found' },
    });
  });

  app.use(errorHandler);
  return app;
}

async function start() {
  await connectDB();
  const app = createApp();

  app.listen(env.port, () => {
    console.log(`[API] AutoDev server running on http://localhost:${env.port}`);
  });

  await initScheduler({
    models: { Project, Task, Run, Lock, User, PlatformSettings },
    env,
    decryptToken: decryptSecret,
  });
}

if (process.argv[1] && process.argv[1].endsWith('server.js')) {
  start().catch((err) => {
    console.error('[Startup Error]', err);
    process.exit(1);
  });
}
