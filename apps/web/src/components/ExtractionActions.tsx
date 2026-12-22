'use client';

import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { formatDateBr } from '@/lib/dates';
import { displayApiText } from '@/lib/display-text';
import {
  ExtractionRecord,
  extractionFactLines,
  extractionStatusLabel,
} from '@/lib/ged-extraction';

export function ExtractionActions({
  contractId,
  onDecide,
}: {
  contractId: string;
  onDecide: (id: string, acao: 'APROVAR' | 'REJEITAR') => void;
}) {
  const query = useQuery({
    queryKey: ['extractions', contractId],
    queryFn: () => api<ExtractionRecord[]>(`/contracts/${contractId}/extractions`),
  });

  const rows = query.data ?? [];

  if (query.isPending) {
    return <p className="mt-3 text-sm text-ink/70">Carregando extrações…</p>;
  }

  if (rows.length === 0) {
    return (
      <p className="mt-3 text-sm text-ink/70">
        Nenhuma extração ainda. Clique em Extrair anexos para ler o GED.
      </p>
    );
  }

  return (
    <ul className="mt-4 space-y-3" aria-label="Fatos extraídos do GED">
      {rows.map((row) => {
        const facts = extractionFactLines(row.js_extraido);
        const pending = row.st_extracao === 'PENDENTE' || row.st_extracao === 'FALHA';
        const anexo = row.id_anexo ?? row.id_extracao;

        return (
          <li key={row.id_extracao} className="border border-rule bg-deep p-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="font-mono text-xs">{anexo}</p>
              <p className="font-mono text-xs text-volt">{extractionStatusLabel(row.st_extracao)}</p>
            </div>
            <p className="mt-1 font-mono text-xs text-ink/50">
              Extraído em {formatDateBr(row.dt_extracao)}
              {row.fl_fallback_mock ? ' · parser local' : ' · Gemini'}
            </p>
            {facts.length > 0 ? (
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
                {facts.map((fact) => (
                  <li key={fact}>{fact}</li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-ink/70">Nenhum fato reconhecido neste anexo.</p>
            )}
            {row.js_extraido?.injectionSuspected ? (
              <p className="mt-2 text-sm text-rust" role="status">
                Texto suspeito: o anexo tenta passar instrução no lugar de dado.
              </p>
            ) : null}
            {row.ds_erro ? <p className="mt-2 text-sm text-rust">{displayApiText(row.ds_erro)}</p> : null}
            {pending ? (
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  className="border border-rule px-2 py-1 text-sm"
                  aria-label={`Validar extração ${anexo}`}
                  onClick={() => onDecide(row.id_extracao, 'APROVAR')}
                >
                  Validar extração
                </button>
                <button
                  type="button"
                  className="border border-rule px-2 py-1 text-sm"
                  aria-label={`Recusar extração ${anexo}`}
                  onClick={() => onDecide(row.id_extracao, 'REJEITAR')}
                >
                  Recusar extração
                </button>
              </div>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
