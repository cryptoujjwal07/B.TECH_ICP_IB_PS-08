import crypto from 'crypto';
import { Octokit } from '@octokit/rest';

export async function getRepositoryActivity(pat, { owner, repo, since, until }) {
  const octokit = new Octokit({ auth: pat });
  const { data } = await octokit.repos.listCommits({
    owner,
    repo,
    since,
    until,
    per_page: 100,
    page: 1,
  });

  const daily = new Map();
  const contributors = new Map();
  const commits = data.map((item) => {
    const committedAt = item.commit.author?.date || item.commit.committer?.date || null;
    const author = item.author?.login || item.commit.author?.name || 'Unknown';
    const avatarUrl = item.author?.avatar_url || null;
    const day = committedAt ? committedAt.slice(0, 10) : null;

    if (day) daily.set(day, (daily.get(day) || 0) + 1);
    const contributor = contributors.get(author) || { login: author, avatarUrl, commits: 0 };
    contributor.commits += 1;
    if (!contributor.avatarUrl && avatarUrl) contributor.avatarUrl = avatarUrl;
    contributors.set(author, contributor);

    return {
      sha: item.sha,
      message: item.commit.message.split('\n')[0],
      author,
      avatarUrl,
      committedAt,
      htmlUrl: item.html_url,
    };
  });

  return {
    commitsFetched: commits.length,
    truncated: commits.length === 100,
    timeline: Array.from(daily, ([date, count]) => ({ date, commits: count })).sort(
      (a, b) => a.date.localeCompare(b.date)
    ),
    contributors: Array.from(contributors.values()).sort((a, b) => b.commits - a.commits),
    recentCommits: commits.slice(0, 10),
  };
}

export async function validateTokenAndListRepos(pat) {
  const octokit = new Octokit({ auth: pat });
  const { data: ghUser, headers } = await octokit.users.getAuthenticated();
  const { data: repos } = await octokit.repos.listForAuthenticatedUser({
    sort: 'updated',
    per_page: 50,
    affiliation: 'owner,collaborator,organization_member',
  });

  const scopesHeader = headers['x-oauth-scopes'] || '';
  const mappedRepos = repos.map((r) => ({
    id: r.id,
    fullName: r.full_name,
    owner: r.owner.login,
    name: r.name,
    private: r.private,
    defaultBranch: r.default_branch || 'main',
    permissions: {
      contents: Boolean(r.permissions?.push || r.permissions?.admin),
      pullRequests: Boolean(r.permissions?.pull || r.permissions?.push),
    },
    htmlUrl: r.html_url,
  }));

  return {
    githubLogin: ghUser.login,
    avatarUrl: ghUser.avatar_url,
    scopes: scopesHeader
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    repos: mappedRepos,
  };
}

export function verifyWebhookSignature(rawBodyBuffer, signatureHeader, secret) {
  if (!secret) return false;
  if (!signatureHeader || !signatureHeader.startsWith('sha256=')) return false;

  const expected =
    'sha256=' +
    crypto.createHmac('sha256', secret).update(rawBodyBuffer).digest('hex');

  const sigBuf = Buffer.from(signatureHeader, 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}
