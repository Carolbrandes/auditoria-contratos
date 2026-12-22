import { create } from 'zustand';
import { getToken, setToken } from '@/lib/api';

type SessionState = {
  token: string | null;
  setSession: (token: string) => void;
  clearSession: () => void;
  syncFromStorage: () => void;
};

export const useSessionStore = create<SessionState>((set) => ({
  token: null,
  setSession: (token) => {
    setToken(token);
    set({ token });
  },
  clearSession: () => {
    setToken(null);
    set({ token: null });
  },
  // O Playwright e o reload gravam o JWT direto no sessionStorage.
  // O store só espelha esse valor; o header Authorization continua lendo o storage.
  syncFromStorage: () => {
    set({ token: getToken() });
  },
}));
