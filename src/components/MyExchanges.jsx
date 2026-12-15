import { useEffect, useState } from 'react';
import { watchAllExchanges, watchMyExchanges } from '../lib/exchanges';
import { isSiteAdmin } from '../lib/admin';
import { formatDate } from '../lib/format';

export default function MyExchanges({ user, go }) {
  const [list, setList] = useState(null);
  const [error, setError] = useState('');

  const admin = isSiteAdmin(user);
  useEffect(() => (admin
    ? watchAllExchanges(setList, (e) => setError(e.message))
    : watchMyExchanges(user.uid, setList, (e) => setError(e.message))), [user.uid, admin]);

  return (
    <div className="container">
      <div className="auth-card">
        <h1>{admin ? 'All exchanges' : 'My exchanges'}</h1>
        {error && <p className="error">{error}</p>}
        {list === null && !error && <p className="hint">Loading…</p>}
        {list?.length === 0 && <p className="hint">You’re not in any exchanges yet. Start one, or ask your organizer for a code.</p>}
        {list?.length > 0 && (
          <div className="exchanges-list">
            {list.map((ex) => (
              <button key={ex.id} className="exchange-item" onClick={() => go(`/x/${ex.id}`)}>
                <h3>{ex.name}</h3>
                <div className="exchange-details">
                  <span>{formatDate(ex.date)}</span>
                  <span>${ex.budgetMax} max</span>
                  <span>Code {ex.code}</span>
                </div>
                {ex.randomized && <span className="badge">Names drawn</span>}
                {ex.creatorId === user.uid && <span className="badge">Organizer</span>}
                {admin && !ex.memberIds?.includes(user.uid) && <span className="badge muted">Not playing</span>}
                {admin && <span className="badge muted">{ex.memberIds?.length ?? 0} players</span>}
              </button>
            ))}
          </div>
        )}
        <button onClick={() => go('/')} className="btn-secondary">Back</button>
      </div>
    </div>
  );
}
