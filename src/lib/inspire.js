import { getAI, getGenerativeModel, GoogleAIBackend, Schema } from 'firebase/ai';
import { app } from '../firebase';
import { resolveCommander } from './scryfall';
import { ANGLES, SYSTEM_RULES, buildRequest } from './aiPrompt';

// Tried in order. Flash-Lite first: on the free tier Flash only allows 5 requests/minute
// per project and gets overloaded; Lite is plenty for picking commanders.
const MODELS = ['gemini-3.5-flash-lite', 'gemini-3.8-flash'];

const models = {};
function getModel(name) {
  if (!models[name]) {
    const ai = getAI(app, { backend: new GoogleAIBackend() });
    models[name] = getGenerativeModel(ai, {
      model: name,
      systemInstruction: SYSTEM_RULES,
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
        temperature: 1.2,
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

/** One AI call → a batch of ~9 commander ideas for a playstyle: [{ name, reason }]. */
export async function inspire(prompt) {
  // A random angle per call so the same request doesn't keep landing on the same few cards.
  const angle = ANGLES[Math.floor(Math.random() * ANGLES.length)];
  const result = await generate(buildRequest(prompt.trim(), angle));
  const { picks = [] } = JSON.parse(result.response.text());
  return picks.filter((p) => p?.name);
}

/** Match AI picks to real cards (art + exact name); drops anything that isn't a real commander. */
export async function toCards(picks) {
  const cards = await Promise.all(picks.map(async (p) => {
    const card = await resolveCommander(p.name);
    return card ? { ...card, reason: p.reason } : null;
  }));
  return cards.filter(Boolean);
}
