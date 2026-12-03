import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../../..');

// Load .env from repo root first, then api/.env if present
dotenv.config({ path: path.join(rootDir, '.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

export const env = {
  port: Number(process.env.PORT || 5000),
  mongoUri: process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/autodev',
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  jwtSecret: process.env.JWT_SECRET || 'dev_autodev_jwt_secret_change_in_prod',
  tokenEncKey:
    process.env.TOKEN_ENC_KEY ||
    '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  geminiModel: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
  githubWebhookSecret: process.env.GITHUB_WEBHOOK_SECRET || '',
  workspaceDir: path.resolve(
    rootDir,
    process.env.WORKSPACE_DIR || '.autodev-workspaces'
  ),
  maxConcurrentRuns: Number(process.env.MAX_CONCURRENT_RUNS || 2),
  defaultDailyBudgetPaise: Number(process.env.DEFAULT_DAILY_BUDGET_PAISE || 5000),
  rootDir,
};
