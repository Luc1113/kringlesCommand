import { useEffect, useState } from 'react';
import { useExchange } from '../hooks/useExchange';
import { randomize, removeParticipant, updateWishlist } from '../lib/exchanges';
import { fetchCardImages } from '../lib/scryfall';
import { formatDate } from '../lib/format';
import CommanderInput from './CommanderInput';

const SLOTS = 3;
const pad = (list = []) => [...list, ...Array(SLOTS).fill('')].slice(0, SLOTS);

export default function ExchangeView({ user, go, exchangeId }) {
  const { exchange, participants, me, recipient, error, loading } = useExchange(exchangeId, user.uid);
  const [draft, setDraft] = useState(pad());
  const [dirty, setDirty] = useState(false);
  const [status, setStatus] = useState('');
  const [images, setImages] = useState({});
  const [confirmDraw, setConfirmDraw] = useState(false);

  // Sync wishlist draft from Firestore unless the user is mid-edit.
  useEffect(() => { if (me && !dirty) setDraft(pad(me.commanders)); }, [me, dirty]);

  useEffect(() => {
    if (recipient?.commanders?.length) fetchCardImages(recipient.commanders).then(setImages);
  }, [recipient?.commanders]);

  if (error) {
    return (
      <div className="container"><div className="auth-card">
        <h1>😕 Can't open exchange</h1>
        <p className="hint">You may not be a member of this exchange, or it no longer exists.</p>
        <button onClick={() => go('/')} className="btn-secondary">Home</button>
      </div></div>
    );
  }
  if (loading) return <div className="loading">Loading exchange…</div>;

  const isOrganizer = exchange.creatorId === user.uid;
  const inviteLink = `${window.location.origin}/join?code=${exchange.code}`;

  const flash = (msg) => { setStatus(msg); setTimeout(() => setStatus(''), 2500); };

  const saveWishlist = async () => {
    try {
      await updateWishlist(exchange.id, me.id, draft);
      setDirty(false);
      flash('Wishlist saved ✓');
    } catch (e) { flash(`Couldn't save: ${e.message}`); }
  };

  const copyInvite = async () => {
    if (navigator.share) {
      try { await navigator.share({ title: exchange.name, text: `Join our MTG Secret Santa! Code ${exchange.code}`, url: inviteLink }); return; }
      catch { /* fall through to clipboard */ }
    }
    await navigator.clipboard.writeText(inviteLink);
    flash('Invite link copied ✓');
  };

  const draw = async () => {
    try {
      await randomize(exchange.id, participants);
      setConfirmDraw(false);
      flash('Names drawn! 🎉');
    } catch (e) { flash(e.message); }
  };

  return (
    <div className="container">
      <div className="main-card">
        <div className="header">
          <div>
            <h1>🎄 {exchange.name}</h1>
            <p className="exchange-code">Code: <strong>{exchange.code}</strong></p>
          </div>
          <div className="user-info">
            <span>👤 {me?.name}{isOrganizer && ' 👑'}</span>
            <button onClick={() => go('/mine')} className="btn-logout">My Exchanges</button>
          </div>
        </div>

        {status && <div className="toast" role="status">{status}</div>}

        <div className="exchange-info">
          <div className="info-item"><span className="label">Exchange Date</span><span className="value">{formatDate(exchange.date)}</span></div>
          <div className="info-item"><span className="label">Budget Max</span><span className="value">${exchange.budgetMax}</span></div>
          <div className="info-item"><span className="label">Players</span><span className="value">{participants.length}</span></div>
          <div className="info-item"><span className="label">Status</span><span className="value">{exchange.randomized ? 'Names drawn' : 'Open to join'}</span></div>
        </div>

        {!exchange.randomized && (
          <div className="invite-section">
            <h3>Invite Friends</h3>
            <div className="invite-code-box">
              <code>{inviteLink}</code>
              <button onClick={copyInvite} className="btn-copy">Share link</button>
            </div>
            <p className="hint">Anyone with this link or code <strong>{exchange.code}</strong> can join until names are drawn.</p>
          </div>
        )}

        {recipient && (
          <div className="section assignment">
            <h2>🎁 Your Secret Santa Assignment</h2>
            <div className="assignment-card">
              <h3>You're buying for: {recipient.name}</h3>
              <p className="budget-reminder">Budget: ${exchange.budgetMax}</p>
              {recipient.commanders?.length > 0 ? (
                <>
                  <h4>Their Commander Wishlist:</h4>
                  <div className="commanders-grid">
                    {recipient.commanders.map((cmd) => (
                      <a key={cmd} className="commander-card" href={images[cmd]?.uri} target="_blank" rel="noreferrer">
                        <strong>{cmd}</strong>
                        {images[cmd]?.url && <img src={images[cmd].url} alt={cmd} loading="lazy" />}
                      </a>
                    ))}
                  </div>
                </>
              ) : (
                <p className="hint">They haven't added any commanders yet — check back soon (this updates live).</p>
              )}
            </div>
          </div>
        )}
        {exchange.randomized && !recipient && (
          <div className="section"><p className="hint">Names have been drawn, but no assignment was found for you.</p></div>
        )}

        <div className="section">
          <h2>Your Commander Wishlist</h2>
          <div className="commanders-input">
            {draft.map((cmd, i) => (
              <CommanderInput key={i} value={cmd} placeholder={`Commander ${i + 1}`}
                onChange={(v) => { const next = [...draft]; next[i] = v; setDraft(next); setDirty(true); }} />
            ))}
            <button onClick={saveWishlist} className="btn-primary" disabled={!dirty}>
              {dirty ? 'Save Wishlist' : 'Wishlist saved'}
            </button>
          </div>
        </div>

        <div className="section">
          <h2>Players ({participants.length})</h2>
          <ul className="participants-list">
            {participants.map((p) => (
              <li key={p.id}>
                <span>{p.name}{p.isCreator && ' 👑'} {p.commanders?.length ? `· ${p.commanders.length} wish${p.commanders.length > 1 ? 'es' : ''}` : '· no wishlist yet'}</span>
                {isOrganizer && !exchange.randomized && p.userId !== user.uid && (
                  <button className="btn-remove" onClick={() => removeParticipant(exchange.id, p)}>Remove</button>
                )}
              </li>
            ))}
          </ul>
        </div>

        {isOrganizer && (
          <div className="section admin-section">
            <h2>👑 Organizer Controls</h2>
            {exchange.randomized ? (
              <p className="hint">Names have been drawn. Each player can only see their own assignment — including you.</p>
            ) : !confirmDraw ? (
              <button onClick={() => setConfirmDraw(true)} className="btn-danger" disabled={participants.length < 2}>
                Draw Names
              </button>
            ) : (
              <>
                <p className="warning">⚠️ This locks the exchange (no more joins) and assigns everyone a giftee. Draw with {participants.length} players?</p>
                <div className="button-row">
                  <button onClick={draw} className="btn-danger">Yes, draw names</button>
                  <button onClick={() => setConfirmDraw(false)} className="btn-secondary">Cancel</button>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
