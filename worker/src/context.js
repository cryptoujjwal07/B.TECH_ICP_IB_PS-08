import fs from 'fs/promises';
import path from 'path';

const SKIP_DIRS = new Set(['.git', 'node_modules', 'dist', 'build', '.next', 'coverage']);
const SKIP_FILES = new Set(['.env', '.env.local', '.env.production', 'package-lock.json', 'yarn.lock', 'pnpm-lock.yaml']);
const CODE_EXTS = new Set([
  '.js', '.mjs', '.cjs', '.ts', '.tsx', '.jsx', '.json', '.md', '.yml', '.yaml', '.css', '.html',
]);

async function walkTree(dir, baseDir, out = []) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    const rel = path.relative(baseDir, full).replace(/\\/g, '/');
    if (entry.isDirectory()) {
      await walkTree(full, baseDir, out);
    } else if (entry.isFile()) {
      out.push(rel);
    }
  }
  return out;
}

function extractKeywords(task) {
  const text = `${task.title || ''} ${task.description || ''} ${(task.acceptance || []).join(' ')}`.toLowerCase();
  const tokens = text
    .replace(/[^a-z0-9_/-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3);
  return Array.from(new Set(tokens));
}

export async function buildRepoContext(workspaceDir, task, projectConventions = '', maxTokens = 24000) {
  const allFiles = await walkTree(workspaceDir, workspaceDir, []);
  const treeFiles = allFiles.slice(0, 300);

  // Always prefer package.json, tasks.json, filesHint matches, and keyword matches
  const selected = new Set();
  for (const f of allFiles) {
    if (f === 'package.json' || f === 'README.md') selected.add(f);
  }

  for (const hint of task.filesHint || []) {
    const cleanHint = hint.replace(/\\/g, '/').replace(/^\.\//, '');
    for (const f of allFiles) {
      if (f === cleanHint || f.startsWith(cleanHint)) {
        selected.add(f);
      }
    }
  }

  const keywords = extractKeywords(task);
  const scored = allFiles
    .filter((f) => !selected.has(f) && !SKIP_FILES.has(path.basename(f)) && CODE_EXTS.has(path.extname(f)))
    .map((f) => {
      const lower = f.toLowerCase();
      let score = 0;
      for (const kw of keywords) {
        if (lower.includes(kw)) score += 2;
      }
      if (lower.includes('app.') || lower.includes('index.') || lower.includes('server.')) score += 1;
      return { file: f, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 10);

  for (const item of scored) selected.add(item.file);

  const maxChars = maxTokens * 4;
  let usedChars = 0;
  const fileContents = [];
  const sentFiles = [];

  // Reserve room for tree + prompt overhead
  const treeBlock = treeFiles.join('\n');
  usedChars += treeBlock.length + (projectConventions?.length || 0) + 1500;

  for (const relPath of selected) {
    if (SKIP_FILES.has(path.basename(relPath)) || relPath.startsWith('.env')) continue;
    const ext = path.extname(relPath).toLowerCase();
    if (!CODE_EXTS.has(ext)) continue;

    try {
      const full = path.join(workspaceDir, relPath);
      const raw = await fs.readFile(full, 'utf8');
      const snippet = raw.length > 14000 ? raw.slice(0, 14000) + '\n/* ...truncated... */' : raw;
      if (usedChars + snippet.length + relPath.length + 30 > maxChars) continue;
      usedChars += snippet.length + relPath.length + 30;
      fileContents.push({ path: relPath, content: snippet });
      sentFiles.push(relPath);
    } catch {
      // Skip unreadable file
    }
  }

  // Also check tasks.json conventions if present
  let repoConventions = projectConventions || '';
  try {
    const pkgRaw = await fs.readFile(path.join(workspaceDir, 'tasks.json'), 'utf8');
    const parsed = JSON.parse(pkgRaw);
    if (parsed.conventions && !repoConventions) {
      repoConventions = parsed.conventions;
    }
  } catch {
    // ignore
  }

  return {
    conventions: repoConventions,
    tree: treeFiles,
    files: fileContents,
    sentFiles,
    estimatedTokens: Math.ceil(usedChars / 4),
  };
}
