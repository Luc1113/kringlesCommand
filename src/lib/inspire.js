import { getAI, getGenerativeModel, GoogleAIBackend, Schema } from 'firebase/ai';
import { app } from '../firebase';
import { resolveCommander } from './scryfall';

// Tried in order. Flash-Lite first: on the free tier Flash only allows 5 requests/minute
// per project and gets overloaded; Lite is plenty for picking commanders.
const MODELS = ['gemini-3.5-flash-lite', 'gemini-3.8-flash'];

const models = {};
function getModel(name) {
  if (!models[name]) {
    const ai = getAI(app, { backend: new GoogleAIBackend() });
    models[name] = getGenerativeModel(ai, {
      model: name,
      systemInstruction:
        'You are an expert Magic: The Gathering Commander (EDH) player helping someone pick commanders for a gift wishlist. '
        + 'Only suggest real, legal commanders (legendary creatures or cards that say they can be your commander). '
        + 'Use exact printed English card names. Prefer a mix of popular and lesser-known options. '
        + 'Reasons are one short, plain sentence about how the deck plays. No hype.',
      generationConfig: {
        responseMimeType: 'application/json',
        responseSchema: Schema.object({
          properties: {
            picks: Schema.array({
              items: Schema.object({
                properties: { name: Schema.string(), reason: Schema.string() },
              }),
            }),
          },
        }),
        temperature: 0.9,
      },
    });
  }
  return models[name];
}

const withTimeout = (p, ms) => Promise.race([p, new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms))]);

async function generate(prompt) {
  let lastError;
  for (const name of MODELS) {
    try {
      return await withTimeout(getModel(name).generateContent(prompt), 30000);
    } catch (e) {
      lastError = e;
      console.warn(`Commander ideas: ${name} failed, trying next`, e);
    }
  }
  throw lastError;
}

/** Ask for commander ideas matching a playstyle; returns [{ name, reason, url, uri }] with real card art. */
export async function inspire(prompt, exclude = [], count = 3) {
  // Ask for a few extra so we still have `count` after dropping anything that isn't a real commander.
  const ask = `Suggest ${count + 2} commanders for this playstyle: "${prompt.trim()}".`
    + (exclude.length ? ` Don't suggest: ${exclude.join('; ')}.` : '');
  const result = await generate(ask);
  const { picks = [] } = JSON.parse(result.response.text());
  const cards = await Promise.all(picks.map(async (p) => {
    const card = await resolveCommander(p.name);
    return card ? { ...card, reason: p.reason } : null;
  }));
  // Drop anything that didn't match a real commander, and duplicates.
  const seen = new Set(exclude);
  return cards.filter((c) => c && !seen.has(c.name) && seen.add(c.name)).slice(0, count);
}
