import { getAI, getGenerativeModel, GoogleAIBackend, Schema } from 'firebase/ai';
import { app } from '../firebase';
import { resolveCard, resolveCommander } from './scryfall';
import { colorNames } from '../components/ManaPicker';
import { ANGLES, CARD_ANGLES, CARD_RULES, SYSTEM_RULES, buildCardRequest, buildRequest } from './aiPrompt';

// Tried in order. Flash-Lite first: on the free tier Flash only allows 5 requests/minute
// per project and gets overloaded; Lite is plenty for picking commanders.
const MODELS = ['gemini-3.5-flash-lite', 'gemini-3.8-flash'];

// Append the color filter to what the person typed, in words the model follows.
function withColors(text, colors, mode) {
  if (!colors.length) return text;
  const names = colorNames(colors).filter((n) => n !== 'Colorless');
  if (!names.length) return `${text} (colorless only)`;
  const list = names.join(', ');
  return mode === 'exact'
    ? `${text} (color identity must be exactly ${list})`
    : `${text} (only cards whose color identity fits within ${list}; colorless is fine)`;
}

// Background from Wikipedia, so recent people/memes in the prompt make sense to the model.
function withContext(request, context) {
  if (!context) return request;
  return `${request}\n\nBackground from Wikipedia (use it only if the request is about this): `
    + `${context.title}: ${context.summary} `
    + 'If it is about them, pick cards whose flavor, personality, story or vibe match what they are known for.';
}

const models = {};
function getModel(name, rules = SYSTEM_RULES) {
  const key = `${name}|${rules === SYSTEM_RULES ? 'c' : 'k'}`;
  if (!models[key]) {
    const ai = getAI(app, { backend: new GoogleAIBackend() });
    models[key] = getGenerativeModel(ai, {
      model: name,
      systemInstruction: rules,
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
  return models[key];
}

const withTimeout = (p, ms) => Promise.race([p, new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms))]);

async function generate(prompt, rules = SYSTEM_RULES) {
  let lastError;
  for (const name of MODELS) {
    try {
      return await withTimeout(getModel(name, rules).generateContent(prompt), 45000);
    } catch (e) {
      lastError = e;
      console.warn(`Commander ideas: ${name} failed, trying next`, e);
    }
  }
  throw lastError;
}

/** One AI call → a batch of ~9 commander ideas for a playstyle: [{ name, reason }]. */
export async function inspire(prompt, colors = [], context = null) {
  // A random angle per call so the same request doesn't keep landing on the same few cards.
  const angle = ANGLES[Math.floor(Math.random() * ANGLES.length)];
  const result = await generate(withContext(buildRequest(withColors(prompt.trim(), colors, 'exact'), angle), context));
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

/** "Find cards": one AI call → ~30 card ideas [{ name, reason }]. */
export async function inspireCards(prompt, colors = [], context = null) {
  const angle = CARD_ANGLES[Math.floor(Math.random() * CARD_ANGLES.length)];
  const result = await generate(withContext(buildCardRequest(withColors(prompt.trim(), colors, 'fits'), angle), context), CARD_RULES);
  const { picks = [] } = JSON.parse(result.response.text());
  return picks.filter((p) => p?.name);
}

export async function toAnyCards(picks) {
  const cards = await Promise.all(picks.map(async (p) => {
    const card = await resolveCard(p.name);
    return card ? { ...card, reason: p.reason } : null;
  }));
  return cards.filter(Boolean);
}
