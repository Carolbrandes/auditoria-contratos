import { resolve } from 'node:path';

export type NodeEnv = 'development' | 'test' | 'production';

export type AppEnv = {
  nodeEnv: NodeEnv;
  apiPort: number;
  allowedOrigins: string[];
  databaseUrl: string;
  dbSsl: boolean;
  jwtSecret: string;
  jwtIssuer: string;
  jwtAudience: string;
  authDevBypass: boolean;
  defaultUserRole: 'AUDITOR' | 'SUPERVISOR';
  defaultUserRegional: string;
  rateLimitTtlMs: number;
  rateLimitMaxRequests: number;
  auditLogHmacKey: string;
  aiProvider: 'mock' | 'gemini';
  aiStreamDelayMs: number;
  aiMaxOutputTokens: number;
  aiRequestTimeoutMs: number;
  geminiApiKey: string;
  geminiModel: string;
};

const ALLOWED_NODE_ENVS: ReadonlySet<string> = new Set(['development', 'test', 'production']);
const MIN_SECRET_LENGTH = 32;

function required(name: string): string {
  const value = process.env[name];
  if (!value || value.trim() === '') {
    throw new Error(`Variável de ambiente obrigatória ausente: ${name}`);
  }
  return value;
}

/**
 * Fail-closed: NODE_ENV precisa estar explícito.
 * Sem default para development — um processo sem NODE_ENV não pode
 * ligar AUTH_DEV_BYPASS por acidente.
 */
function parseNodeEnv(raw: string | undefined): NodeEnv {
  if (!raw || raw.trim() === '') {
    throw new Error('NODE_ENV é obrigatório e deve ser development, test ou production');
  }
  const value = raw.trim();
  if (!ALLOWED_NODE_ENVS.has(value)) {
    throw new Error('NODE_ENV inválido: use development, test ou production');
  }
  return value as NodeEnv;
}

/** Booleanos só ligam com a string exata `true`. TRUE/1/yes permanecem desligados. */
function parseStrictTrue(raw: string | undefined): boolean {
  return raw === 'true';
}

/**
 * Inteiros positivos finitos. NaN, zero, negativo ou texto quebram o boot
 * em vez de seguir com timeout/porta inválidos.
 */
function parsePositiveInt(name: string, fallback: number, max?: number): number {
  const raw = process.env[name];
  const source = raw === undefined || raw.trim() === '' ? String(fallback) : raw.trim();
  return parsePositiveIntValue(name, source, max);
}

function parsePositiveIntValue(name: string, source: string, max?: number): number {
  if (!/^[1-9]\d*$/.test(source)) {
    throw new Error(`${name} deve ser um inteiro positivo finito`);
  }
  const value = Number(source);
  if (!Number.isInteger(value) || !Number.isFinite(value) || value <= 0) {
    throw new Error(`${name} deve ser um inteiro positivo finito`);
  }
  if (max !== undefined && value > max) {
    throw new Error(`${name} excede o máximo permitido (${max})`);
  }
  return value;
}

/**
 * Local usa API_PORT. No Render a porta pública chega em PORT.
 * API_PORT ganha se as duas existirem, para o Compose continuar previsível.
 */
function resolveListenPort(): number {
  const apiPort = process.env.API_PORT?.trim();
  if (apiPort) {
    return parsePositiveIntValue('API_PORT', apiPort, 65535);
  }
  const port = process.env.PORT?.trim();
  if (port) {
    return parsePositiveIntValue('PORT', port, 65535);
  }
  return 3001;
}

function parseOrigins(raw: string): string[] {
  const origins = raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

  if (origins.length === 0) {
    throw new Error('ALLOWED_ORIGINS deve listar ao menos uma origem explícita');
  }
  if (origins.some((origin) => origin === '*')) {
    throw new Error('CORS com wildcard (*) é proibido quando há credenciais');
  }
  return origins;
}

function parseAiProvider(raw: string | undefined): 'mock' | 'gemini' {
  const value = (raw ?? 'mock').trim().toLowerCase();
  if (value === 'mock' || value === 'gemini') {
    return value;
  }
  throw new Error('AI_PROVIDER inválido: use mock ou gemini');
}

function isRelaxedEnv(nodeEnv: NodeEnv): boolean {
  return nodeEnv === 'development' || nodeEnv === 'test';
}

/**
 * Segredos: comprimento mínimo e recusa de placeholder fora de development/test.
 * Em ambiente relaxado o fill_ ainda sobe a demo local; produção/test inválido
 * não herda esse atalho.
 */
function assertSecret(name: string, value: string, nodeEnv: NodeEnv): void {
  if (value.length < MIN_SECRET_LENGTH) {
    if (!isRelaxedEnv(nodeEnv) || !value.startsWith('fill_')) {
      throw new Error(`${name} deve ter pelo menos ${MIN_SECRET_LENGTH} caracteres`);
    }
  }
  if (value.startsWith('fill_') && !isRelaxedEnv(nodeEnv)) {
    throw new Error(`${name} placeholder não é aceito fora de development/test`);
  }
}

/**
 * AUTH_DEV_BYPASS só é efetivo em development E com o valor exato `true`.
 * test/production ignoram o flag (fail-closed).
 */
export function isDevBypassEnabled(nodeEnv: string, flag: string | undefined): boolean {
  return nodeEnv === 'development' && parseStrictTrue(flag);
}

export function loadEnv(): AppEnv {
  const nodeEnv = parseNodeEnv(process.env.NODE_ENV);
  const jwtSecret = required('JWT_SECRET');
  assertSecret('JWT_SECRET', jwtSecret, nodeEnv);

  const hmac = required('AUDIT_LOG_HMAC_KEY');
  assertSecret('AUDIT_LOG_HMAC_KEY', hmac, nodeEnv);

  return {
    nodeEnv,
    apiPort: resolveListenPort(),
    allowedOrigins: parseOrigins(required('ALLOWED_ORIGINS')),
    databaseUrl: required('DATABASE_URL'),
    dbSsl: parseStrictTrue(process.env.DB_SSL),
    jwtSecret,
    jwtIssuer: process.env.JWT_ISSUER ?? 'contract-audit-bff',
    jwtAudience: process.env.JWT_AUDIENCE ?? 'contract-audit-web',
    authDevBypass: isDevBypassEnabled(nodeEnv, process.env.AUTH_DEV_BYPASS),
    defaultUserRole: process.env.DEFAULT_USER_ROLE === 'SUPERVISOR' ? 'SUPERVISOR' : 'AUDITOR',
    defaultUserRegional: process.env.DEFAULT_USER_REGIONAL ?? 'SUDESTE',
    rateLimitTtlMs: parsePositiveInt('RATE_LIMIT_TTL_MS', 60000),
    rateLimitMaxRequests: parsePositiveInt('RATE_LIMIT_MAX_REQUESTS', 60),
    auditLogHmacKey: hmac,
    aiProvider: parseAiProvider(process.env.AI_PROVIDER),
    aiStreamDelayMs: parsePositiveInt('AI_STREAM_DELAY_MS', 5500),
    aiMaxOutputTokens: parsePositiveInt('AI_MAX_OUTPUT_TOKENS', 1500),
    aiRequestTimeoutMs: parsePositiveInt('AI_REQUEST_TIMEOUT_MS', 15000),
    geminiApiKey: process.env.GEMINI_API_KEY ?? '',
    geminiModel: process.env.GEMINI_MODEL ?? 'gemini-2.5-flash',
  };
}

export const ENV_FILE_CANDIDATES = [
  resolve(process.cwd(), '.env'),
  resolve(process.cwd(), '../../.env'),
];
