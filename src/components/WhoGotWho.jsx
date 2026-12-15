import { useState } from 'react';
import { getAllAssignments } from '../lib/exchanges';
import Avatar from './Avatar';

/** Put the pairs in draw order (follow giver → receiver) so the ring reads as one loop. */
function chainOrder(pairs) {
  const next = new Map(pairs.map((p) => [p.giver.id, p]));
  const seen = new Set();
  const ordered = [];
  for (const start of pairs) {
    let cur = start;
    while (cur && !seen.has(cur.giver.id)) {
      seen.add(cur.giver.id);
      ordered.push(cur);
      cur = next.get(cur.receiver.id);
    }
  }
  return ordered;
}

function Ring({ pairs }) {
  const n = pairs.length;
  const size = 420, c = size / 2, r = n <= 4 ? 120 : 150, av = 44;
  const pos = pairs.map((_, i) => {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2;
    return { x: c + r * Math.cos(a), y: c + r * Math.sin(a) };
  });
  const idx = new Map(pairs.map((p, i) => [p.giver.id, i]));
  return (
    <div className="ring" style={{ width: size, height: size }}>
      <svg width={size} height={size} aria-hidden="true">
        <defs>
          <marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0,0 L10,5 L0,10 z" fill="var(--red)" />
          </marker>
        </defs>
        {pairs.map((p, i) => {
          const j = idx.get(p.receiver.id);
          if (j === undefined) return null;
          const a = pos[i], b = pos[j];
          const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
          const pad = av / 2 + 8;
          const x1 = a.x + (dx / len) * pad, y1 = a.y + (dy / len) * pad;
          const x2 = b.x - (dx / len) * pad, y2 = b.y - (dy / len) * pad;
          // bow each arrow outward a little so the loop reads as a circle
          const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
          const ox = mx - c, oy = my - c, ol = Math.hypot(ox, oy) || 1;
          const cx = mx + (ox / ol) * 26, cy = my + (oy / ol) * 26;
          return <path key={p.giver.id} d={`M${x1},${y1} Q${cx},${cy} ${x2},${y2}`} fill="none" stroke="var(--red)" strokeWidth="1.75" markerEnd="url(#arrow)" />;
        })}
      </svg>
      {pairs.map((p, i) => (
        <div key={p.giver.id} className="ring-node" style={{ left: pos[i].x, top: pos[i].y }}>
          <Avatar name={p.giver.name} src={p.giver.photoURL} size={av} />
          <span>{p.giver.name}</span>
        </div>
      ))}
    </div>
  );
}

export default function WhoGotWho({ exchange, participants }) {
  const [pairs, setPairs] = useState(null);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState('');

  const reveal = async () => {
    setError('');
    try { setPairs(chainOrder(await getAllAssignments(exchange.id, participants))); }
    catch (e) { setError(`Couldn't load the draw: ${e.message}`); }
  };

  if (pairs) {
    return (
      <div className="who-got-who">
        <div className="wgw-head">
          <h3>Who got who</h3>
          <button className="link" onClick={() => { setPairs(null); setConfirm(false); }}>Hide</button>
        </div>
        {pairs.length ? (
          <div className="wgw-body">
            <Ring pairs={pairs} />
            <ol className="wgw-list">
              {pairs.map((p) => (
                <li key={p.giver.id}>
                  <Avatar name={p.giver.name} src={p.giver.photoURL} size={22} />{p.giver.name}
                  <span className="arrow">→</span>
                  <Avatar name={p.receiver.name} src={p.receiver.photoURL} size={22} />{p.receiver.name}
                </li>
              ))}
            </ol>
          </div>
        ) : <p className="hint">No assignments found for this exchange.</p>}
      </div>
    );
  }

  return (
    <div className="who-got-who">
      {!confirm ? (
        <button className="btn-secondary wgw-btn" onClick={() => setConfirm(true)}>Show who got who</button>
      ) : (
        <>
          <p className="warning">This shows every assignment, including who drew you. Show it?</p>
          <div className="button-row">
            <button className="btn-primary" onClick={reveal}>Show who got who</button>
            <button className="btn-secondary" onClick={() => setConfirm(false)}>Cancel</button>
          </div>
        </>
      )}
      {error && <p className="error">{error}</p>}
    </div>
  );
}
