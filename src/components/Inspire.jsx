import { useState } from 'react';
import { inspire, toCards } from '../lib/inspire';

const IDEAS = ['Big dumb dragons', 'Sneaky blue control', 'Go-wide tokens', 'Graveyard shenanigans', 'Lands matter', 'Pure chaos'];

/** "Give me ___" → AI commander ideas with real cards, one click to add to the wishlist. */
export default function Inspire({ onAdd, taken = [], full = false, autoFocus = false }) {
  const [prompt, setPrompt] = useState('');
  const [results, setResults] = useState([]);
  const [queue, setQueue] = useState([]); // AI picks not shown yet
  const [shown, setShown] = useState([]); // names already shown for this prompt
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Show the next 3 real commanders from the queue, fetching a new batch from the AI only when it runs dry.
  const run = async (text, fresh = true) => {
    const q = (text ?? prompt).trim();
    if (!q) return;
    setPrompt(q); setBusy(true); setError('');
    const seen = new Set(fresh ? [] : shown);
    let pending = fresh ? [] : [...queue];
    const next = [];
    try {
      for (let fetches = 0; next.length < 3 && fetches < 2;) {
        if (!pending.length) { pending = await inspire(q); fetches++; }
        const batch = pending.filter((p) => !seen.has(p.name)).slice(0, 3 - next.length);
        if (!batch.length) { pending = []; continue; }
        pending = pending.filter((p) => !batch.includes(p));
        for (const card of await toCards(batch)) {
          if (next.length < 3 && !seen.has(card.name)) { next.push(card); seen.add(card.name); }
        }
        if (!pending.length && fetches >= 2) break;
      }
      if (!next.length) {
        setError(fresh ? 'No real commanders came back for that. Try describing it differently.' : 'That’s all the ideas for this one. Try a new description.');
        return;
      }
      setResults(next);
      setShown([...seen]);
      setQueue(pending);
    } catch (e) {
      console.error(e);
      setError(e.message === 'timeout' ? 'That took too long. Try again.' : 'Ideas aren’t available right now. Try again in a minute.');
    } finally { setBusy(false); }
  };

  return (
    <div className="inspire">
      <form className="inspire-bar" onSubmit={(e) => { e.preventDefault(); run(); }}>
        <input value={prompt} onChange={(e) => setPrompt(e.target.value)} autoFocus={autoFocus}
          placeholder="Give me something like… a sneaky blue deck that steals stuff" maxLength={200} />
        <button type="submit" className="btn-secondary" disabled={busy || !prompt.trim()}>
          {busy ? 'Thinking…' : 'Get ideas'}
        </button>
      </form>
      {!results.length && !busy && (
        <div className="idea-chips">
          {IDEAS.map((i) => <button key={i} type="button" className="chip" onClick={() => run(i)}>{i}</button>)}
        </div>
      )}
      {error && <p className="hint">{error}</p>}
      {results.length > 0 && (
        <>
        <ul className={`ideas${busy ? ' loading' : ''}`}>
          {results.map((c) => {
            const added = taken.includes(c.name);
            return (
              <li key={c.name}>
                <a href={c.uri} target="_blank" rel="noreferrer"><img src={c.url} alt={c.name} loading="lazy" /></a>
                <p className="idea-name">{c.name}</p>
                <p className="idea-reason">{c.reason}</p>
                {onAdd ? (
                  <button type="button" className="btn-logout" disabled={added || full} onClick={() => onAdd(c.name)}>
                    {added ? 'Added' : full ? 'Wishlist full' : 'Add to wishlist'}
                  </button>
                ) : (
                  <a className="btn-logout as-link" href={c.uri} target="_blank" rel="noreferrer">View on Scryfall</a>
                )}
              </li>
            );
          })}
        </ul>
        <button type="button" className="btn-secondary more-like" disabled={busy} onClick={() => run(prompt, false)}>
          {busy ? 'Thinking…' : 'More like this!'}
        </button>
        </>
      )}
    </div>
  );
}
