// Builds public/og.png (the link-preview image) with real commander art from Scryfall.
//   npm run og
// Run it on a machine that can reach api.scryfall.com, then deploy.
import sharp from 'sharp';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const W = 1200, H = 630;
const CARD_W = 150, CARD_H = 210, GAP = 22, STEP = CARD_W + GAP;

// Slot layout: 3 tilted rows. 'r' / 'g' = red / green outline, 'x' = real card, '.' = plain outline.
const ROWS = [
  { offset: 0,    slots: '.gxxrxx.' },
  { offset: -120, slots: 'x.rxxxgx' },
  { offset: -60,  slots: 'xx.gxrxx' },
];

async function fetchCards(count) {
  if (process.env.OG_MOCK) {
    return Promise.all(Array.from({ length: count }, (_, i) =>
      sharp({ create: { width: 146, height: 204, channels: 3, background: `hsl(${(i * 47) % 360},40%,40%)` } }).png().toBuffer()));
  }
  const q = encodeURIComponent('is:commander t:legendary t:creature game:paper');
  const res = await fetch(`https://api.scryfall.com/cards/search?order=edhrec&unique=cards&q=${q}`, {
    headers: { Accept: 'application/json', 'User-Agent': 'KringlesCommand/1.0' },
  });
  if (!res.ok) throw new Error(`Scryfall search failed: ${res.status}`);
  const cards = (await res.json()).data.filter((c) => c.image_uris?.normal);
  // A spread of popular commanders, not just the top few.
  const picked = Array.from({ length: count }, (_, i) => cards[(i * 7) % cards.length]);
  const out = [];
  for (const c of picked) {
    const img = await fetch(c.image_uris.normal, { headers: { 'User-Agent': 'KringlesCommand/1.0' } });
    out.push(Buffer.from(await img.arrayBuffer()));
    console.log('  +', c.name);
    await new Promise((r) => setTimeout(r, 120)); // be polite to Scryfall
  }
  return out;
}

const realCount = ROWS.reduce((n, r) => n + [...r.slots].filter((s) => s === 'x').length, 0);
console.log(`Fetching ${realCount} commanders…`);
const images = await Promise.all(
  (await fetchCards(realCount)).map(async (buf) =>
    'data:image/png;base64,' + (await sharp(buf).resize(CARD_W * 2, CARD_H * 2, { fit: 'cover' }).png().toBuffer()).toString('base64')),
);

const OUTLINE = {
  '.': { stroke: '#3a3a3f', fill: '#141416', art: '#1b1b1e' },
  r: { stroke: '#d9482e', fill: '#1f1311', art: '#3a1a14' },
  g: { stroke: '#4ade80', fill: '#0f1f15', art: '#16331f' },
};

let k = 0;
const slots = ROWS.flatMap((row, ri) =>
  [...row.slots].map((kind, ci) => {
    const x = row.offset + ci * STEP, y = 40 + ri * (CARD_H + GAP);
    if (kind === 'x') {
      return `<image href="${images[k++]}" clip-path="url(#c${ri}-${ci})" x="${x}" y="${y}" width="${CARD_W}" height="${CARD_H}" preserveAspectRatio="xMidYMid slice" opacity=".88"/>`
        + `<rect x="${x}" y="${y}" width="${CARD_W}" height="${CARD_H}" rx="8" fill="none" stroke="#000" stroke-opacity=".35"/>`;
    }
    const c = OUTLINE[kind];
    return `<g><rect x="${x}" y="${y}" width="${CARD_W}" height="${CARD_H}" rx="10" fill="${c.fill}" stroke="${c.stroke}" stroke-width="1.5"/>
      <rect x="${x + 12}" y="${y + 28}" width="${CARD_W - 24}" height="88" rx="4" fill="${c.art}"/>
      <rect x="${x + 12}" y="${y + 128}" width="${CARD_W - 52}" height="6" rx="3" fill="#27272a"/>
      <rect x="${x + 12}" y="${y + 142}" width="${CARD_W - 52}" height="6" rx="3" fill="#27272a"/>
      <rect x="${x + 12}" y="${y + 156}" width="${CARD_W - 52}" height="6" rx="3" fill="#27272a"/></g>`;
  }),
).join('\n');

// Rounded corners for the real cards: one clipPath per slot.
const clips = ROWS.flatMap((row, ri) =>
  [...row.slots].map((kind, ci) => kind === 'x'
    ? `<clipPath id="c${ri}-${ci}"><rect x="${row.offset + ci * STEP}" y="${40 + ri * (CARD_H + GAP)}" width="${CARD_W}" height="${CARD_H}" rx="8"/></clipPath>` : '')).join('');
const textLayer = 'data:image/png;base64,' + readFileSync(join(here, 'og', 'text-layer.png')).toString('base64');

const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}">
  <defs>
    ${clips}
    <linearGradient id="fadeG" x1="0" x2="1" y1="0" y2="0">
      <stop offset="0" stop-color="#fff" stop-opacity="0"/>
      <stop offset=".45" stop-color="#fff" stop-opacity="1"/>
    </linearGradient>
    <mask id="fade" maskUnits="userSpaceOnUse" x="-400" y="-400" width="2000" height="1400">
      <rect x="0" y="-400" width="${W}" height="1400" fill="url(#fadeG)"/>
    </mask>
  </defs>
  <rect width="${W}" height="${H}" fill="#0c0c0d"/>
  <g transform="translate(600 315) rotate(-8) translate(330 -40) translate(-600 -315)">
    <g mask="url(#fade)">${slots}</g>
  </g>
  <image href="${textLayer}" x="0" y="0" width="${W}" height="${H}"/>
</svg>`;

const out = join(here, '..', 'public', 'og.png');
await sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toFile(out);
console.log(`Wrote ${out}`);
