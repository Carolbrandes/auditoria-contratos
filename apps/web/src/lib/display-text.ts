/**
 * O BFF escapa HTML antes de enviar. O React já renderiza texto puro,
 * então a tela desfaz as entidades para o auditor ler "SLA < 98%" e não "&lt;".
 */
export function displayApiText(value: string): string {
  return value
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');
}
