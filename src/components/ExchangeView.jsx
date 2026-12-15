import { useEffect, useState } from 'react';
import { useExchange } from '../hooks/useExchange';
import { deleteExchange, randomize, removeParticipant, syncPhoto, updateExchange, updateWishlist } from '../lib/exchanges';
import Avatar from './Avatar';
import { joinEntry, resolveEntry } from '../lib/scryfall';
import { formatDate } from '../lib/format';
import CommanderInput from './CommanderInput';
import Inspire from './Inspire';
import WhoGotWho from './WhoGotWho';
import { isSiteAdmin } from '../lib/admin';
import ManaPicker, { ManaRow, colorNames } from './ManaPicker';

const SLOTS = 3;
const listify = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);
const pad = (list = []) => [...list, ...Array(SLOTS).fill('')].slice(0, SLOTS);

export default function ExchangeView({ user, go, exchangeId }) {
  const { exchange, participants, me, recipient, error, loading } = useExchange(exchangeId, user.uid);
  const [draft, setDraft] = useState(pad());
  const [dirty, setDirty] = useState(false);
  const [notes, setNotes] = useState('');
  const [surprise, setSurprise] = useState(false);
  const [colors, setColors] = useState([]);
  const [mine, setMine] = useState({}); // typed entry -> resolved cards, for my own previews
  const [status, setStatus] = useState('');
  const [images, setImages] = useState({});
  const [confirmDraw, setConfirmDraw] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(null); // { name, date, budgetMax } while the form is open

  // Sync wishlist draft from Firestore unless the user is mid-edit.
  // Keyed on the saved values (not the object) so live updates sync without render loops.
  const savedKey = me ? JSON.stringify([me.commanders, me.notes, me.surprise, me.surpriseColors]) : '';
  useEffect(() => {
    if (!me || dirty) return;
    setDraft(pad(me.commanders)); setNotes(me.notes || ''); setSurprise(!!me.surprise); setColors(me.surpriseColors || []);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedKey, dirty]);

  // Fill in / refresh my Google photo on my player record.
  useEffect(() => {
    if (me && user.photoURL && me.photoURL !== user.photoURL) {
      syncPhoto(exchangeId, me.id, user.photoURL).catch(() => {});
    }
  }, [me?.id, me?.photoURL, user.photoURL, exchangeId]);

  // Previews for my own slots: resolve what's typed (debounced; resolutions are cached).
  const draftKey = draft.join('\u0000');
  useEffect(() => {
    const entries = draft.map((d) => d.trim()).filter(Boolean);
    let alive = true;
    const t = setTimeout(() => {
      Promise.all(entries.map(resolveEntry)).then((res) => {
        if (alive) setMine(Object.fromEntries(entries.map((e, i) => [e, res[i].cards.filter(Boolean)])));
      });
    }, 450);
    return () => { alive = false; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftKey]);

  // Resolve the giftee's entries (typos, partner pairs) to real cards for display.
  useEffect(() => {
    const list = recipient?.commanders ?? [];
    let alive = true;
    Promise.all(list.map(resolveEntry)).then((entries) => {
      if (alive) setImages(Object.fromEntries(list.map((t, i) => [t, entries[i]])));
    });
    return () => { alive = false; };
  }, [recipient?.commanders]);

  if (deleting) return <div className="loading">Deleting…</div>;
  if (error) {
    return (
      <div className="container"><div className="auth-card">
        <h1>Can’t open this exchange</h1>
        <p className="hint">Either you haven’t joined it yet, or it was deleted. Ask the organizer for the code.</p>
        <button onClick={() => go('/')} className="btn-secondary">Home</button>
      </div></div>
    );
  }
  if (loading) return <div className="loading">Loading exchange…</div>;

  const isOrganizer = exchange.creatorId === user.uid;
  const siteAdmin = isSiteAdmin(user);
  const organizer = participants.find((p) => p.userId === exchange.creatorId);
  const inviteLink = `${window.location.origin}/join?code=${exchange.code}`;

  const flash = (msg) => { setStatus(msg); setTimeout(() => setStatus(''), 2500); };

  const saveWishlist = async () => {
    setSaving(true);
    try {
      const fixed = [];
      const changes = [];
      for (const typed of surprise ? [] : draft) {
        if (!typed.trim()) { fixed.push(''); continue; }
        const { parts, cards } = await resolveEntry(typed);
        const missing = parts.find((_, i) => !cards[i]);
        if (missing) { changes.push(`No commander matches “${missing}”`); fixed.push(typed); continue; }
        const name = joinEntry(cards.map((c) => c.name));
        if (name !== typed.trim()) changes.push(`${typed.trim()} → ${name}`);
        fixed.push(name);
      }
      if (!surprise) setDraft(pad(fixed));
      if (changes.some((n) => n.startsWith('No commander'))) {
        flash(changes.find((n) => n.startsWith('No commander')));
        return; // keep editing; nothing saved
      }
      await updateWishlist(exchange.id, me.id, { commanders: fixed, notes, surprise, surpriseColors: colors });
      setDirty(false);
      flash(changes.length ? `Saved (${changes.join(', ')})` : 'Wishlist saved');
    } catch (e) { flash(`Couldn't save: ${e.message}`); }
    finally { setSaving(false); }
  };

  const addPick = (name) => {
    const i = draft.findIndex((d) => !d.trim());
    if (i === -1) return;
    const next = [...draft]; next[i] = name; setDraft(next); setDirty(true);
  };

  const copyInvite = async () => {
    if (navigator.share) {
      try { await navigator.share({ title: exchange.name, text: `Join “${exchange.name}” on Kringle’s Command. Code ${exchange.code}.`, url: inviteLink }); return; }
      catch { /* fall through to clipboard */ }
    }
    await navigator.clipboard.writeText(inviteLink);
    flash('Invite link copied');
  };

  const saveDetails = async (e) => {
    e.preventDefault();
    try {
      await updateExchange(exchange.id, editing);
      setEditing(null);
      flash('Details saved');
    } catch (err) { flash(`Couldn't save: ${err.message}`); }
  };

  const remove = async () => {
    setDeleting(true);
    try {
      await deleteExchange(exchange, participants);
      go('/mine');
    } catch (e) { setDeleting(false); flash(`Couldn't delete: ${e.message}`); }
  };

  const draw = async () => {
    try {
      await randomize(exchange.id, participants);
      setConfirmDraw(false);
      flash('Names drawn');
    } catch (e) { flash(e.message); }
  };

  return (
    <div className="container">
      <div className="main-card">
        <div className="header">
          <div>
            <h1>{exchange.name}</h1>
            <p className="exchange-code">Code: <strong>{exchange.code}</strong></p>
          </div>
          <div className="user-info">
            <span className="me"><Avatar name={me?.name || user.displayName} src={me?.photoURL || user.photoURL} size={26} />{me?.name || `${user.displayName} (admin)`}</span>
            <button onClick={() => go('/mine')} className="btn-logout">My exchanges</button>
          </div>
        </div>

        {status && <div className="toast" role="status">{status}</div>}

        <div className="exchange-info">
          <div className="info-item"><span className="label">Organizer</span><span className="value with-avatar"><Avatar name={organizer?.name} src={organizer?.photoURL} size={20} />{organizer?.name ?? '—'}</span></div>
          <div className="info-item"><span className="label">Exchange day</span><span className="value">{formatDate(exchange.date)}</span></div>
          <div className="info-item"><span className="label">Budget</span><span className="value">Up to ${exchange.budgetMax}</span></div>
          <div className="info-item"><span className="label">Players</span><span className="value">{participants.length}</span></div>
          <div className="info-item"><span className="label">Status</span><span className={`value ${exchange.randomized ? 'ok' : ''}`}>{exchange.randomized ? 'Names drawn' : 'Open'}</span></div>
        </div>

        {!exchange.randomized && (
          <div className="invite-section">
            <h3>Invite</h3>
            <div className="invite-code-box">
              <code>{inviteLink}</code>
              <button onClick={copyInvite} className="btn-copy">Share invite</button>
            </div>
          </div>
        )}

        {recipient && (
          <div className="section assignment">
            <h2 className="drew"><Avatar name={recipient.name} src={recipient.photoURL} size={44} />You drew {recipient.name}</h2>
            <p className="assignment-brief">
              Up to ${exchange.budgetMax}, by {formatDate(exchange.date)}
            </p>
            <div className="wishes">
              {recipient.surprise ? (
                <div className="surprise-card">
                  <p className="surprise-title">Surprise me!</p>
                  {recipient.surpriseColors?.length ? (
                    <>
                      <ManaRow colors={recipient.surpriseColors} size={28} />
                      <p className="hint">{recipient.name} wants you to pick a commander in {listify(colorNames(recipient.surpriseColors))}, up to ${exchange.budgetMax}.</p>
                    </>
                  ) : (
                    <p className="hint">{recipient.name} wants you to pick. Any commander up to ${exchange.budgetMax}.</p>
                  )}
                </div>
              ) : recipient.commanders?.length > 0 ? (
                <div className="commanders-grid">
                  {recipient.commanders.map((cmd) => {
                    const cards = (images[cmd]?.cards ?? []).filter(Boolean);
                    return (
                      <a key={cmd} className={`commander-card${cards.length > 1 ? ' pair' : ''}`}
                        href={cards[0]?.uri} target="_blank" rel="noreferrer" title={cards.map((c) => c.name).join(' + ') || cmd}>
                        {cards.length
                          ? cards.map((c) => <img key={c.name} src={c.url} alt={c.name} loading="lazy" />)
                          : <strong>{cmd}</strong>}
                      </a>
                    );
                  })}
                </div>
              ) : (
                <p className="hint">{recipient.name} hasn’t picked any commanders yet. Their picks will show up here as soon as they add them.</p>
              )}
              {recipient.notes && (
                <blockquote className="their-notes"><span>Notes from {recipient.name}</span>{recipient.notes}</blockquote>
              )}
            </div>
          </div>
        )}
        {me && exchange.randomized && !recipient && (
          <div className="section"><p className="hint">Names have been drawn, but no assignment was found for you.</p></div>
        )}

        {me && (
        <div className="section">
          <div className="wishlist-head">
            <h2>Your wishlist</h2>
            <label className="switch">
              <input type="checkbox" checked={surprise} onChange={(e) => { setSurprise(e.target.checked); setDirty(true); }} />
              <span className="track" aria-hidden="true" />
              Surprise me!
            </label>
          </div>
          {surprise ? (
            <div className="surprise-hint">
              <p className="hint">Pick the colors you’d like, or leave them all off for anything.</p>
              <ManaPicker value={colors} onChange={(c) => { setColors(c); setDirty(true); }} />
            </div>
          ) : (
            <>
              <div className="commanders-input">
                {draft.map((cmd, i) => {
                  const cards = mine[cmd.trim()] ?? [];
                  return (
                    <div key={i} className="slot">
                      <CommanderInput value={cmd} placeholder={`Commander ${i + 1}`}
                        onChange={(v) => { const next = [...draft]; next[i] = v; setDraft(next); setDirty(true); }} />
                      <div className={`slot-preview${cards.length > 1 ? ' pair' : ''}${cmd.trim() ? '' : ' empty'}`}>
                        {cards.length
                          ? cards.map((c) => (
                              <a key={c.name} href={c.uri} target="_blank" rel="noreferrer" title={c.name}>
                                <img src={c.url} alt={c.name} loading="lazy" />
                              </a>
                            ))
                          : cmd.trim() ? <span>No match yet</span> : <span>Empty slot</span>}
                      </div>
                    </div>
                  );
                })}
              </div>
              <Inspire onAdd={addPick} taken={draft} full={draft.every((d) => d.trim())} />
            </>
          )}
          <label className="field-label notes-label" htmlFor="notes">Notes for your Secret Santa</label>
          <textarea id="notes" className="notes" rows={3} maxLength={500} value={notes}
            placeholder="Foils please, already own Atraxa, no white…"
            onChange={(e) => { setNotes(e.target.value); setDirty(true); }} />
          <button onClick={saveWishlist} className="btn-primary save-wishlist" disabled={!dirty || saving}>
            {saving ? 'Checking names…' : dirty ? 'Save wishlist' : 'Wishlist saved'}
          </button>
        </div>
        )}

        <div className="section">
          <h2>At the table</h2>
          <ul className="participants-list">
            {participants.map((p) => (
              <li key={p.id}>
                <span className="who"><Avatar name={p.name} src={p.photoURL} size={28} />{p.name}{p.userId === exchange.creatorId && <span className="host-tag">organizer</span>}
                  <span className={`meta ${p.surprise || p.commanders?.length ? 'ready' : ''}`}>{p.surprise ? <>Surprise me <ManaRow colors={p.surpriseColors} size={14} /></> : p.commanders?.length ? `${p.commanders.length} of 3 picked` : 'No picks yet'}</span>
                </span>
                {isOrganizer && !exchange.randomized && p.userId !== user.uid && (
                  <button className="btn-remove" onClick={() => removeParticipant(exchange.id, p)}>Remove</button>
                )}
              </li>
            ))}
          </ul>
        </div>

        {siteAdmin && !isOrganizer && (
          <div className="section admin-section">
            <h2>Site admin</h2>
            {exchange.randomized
              ? <WhoGotWho exchange={exchange} participants={participants} />
              : <p className="hint">Names haven’t been drawn yet.</p>}
          </div>
        )}

        {isOrganizer && (
          <div className="section admin-section">
            <h2>Organizer</h2>
            {editing ? (
              <form className="edit-details" onSubmit={saveDetails}>
                <label className="field-label" htmlFor="ed-name">Exchange name</label>
                <input id="ed-name" value={editing.name} maxLength={80} required
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
                <div className="edit-row">
                  <div>
                    <label className="field-label" htmlFor="ed-date">Exchange day</label>
                    <input id="ed-date" type="date" value={editing.date} required
                      onChange={(e) => setEditing({ ...editing, date: e.target.value })} />
                  </div>
                  <div>
                    <label className="field-label" htmlFor="ed-budget">Budget ($)</label>
                    <input id="ed-budget" type="number" min="1" value={editing.budgetMax} required
                      onChange={(e) => setEditing({ ...editing, budgetMax: e.target.value })} />
                  </div>
                </div>
                <div className="button-row">
                  <button type="submit" className="btn-primary">Save details</button>
                  <button type="button" className="btn-secondary" onClick={() => setEditing(null)}>Cancel</button>
                </div>
              </form>
            ) : (
              <button className="btn-secondary edit-btn"
                onClick={() => setEditing({ name: exchange.name, date: exchange.date || '', budgetMax: exchange.budgetMax ?? '' })}>
                Edit details
              </button>
            )}
            {!exchange.randomized && (
              !confirmDraw ? (
                <button onClick={() => setConfirmDraw(true)} className="btn-primary draw-btn" disabled={participants.length < 2}>
                  Draw names
                </button>
              ) : (
                <>
                  <p className="warning">Drawing locks the exchange, so nobody else can join. Draw names for these {participants.length} players?</p>
                  <div className="button-row">
                    <button onClick={draw} className="btn-primary">Draw names</button>
                    <button onClick={() => setConfirmDraw(false)} className="btn-secondary">Cancel</button>
                  </div>
                </>
              )
            )}
            {exchange.randomized && <WhoGotWho exchange={exchange} participants={participants} />}
            <div className="danger-zone">
              {!confirmDelete ? (
                <button className="link danger" onClick={() => setConfirmDelete(true)}>Delete exchange</button>
              ) : (
                <>
                  <p className="warning">Delete “{exchange.name}” for all {participants.length} players? Wishlists and assignments are removed and this can’t be undone.</p>
                  <div className="button-row">
                    <button onClick={remove} className="btn-danger">Delete exchange</button>
                    <button onClick={() => setConfirmDelete(false)} className="btn-secondary">Cancel</button>
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
