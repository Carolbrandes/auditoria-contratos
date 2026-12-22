import { describe, expect, it } from 'vitest';
import { formatBrlInput, parseBrlInput } from '../../src/lib/money';

describe('máscara de divergência em real', () => {
  it('formata a digitação no padrão 350,00', () => {
    expect(formatBrlInput('35000')).toBe('350,00');
    expect(formatBrlInput('350,00')).toBe('350,00');
    expect(formatBrlInput('0')).toBe('0,00');
    expect(formatBrlInput('')).toBe('');
  });

  it('converte o valor mascarado para número da API', () => {
    expect(parseBrlInput('350,00')).toBe(350);
    expect(parseBrlInput('1.350,50')).toBe(1350.5);
    expect(parseBrlInput('')).toBeNull();
  });
});
