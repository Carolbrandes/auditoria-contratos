'use client';

import { FormEvent, Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, streamSse } from '@/lib/api';
import { formatDateBr } from '@/lib/dates';
import { displayApiText } from '@/lib/display-text';
import { getErrorStatus } from '@/lib/exceptions-query';
import { queryKeys } from '@/lib/query-keys';
import { questionFor, useCockpitStore } from '@/stores/cockpit-store';
import { WorkspaceResponse } from '@/lib/types';
import { Timeline } from '@/components/Timeline';
import { DecisionPanel } from '@/components/DecisionPanel';
import { ExtractionActions } from '@/components/ExtractionActions';
import { DuvidasModal } from '@/components/DuvidasModal';
import { Breadcrumb } from '@/components/Breadcrumb';

const money = (value: number) =>
  value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

function ContractCockpit() {
  const params = useParams<{ id: string }>();
  const search = useSearchParams();
  const router = useRouter();
  const queryClient = useQueryClient();
  const exceptionId = search.get('excecao');

  const [draft, setDraft] = useState('');
  const [draftLoading, setDraftLoading] = useState(false);
  const [answer, setAnswer] = useState('');
  const [asking, setAsking] = useState(false);
  const [doubtsOpen, setDoubtsOpen] = useState(false);
  const questions = useCockpitStore((state) => state.questions);
  const setQuestion = useCockpitStore((state) => state.setQuestion);
  const [decidedStatus, setDecidedStatus] = useState<string | null>(null);
  const [extractionNote, setExtractionNote] = useState('');
  const [extracting, setExtracting] = useState(false);
  const question = exceptionId ? questionFor(exceptionId, questions) : '';

  const workspaceQuery = useQuery({
    queryKey: queryKeys.workspace(params.id, exceptionId ?? ''),
    queryFn: () => api<WorkspaceResponse>(`/contracts/${params.id}/workspace/${exceptionId}`),
    enabled: Boolean(exceptionId),
  });

  const workspace = workspaceQuery.data ?? null;
  const status = getErrorStatus(workspaceQuery.error);

  useEffect(() => {
    if (status === 401) {
      router.push('/login');
    }
  }, [router, status]);

  useEffect(() => {
    setDecidedStatus(null);
    setDoubtsOpen(false);
    setAnswer('');
  }, [exceptionId]);

  useEffect(() => {
    if (!workspace || !exceptionId) {
      return;
    }
    let cancelled = false;
    setDraft('');
    setDraftLoading(true);

    // O rascunho de IA começa depois dos fatos e não entra no cache do React Query.
    streamSse(`/contracts/${params.id}/exceptions/${exceptionId}/draft`, {}, (token) => {
      if (!cancelled) {
        setDraft((current) => current + token);
      }
    })
      .catch(() => {
        if (!cancelled) {
          setDraft('Não foi possível gerar o rascunho agora.');
        }
      })
      .finally(() => {
        if (!cancelled) {
          setDraftLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [exceptionId, params.id, Boolean(workspace)]);

  const divergenceTone = useMemo(() => {
    if (!workspace) {
      return '';
    }
    return workspace.calculo.divergencia === 0 ? 'text-pine' : 'text-rust';
  }, [workspace]);

  async function extractGed() {
    setExtracting(true);
    setExtractionNote('');
    try {
      const rows = await api<Array<{ id_extracao: string; st_extracao: string; fl_fallback_mock: boolean }>>(
        `/contracts/${params.id}/extract`,
        { method: 'POST', body: JSON.stringify({}) },
      );
      const pending = rows.filter((row) => row.st_extracao === 'PENDENTE' || row.st_extracao === 'FALHA');
      await queryClient.invalidateQueries({ queryKey: ['extractions', params.id] });
      setExtractionNote(
        `${rows.length} extração(ões). ${pending.length} aguardam aprovação humana. A origem não foi alterada.`,
      );
    } catch {
      setExtractionNote('Não foi possível extrair o GED agora.');
    } finally {
      setExtracting(false);
    }
  }

  async function decideExtraction(extractionId: string, acao: 'APROVAR' | 'REJEITAR') {
    try {
      await api(`/contracts/${params.id}/extractions/${extractionId}/decision`, {
        method: 'POST',
        body: JSON.stringify({ acao }),
      });
      await queryClient.invalidateQueries({ queryKey: ['extractions', params.id] });
      setExtractionNote(`Extração ${acao === 'APROVAR' ? 'aprovada' : 'rejeitada'}.`);
    } catch {
      setExtractionNote('Não foi possível registrar a decisão da extração.');
    }
  }

  async function ask(event: FormEvent) {
    event.preventDefault();
    setAsking(true);
    setAnswer('');
    try {
      await streamSse(`/contracts/${params.id}/ask`, { pergunta: question }, (token) => {
        setAnswer((current) => current + token);
      });
    } catch {
      setAnswer('Falha ao consultar o assistente.');
    } finally {
      setAsking(false);
    }
  }

  const trail = [
    { href: '/', label: 'Início' },
    { label: params.id },
  ];

  if (!exceptionId) {
    return (
      <main id="conteudo" className="mx-auto max-w-3xl px-6 py-16">
        <Breadcrumb items={trail} />
        <h1 className="mt-3 font-display text-3xl">Cockpit do contrato</h1>
        <p className="mt-3">Abra o cockpit a partir de uma exceção da lista.</p>
        <Link href="/" className="mt-4 inline-block underline">
          Voltar
        </Link>
      </main>
    );
  }

  if (status === 403) {
    return (
      <main id="conteudo" className="mx-auto max-w-3xl px-6 py-16">
        <Breadcrumb items={trail} />
        <h1 className="mt-3 font-display text-3xl">Acesso negado</h1>
        <p className="mt-3">Acesso negado: este contrato pertence a outra regional.</p>
        <Link href="/" className="mt-4 inline-block underline">
          Voltar
        </Link>
      </main>
    );
  }

  if (workspaceQuery.isError && status !== 401) {
    return (
      <main id="conteudo" className="mx-auto max-w-3xl px-6 py-16">
        <Breadcrumb items={trail} />
        <h1 className="mt-3 font-display text-3xl">Cockpit indisponível</h1>
        <p className="mt-3">
          {workspaceQuery.error instanceof Error
            ? workspaceQuery.error.message
            : 'Não foi possível abrir o cockpit.'}
        </p>
        <Link href="/" className="mt-4 inline-block underline">
          Voltar
        </Link>
      </main>
    );
  }

  if (!workspace) {
    return (
      <main id="conteudo" className="px-6 py-16">
        <Breadcrumb items={trail} />
        <p className="mt-3" role="status">
          Carregando fatos financeiros…
        </p>
      </main>
    );
  }

  const exceptionStatus = decidedStatus ?? workspace.excecao.status;
  const alerts = [
    workspace.categoria.servicoDuranteSuspensao ? 'Serviço durante suspensão temporária.' : null,
    workspace.categoria.faturaAposEncerramento ? 'Faturamento após encerramento: residual.' : null,
    workspace.categoria.prorrogacaoSemAcrescimoTeto ? 'Prorrogação sem acréscimo de teto.' : null,
  ].filter((item): item is string => Boolean(item));

  return (
    <>
      <main id="conteudo" className="mx-auto min-h-screen max-w-7xl px-6 py-8 pb-32">
        <header className="border-b border-rule pb-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Breadcrumb items={trail} />
            <Link href="/" className="border border-rule px-3 py-2 text-sm">
              Voltar
            </Link>
          </div>
          <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
            <h1 className="font-display text-4xl">{params.id}</h1>
            <p className="border border-rule bg-panel px-3 py-1 font-mono text-xs">
              {workspace.excecao.tipo} · {exceptionStatus}
            </p>
          </div>
          <p className="mt-3 max-w-3xl text-sm leading-6 text-ink/80">
            {displayApiText(workspace.excecao.resumo)}
          </p>
          <p className="mt-3 text-sm text-ink/70">
            Categoria {workspace.categoria.regra.categoria}: {workspace.categoria.regra.descricao}
          </p>

          <section className="mt-5" aria-labelledby="saldo-title">
            <h2 id="saldo-title" className="sr-only">
              Saldo da competência
            </h2>
            <dl className="grid gap-3 sm:grid-cols-3">
              <div className="border border-rule bg-panel p-3">
                <dt className="font-mono text-xs text-ink/50">
                  Teto em {formatDateBr(workspace.saldo.dataReferencia)}
                </dt>
                <dd className="mt-1 text-lg">{money(workspace.saldo.teto)}</dd>
              </div>
              <div className="border border-rule bg-panel p-3">
                <dt className="font-mono text-xs text-ink/50">Consumido</dt>
                <dd className="mt-1 text-lg">{money(workspace.saldo.consumido)}</dd>
              </div>
              <div className="border border-rule bg-panel p-3">
                <dt className="font-mono text-xs text-ink/50">Saldo</dt>
                <dd className="mt-1 text-lg">{money(workspace.saldo.saldo)}</dd>
              </div>
            </dl>
          </section>

          {alerts.length > 0 ? (
            <ul className="mt-4 space-y-1" aria-label="Alertas da categoria">
              {alerts.map((alert) => (
                <li key={alert} className="text-sm text-rust" role="status">
                  {alert}
                </li>
              ))}
            </ul>
          ) : null}
        </header>

        <div className="mt-6">
          <Timeline timeline={workspace.timeline} />
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <section className="border border-rule bg-panel/80 p-5" aria-labelledby="calculo-title">
            <h2 id="calculo-title" className="font-display text-2xl">
              Cálculo determinístico
            </h2>
            <p className="mt-2 text-xs leading-5 text-ink/60">{workspace.calculo.regraVigencia}</p>
            <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
              <div>
                <dt className="font-mono text-xs text-ink/50">Data de execução</dt>
                <dd>
                  <time dateTime={workspace.calculo.dataReferencia}>
                    {formatDateBr(workspace.calculo.dataReferencia)}
                  </time>
                </dd>
              </div>
              <div>
                <dt className="font-mono text-xs text-ink/50">LPU vigente</dt>
                <dd>
                  {workspace.calculo.itemLpu
                    ? `${workspace.calculo.itemLpu.codigo} · ${money(workspace.calculo.itemLpu.valorUnitario)}`
                    : 'não encontrada'}
                </dd>
              </div>
              <div>
                <dt className="font-mono text-xs text-ink/50">Quantidade</dt>
                <dd>{workspace.calculo.quantidade}</dd>
              </div>
              <div>
                <dt className="font-mono text-xs text-ink/50">Valor calculado</dt>
                <dd>{money(workspace.calculo.valorCalculado)}</dd>
              </div>
              <div>
                <dt className="font-mono text-xs text-ink/50">Faturado líquido</dt>
                <dd>{money(workspace.calculo.valorFaturadoLiquido)}</dd>
              </div>
              <div>
                <dt className="font-mono text-xs text-ink/50">Divergência</dt>
                <dd className={divergenceTone}>{money(workspace.calculo.divergencia)}</dd>
              </div>
              <div>
                <dt className="font-mono text-xs text-ink/50">SLA bruto vs meta 98%</dt>
                <dd className={workspace.calculo.sla.abaixoDaMeta ? 'text-rust' : ''}>
                  {workspace.calculo.sla.pctSlaAtingido == null
                    ? 'não informado'
                    : `${workspace.calculo.sla.pctSlaAtingido}%`}
                  {workspace.calculo.sla.abaixoDaMeta ? ' · abaixo da meta' : ''}
                </dd>
              </div>
              <div>
                <dt className="font-mono text-xs text-ink/50">Vínculo de boletim</dt>
                <dd>
                  {workspace.calculo.adiantamentoSemBoletim
                    ? 'adiantamento / id_boletim_ref nulo'
                    : 'vinculado à medição'}
                </dd>
              </div>
            </dl>
            <ul className="mt-4 space-y-1 text-sm">
              {workspace.calculo.faturas.map((fatura) => (
                <li key={fatura.id} className="flex justify-between border-t border-rule/70 py-1">
                  <span>
                    {fatura.tipo} {fatura.id}
                  </span>
                  <span>{money(fatura.impactoLiquido)}</span>
                </li>
              ))}
            </ul>
          </section>

          <section className="border border-rule bg-panel/80 p-5" aria-labelledby="clausula-title">
            <h2 id="clausula-title" className="font-display text-2xl">
              Cláusula verbatim
            </h2>
            <div className="mt-4 space-y-4">
              {workspace.clausulasVerbatim.map((clausula) => (
                <article key={clausula.id} className="border-l-2 border-gold pl-3">
                  <p className="font-mono text-xs text-ink/50">
                    {clausula.arquivo} · v{clausula.versao ?? '—'}
                  </p>
                  {/* Texto do BFF; o React renderiza como texto, nunca HTML. */}
                  <p className="mt-1 whitespace-pre-wrap text-sm leading-6">
                    {displayApiText(clausula.texto)}
                  </p>
                </article>
              ))}
            </div>
          </section>
        </div>

        <section className="mt-6 border border-rule bg-panel/80 p-5" aria-labelledby="ged-title">
          <h2 id="ged-title" className="font-display text-2xl">
            Extração de GED
          </h2>
          <p className="mt-1 text-sm text-ink/70">
            A extração lê os anexos, mostra os fatos encontrados e fica pendente até aprovação humana.
            Nada é gravado nas tabelas de origem.
          </p>
          <button
            type="button"
            onClick={() => void extractGed()}
            disabled={extracting}
            className="mt-3 bg-cyan px-3 py-2 text-sm font-medium text-night disabled:opacity-60"
          >
            {extracting ? 'Extraindo…' : 'Extrair anexos'}
          </button>
          <ExtractionActions
            contractId={params.id}
            onDecide={(id, acao) => void decideExtraction(id, acao)}
          />
          <p className="mt-3 text-sm" aria-live="polite">
            {extractionNote}
          </p>
        </section>

        <section className="mt-6 border border-rule bg-panel/80 p-5" aria-labelledby="rascunho-title">
          <h2 id="rascunho-title" className="font-display text-2xl">
            Rascunho de IA
          </h2>
          <p className="mt-1 text-sm text-ink/70">
            Aviso: texto gerado automaticamente, sujeito a revisão humana. Os números oficiais estão no
            painel de cálculo.
          </p>
          <p
            className="mt-4 min-h-24 whitespace-pre-wrap text-sm leading-6"
            aria-live="polite"
            aria-busy={draftLoading}
          >
            {draft
              ? displayApiText(draft)
              : draftLoading
                ? 'Aguardando o modelo (latência simulada de ~5,5s)…'
                : ''}
          </p>
        </section>

        <div className="mt-6">
          <DecisionPanel
            exceptionId={workspace.excecao.id}
            status={exceptionStatus}
            onDecided={(next) => setDecidedStatus(next)}
          />
        </div>
      </main>

      <DuvidasModal
        open={doubtsOpen}
        question={question}
        answer={answer}
        asking={asking}
        onOpen={() => setDoubtsOpen(true)}
        onClose={() => setDoubtsOpen(false)}
        onQuestionChange={(value) => {
          if (exceptionId) {
            setQuestion(exceptionId, value);
          }
        }}
        onSubmit={(event) => void ask(event)}
      />
    </>
  );
}

export default function ContractCockpitPage() {
  return (
    <Suspense
      fallback={
        <main id="conteudo" className="px-6 py-16">
          <p role="status">Carregando cockpit…</p>
        </main>
      }
    >
      <ContractCockpit />
    </Suspense>
  );
}
