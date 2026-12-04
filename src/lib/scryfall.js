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

function isCommander(card) {
  const type = card.type_line || card.card_faces?.[0]?.type_line || '';
  const text = card.oracle_text || card.card_faces?.map((f) => f.oracle_text).join('\n') || '';
  // Legendary creatures, "can be your commander" cards, and Backgrounds (for pairs).
  return /Legendary/.test(type) && (/Creature|Background/.test(type) || /can be your commander/i.test(text));
}

const resolved = new Map(); // typed text (lowercased) -> card | null

/** Closest real commander for one name. Returns { name, url, uri } or null. */
export async function resolveCommander(input) {
  const text = input.trim();
  if (!text) return null;
  const key = text.toLowerCase();
  if (resolved.has(key)) return resolved.get(key);
  let card = null;
  try {
    const res = await fetch(`${API}/cards/named?fuzzy=${encodeURIComponent(text)}`, { headers });
    if (res.ok) {
      const c = await res.json();
      if (isCommander(c)) card = c;
    }
  } catch { /* fall through */ }
  if (!card) {
    try {
      const words = text.replace(/[^\p{L}\p{N}\s'-]/gu, ' ').trim();
      const res = await fetch(
        `${API}/cards/search?order=edhrec&unique=cards&q=${encodeURIComponent(`(is:commander or t:background) ${words}`)}`,
        { headers },
      );
      if (res.ok) card = (await res.json()).data?.[0] ?? null;
    } catch { /* ignore */ }
  }
  const out = card ? { name: card.name, url: imageFor(card), uri: card.scryfall_uri, identity: card.color_identity || [] } : null;
  resolved.set(key, out);
  return out;
}

/** "A/B", "A + B", "A & B" are partner/background pairs. "A // B" (one double-faced card) is not split. */
export function splitEntry(text) {
  return text
    .split(/\s*(?<!\/)\/(?!\/)\s*|\s+\+\s+|\s*\+\s*|\s+&\s+/)
    .map((t) => t.trim())
    .filter(Boolean);
}

/** Resolve a whole wishlist entry (single commander or pair) to cards. */
export async function resolveEntry(text) {
  const parts = splitEntry(text);
  const cards = await Promise.all(parts.map(resolveCommander));
  return { parts, cards };
}

export const joinEntry = (names) => names.join(' + ');

const resolvedAny = new Map();

/** Closest real Commander-legal card for a name (any type). Returns { name, url, uri } or null. */
export async function resolveCard(input) {
  const text = input.trim();
  if (!text) return null;
  const key = text.toLowerCase();
  if (resolvedAny.has(key)) return resolvedAny.get(key);
  let out = null;
  try {
    const res = await fetch(`${API}/cards/named?fuzzy=${encodeURIComponent(text)}`, { headers });
    if (res.ok) {
      const c = await res.json();
      if (c.legalities?.commander !== 'banned') out = { name: c.name, url: imageFor(c), uri: c.scryfall_uri, identity: c.color_identity || [] };
    }
  } catch { /* ignore */ }
  resolvedAny.set(key, out);
  return out;
}

/**
 * Color filter. `colors` uses W U B R G C; empty = no filter.
 *  exact (commanders): identity must equal the picked colors (C alone = colorless).
 *  fits  (cards):      identity must be inside the picked colors; colorless always fits.
 */
export function matchesColors(identity = [], colors = [], mode = 'fits') {
  const picked = colors.filter((c) => c !== 'C');
  if (!colors.length) return true;
  if (mode === 'exact') {
    if (!picked.length) return identity.length === 0;
    return identity.length === picked.length && picked.every((c) => identity.includes(c));
  }
  if (!picked.length) return identity.length === 0;
  return identity.every((c) => picked.includes(c));
}
