import { useState } from 'react';
import { joinExchange } from '../lib/exchanges';

export default function JoinExchange({ user, go, initialCode = '' }) {
  const [code, setCode] = useState(initialCode.toUpperCase());
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      const id = await joinExchange(user, code, name);
      go(`/x/${id}`);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <div className="container">
      <div className="auth-card">
        <h1>Join an exchange</h1>
        <form onSubmit={submit}>
          <label className="field-label" htmlFor="code">Exchange code</label>
          <input id="code" type="text" placeholder="ABC123" value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            maxLength={6} autoCapitalize="characters" autoComplete="off" required />
          <label className="field-label" htmlFor="dname">Display name (optional)</label>
          <input id="dname" type="text" placeholder={user.displayName || 'Your name'}
            value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
          {error && <p className="error">{error}</p>}
          <button type="submit" className="btn-primary" disabled={busy}>
            {busy ? 'Joining…' : 'Join exchange'}
          </button>
        </form>
        <button onClick={() => go('/')} className="btn-secondary">Back</button>
      </div>
    </div>
  );
}
