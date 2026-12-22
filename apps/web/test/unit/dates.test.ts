import { describe, expect, it } from 'vitest';
import { formatDateBr } from '../../src/lib/dates';

describe('exibição de data no front', () => {
  it('converte ISO para dd-mm-yyyy', () => {
    expect(formatDateBr('2025-08-18')).toBe('18-08-2025');
    expect(formatDateBr('2025-08-15T00:00:00.000Z')).toBe('15-08-2025');
  });

  it('aceita o formato brasileiro com barra', () => {
    expect(formatDateBr('18/08/2025')).toBe('18-08-2025');
  });

  it('devolve vazio quando não há data', () => {
    expect(formatDateBr('')).toBe('');
    expect(formatDateBr(null)).toBe('');
  });
});
