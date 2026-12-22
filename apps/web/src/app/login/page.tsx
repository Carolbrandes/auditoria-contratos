'use client';

import { FormEvent, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { startClientSession } from '@/lib/client-session';
import { queryKeys } from '@/lib/query-keys';
import { User } from '@/lib/types';

export default function LoginPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [email, setEmail] = useState('auditor.sudeste@audit.local');
  const [password, setPassword] = useState('Auditor@123');

  const loginMutation = useMutation({
    mutationFn: () =>
      api<{ accessToken: string; user: User }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      }),
    onSuccess: (result) => {
      queryClient.clear();
      startClientSession(result.accessToken);
      queryClient.setQueryData(queryKeys.me, result.user);
      router.push('/');
    },
  });

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    loginMutation.mutate();
  }

  return (
    <main id="conteudo" className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6">
      <p className="font-mono text-xs uppercase tracking-[0.2em] text-volt">Track B · BFF multi-tenant</p>
      <h1 className="mt-3 font-display text-4xl">Cockpit de auditoria</h1>
      <p className="mt-3 text-sm leading-6 text-ink/70">
        A regional do auditor vem do token. O cliente não escolhe tenant.
      </p>
      <form onSubmit={onSubmit} className="mt-8 space-y-4 border border-rule bg-panel/80 p-6">
        <label className="block text-sm">
          E-mail
          <input
            className="mt-1 w-full border border-rule bg-paper px-3 py-2"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            type="email"
            required
          />
        </label>
        <label className="block text-sm">
          Senha
          <input
            className="mt-1 w-full border border-rule bg-paper px-3 py-2"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            type="password"
            required
          />
        </label>
        {loginMutation.error ? (
          <p className="text-sm text-rust">
            {loginMutation.error instanceof Error ? loginMutation.error.message : 'Falha no login'}
          </p>
        ) : null}
        <button
          type="submit"
          disabled={loginMutation.isPending}
          className="w-full bg-cyan px-4 py-2 text-sm font-medium text-night disabled:opacity-60"
        >
          {loginMutation.isPending ? 'Entrando…' : 'Entrar'}
        </button>
        <p className="font-mono text-xs text-ink/60">
          Demo: auditor.sudeste@audit.local / auditor.sul@audit.local · Auditor@123
        </p>
      </form>
    </main>
  );
}
