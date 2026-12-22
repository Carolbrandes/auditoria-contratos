import { describe, expect, it } from 'vitest';
import {
  InvalidBusinessDateError,
  compareBusinessDates,
  parseBusinessDate,
  requireBusinessDate,
} from '../../src/common/dates';

describe('parseBusinessDate', () => {
  it('normaliza ISO e DD/MM/YYYY para o mesmo dia civil', () => {
    expect(parseBusinessDate('2025-08-15')).toBe('2025-08-15');
    expect(parseBusinessDate('15/08/2025')).toBe('2025-08-15');
  });

  it('aceita ISO com horário e devolve só a data', () => {
    expect(parseBusinessDate('2025-08-15T00:00:00.000Z')).toBe('2025-08-15');
  });

  it('retorna null para vazio e lança em data impossível', () => {
    expect(parseBusinessDate(null)).toBeNull();
    expect(parseBusinessDate('')).toBeNull();
    expect(() => parseBusinessDate('31/02/2025')).toThrow(InvalidBusinessDateError);
    expect(() => parseBusinessDate('2025-13-01')).toThrow(InvalidBusinessDateError);
  });

  it('compara DD/MM/YYYY depois da normalização, não pela string crua', () => {
    expect(compareBusinessDates('15/08/2025', '2025-07-01')).toBeGreaterThan(0);
    expect(requireBusinessDate('15/08/2025', 'competencia')).toBe('2025-08-15');
  });
});
