import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { Project } from '../models/Project.js';
import { AppError } from '../utils/errors.js';

export function signAccessToken(user) {
  return jwt.sign(
    { sub: String(user._id), role: user.role, email: user.email },
    env.jwtSecret,
    { expiresIn: '24h' }
  );
}

export async function requireAuth(req, _res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    let token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

    // Allow ?token= for SSE EventSource connections
    if (!token && typeof req.query?.token === 'string') {
      token = req.query.token;
    }

    if (!token) {
      return next(new AppError(401, 'UNAUTHENTICATED', 'Authentication token required'));
    }

    const decoded = jwt.verify(token, env.jwtSecret);
    const user = await User.findById(decoded.sub);
    if (!user) {
      return next(new AppError(401, 'UNAUTHENTICATED', 'User account not found'));
    }
    req.user = user;
    next();
  } catch {
    next(new AppError(401, 'UNAUTHENTICATED', 'Invalid or expired authentication token'));
  }
}

export function requireAdmin(req, _res, next) {
  if (!req.user || req.user.role !== 'ADMIN') {
    return next(new AppError(403, 'FORBIDDEN', 'Admin role required'));
  }
  next();
}

export async function loadProjectAccess(req, _res, next) {
  try {
    const projectId = req.params.id || req.params.projectId;
    const project = await Project.findById(projectId);
    if (!project) {
      return next(new AppError(404, 'NOT_FOUND', 'Project not found'));
    }

    const userId = String(req.user._id);
    const isOwner = String(project.ownerId) === userId;
    const isReviewer = project.reviewers.some((r) => String(r) === userId);
    const isAdmin = req.user.role === 'ADMIN';

    if (!isOwner && !isReviewer && !isAdmin) {
      return next(new AppError(403, 'FORBIDDEN', 'You do not have access to this project'));
    }

    req.project = project;
    req.projectRole = isAdmin ? 'ADMIN' : isOwner ? 'OWNER' : 'REVIEWER';
    next();
  } catch (err) {
    next(err);
  }
}

export function requireProjectOwner(req, _res, next) {
  if (req.projectRole !== 'OWNER') {
    return next(new AppError(403, 'FORBIDDEN', 'Only the project owner can perform this action'));
  }
  next();
}

export function requireOwnerOrAdmin(req, _res, next) {
  if (req.projectRole !== 'OWNER' && req.projectRole !== 'ADMIN') {
    return next(new AppError(403, 'FORBIDDEN', 'Owner or Admin role required'));
  }
  next();
}
