import type { QueryClient } from '@tanstack/react-query';
import { useCockpitStore } from '@/stores/cockpit-store';
import { useInboxStore } from '@/stores/inbox-store';
import { useSessionStore } from '@/stores/session-store';

export function startClientSession(token: string): void {
  useSessionStore.getState().setSession(token);
  useInboxStore.getState().reset();
  useCockpitStore.getState().reset();
}

export function endClientSession(queryClient: QueryClient): void {
  useSessionStore.getState().clearSession();
  useInboxStore.getState().reset();
  useCockpitStore.getState().reset();
  queryClient.clear();
}
