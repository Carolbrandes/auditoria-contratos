const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})(?:[T\s].*)?$/;
const BR_SLASH = /^(\d{2})\/(\d{2})\/(\d{4})$/;
const BR_DASH = /^(\d{2})-(\d{2})-(\d{4})$/;

/**
 * Exibe data civil no front como dd-mm-yyyy.
 * A API continua em ISO; o input type="date" também permanece em ISO.
 */
export function formatDateBr(value: string | null | undefined): string {
  if (value == null) {
    return '';
  }
  const trimmed = value.trim();
  if (trimmed === '') {
    return '';
  }

  const iso = trimmed.match(ISO_DATE);
  if (iso) {
    return `${iso[3]}-${iso[2]}-${iso[1]}`;
  }

  const slash = trimmed.match(BR_SLASH);
  if (slash) {
    return `${slash[1]}-${slash[2]}-${slash[3]}`;
  }

  const dash = trimmed.match(BR_DASH);
  if (dash) {
    return trimmed;
  }

  return trimmed;
}
