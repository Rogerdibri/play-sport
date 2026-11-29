'use client';

import Link from 'next/link';
import { useState } from 'react';
import { notifyAccountChange } from './account-events';
import { usePlatformSession } from './platform-session';
import { platformRoles } from '@playsport/shared';

export default function PlatformMenu() {
  const { account, session, clear } = usePlatformSession();
  const [open, setOpen] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState('');

  const logout = async () => {
    if (busy) return;
    setBusy(true); setError('');
    try {
      const response = await fetch('/api/accounts/logout', { method: 'POST', cache: 'no-store' });
      if (!response.ok) throw new Error('No se pudo cerrar la sesión. Vuelve a intentarlo.');
      notifyAccountChange(); setOpen(false);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'No se pudo cerrar la sesión.');
    } finally { setBusy(false); }
  };

  return <details className="platformMenu" open={open} onToggle={event => setOpen(event.currentTarget.open)}>
    <summary aria-label="Abrir menú de PlaySport"><span aria-hidden="true" /><span aria-hidden="true" /><span aria-hidden="true" /></summary>
    <nav className="platformMenuPanel" aria-label="Menú de PlaySport">
      {account ? <p className="platformMenuIdentity"><span>Cuenta activa</span><strong>{account.displayName}</strong></p> :
        <p className="platformMenuIdentity"><span>Cuenta activa</span><strong>Sin iniciar sesión</strong></p>}
      {session ? <p className="platformMenuIdentity"><span>Rol activo</span><strong>{platformRoles.find(role => role.id === session.role)?.label ?? 'Sin rol'}</strong></p> : null}
      {error ? <p className="managerWarning" role="alert">{error}</p> : null}
      {session ? <button type="button" className="platformMenuAction" onClick={() => { setOpen(false); clear(); }}>Cambiar rol</button> :
        <Link className="platformMenuAction" href="/" onClick={() => setOpen(false)}>Cambiar rol</Link>}
      {account ? <Link className="platformMenuAction" href="/account" onClick={() => setOpen(false)}>Mi cuenta</Link> :
        <Link className="platformMenuAction" href="/account" onClick={() => setOpen(false)}>Iniciar sesión</Link>}
      <Link className="platformMenuAction" href="/demo/events-map" onClick={() => setOpen(false)}>Cartelera</Link>
      {account ? <Link className="platformMenuAction" href="/favorites" onClick={() => setOpen(false)}>Mis favoritos</Link> : null}
      {account ? <button type="button" className="platformMenuAction" disabled={busy} onClick={() => void logout()}>
        {busy ? 'Cerrando sesión…' : 'Cerrar sesión'}
      </button> : null}
    </nav>
  </details>;
}
