import { useEffect, useMemo, useState } from 'react';
import { watchAllExchanges, watchParticipants } from '../lib/exchanges';
import { isSiteAdmin } from '../lib/admin';
import { formatDate } from '../lib/format';
import Avatar from './Avatar';
import WhoGotWho from './WhoGotWho';
import { ManaRow } from './ManaPicker';

const SORTS = {
  created: { label: 'Newest', fn: (a, b) => (b.createdAt || '').localeCompare(a.createdAt || '') },
  date: { label: 'Exchange day', fn: (a, b) => (b.date || '').localeCompare(a.date || '') },
  name: { label: 'Name', fn: (a, b) => (a.name || '').localeCompare(b.name || '') },
  players: { label: 'Players', fn: (a, b) => (b.memberIds?.length ?? 0) - (a.memberIds?.length ?? 0) },
};

function Details({ exchange }) {
  const [players, setPlayers] = useState(null);
  useEffect(() => watchParticipants(exchange.id, setPlayers, () => setPlayers([])), [exchange.id]);

  if (!players) return <p className="hint">Loading players…</p>;
  return (
    <div className="admin-details">
      <ul className="admin-players">
        {players.map((p) => (
          <li key={p.id}>
            <Avatar name={p.name} src={p.photoURL} size={28} />
            <div>
              <span className="who">{p.name}{p.userId === exchange.creatorId && <span className="host-tag">organizer</span>}</span>
              <span className="picks">
                {p.surprise
                  ? <>Surprise me <ManaRow colors={p.surpriseColors} size={13} /></>
                  : p.commanders?.length ? p.commanders.join(' · ') : 'No picks yet'}
              </span>
              {p.notes && <span className="picks notes-line">“{p.notes}”</span>}
            </div>
          </li>
        ))}
      </ul>
      {exchange.randomized
        ? <WhoGotWho exchange={exchange} participants={players} />
        : <p className="hint">Names haven’t been drawn yet.</p>}
    </div>
  );
}

export default function AdminExchanges({ user, go }) {
  const [list, setList] = useState(null);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('all');
  const [sort, setSort] = useState('created');
  const [open, setOpen] = useState(null);

  const allowed = isSiteAdmin(user);
  useEffect(() => (allowed ? watchAllExchanges(setList, (e) => setError(e.message)) : undefined), [allowed]);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (list ?? [])
      .filter((ex) => status === 'all' || (status === 'drawn' ? ex.randomized : !ex.randomized))
      .filter((ex) => !needle || [ex.name, ex.code].some((v) => (v || '').toLowerCase().includes(needle)))
      .sort(SORTS[sort].fn);
  }, [list, q, status, sort]);

  if (!allowed) {
    return (
      <div className="container"><div className="auth-card">
        <h1>Admins only</h1>
        <p className="hint">This page is only for site admins.</p>
        <button className="btn-secondary" onClick={() => go('/')}>Home</button>
      </div></div>
    );
  }

  const total = list?.length ?? 0;
  const drawn = list?.filter((e) => e.randomized).length ?? 0;
  const players = list?.reduce((n, e) => n + (e.memberIds?.length ?? 0), 0) ?? 0;

  return (
    <div className="container wide admin-page">
      <button className="link back" onClick={() => go('/')}>Back</button>
      <h1>Admin</h1>
      <p className="subtitle">{total} exchanges, {drawn} drawn, {players} player spots</p>

      <div className="admin-controls">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name or code" />
        <div className="seg" role="group" aria-label="Status">
          {['all', 'open', 'drawn'].map((s) => (
            <button key={s} className={status === s ? 'on' : ''} onClick={() => setStatus(s)}>{s[0].toUpperCase() + s.slice(1)}</button>
          ))}
        </div>
        <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort">
          {Object.entries(SORTS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </select>
      </div>

      {error && <p className="error">{error}</p>}
      {list === null && !error && <p className="hint">Loading…</p>}
      {list && !shown.length && <p className="hint">No exchanges match.</p>}

      <ul className="admin-list">
        {shown.map((ex) => (
          <li key={ex.id} className={open === ex.id ? 'open' : ''}>
            <button className="admin-row" onClick={() => setOpen(open === ex.id ? null : ex.id)} aria-expanded={open === ex.id}>
              <span className="name">{ex.name || 'Untitled'}</span>
              <span className="code">{ex.code}</span>
              <span>{formatDate(ex.date)}</span>
              <span>${ex.budgetMax}</span>
              <span>{ex.memberIds?.length ?? 0} players</span>
              <span className={ex.randomized ? 'ok' : ''}>{ex.randomized ? 'Drawn' : 'Open'}</span>
              <span className="faint">{ex.createdAt ? formatDate(ex.createdAt.slice(0, 10)) : '—'}</span>
            </button>
            {open === ex.id && (
              <div className="admin-expand">
                <div className="admin-links">
                  <button className="link" onClick={() => go(`/x/${ex.id}`)}>Open exchange page</button>
                </div>
                <Details exchange={ex} />
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
