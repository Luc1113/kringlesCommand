import { useState } from 'react';
import { inspire } from '../lib/inspire';

const IDEAS = ['Big dumb dragons', 'Sneaky blue control', 'Go-wide tokens', 'Graveyard shenanigans', 'Chaos for the whole table', 'Lands matter'];

/** "Give me ___" → AI commander ideas with real cards, one click to add to the wishlist. */
export default function Inspire({ onAdd, taken, full }) {
  const [prompt, setPrompt] = useState('');
  const [results, setResults] = useState([]);
  const [shown, setShown] = useState([]); // every name already suggested for this prompt
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // fresh = new prompt (reset what we've shown); otherwise "More like this!" for the same prompt.
  const run = async (text, fresh = true) => {
    const q = (text ?? prompt).trim();
    if (!q) return;
    setPrompt(q); setBusy(true); setError('');
    const exclude = fresh ? [] : shown;
    try {
      const picks = await inspire(q, exclude, 3);
      if (!picks.length) {
        setError(fresh ? 'No real commanders came back for that. Try describing it differently.' : 'That’s all the ideas for this one. Try a new description.');
        return;
      }
      setResults(picks);
      setShown([...exclude, ...picks.map((p) => p.name)]);
    } catch (e) {
      console.error(e);
      setError(e.message === 'timeout' ? 'That took too long. Try again.' : 'Ideas aren’t available right now. Try again in a minute.');
    } finally { setBusy(false); }
  };

  return (
    <div className="inspire">
      <form className="inspire-bar" onSubmit={(e) => { e.preventDefault(); run(); }}>
        <input value={prompt} onChange={(e) => setPrompt(e.target.value)}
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
                <button type="button" className="btn-logout" disabled={added || full} onClick={() => onAdd(c.name)}>
                  {added ? 'Added' : full ? 'Wishlist full' : 'Add to wishlist'}
                </button>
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
