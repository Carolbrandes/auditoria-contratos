import { parseBrlInput } from './money';

export type InboxFilters = {
  contrato: string;
  tipo: string;
  competencia: string;
  divergenciaMin: string;
  divergenciaMax: string;
  status: string;
};

export type SortField = 'competencia' | 'divergencia';
export type SortDir = 'asc' | 'desc';

export function buildExceptionsQuery(params: {
  page: number;
  filters: InboxFilters;
  ordenarPor: SortField;
  ordem: SortDir;
}): string {
  const query = new URLSearchParams({
    page: String(params.page),
    pageSize: '10',
    ordenarPor: params.ordenarPor,
    ordem: params.ordem,
  });

  if (params.filters.status) {
    query.set('status', params.filters.status);
  }
  if (params.filters.contrato.trim()) {
    query.set('contrato', params.filters.contrato.trim().toUpperCase());
  }
  if (params.filters.tipo) {
    query.set('tipo', params.filters.tipo);
  }
  if (params.filters.competencia) {
    query.set('competencia', params.filters.competencia);
  }

  const minimo = parseBrlInput(params.filters.divergenciaMin);
  const maximo = parseBrlInput(params.filters.divergenciaMax);
  if (minimo !== null) {
    query.set('divergenciaMin', String(minimo));
  }
  if (maximo !== null) {
    query.set('divergenciaMax', String(maximo));
  }

  return query.toString();
}

export function getErrorStatus(error: unknown): number {
  return typeof error === 'object' && error && 'status' in error ? Number(error.status) : 0;
}
