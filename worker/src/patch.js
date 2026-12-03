import fs from 'fs/promises';
import path from 'path';
import { z } from 'zod';
import { createTwoFilesPatch } from 'diff';
import { scanDiffForSecrets } from './redact.js';

export const PatchOperationSchema = z.discriminatedUnion('op', [
  z.object({
    op: z.literal('create'),
    path: z.string().min(1),
    content: z.string(),
  }),
  z.object({
    op: z.literal('replace'),
    path: z.string().min(1),
    content: z.string(),
  }),
  z.object({
    op: z.literal('edit'),
    path: z.string().min(1),
    search: z.string().min(1),
    replace: z.string(),
  }),
]);

export const PatchSchema = z.object({
  taskId: z.string().min(1),
  summary: z.string().min(1),
  operations: z.array(PatchOperationSchema).min(1),
  confidence: z.number().min(0).max(1).optional().default(0.8),
  notes: z.string().optional().default(''),
});

const BINARY_EXTENSIONS = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.webp', '.ico', '.pdf',
  '.zip', '.tar', '.gz', '.exe', '.dll', '.so', '.dylib', '.woff', '.woff2',
]);

function normalizeRelPath(relPath) {
  return relPath.replace(/\\/g, '/').replace(/^\.\//, '');
}

function isPathForbidden(relPath, forbiddenPaths = []) {
  const norm = normalizeRelPath(relPath);
  const parts = norm.split('/');
  if (parts.includes('.git')) return true;

  for (const rule of forbiddenPaths) {
    const clean = normalizeRelPath(rule).replace(/\/$/, '');
    if (!clean) continue;
    if (clean.endsWith('*')) {
      const prefix = clean.slice(0, -1);
      if (norm.startsWith(prefix) || parts.some((p) => p.startsWith(prefix))) {
        return true;
      }
    } else if (norm === clean || norm.startsWith(`${clean}/`) || parts.includes(clean)) {
      return true;
    }
  }
  return false;
}

export function resolveSafeWorkspacePath(workspaceDir, relPath) {
  if (!relPath || path.isAbsolute(relPath)) {
    throw new Error(`Invalid absolute or empty path: ${relPath}`);
  }
  const normalized = normalizeRelPath(relPath);
  if (normalized.includes('\0')) {
    throw new Error(`Null byte in path: ${relPath}`);
  }
  const base = path.resolve(workspaceDir);
  const target = path.resolve(base, normalized);
  if (target !== base && !target.startsWith(base + path.sep)) {
    throw new Error(`Path traversal rejected: ${relPath}`);
  }
  return { normalized, target };
}

export function detectTrivialTests(operations) {
  const testOps = operations.filter((op) =>
    /(?:test|spec)\.[jt]sx?$/i.test(op.path)
  );
  if (testOps.length === 0) return false;
  const content = testOps.map((o) => o.content || o.replace || '').join('\n');
  if (/expect\(\s*true\s*\)\s*\.toBe\(\s*true\s*\)/.test(content)) return true;
  if (/assert\.ok\(\s*true\s*\)/.test(content)) return true;
  return false;
}

/**
 * Validates patch against workspace boundaries, forbidden paths, exact search matches,
 * maxFiles/maxLines limits, and secret patterns. Returns computed virtual results + unified diff.
 */
export async function validateAndPreviewPatch(rawPatch, workspaceDir, limits = {}) {
  const patch = PatchSchema.parse(rawPatch);
  const maxFiles = limits.maxFiles ?? 8;
  const maxLines = limits.maxLines ?? 400;
  const forbiddenPaths = limits.forbiddenPaths ?? [
    '.env',
    '.env.*',
    '.github/workflows',
    'package-lock.json',
  ];

  // Track virtual file states in case multiple operations touch the same file
  const virtualFiles = new Map();
  const originalFiles = new Map();

  for (const op of patch.operations) {
    const { normalized, target } = resolveSafeWorkspacePath(workspaceDir, op.path);
    const ext = path.extname(normalized).toLowerCase();
    if (BINARY_EXTENSIONS.has(ext)) {
      throw new Error(`Binary file modification rejected: ${normalized}`);
    }
    if (isPathForbidden(normalized, forbiddenPaths)) {
      throw new Error(`Forbidden path rejected: ${normalized}`);
    }

    if (!virtualFiles.has(normalized)) {
      let existing = null;
      try {
        const buf = await fs.readFile(target);
        if (buf.includes(0)) {
          throw new Error(`Binary content detected in existing file: ${normalized}`);
        }
        existing = buf.toString('utf8');
      } catch (err) {
        if (err.code !== 'ENOENT') throw err;
      }
      originalFiles.set(normalized, existing);
      virtualFiles.set(normalized, existing);
    }

    const current = virtualFiles.get(normalized);

    if (op.op === 'create') {
      if (current !== null) {
        throw new Error(`Cannot create file that already exists: ${normalized}`);
      }
      virtualFiles.set(normalized, op.content);
    } else if (op.op === 'replace') {
      virtualFiles.set(normalized, op.content);
    } else if (op.op === 'edit') {
      if (current === null) {
        throw new Error(`Cannot edit non-existent file: ${normalized}`);
      }
      const firstIdx = current.indexOf(op.search);
      if (firstIdx === -1) {
        throw new Error(`Edit search block not found in ${normalized}`);
      }
      const secondIdx = current.indexOf(op.search, firstIdx + op.search.length);
      if (secondIdx !== -1) {
        throw new Error(`Edit search block matched multiple times in ${normalized}; must match exactly once`);
      }
      const updated =
        current.slice(0, firstIdx) +
        op.replace +
        current.slice(firstIdx + op.search.length);
      virtualFiles.set(normalized, updated);
    }
  }

  const changedFiles = Array.from(virtualFiles.keys());
  if (changedFiles.length > maxFiles) {
    throw new Error(`Patch touches ${changedFiles.length} files, exceeding limit of ${maxFiles}`);
  }

  let additions = 0;
  let deletions = 0;
  const diffChunks = [];

  for (const file of changedFiles) {
    const before = originalFiles.get(file) ?? '';
    const after = virtualFiles.get(file) ?? '';
    if (before === after) continue;

    const patchText = createTwoFilesPatch(
      `a/${file}`,
      `b/${file}`,
      before,
      after,
      '',
      '',
      { context: 3 }
    );
    diffChunks.push(patchText);

    for (const line of patchText.split('\n')) {
      if (line.startsWith('+') && !line.startsWith('+++')) additions += 1;
      if (line.startsWith('-') && !line.startsWith('---')) deletions += 1;
    }
  }

  const totalChangedLines = additions + deletions;
  if (totalChangedLines > maxLines) {
    throw new Error(
      `Patch changes ${totalChangedLines} lines, exceeding limit of ${maxLines}`
    );
  }

  const diffText = diffChunks.join('\n');
  const secretFindings = scanDiffForSecrets(diffText);
  if (secretFindings.length > 0) {
    throw new Error(`Secret scan failed: ${secretFindings.join('; ')}`);
  }

  return {
    patch,
    virtualFiles,
    changedFiles,
    diffStats: {
      files: changedFiles.length,
      additions,
      deletions,
    },
    diffText,
    trivialTestWarning: detectTrivialTests(patch.operations),
  };
}

export async function applyValidatedPatch(validated, workspaceDir) {
  for (const [relPath, content] of validated.virtualFiles.entries()) {
    const { target } = resolveSafeWorkspacePath(workspaceDir, relPath);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, content, 'utf8');
  }
}
