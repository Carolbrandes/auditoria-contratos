const SENSITIVE_KEY = /(authorization|cookie|token|secret|password|senha|jwt|hmac|api[_-]?key|cpf|email)/i;

export function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!domain) {
    return '***';
  }
  const visible = local.slice(0, 1);
  return `${visible}***@${domain}`;
}

export function maskForLog(value: unknown): unknown {
  if (value === null || value === undefined) {
    return value;
  }
  if (typeof value === 'string') {
    if (value.length > 24 && /^[A-Za-z0-9-_]+\.[A-Za-z0-9-_]+\./.test(value)) {
      return '[JWT_REDACTED]';
    }
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => maskForLog(item));
  }
  if (typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>).map(([key, nested]) => {
      if (SENSITIVE_KEY.test(key)) {
        return [key, '[REDACTED]'];
      }
      return [key, maskForLog(nested)];
    });
    return Object.fromEntries(entries);
  }
  return value;
}
