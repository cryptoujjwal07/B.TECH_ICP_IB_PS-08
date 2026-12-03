import { Router } from 'express';
import { z } from 'zod';
import { User } from '../models/User.js';
import { AppError, sendSuccess } from '../utils/errors.js';
import { requireAuth } from '../middlewares/auth.middleware.js';
import { encryptSecret, decryptSecret } from '../services/crypto.service.js';
import { validateTokenAndListRepos } from '../services/github.service.js';

const router = Router();

const ConnectSchema = z.object({
  token: z.string().min(10, 'GitHub personal access token is required'),
});

router.post('/connect', requireAuth, async (req, res, next) => {
  try {
    const { token } = ConnectSchema.parse(req.body);
    let result;
    try {
      result = await validateTokenAndListRepos(token.trim());
    } catch {
      throw new AppError(400, 'GITHUB_AUTH_FAILED', 'Invalid GitHub token or insufficient permissions');
    }

    const enc = encryptSecret(token.trim());
    await User.updateOne(
      { _id: req.user._id },
      { $set: { githubTokenEnc: enc, githubLogin: result.githubLogin } }
    );

    return sendSuccess(
      res,
      {
        githubLogin: result.githubLogin,
        scopes: result.scopes,
        repos: result.repos,
      },
      'GitHub connected'
    );
  } catch (err) {
    next(err);
  }
});

router.get('/repos', requireAuth, async (req, res, next) => {
  try {
    const userWithToken = await User.findById(req.user._id).select('+githubTokenEnc');
    if (!userWithToken?.githubTokenEnc) {
      throw new AppError(400, 'GITHUB_NOT_CONNECTED', 'Connect a GitHub token first');
    }
    const pat = decryptSecret(userWithToken.githubTokenEnc);
    const result = await validateTokenAndListRepos(pat);
    return sendSuccess(res, {
      githubLogin: result.githubLogin,
      repos: result.repos,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
