/**
 * Datas de origem e de querystring chegam em ISO (YYYY-MM-DD) ou no
 * formato brasileiro DD/MM/YYYY. Toda comparação de vigência usa ISO
 * canônico — comparar strings cruas de formatos diferentes quebra a
 * resolução de LPU (ex.: "15/08/2025" < "2025-07-01" é verdadeiro).
 */

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})(?:[T\s].*)?$/;
const BR_DATE = /^(\d{2})\/(\d{2})\/(\d{4})$/;

export class InvalidBusinessDateError extends Error {
  constructor(value: string) {
    super(`Data inválida: ${value}`);
    this.name = 'InvalidBusinessDateError';
  }
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const probe = new Date(Date.UTC(year, month - 1, day));
  return (
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() === month - 1 &&
    probe.getUTCDate() === day
  );
}

function toIso(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * Normaliza para YYYY-MM-DD. Aceita Date, ISO e DD/MM/YYYY.
 * Retorna null para vazio; lança se o texto não for uma data civil válida.
 */
export function parseBusinessDate(value: string | Date | null | undefined): string | null {
  if (value === null || value === undefined) {
    return null;
  }

  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) {
      throw new InvalidBusinessDateError(String(value));
    }
    return toIso(value.getUTCFullYear(), value.getUTCMonth() + 1, value.getUTCDate());
  }

  const raw = String(value).trim();
  if (raw === '') {
    return null;
  }

  const iso = ISO_DATE.exec(raw);
  if (iso) {
    const year = Number(iso[1]);
    const month = Number(iso[2]);
    const day = Number(iso[3]);
    if (!isValidCalendarDate(year, month, day)) {
      throw new InvalidBusinessDateError(raw);
    }
    return toIso(year, month, day);
  }

  const br = BR_DATE.exec(raw);
  if (br) {
    const day = Number(br[1]);
    const month = Number(br[2]);
    const year = Number(br[3]);
    if (!isValidCalendarDate(year, month, day)) {
      throw new InvalidBusinessDateError(raw);
    }
    return toIso(year, month, day);
  }

  throw new InvalidBusinessDateError(raw);
}

export function requireBusinessDate(value: string | Date | null | undefined, field: string): string {
  const parsed = parseBusinessDate(value);
  if (!parsed) {
    throw new InvalidBusinessDateError(field);
  }
  return parsed;
}

/** Comparação lexicográfica só é segura depois da normalização ISO. */
export function compareBusinessDates(left: string, right: string): number {
  return requireBusinessDate(left, left).localeCompare(requireBusinessDate(right, right));
}
