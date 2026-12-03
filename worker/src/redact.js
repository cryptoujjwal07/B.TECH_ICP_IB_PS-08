const SECRET_PATTERNS = [
  /-----BEGIN (?:RSA |EC |DSA |OPENSSH )?PRIVATE KEY-----[\s\S]*?-----END (?:RSA |EC |DSA |OPENSSH )?PRIVATE KEY-----/g,
  /\bAKIA[0-9A-Z]{16}\b/g,
  /\bgh[pousr]_[A-Za-z0-9_]{20,}\b/g,
  /\bgithub_pat_[A-Za-z0-9_]{20,}\b/g,
  /\bAIza[0-9A-Za-z\-_]{30,}\b/g,
  /\bsk-[A-Za-z0-9]{20,}\b/g,
  /x-access-token:[^\s@]+/gi,
  /(Bearer\s+)[A-Za-z0-9\-._~+/]+=*/gi,
];

const ENV_DIFF_LINE_REGEX =
  /^\+.*(?:MONGO_URI|JWT_SECRET|TOKEN_ENC_KEY|GEMINI_API_KEY|API_KEY|SECRET_KEY|PASSWORD|PRIVATE_KEY)\s*=\s*['"]?[A-Za-z0-9\-_./+=]{8,}['"]?/im;

export function redactText(input, extraSecrets = []) {
  if (!input || typeof input !== 'string') return '';
  let out = input;

  for (const secret of extraSecrets) {
    if (secret && typeof secret === 'string' && secret.length >= 6) {
      out = out.split(secret).join('[REDACTED]');
    }
  }

  for (const pattern of SECRET_PATTERNS) {
    out = out.replace(pattern, (match, prefix) => {
      if (prefix && /^Bearer\s+/i.test(prefix)) {
        return `${prefix}[REDACTED]`;
      }
      return '[REDACTED]';
    });
  }

  return out;
}

export function scanDiffForSecrets(diffText) {
  const findings = [];
  if (!diffText) return findings;

  const addedLines = diffText
    .split('\n')
    .filter((l) => l.startsWith('+') && !l.startsWith('+++'));
  const addedBlock = addedLines.join('\n');

  if (/-----BEGIN (?:RSA |EC |DSA |OPENSSH )?PRIVATE KEY-----/.test(addedBlock)) {
    findings.push('Private key detected in diff');
  }
  if (/\bAKIA[0-9A-Z]{16}\b/.test(addedBlock)) {
    findings.push('AWS Access Key ID pattern detected in diff');
  }
  if (/\b(?:gh[pousr]_[A-Za-z0-9_]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/.test(addedBlock)) {
    findings.push('GitHub token pattern detected in diff');
  }
  if (/\bAIza[0-9A-Za-z\-_]{30,}\b/.test(addedBlock)) {
    findings.push('Google API key pattern detected in diff');
  }
  if (/\bsk-[A-Za-z0-9]{20,}\b/.test(addedBlock)) {
    findings.push('Secret API key pattern detected in diff');
  }
  if (ENV_DIFF_LINE_REGEX.test(addedBlock)) {
    findings.push('Hardcoded secret assignment detected in diff');
  }

  return findings;
}
