import { useEffect, useState } from 'react';
import { randomCommanders } from '../lib/scryfall';

function Row({ cards, reverse }) {
  if (!cards.length) return <div className="marquee-row" />;
  // Rendered twice so the loop is seamless at -50%.
  const loop = [...cards, ...cards];
  return (
    <div className={`marquee-row${reverse ? ' reverse' : ''}`}>
      <ul className="marquee-track">
        {loop.map((c, i) => (
          <li key={`${c.name}-${i}`} aria-hidden={i >= cards.length}>
            <img src={c.url} alt={i < cards.length ? c.name : ''} loading="lazy" draggable="false" />
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function CommanderMarquee() {
  const [cards, setCards] = useState([]);
  useEffect(() => { randomCommanders(28).then(setCards).catch(() => {}); }, []);
  const half = Math.ceil(cards.length / 2);
  return (
    <div className="marquee" aria-label="Random commanders">
      <Row cards={cards.slice(0, half)} />
      <Row cards={cards.slice(half)} reverse />
    </div>
  );
}
