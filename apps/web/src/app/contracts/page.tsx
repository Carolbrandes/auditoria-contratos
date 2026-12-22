'use client';

import { FormEvent, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, getToken } from '@/lib/api';
import { getErrorStatus } from '@/lib/exceptions-query';
import { formatDateBr } from '@/lib/dates';
import { formatBrl, formatBrlInput, parseBrlInput } from '@/lib/money';
import { queryKeys } from '@/lib/query-keys';
import { Contract, User } from '@/lib/types';
import { Breadcrumb } from '@/components/Breadcrumb';

type ContractForm = {
  idContrato: string;
  objeto: string;
  fornecedor: string;
  inicioVigencia: string;
  fimVigencia: string;
  teto: string;
  status: 'VIGENTE' | 'ENCERRADO' | 'SUSPENSO';
};

const EMPTY_FORM: ContractForm = {
  idContrato: '',
  objeto: '',
  fornecedor: '',
  inicioVigencia: '',
  fimVigencia: '',
  teto: '',
  status: 'VIGENTE',
};

export default function ContractsPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [form, setForm] = useState<ContractForm>(EMPTY_FORM);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const meQuery = useQuery({
    queryKey: queryKeys.me,
    queryFn: () => api<User>('/auth/me'),
    staleTime: 60_000,
  });

  const contractsQuery = useQuery({
    queryKey: queryKeys.contracts,
    queryFn: () => api<Contract[]>('/contracts'),
    enabled: Boolean(meQuery.data),
  });

  useEffect(() => {
    const status = getErrorStatus(meQuery.error) || getErrorStatus(contractsQuery.error);
    if (status === 401 || (!getToken() && meQuery.isError)) {
      router.push('/login');
    }
  }, [contractsQuery.error, meQuery.error, meQuery.isError, router]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      const teto = parseBrlInput(form.teto);
      if (teto === null) {
        throw new Error('Informe o teto no formato 1.500,00.');
      }
      const payload = {
        objeto: form.objeto,
        fornecedor: form.fornecedor,
        inicioVigencia: form.inicioVigencia,
        fimVigencia: form.fimVigencia || null,
        teto,
        status: form.status,
      };
      if (editingId) {
        return api<Contract>(`/contracts/${editingId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
      }
      return api<Contract>('/contracts', {
        method: 'POST',
        body: JSON.stringify({ ...payload, idContrato: form.idContrato }),
      });
    },
    onSuccess: async () => {
      setForm(EMPTY_FORM);
      setEditingId(null);
      setFormError(null);
      await queryClient.invalidateQueries({ queryKey: queryKeys.contracts });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api(`/contracts/${id}`, { method: 'DELETE' }),
    onSuccess: async () => {
      setFormError(null);
      await queryClient.invalidateQueries({ queryKey: queryKeys.contracts });
    },
  });

  function startEdit(contract: Contract) {
    setEditingId(contract.id_contrato);
    setForm({
      idContrato: contract.id_contrato,
      objeto: contract.ds_objeto,
      fornecedor: contract.nm_fornecedor,
      inicioVigencia: contract.dt_inicio_vigencia,
      fimVigencia: contract.dt_fim_vigencia ?? '',
      teto: formatBrlInput(String(Math.round(Number(contract.vl_teto_contratual) * 100))),
      status: contract.st_contrato as ContractForm['status'],
    });
    setFormError(null);
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    saveMutation.mutate(undefined, {
      onError: (error) => {
        setFormError(error instanceof Error ? error.message : 'Não foi possível salvar o contrato.');
      },
    });
  }

  const contracts = contractsQuery.data ?? [];
  const user = meQuery.data;

  return (
    <main id="conteudo" className="mx-auto min-h-screen max-w-6xl px-6 py-8">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-rule pb-6">
        <div>
          <Breadcrumb
            items={[
              { href: '/', label: 'Início' },
              { label: 'Novo contrato' },
            ]}
          />
          <h1 className="mt-2 font-display text-4xl">Novo contrato</h1>
          {user ? (
            <p className="mt-2 text-sm text-ink/70">
              {user.name} · {user.role} · regional {user.regional}
            </p>
          ) : null}
        </div>
        <Link href="/" className="border border-rule px-3 py-2 text-sm">
          Voltar
        </Link>
      </header>

      <form onSubmit={onSubmit} className="mt-6 border border-rule bg-panel/80 p-4">
        <h2 className="font-display text-2xl">{editingId ? `Alterar ${editingId}` : 'Novo contrato'}</h2>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          <label className="block text-sm">
            Código
            <input
              className="mt-1 w-full border border-rule bg-paper px-3 py-2 font-mono text-sm"
              value={form.idContrato}
              onChange={(event) => setForm((current) => ({ ...current, idContrato: event.target.value }))}
              placeholder="CTR-SE-9000"
              disabled={Boolean(editingId)}
              required
            />
          </label>
          <label className="block text-sm">
            Fornecedor
            <input
              className="mt-1 w-full border border-rule bg-paper px-3 py-2 text-sm"
              value={form.fornecedor}
              onChange={(event) => setForm((current) => ({ ...current, fornecedor: event.target.value }))}
              required
            />
          </label>
          <label className="block text-sm md:col-span-2">
            Objeto
            <input
              className="mt-1 w-full border border-rule bg-paper px-3 py-2 text-sm"
              value={form.objeto}
              onChange={(event) => setForm((current) => ({ ...current, objeto: event.target.value }))}
              required
            />
          </label>
          <label className="block text-sm">
            Início da vigência
            <input
              type="date"
              className="mt-1 w-full border border-rule bg-paper px-3 py-2 text-sm"
              value={form.inicioVigencia}
              onChange={(event) =>
                setForm((current) => ({ ...current, inicioVigencia: event.target.value }))
              }
              required
            />
          </label>
          <label className="block text-sm">
            Fim da vigência
            <input
              type="date"
              className="mt-1 w-full border border-rule bg-paper px-3 py-2 text-sm"
              value={form.fimVigencia}
              onChange={(event) => setForm((current) => ({ ...current, fimVigencia: event.target.value }))}
            />
          </label>
          <label className="block text-sm">
            Teto
            <input
              inputMode="numeric"
              className="mt-1 w-full border border-rule bg-paper px-3 py-2 text-sm"
              value={form.teto}
              onChange={(event) =>
                setForm((current) => ({ ...current, teto: formatBrlInput(event.target.value) }))
              }
              placeholder="0,00"
              required
            />
          </label>
          <label className="block text-sm">
            Status
            <select
              className="mt-1 w-full border border-rule bg-paper px-3 py-2 text-sm"
              value={form.status}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  status: event.target.value as ContractForm['status'],
                }))
              }
            >
              <option value="VIGENTE">VIGENTE</option>
              <option value="SUSPENSO">SUSPENSO</option>
              <option value="ENCERRADO">ENCERRADO</option>
            </select>
          </label>
        </div>
        {formError ? <p className="mt-3 text-sm text-rust">{formError}</p> : null}
        <div className="mt-4 flex gap-2">
          <button type="submit" className="bg-cyan px-3 py-2 text-sm font-medium text-night" disabled={saveMutation.isPending}>
            {editingId ? 'Salvar alteração' : 'Cadastrar'}
          </button>
          {editingId ? (
            <button
              type="button"
              className="border border-rule px-3 py-2 text-sm"
              onClick={() => {
                setEditingId(null);
                setForm(EMPTY_FORM);
              }}
            >
              Cancelar
            </button>
          ) : null}
        </div>
      </form>

      <section className="mt-6 overflow-x-auto border border-rule bg-panel/80">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-rule font-mono text-xs uppercase tracking-wide">
            <tr>
              <th className="px-4 py-3">Contrato</th>
              <th className="px-4 py-3">Fornecedor</th>
              <th className="px-4 py-3">Vigência</th>
              <th className="px-4 py-3">Teto</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Excluir</th>
            </tr>
          </thead>
          <tbody>
            {contracts.length ? (
              contracts.map((contract) => (
                <tr
                  key={contract.id_contrato}
                  className="cursor-pointer border-b border-rule/70 hover:bg-panel2"
                  onClick={() => startEdit(contract)}
                >
                  <td className="px-4 py-3 font-mono">
                    <button
                      type="button"
                      className="underline-offset-2 hover:underline"
                      onClick={(event) => {
                        event.stopPropagation();
                        startEdit(contract);
                      }}
                    >
                      {contract.id_contrato}
                    </button>
                  </td>
                  <td className="px-4 py-3">{contract.nm_fornecedor}</td>
                  <td className="px-4 py-3 font-mono">
                    {formatDateBr(contract.dt_inicio_vigencia)}
                    {contract.dt_fim_vigencia ? ` → ${formatDateBr(contract.dt_fim_vigencia)}` : ' → aberto'}
                  </td>
                  <td className="px-4 py-3">{formatBrl(Number(contract.vl_teto_contratual))}</td>
                  <td className="px-4 py-3">{contract.st_contrato}</td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      className="border border-rust px-2 py-1 text-rust"
                      onClick={(event) => {
                        event.stopPropagation();
                        deleteMutation.mutate(contract.id_contrato, {
                          onError: (error) => {
                            setFormError(
                              error instanceof Error
                                ? error.message
                                : 'Não foi possível excluir o contrato.',
                            );
                          },
                        });
                      }}
                    >
                      Excluir
                    </button>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td className="px-4 py-6 text-ink/60" colSpan={6}>
                  {contractsQuery.isPending ? 'Carregando contratos…' : 'Nenhum contrato nesta regional.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </section>
    </main>
  );
}
