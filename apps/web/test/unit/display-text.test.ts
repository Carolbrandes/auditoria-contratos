import { describe, expect, it } from 'vitest';
import { displayApiText } from '../../src/lib/display-text';

describe('texto vindo da API', () => {
  it('mostra o caractere original depois do escape do BFF', () => {
    expect(displayApiText('SLA &lt; 98%')).toBe('SLA < 98%');
    expect(displayApiText('Tom &amp; Jerry')).toBe('Tom & Jerry');
  });
});
