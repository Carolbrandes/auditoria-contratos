/**
 * Sanitização anti-XSS para qualquer texto que volte ao browser,
 * inclusive rascunhos de IA e trechos de GED.
 */
export function sanitizePlainText(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function stripDangerousMarkup(input: string): string {
  return input
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/on\w+\s*=/gi, '')
    .replace(/javascript:/gi, '')
    .replace(/data:text\/html/gi, '');
}

const DANGEROUS_MARKUP =
  /<\/?[a-z][^>]*>|javascript\s*:|data\s*:\s*text\/html|on\w+\s*=/i;

/**
 * Comentário de decisão não pode carregar HTML/script.
 * Comparações como "SLA < 98%" continuam válidas porque não formam tag.
 */
export function containsDangerousMarkup(input: string): boolean {
  return DANGEROUS_MARKUP.test(input);
}

export function sanitizeDecisionComment(input: string): string {
  return sanitizePlainText(input.trim());
}

export function sanitizeModelOutput(input: string, maxChars: number): string {
  const stripped = stripDangerousMarkup(input).slice(0, maxChars);
  return sanitizePlainText(stripped);
}
