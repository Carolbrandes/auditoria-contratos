import { create } from 'zustand';
import type { InboxFilters, SortDir, SortField } from '@/lib/exceptions-query';
import { parseBrlInput } from '@/lib/money';

export const EMPTY_FILTERS: InboxFilters = {
  contrato: '',
  tipo: '',
  competencia: '',
  divergenciaMin: '',
  divergenciaMax: '',
  status: 'PENDENTE',
};

type InboxState = {
  draft: InboxFilters;
  filters: InboxFilters;
  page: number;
  ordenarPor: SortField;
  ordem: SortDir;
  formError: string | null;
  patchDraft: (partial: Partial<InboxFilters>) => void;
  applyFilters: () => boolean;
  clearFilters: () => void;
  toggleSort: (field: SortField) => void;
  setPage: (page: number) => void;
  reset: () => void;
};

const INITIAL_INBOX = {
  draft: EMPTY_FILTERS,
  filters: EMPTY_FILTERS,
  page: 1,
  ordenarPor: 'competencia' as const,
  ordem: 'desc' as const,
  formError: null,
};

export const useInboxStore = create<InboxState>((set, get) => ({
  ...INITIAL_INBOX,
  patchDraft: (partial) => {
    set({ draft: { ...get().draft, ...partial } });
  },
  applyFilters: () => {
    const { draft } = get();
    const minimo = parseBrlInput(draft.divergenciaMin);
    const maximo = parseBrlInput(draft.divergenciaMax);

    if (draft.divergenciaMin && minimo === null) {
      set({ formError: 'Divergência mínima inválida. Use o formato 350,00.' });
      return false;
    }
    if (draft.divergenciaMax && maximo === null) {
      set({ formError: 'Divergência máxima inválida. Use o formato 350,00.' });
      return false;
    }
    if (minimo !== null && maximo !== null && minimo > maximo) {
      set({ formError: 'Divergência mínima não pode ser maior que a máxima.' });
      return false;
    }

    // Filtros aplicados sobrevivem à ida ao cockpit; o rascunho acompanha o que foi buscado.
    set({
      filters: draft,
      page: 1,
      formError: null,
    });
    return true;
  },
  clearFilters: () => {
    set({
      draft: EMPTY_FILTERS,
      filters: EMPTY_FILTERS,
      page: 1,
      formError: null,
    });
  },
  toggleSort: (field) => {
    const { ordenarPor, ordem } = get();
    if (ordenarPor === field) {
      set({
        ordem: ordem === 'desc' ? 'asc' : 'desc',
        page: 1,
      });
      return;
    }
    set({
      ordenarPor: field,
      ordem: 'desc',
      page: 1,
    });
  },
  setPage: (page) => {
    set({ page });
  },
  reset: () => {
    set(INITIAL_INBOX);
  },
}));
