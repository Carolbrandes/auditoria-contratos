'use client';

import { FormEvent, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { rejectionCommentError } from '@/lib/decision-comment';
import { queryKeys } from '@/lib/query-keys';

const CATEGORIES = [
  { id: 'FALSO_POSITIVO', label: 'Falso positivo' },
  { id: 'DIVERGENCIA_ACEITA', label: 'Divergência aceita' },
  { id: 'DOCUMENTACAO_INSUFICIENTE', label: 'Documentação insuficiente' },
  { id: 'ERRO_CALCULO', label: 'Erro de cálculo' },
  { id: 'OUTRO', label: 'Outro' },
];

export function DecisionPanel({
  exceptionId,
  status,
  onDecided,
}: {
  exceptionId: string;
  status: string;
  onDecided: (next: string) => void;
}) {
  const queryClient = useQueryClient();
  const [mode, setMode] = useState<'idle' | 'reject'>('idle');
  const [categoria, setCategoria] = useState(CATEGORIES[0].id);
  const [comentario, setComentario] = useState('');
  const [error, setError] = useState<string | null>(null);

  const decisionMutation = useMutation({
    mutationFn: (body: Record<string, string>) =>
      api(`/exceptions/${exceptionId}/decision`, {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    onSuccess: async (_result, body) => {
      const next = body.acao === 'APROVAR' ? 'APROVADA' : 'REJEITADA';
      onDecided(next);
      setMode('idle');
      // A fila e o workspace precisam refletir a decisão sem esperar o staleTime.
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.exceptionsRoot }),
        queryClient.invalidateQueries({ queryKey: queryKeys.workspaceRoot }),
      ]);
    },
  });

  async function approve() {
    setError(null);
    try {
      await decisionMutation.mutateAsync({ acao: 'APROVAR' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao aprovar');
    }
  }

  async function reject(event: FormEvent) {
    event.preventDefault();
    // Rejeição sem categoria + comentário é bloqueada no cliente e no BFF.
    // HTML/script também é recusado aqui para o alerta continuar PENDENTE.
    const commentError = rejectionCommentError(comentario);
    if (commentError) {
      setError(commentError);
      return;
    }
    setError(null);
    try {
      await decisionMutation.mutateAsync({
        acao: 'REJEITAR',
        categoriaMotivo: categoria,
        comentario,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao rejeitar');
    }
  }

  if (status !== 'PENDENTE') {
    return (
      <p className="border border-rule bg-panel/80 p-4 text-sm" role="status">
        Decisão registrada: <strong>{status}</strong>
      </p>
    );
  }

  return (
    <section className="border border-rule bg-panel/80 p-5" aria-labelledby="aprovacao-title">
      <h2 id="aprovacao-title" className="font-display text-2xl">
        Aprovação de contrato
      </h2>
      <p className="mt-1 text-sm text-ink/70">
        Aprovar fecha o alerta. Rejeitar exige motivo estruturado — o BFF recusa rejeição vazia.
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => void approve()}
          disabled={decisionMutation.isPending}
          className="bg-volt px-3 py-2 text-sm font-medium text-night disabled:opacity-60"
        >
          Aprovar
        </button>
        <button
          type="button"
          onClick={() => setMode('reject')}
          className="border border-rust px-3 py-2 text-sm text-rust"
        >
          Rejeitar
        </button>
      </div>

      {mode === 'reject' ? (
        <form onSubmit={(event) => void reject(event)} className="mt-4 space-y-3">
          <label className="block text-sm">
            Categoria
            <select
              className="mt-1 w-full border border-rule bg-paper px-3 py-2"
              value={categoria}
              onChange={(e) => setCategoria(e.target.value)}
            >
              {CATEGORIES.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm">
            Comentário obrigatório
            <textarea
              className="mt-1 w-full border border-rule bg-paper px-3 py-2"
              rows={4}
              value={comentario}
              onChange={(e) => setComentario(e.target.value)}
              required
              minLength={12}
            />
          </label>
          <button
            type="submit"
            disabled={decisionMutation.isPending}
            className="bg-rust px-3 py-2 text-sm font-medium text-night"
          >
            Confirmar rejeição
          </button>
        </form>
      ) : null}
      {error ? (
        <p className="mt-3 text-sm text-rust" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  );
}
