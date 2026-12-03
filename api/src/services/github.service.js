import crypto from 'crypto';
import { Octokit } from '@octokit/rest';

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
