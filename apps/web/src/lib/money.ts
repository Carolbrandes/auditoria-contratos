/** Formata número para exibição em real: R$ 1.350,00. */
export function formatBrl(value: number): string {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

/**
 * Máscara de digitação em centavos.
 * "35000" vira "350,00"; o campo permanece no padrão brasileiro.
 */
export function formatBrlInput(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits === '') {
    return '';
  }
  const amount = Number(digits) / 100;
  return amount.toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

/** Converte "1.350,00" de volta para 1350. Vazio devolve null. */
export function parseBrlInput(masked: string): number | null {
  const trimmed = masked.trim();
  if (trimmed === '') {
    return null;
  }
  const normalized = trimmed.replace(/\./g, '').replace(',', '.');
  const value = Number(normalized);
  return Number.isFinite(value) ? value : null;
}
