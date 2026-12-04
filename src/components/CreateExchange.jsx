import { useState } from 'react';
import { createExchange } from '../lib/exchanges';

export default function CreateExchange({ user, go }) {
  const [form, setForm] = useState({ name: '', date: '', budgetMax: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      const id = await createExchange(user, form);
      go(`/x/${id}`);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <div className="container">
      <div className="auth-card">
        <h1>🎄 Create Exchange</h1>
        <form onSubmit={submit}>
          <label className="field-label" htmlFor="ex-name">Exchange name</label>
          <input id="ex-name" type="text" placeholder={`e.g. Family Christmas ${new Date().getFullYear()}`}
            value={form.name} onChange={set('name')} maxLength={80} required />
          <label className="field-label" htmlFor="ex-date">Exchange date</label>
          <input id="ex-date" type="date" value={form.date} onChange={set('date')} required />
          <label className="field-label" htmlFor="ex-budget">Budget max ($)</label>
          <input id="ex-budget" type="number" min="1" placeholder="50"
            value={form.budgetMax} onChange={set('budgetMax')} required />
          <p className="hint">You'll be the organizer — only your account can draw names. No admin password needed.</p>
          {error && <p className="error">{error}</p>}
          <button type="submit" className="btn-primary" disabled={busy}>
            {busy ? 'Creating…' : 'Create Exchange'}
          </button>
        </form>
        <button onClick={() => go('/')} className="btn-secondary">Back</button>
      </div>
    </div>
  );
}
