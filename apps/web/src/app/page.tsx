'use client';

import { FormEvent, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, getToken } from '@/lib/api';
import { endClientSession } from '@/lib/client-session';
import { buildExceptionsQuery, getErrorStatus } from '@/lib/exceptions-query';
import { formatDateBr } from '@/lib/dates';
import { formatBrl, formatBrlInput } from '@/lib/money';
import { queryKeys } from '@/lib/query-keys';
import { useInboxStore } from '@/stores/inbox-store';
import { useSessionStore } from '@/stores/session-store';
import { ExceptionList, User } from '@/lib/types';
import { Breadcrumb } from '@/components/Breadcrumb';

export default function InboxPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const draft = useInboxStore((state) => state.draft);
  const filters = useInboxStore((state) => state.filters);
  const page = useInboxStore((state) => state.page);
  const ordenarPor = useInboxStore((state) => state.ordenarPor);
  const ordem = useInboxStore((state) => state.ordem);
  const formError = useInboxStore((state) => state.formError);
  const patchDraft = useInboxStore((state) => state.patchDraft);
  const applyFilters = useInboxStore((state) => state.applyFilters);
  const clearFilters = useInboxStore((state) => state.clearFilters);
  const toggleSort = useInboxStore((state) => state.toggleSort);
  const setPage = useInboxStore((state) => state.setPage);
  const syncFromStorage = useSessionStore((state) => state.syncFromStorage);

  useEffect(() => {
    syncFromStorage();
  }, [syncFromStorage]);

  const meQuery = useQuery({
    queryKey: queryKeys.me,
    queryFn: () => api<User>('/auth/me'),
    staleTime: 60_000,
  });

  const tiposQuery = useQuery({
    queryKey: queryKeys.tipos,
    queryFn: () => api<string[]>('/exceptions/tipos'),
    enabled: Boolean(meQuery.data),
    staleTime: 60_000,
  });

  const listParams = buildExceptionsQuery({ page, filters, ordenarPor, ordem });
  const listQuery = useQuery({
    queryKey: queryKeys.exceptions(listParams),
    queryFn: () => api<ExceptionList>(`/exceptions?${listParams}`),
    enabled: Boolean(meQuery.data),
    placeholderData: keepPreviousData,
  });

  useEffect(() => {
    const status = getErrorStatus(meQuery.error) || getErrorStatus(listQuery.error);
    if (status === 401 || (!getToken() && meQuery.isError)) {
      router.push('/login');
    }
  }, [listQuery.error, meQuery.error, meQuery.isError, router]);

  function logout() {
    endClientSession(queryClient);
    router.push('/login');
  }

  function onFilter(event: FormEvent) {
    event.preventDefault();
    applyFilters();
  }

  function sortLabel(field: 'competencia' | 'divergencia') {
    if (ordenarPor !== field) {
      return '';
    }
    return ordem === 'desc' ? ' ↓' : ' ↑';
  }

  const user = meQuery.data ?? null;
  const tipos = tiposQuery.data ?? [];
  const data = listQuery.data ?? null;
  const error =
    formError ??
    (listQuery.isError && getErrorStatus(listQuery.error) !== 401
      ? 'Não foi possível carregar as exceções.'
      : null);

  return (
    <main id="conteudo" className="mx-auto min-h-screen max-w-6xl px-6 py-8">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-rule pb-6">
        <div>
          <Breadcrumb items={[{ label: 'Início' }]} />
          <h1 className="mt-2 font-display text-4xl">Auditoria regional</h1>
          {user ? (
            <p className="mt-2 text-sm text-ink/70">
              {user.name} · {user.role} · regional {user.regional}
            </p>
          ) : null}
        </div>
        <div className="flex gap-3">
          <Link href="/contracts" className="border border-rule px-3 py-2 text-sm">
            Novo contrato
          </Link>
          <Link href="/login" className="border border-rule px-3 py-2 text-sm">
            Trocar usuário
          </Link>
          <button onClick={logout} className="bg-cyan px-3 py-2 text-sm font-medium text-night">
            Sair
          </button>
        </div>
      </header>

      <form onSubmit={onFilter} className="mt-6 border border-rule bg-panel/80 p-4">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          <label className="block text-sm">
            Contrato
            <input
              className="mt-1 w-full border border-rule bg-paper px-3 py-2 font-mono text-sm"
              value={draft.contrato}
              onChange={(event) => patchDraft({ contrato: event.target.value })}
              placeholder="CTR-SE-6620"
              autoComplete="off"
            />
          </label>
          <label className="block text-sm">
            Tipo
            <select
              className="mt-1 w-full border border-rule bg-paper px-3 py-2 text-sm"
              value={draft.tipo}
              onChange={(event) => patchDraft({ tipo: event.target.value })}
            >
              <option value="">Todos</option>
              {tipos.map((tipo) => (
                <option key={tipo} value={tipo}>
                  {tipo}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm">
            Competência
            <input
              type="date"
              className="mt-1 w-full border border-rule bg-paper px-3 py-2 text-sm"
              value={draft.competencia}
              onChange={(event) => patchDraft({ competencia: event.target.value })}
            />
          </label>
          <label className="block text-sm">
            Divergência mínima
            <input
              inputMode="numeric"
              className="mt-1 w-full border border-rule bg-paper px-3 py-2 text-sm"
              value={draft.divergenciaMin}
              onChange={(event) => patchDraft({ divergenciaMin: formatBrlInput(event.target.value) })}
              placeholder="0,00"
              autoComplete="off"
            />
          </label>
          <label className="block text-sm">
            Divergência máxima
            <input
              inputMode="numeric"
              className="mt-1 w-full border border-rule bg-paper px-3 py-2 text-sm"
              value={draft.divergenciaMax}
              onChange={(event) => patchDraft({ divergenciaMax: formatBrlInput(event.target.value) })}
              placeholder="0,00"
              autoComplete="off"
            />
          </label>
          <label className="block text-sm">
            Status
            <select
              className="mt-1 w-full border border-rule bg-paper px-3 py-2 text-sm"
              value={draft.status}
              onChange={(event) => patchDraft({ status: event.target.value })}
            >
              <option value="PENDENTE">PENDENTE</option>
              <option value="APROVADA">APROVADA</option>
              <option value="REJEITADA">REJEITADA</option>
              <option value="">TODAS</option>
            </select>
          </label>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="submit" className="bg-cyan px-3 py-2 text-sm font-medium text-night">
            Filtrar
          </button>
          <button type="button" onClick={clearFilters} className="border border-rule px-3 py-2 text-sm">
            Limpar
          </button>
        </div>
      </form>

      {error ? <p className="mt-6 text-rust">{error}</p> : null}

      <section className="mt-6 overflow-x-auto border border-rule bg-panel/80">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-rule font-mono text-xs uppercase tracking-wide">
            <tr>
              <th className="px-4 py-3">Contrato</th>
              <th className="px-4 py-3">Tipo</th>
              <th className="px-4 py-3" aria-sort={ordenarPor === 'competencia' ? (ordem === 'asc' ? 'ascending' : 'descending') : 'none'}>
                <button
                  type="button"
                  onClick={() => toggleSort('competencia')}
                  className="uppercase tracking-wide"
                >
                  Competência{sortLabel('competencia')}
                </button>
              </th>
              <th className="px-4 py-3" aria-sort={ordenarPor === 'divergencia' ? (ordem === 'asc' ? 'ascending' : 'descending') : 'none'}>
                <button
                  type="button"
                  onClick={() => toggleSort('divergencia')}
                  className="uppercase tracking-wide"
                >
                  Divergência{sortLabel('divergencia')}
                </button>
              </th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody>
            {data?.items.length ? (
              data.items.map((item) => (
                <tr key={item.id_excecao} className="border-b border-rule/70">
                  <td className="px-4 py-3">
                    <Link
                      href={`/contracts/${item.id_contrato}?excecao=${item.id_excecao}`}
                      className="block font-medium underline-offset-2 hover:underline"
                    >
                      {item.id_contrato}
                      <span className="mt-1 block text-xs font-normal text-ink/60 no-underline">
                        {item.nm_fornecedor}
                      </span>
                    </Link>
                  </td>
                  <td className="px-4 py-3">{item.tp_excecao}</td>
                  <td className="px-4 py-3 font-mono">
                    <time dateTime={item.dt_competencia}>{formatDateBr(item.dt_competencia)}</time>
                  </td>
                  <td className="px-4 py-3">{formatBrl(item.vl_divergencia)}</td>
                  <td className="px-4 py-3">{item.st_excecao}</td>
                </tr>
              ))
            ) : (
              <tr>
                <td className="px-4 py-6 text-ink/60" colSpan={5}>
                  {meQuery.isPending || listQuery.isPending
                    ? 'Carregando fila…'
                    : 'Nenhuma exceção encontrada para os filtros atuais.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </section>

      {data ? (
        <footer className="mt-4 flex items-center justify-between text-sm">
          <span>
            Página {data.page} de {data.totalPages} · {data.total} registros
          </span>
          <div className="flex gap-2">
            <button
              disabled={page <= 1}
              onClick={() => setPage(page - 1)}
              className="border border-rule px-3 py-1 disabled:opacity-40"
            >
              Anterior
            </button>
            <button
              disabled={page >= data.totalPages}
              onClick={() => setPage(page + 1)}
              className="border border-rule px-3 py-1 disabled:opacity-40"
            >
              Próxima
            </button>
          </div>
        </footer>
      ) : null}
    </main>
  );
}
