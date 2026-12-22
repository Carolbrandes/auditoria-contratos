const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';
const TOKEN_KEY = 'contract_audit_token';

export function getToken(): string | null {
  if (typeof window === 'undefined') {
    return null;
  }
  return sessionStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string | null): void {
  if (typeof window === 'undefined') {
    return;
  }
  if (token) {
    sessionStorage.setItem(TOKEN_KEY, token);
  } else {
    sessionStorage.removeItem(TOKEN_KEY);
  }
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers = new Headers(init.headers);
  headers.set('Content-Type', 'application/json');
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const response = await fetch(`${API_URL}${path}`, {
    ...init,
    headers,
    credentials: 'include',
  });

  if (!response.ok) {
    const body = await response.json().catch(() => ({ message: 'Falha na API' }));
    const message = Array.isArray(body.message) ? body.message.join(' ') : body.message;
    const error = new Error(message ?? `HTTP ${response.status}`) as Error & { status?: number };
    error.status = response.status;
    throw error;
  }

  return response.json() as Promise<T>;
}

export async function streamSse(
  path: string,
  body: unknown,
  onToken: (text: string) => void,
): Promise<void> {
  const token = getToken();
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${API_URL}${path}`, {
    method: 'POST',
    headers,
    credentials: 'include',
    body: JSON.stringify(body ?? {}),
  });

  if (!response.ok || !response.body) {
    throw new Error('Falha no streaming');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split('\n\n');
    buffer = parts.pop() ?? '';
    for (const part of parts) {
      emitSseToken(part, onToken);
    }
  }

  if (buffer.trim()) {
    emitSseToken(buffer, onToken);
  }
}

function emitSseToken(part: string, onToken: (text: string) => void): void {
  const eventLine = part.split('\n').find((line) => line.startsWith('event:'));
  const dataLine = part.split('\n').find((line) => line.startsWith('data:'));
  if (!dataLine) {
    return;
  }
  try {
    const payload = JSON.parse(dataLine.slice(5).trim()) as { text?: string };
    if (eventLine?.includes('token') && payload.text) {
      onToken(payload.text);
    }
  } catch {
    // Evento SSE incompleto ou inválido é ignorado; o painel financeiro não depende disso.
  }
}

export { API_URL };
