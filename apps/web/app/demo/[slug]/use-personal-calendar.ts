'use client';

import { useEffect, useState } from 'react';
import type { AccountProfile } from '@playsport/shared';

type Assignment = { tournamentId: string; gameId: string; roles: Array<'player' | 'manager' | 'scorekeeper' | 'staff'> };
type PersonalCalendar = { accountId: string; assignments: Assignment[]; tournaments: string[] };

function readCalendar(value: unknown, accountId: string): PersonalCalendar {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('No se pudo confirmar tu cartelera personal.');
  const data = value as Record<string, unknown>;
  if (data.accountId !== accountId || !Array.isArray(data.tournaments) || !data.tournaments.every(id => typeof id === 'string' && id.length > 0) ||
      !Array.isArray(data.assignments) || !data.assignments.every(item => item && typeof item === 'object' &&
        typeof item.tournamentId === 'string' && item.tournamentId.length > 0 && typeof item.gameId === 'string' && item.gameId.length > 0 &&
        Array.isArray(item.roles) && item.roles.length > 0 && item.roles.every((role: unknown) =>
          typeof role === 'string' && ['player', 'manager', 'scorekeeper', 'staff'].includes(role))))
    throw new Error('No se pudo confirmar tu cartelera personal.');
  return data as PersonalCalendar;
}

export default function usePersonalCalendar(account: AccountProfile | null) {
  const [state, setState] = useState<{ accountId: string; data: PersonalCalendar | null; error: string } | null>(null);
  const [retry, setRetry] = useState(0);
  const id = account?.id, verified = account?.identity?.status === 'verified';
  useEffect(() => {
    if (!id || !verified) return;
    let active = true;
    const controller = new AbortController();
    setState(null);
    void fetch('/api/sports-sheet/calendar-context', { cache: 'no-store', signal: controller.signal }).then(async response => {
      if (!response.ok) throw new Error('No se pudieron consultar tus partidos y torneos.');
      return readCalendar(await response.json(), id);
    }).then(data => { if (active) setState({ accountId: id, data, error: '' }); })
      .catch(error => { if (active) setState({ accountId: id, data: null, error: error instanceof Error ? error.message : 'No se pudieron consultar tus partidos y torneos.' }); });
    return () => { active = false; controller.abort(); };
  }, [id, verified, retry]);
  if (!id) return { data: null, loading: false, error: 'Inicia sesión para consultar tus partidos y torneos.', refresh: () => setRetry(value => value + 1) };
  if (!verified) return { data: null, loading: false, error: 'Verifica tu identidad para consultar tus partidos y torneos.', refresh: () => setRetry(value => value + 1) };
  return { data: state?.accountId === id ? state.data : null, loading: !state || state.accountId !== id,
    error: state?.accountId === id ? state.error : '', refresh: () => setRetry(value => value + 1) };
}