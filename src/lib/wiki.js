// Free, keyless background lookup on Wikipedia so the AI knows recent people and things.
// Only capitalized names in the prompt are looked up ("Sabrina Carpenter deck", "MrBeast", "Shrek energy");
// plain prompts like "sneaky blue control" skip the lookup entirely.
const SUMMARY = 'https://en.wikipedia.org/api/rest_v1/page/summary/';
const cache = new Map();

/** Runs of capitalized words, longest first. A lone first word ("Big dumb dragons") is ignored unless it's camel-cased ("MrBeast"). */
function candidates(text) {
  const runs = [];
  let run = [];
  text.split(/\s+/).filter(Boolean).forEach((tok, i) => {
    const w = tok.replace(/[^\p{L}\p{N}'.-]/gu, '');
    const cap = w && (/^\p{Lu}/u.test(w) || /\p{Ll}\p{Lu}/u.test(w));
    if (cap) run.push({ w, i });
    else { if (run.length) runs.push(run); run = []; }
  });
  if (run.length) runs.push(run);
  return runs
    .filter((r) => r.length > 1 || r[0].i > 0 || /\p{Ll}\p{Lu}/u.test(r[0].w))
    .map((r) => r.map((x) => x.w).join(' '))
    .sort((a, b) => b.length - a.length)
    .slice(0, 3);
}

async function summary(title) {
  const res = await Promise.race([
    fetch(`${SUMMARY}${encodeURIComponent(title.replace(/ /g, '_'))}?redirect=true`),
    new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 4000)),
  ]);
  if (!res.ok) return null;
  const page = await res.json();
  if (page.type !== 'standard' || !page.extract) return null; // skip disambiguation pages
  return {
    title: page.title,
    url: page.content_urls?.desktop?.page ?? `https://en.wikipedia.org/wiki/${encodeURIComponent(page.title)}`,
    summary: page.extract.replace(/\s+/g, ' ').slice(0, 600),
  };
}

/** Returns { title, url, summary } for the first name in the prompt that has a Wikipedia page, or null. */
export async function lookup(prompt) {
  const key = prompt.trim();
  if (cache.has(key)) return cache.get(key);
  let out = null;
  for (const name of candidates(key)) {
    try { out = await summary(name); } catch { out = null; }
    if (out) break;
  }
  cache.set(key, out);
  return out;
}
