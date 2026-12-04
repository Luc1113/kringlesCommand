// Scryfall asks for <=10 req/s and a meaningful Accept header.
const API = 'https://api.scryfall.com';
const headers = { Accept: 'application/json' };
const imageCache = new Map();

/** Legendary creatures (and other legal commanders) whose name matches the query. */
export async function searchCommanders(text, signal) {
  if (text.trim().length < 2) return [];
  const q = `is:commander ${text.trim()}`;
  const res = await fetch(
    `${API}/cards/search?order=edhrec&unique=cards&q=${encodeURIComponent(q)}`,
    { headers, signal },
  );
  if (res.status === 404) return []; // Scryfall's "no results"
  if (!res.ok) throw new Error(`Scryfall ${res.status}`);
  const { data = [] } = await res.json();
  return data.slice(0, 8).map((c) => c.name);
}

function imageFor(card) {
  return card.image_uris?.normal ?? card.card_faces?.[0]?.image_uris?.normal ?? null;
}

/** Batch-fetch card images (handles double-faced cards). Returns { name: url }. */
export async function fetchCardImages(names) {
  const wanted = [...new Set(names.filter(Boolean))].filter((n) => !imageCache.has(n));
  for (let i = 0; i < wanted.length; i += 75) {
    const chunk = wanted.slice(i, i + 75);
    try {
      const res = await fetch(`${API}/cards/collection`, {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifiers: chunk.map((name) => ({ name })) }),
      });
      const { data = [] } = await res.json();
      for (const card of data) {
        const url = imageFor(card);
        imageCache.set(card.name, { url, uri: card.scryfall_uri });
        // Map the requested name too, in case Scryfall normalised it (e.g. "A // B").
        const asked = chunk.find((n) => card.name.toLowerCase().startsWith(n.toLowerCase()));
        if (asked) imageCache.set(asked, { url, uri: card.scryfall_uri });
      }
    } catch (err) {
      console.error('Scryfall image fetch failed', err);
    }
  }
  return Object.fromEntries(names.map((n) => [n, imageCache.get(n)]).filter(([, v]) => v));
}

/** A random handful of popular legendary creatures (by EDHREC rank), for decoration. */
export async function randomCommanders(count = 28) {
  const page = 1 + Math.floor(Math.random() * 8); // top ~1,400 commanders
  const q = 'is:commander t:legendary t:creature game:paper';
  const res = await fetch(
    `${API}/cards/search?order=edhrec&unique=cards&page=${page}&q=${encodeURIComponent(q)}`,
    { headers },
  );
  if (!res.ok) return [];
  const { data = [] } = await res.json();
  const cards = data
    .map((c) => ({ name: c.name, url: imageFor(c), uri: c.scryfall_uri }))
    .filter((c) => c.url);
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards.slice(0, count);
}
