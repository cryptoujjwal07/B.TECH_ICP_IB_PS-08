import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { User } from '../models/User.js';
import { AppError, sendSuccess } from '../utils/errors.js';
import { requireAuth, signAccessToken } from '../middlewares/auth.middleware.js';

const router = Router();

const RegisterSchema = z.object({
  name: z.string().min(2).max(80),
  email: z.string().email(),
  password: z.string().min(6).max(100),
});

const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

router.post('/register', async (req, res, next) => {
  try {
    const body = RegisterSchema.parse(req.body);
    const existing = await User.findOne({ email: body.email.toLowerCase() });
    if (existing) {
      throw new AppError(409, 'EMAIL_EXISTS', 'An account with this email already exists');
    }

    const passwordHash = await bcrypt.hash(body.password, 10);
    const user = await User.create({
      name: body.name.trim(),
      email: body.email.toLowerCase(),
      passwordHash,
      role: 'USER',
    });

    const accessToken = signAccessToken(user);
    return sendSuccess(
      res,
      { accessToken, user: user.toSafeJSON() },
      'Account registered',
      201
    );
  } catch (err) {
    next(err);
  }
});

router.post('/login', async (req, res, next) => {
  try {
    const body = LoginSchema.parse(req.body);
    const user = await User.findOne({ email: body.email.toLowerCase() }).select('+passwordHash');
    if (!user) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
    }

    const ok = await bcrypt.compare(body.password, user.passwordHash);
    if (!ok) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
    }

    const accessToken = signAccessToken(user);
    return sendSuccess(res, { accessToken, user: user.toSafeJSON() }, 'Logged in');
  } catch (err) {
    next(err);
  }
});

router.get('/me', requireAuth, async (req, res) => {
  return sendSuccess(res, { user: req.user.toSafeJSON() });
});

export default router;
