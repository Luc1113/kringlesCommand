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
        <h1>Can’t open this exchange</h1>
        <p className="hint">Either you haven’t joined it yet, or it was deleted. Ask the organizer for the code.</p>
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
      flash('Wishlist saved');
    } catch (e) { flash(`Couldn't save: ${e.message}`); }
  };

  const copyInvite = async () => {
    if (navigator.share) {
      try { await navigator.share({ title: exchange.name, text: `Join our MTG Secret Santa! Code ${exchange.code}`, url: inviteLink }); return; }
      catch { /* fall through to clipboard */ }
    }
    await navigator.clipboard.writeText(inviteLink);
    flash('Invite link copied');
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
            <span>{me?.name}{isOrganizer && ' (organizer)'}</span>
            <button onClick={() => go('/mine')} className="btn-logout">My exchanges</button>
          </div>
        </div>

        {status && <div className="toast" role="status">{status}</div>}

        <div className="exchange-info">
          <div className="info-item"><span className="label">Exchange day</span><span className="value">{formatDate(exchange.date)}</span></div>
          <div className="info-item"><span className="label">Budget</span><span className="value">Up to ${exchange.budgetMax}</span></div>
          <div className="info-item"><span className="label">Players</span><span className="value">{participants.length}</span></div>
          <div className="info-item"><span className="label">Status</span><span className="value">{exchange.randomized ? 'Names drawn' : 'Open'}</span></div>
        </div>

        {!exchange.randomized && (
          <div className="invite-section">
            <h3>Invite your pod</h3>
            <div className="invite-code-box">
              <code>{inviteLink}</code>
              <button onClick={copyInvite} className="btn-copy">Share invite</button>
            </div>
            <p className="hint">Anyone with this link or code <strong>{exchange.code}</strong> can join until names are drawn.</p>
          </div>
        )}

        {recipient && (
          <div className="section assignment">
            <h2>You drew {recipient.name}</h2>
            <div className="gift-card">
              <div className="bar"><span>{recipient.name}</span><span className="pip">${exchange.budgetMax}</span></div>
              <div className="art">
                {images[recipient.commanders?.[0]]?.url
                  ? <img src={images[recipient.commanders[0]].url.replace('/normal/', '/art_crop/')} alt="" />
                  : <span>{recipient.name.slice(0, 1)}</span>}
              </div>
              <div className="bar typeline"><span>Gift — Secret Santa</span></div>
              <div className="textbox">
                Buy one of their commanders, up to ${exchange.budgetMax}, by {formatDate(exchange.date)}.
                <em>Don’t tell them you’re the one.</em>
              </div>
            </div>
            <div className="wishes">
              {recipient.commanders?.length > 0 ? (
                <>
                  <h3>Their wishlist</h3>
                  <div className="commanders-grid">
                    {recipient.commanders.map((cmd) => (
                      <a key={cmd} className="commander-card" href={images[cmd]?.uri} target="_blank" rel="noreferrer">
                        {images[cmd]?.url ? <img src={images[cmd].url} alt={cmd} loading="lazy" /> : <strong>{cmd}</strong>}
                      </a>
                    ))}
                  </div>
                </>
              ) : (
                <p className="hint">{recipient.name} hasn’t picked any commanders yet. Their picks will show up here as soon as they add them.</p>
              )}
            </div>
          </div>
        )}
        {exchange.randomized && !recipient && (
          <div className="section"><p className="hint">Names have been drawn, but no assignment was found for you.</p></div>
        )}

        <div className="section">
          <h2>Your wishlist</h2>
          <p className="hint">Pick up to three commanders you’d like to receive.</p>
          <div className="commanders-input">
            {draft.map((cmd, i) => (
              <CommanderInput key={i} value={cmd} placeholder={`Commander ${i + 1}`}
                onChange={(v) => { const next = [...draft]; next[i] = v; setDraft(next); setDirty(true); }} />
            ))}
            <button onClick={saveWishlist} className="btn-primary" disabled={!dirty}>
              {dirty ? 'Save wishlist' : 'Wishlist saved'}
            </button>
          </div>
        </div>

        <div className="section">
          <h2>At the table</h2>
          <ul className="participants-list">
            {participants.map((p) => (
              <li key={p.id}>
                <span className="who">{p.name}{p.isCreator && ' (organizer)'}
                  <span className={`meta ${p.commanders?.length ? 'ready' : ''}`}>{p.commanders?.length ? `${p.commanders.length} of 3 picked` : 'No picks yet'}</span>
                </span>
                {isOrganizer && !exchange.randomized && p.userId !== user.uid && (
                  <button className="btn-remove" onClick={() => removeParticipant(exchange.id, p)}>Remove</button>
                )}
              </li>
            ))}
          </ul>
        </div>

        {isOrganizer && (
          <div className="section admin-section">
            <h2>Draw names</h2>
            {exchange.randomized ? (
              <p className="hint">Names are drawn. Each player sees only their own giftee, including you.</p>
            ) : !confirmDraw ? (
              <button onClick={() => setConfirmDraw(true)} className="btn-danger" disabled={participants.length < 2}>
                Draw names
              </button>
            ) : (
              <>
                <p className="warning">Drawing locks the exchange, so nobody else can join. Draw names for these {participants.length} players?</p>
                <div className="button-row">
                  <button onClick={draw} className="btn-danger">Draw names</button>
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
