import { useState } from 'react';
import { inspire, inspireCards, toAnyCards, toCards } from '../lib/inspire';
import { CARD_CHIPS, IDEA_CHIPS } from '../lib/aiPrompt';
import { matchesColors } from '../lib/scryfall';
import ManaPicker from './ManaPicker';
import { lookup } from '../lib/wiki';

const KINDS = {
  commanders: { colorMode: 'exact', colorHint: 'Exactly these colors', fetch: inspire, resolve: toCards, chips: IDEA_CHIPS, noun: 'commanders', placeholder: 'Give me something like… a sneaky blue deck that steals stuff' },
  cards: { colorMode: 'fits', colorHint: 'Fits a deck in these colors', fetch: inspireCards, resolve: toAnyCards, chips: CARD_CHIPS, noun: 'cards', placeholder: 'Find me… cheap removal for a goblin deck' },
};


/** "Give me ___" → AI commander ideas with real cards, one click to add to the wishlist. */
export default function Inspire({ onAdd, taken = [], full = false, autoFocus = false, kind = 'commanders', pageSize = 3 }) {
  const K = KINDS[kind];
  const IDEAS = K.chips;
  const [prompt, setPrompt] = useState('');
  const [results, setResults] = useState([]);
  const [queue, setQueue] = useState([]); // AI picks not shown yet
  const [shown, setShown] = useState([]); // names already shown for this prompt
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [colors, setColors] = useState([]);
  const [context, setContext] = useState(null); // Wikipedia background for the current prompt

  // Show the next 3 real commanders from the queue, fetching a new batch from the AI only when it runs dry.
  const run = async (text, fresh = true) => {
    const q = (text ?? prompt).trim();
    if (!q) return;
    setPrompt(q); setBusy(true); setError('');
    const seen = new Set(fresh ? [] : shown);
    let pending = fresh ? [] : [...queue];
    const next = [];
    try {
      const ctx = fresh ? await lookup(q) : context;
      if (fresh) setContext(ctx);
      for (let fetches = 0; next.length < pageSize && fetches < 2;) {
        if (!pending.length) { pending = await K.fetch(q, colors, ctx); fetches++; }
        const batch = pending.filter((p) => !seen.has(p.name)).slice(0, pageSize - next.length);
        if (!batch.length) { pending = []; continue; }
        pending = pending.filter((p) => !batch.includes(p));
        for (const card of await K.resolve(batch)) {
          if (next.length < pageSize && !seen.has(card.name) && matchesColors(card.identity, colors, K.colorMode)) { next.push(card); seen.add(card.name); }
        }
        if (!pending.length && fetches >= 2) break;
      }
      if (!next.length) {
        setError(fresh ? `No real ${K.noun} came back for that. Try describing it differently.` : 'That’s all the ideas for this one. Try a new description.');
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
          placeholder={K.placeholder} maxLength={200} />
        <button type="submit" className="btn-secondary" disabled={busy || !prompt.trim()}>
          {busy ? 'Thinking…' : 'Get ideas'}
        </button>
      </form>
      <div className="color-filter">
        <ManaPicker value={colors} onChange={(c) => { setColors(c); setResults([]); setQueue([]); setShown([]); setContext(null); }} small />
        <span className="hint">{colors.length ? K.colorHint : 'Any colors'}</span>
      </div>
      {!results.length && !busy && (
        <div className="idea-chips">
          {IDEAS.map((i) => <button key={i} type="button" className="chip" onClick={() => run(i)}>{i}</button>)}
        </div>
      )}
      {error && <p className="hint">{error}</p>}
      {results.length > 0 && (
        <>
        <ul className={`ideas${busy ? ' loading' : ''}${kind === 'cards' ? ' many' : ''}`}>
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
        {context && (
          <p className="wiki-note">Context from Wikipedia: <a href={context.url} target="_blank" rel="noreferrer">{context.title}</a></p>
        )}
        <button type="button" className="btn-secondary more-like" disabled={busy} onClick={() => run(prompt, false)}>
          {busy ? 'Thinking…' : 'More like this!'}
        </button>
        </>
      )}
    </div>
  );
}
