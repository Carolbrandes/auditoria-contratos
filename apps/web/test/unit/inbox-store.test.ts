import { beforeEach, describe, expect, it } from 'vitest';
import { EMPTY_FILTERS, useInboxStore } from '../../src/stores/inbox-store';

describe('store da fila no Zustand', () => {
  beforeEach(() => {
    useInboxStore.getState().reset();
  });

  it('aplica filtros, volta para a página 1 e preserva o recorte depois da navegação', () => {
    const store = useInboxStore.getState();
    store.patchDraft({ contrato: 'CTR-SE-8841', divergenciaMin: '300,00' });
    store.setPage(3);

    expect(useInboxStore.getState().applyFilters()).toBe(true);
    expect(useInboxStore.getState().filters.contrato).toBe('CTR-SE-8841');
    expect(useInboxStore.getState().page).toBe(1);

    useInboxStore.getState().toggleSort('divergencia');
    expect(useInboxStore.getState().ordenarPor).toBe('divergencia');
    expect(useInboxStore.getState().ordem).toBe('desc');
  });

  it('bloqueia faixa invertida e limpa o recorte', () => {
    useInboxStore.getState().patchDraft({
      divergenciaMin: '400,00',
      divergenciaMax: '300,00',
    });

    expect(useInboxStore.getState().applyFilters()).toBe(false);
    expect(useInboxStore.getState().formError).toMatch(/mínima não pode ser maior/);
    expect(useInboxStore.getState().filters).toEqual(EMPTY_FILTERS);

    useInboxStore.getState().clearFilters();
    expect(useInboxStore.getState().draft).toEqual(EMPTY_FILTERS);
    expect(useInboxStore.getState().formError).toBeNull();
  });
});
