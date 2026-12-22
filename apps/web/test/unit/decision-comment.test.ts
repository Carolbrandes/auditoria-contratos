import { describe, expect, it } from 'vitest';
import { rejectionCommentError } from '../../src/lib/decision-comment';

describe('comentário de rejeição no cockpit', () => {
  it('bloqueia texto curto e payload com script', () => {
    expect(rejectionCommentError('curto')).toMatch(/12 caracteres/);
    expect(rejectionCommentError('<script>alert(1)</script>')).toMatch(/HTML ou script/);
  });

  it('aceita motivo humano sem markup', () => {
    expect(
      rejectionCommentError(
        'Divergência confirmada: a LPU vigente na data de execução não confere com o líquido faturado após o estorno.',
      ),
    ).toBeNull();
  });
});
