'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { usePlatformSession } from '../../platform-session';

 type Umpire = { umpireId: string; identificationNumber: string; displayName: string; position: 'plate' | 'base'; count: number; average: number | null };

type Snapshot = { gameId: string; tournamentId: string; umpires: Umpire[] };

export default function UmpireRatings({ gameId, tournamentId, final }: { gameId: string; tournamentId: string; final: boolean }) {
  const { account } = usePlatformSession();
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [loading, setLoading] = useState(true), [busy, setBusy] = useState(false);
  const [error, setError] = useState(''), [notice, setNotice] = useState('');
  const [canAssign, setCanAssign] = useState(false), [actorRole, setActorRole] = useState<'organizer' | 'scorekeeper' | null>(null);
  const [cedula, setCedula] = useState(''), [position, setPosition] = useState<'plate' | 'base'>('plate');
  const sending = useRef(false);
  const base = process.env.NEXT_PUBLIC_OFFICIAL_SCORING_API_BASE ?? '/api/official-scoring';

  const load = async () => {
    setLoading(true); setError('');
    try {
      const response = await fetch(`${base}/games/${encodeURIComponent(gameId)}/umpires?tournamentId=${encodeURIComponent(tournamentId)}`, { cache: 'no-store', credentials: 'include' });
      const value: unknown = await response.json();
      if (!response.ok) throw new Error(value && typeof value === 'object' && 'message' in value && typeof value.message === 'string' ? value.message : 'No se pudo consultar los árbitros.');
      setSnapshot(value as Snapshot);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'No se pudo consultar los árbitros.');
    } finally { setLoading(false); }
  };

  useEffect(() => { void load(); }, [gameId, tournamentId]);
  useEffect(() => {
    let active = true;
    if (!account?.identity?.actorId) { setCanAssign(false); setActorRole(null); return; }
    void (async () => {
      for (const role of ['organizer', 'scorekeeper'] as const) {
        try {
          const response = await fetch(`${base}/games/${encodeURIComponent(gameId)}/permissions?tournamentId=${encodeURIComponent(tournamentId)}&userId=${encodeURIComponent(account.identity!.actorId!)}&role=${role}`, { cache: 'no-store', credentials: 'include' });
          const value: unknown = await response.json();
          if (response.ok && value && typeof value === 'object' && 'canOfficialWrite' in value && value.canOfficialWrite === true) {
            if (active) { setCanAssign(true); setActorRole(role); }
            return;
          }
        } catch { /* No tiene ese permiso. */ }
      }
      if (active) { setCanAssign(false); setActorRole(null); }
    })();
    return () => { active = false; };
  }, [account?.id, account?.identity?.actorId, gameId, tournamentId]);

  const addUmpire = async (event: FormEvent) => {
    event.preventDefault();
    if (!canAssign || !actorRole || !cedula.trim() || sending.current) return;
    sending.current = true; setBusy(true); setError(''); setNotice('');
    try {
      const response = await fetch(`${base}/games/${encodeURIComponent(gameId)}/umpires`, {
        method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tournamentId, actorRole, umpires: [...(snapshot?.umpires ?? []).map(umpire => ({ identificationNumber: umpire.identificationNumber, position: umpire.position })),
          { identificationNumber: cedula.trim(), position }] })
      });
      const value: unknown = await response.json();
      if (!response.ok) throw new Error(value && typeof value === 'object' && 'message' in value && typeof value.message === 'string' ? value.message : 'No se pudo asignar el árbitro.');
      setSnapshot(value as Snapshot); setCedula(''); setNotice('Árbitro asignado por cédula verificada.');
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'No se pudo asignar el árbitro.');
    } finally { sending.current = false; setBusy(false); }
  };

  const removeUmpire = async (umpireId: string) => {
    if (!canAssign || !actorRole || sending.current) return;
    sending.current = true; setBusy(true); setError(''); setNotice('');
    try {
      const response = await fetch(`${base}/games/${encodeURIComponent(gameId)}/umpires`, {
        method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tournamentId, actorRole, umpires: (snapshot?.umpires ?? []).filter(umpire => umpire.umpireId !== umpireId)
          .map(umpire => ({ identificationNumber: umpire.identificationNumber, position: umpire.position })) })
      });
      const value: unknown = await response.json();
      if (!response.ok) throw new Error(value && typeof value === 'object' && 'message' in value && typeof value.message === 'string' ? value.message : 'No se pudo retirar el árbitro.');
      setSnapshot(value as Snapshot); setNotice('Árbitro retirado de la asignación.');
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'No se pudo retirar el árbitro.');
    } finally { sending.current = false; setBusy(false); }
  };

  const rate = async (umpireId: string, score: number) => {
    if (!final || !account?.identity?.identification || sending.current) return;
    sending.current = true; setBusy(true); setError(''); setNotice('');
    try {
      const response = await fetch(`${base}/games/${encodeURIComponent(gameId)}/umpires/${encodeURIComponent(umpireId)}/rating`, {
        method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tournamentId, score })
      });
      const value: unknown = await response.json();
      if (!response.ok) throw new Error(value && typeof value === 'object' && 'message' in value && typeof value.message === 'string' ? value.message : 'No se pudo guardar la calificación.');
      await load(); setNotice('Calificación registrada. Solo puedes votar una vez por árbitro.');
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'No se pudo guardar la calificación.');
    } finally { sending.current = false; setBusy(false); }
  };

  return <section className="managerCard umpirePanel" aria-label="Árbitros del partido">
    <h2>Árbitros</h2>
    {loading ? <p role="status">Consultando árbitros…</p> : null}
    {error ? <p className="managerWarning" role="alert">{error}</p> : null}
    {notice ? <p className="managerStatus success" role="status">{notice}</p> : null}
    {snapshot?.umpires.length ? <div className="umpireList">{snapshot.umpires.map(umpire => <article className="umpireRow" key={umpire.umpireId}>
      <div><strong>{umpire.displayName}</strong><p>{umpire.position === 'plate' ? 'Árbitro principal' : 'Árbitro de base'} · {umpire.identificationNumber}</p>
        <p>Promedio: {umpire.average === null ? 'Sin calificaciones' : `${umpire.average.toFixed(1)} / 5`} · {umpire.count} calificación{umpire.count === 1 ? '' : 'es'}</p></div>
      {canAssign ? <button type="button" className="managerButtonOutline" disabled={busy} onClick={() => void removeUmpire(umpire.umpireId)}>Retirar</button> : null}
      {final && account?.identity?.identification ? <div className="umpireRating" aria-label={`Calificar a ${umpire.displayName}`}>
        {[1,2,3,4,5].map(score => <button type="button" key={score} className="managerButtonOutline" disabled={busy} onClick={() => void rate(umpire.umpireId, score)}>{score}</button>)}
      </div> : null}
    </article>)}</div> : !loading ? <p>Este partido todavía no tiene árbitros asignados.</p> : null}
    {canAssign ? <form className="umpireAdd" onSubmit={addUmpire}>
      <label className="managerField"><span>Cédula del árbitro verificado</span><input value={cedula} onChange={event => setCedula(event.target.value)} required maxLength={120} autoComplete="off" /></label>
      <label className="managerField"><span>Posición</span><select value={position} onChange={event => setPosition(event.target.value === 'base' ? 'base' : 'plate')}>
        <option value="plate">Árbitro principal</option><option value="base">Árbitro de base</option>
      </select></label>
      <button className="managerButtonSolid" type="submit" disabled={busy}>Asignar por cédula</button>
    </form> : null}
  </section>;
}
