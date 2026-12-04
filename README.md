# Kringle's Command — MTG Secret Santa

Commander-wishlist Secret Santa: create an exchange, share a code, everyone picks up to 3 commanders
(Scryfall autocomplete), the organizer draws names, and each player privately sees who they're buying for.

Live: https://kringlescommand.web.app · Firebase project: `kringlescommand`

## Setup

```bash
npm install
npm i -g firebase-tools   # or use npx firebase
firebase login
npm run dev               # http://localhost:5173 against the live Firebase project
```

Offline dev against emulators: `npm run emulators` in one terminal, `VITE_USE_EMULATORS=1 npm run dev` in another.

## Deploy

```bash
npm test                  # draw-logic test + security-rules tests (needs Java for the emulator)
npm run deploy            # builds, then deploys hosting + firestore rules/indexes
```

## Upgrading the live data from v1 (do this once, BEFORE deploying the new rules)

The old app stored the admin password in plain text and kept everyone's assignment where any player
could read it. v2 fixes that, so old exchanges need a one-time reshape:

```bash
npx firebase login         # if you aren't already
npm run migrate            # dry run — shows what will change
npm run migrate -- --apply
```

## AI commander ideas (one-time setup)

The "Get ideas" box uses Firebase AI Logic (Gemini, model set in `src/lib/inspire.js`).

1. Firebase console → AI Services → AI Logic → Get started → choose **Gemini Developer API**.
2. The setup turns on App Check. Register the web app with **reCAPTCHA Enterprise** and copy the site key.
3. `cp .env.example .env.local` and paste the key into `VITE_RECAPTCHA_KEY`, then `npm run deploy`.

## Data model

| Path | Contents | Who can read |
| --- | --- | --- |
| `codes/{CODE}` | `{ exchangeId }` | any signed-in user, by exact code only |
| `exchanges/{id}` | name, code, date, budgetMax, creatorId, memberIds[], randomized | members |
| `exchanges/{id}/participants/{uid}` | name, userId, commanders[], isCreator | members |
| `exchanges/{id}/assignments/{uid}` | `{ receiverId }` | **only that giver** |

## Structure

```
src/
  firebase.js            Firebase init (+ emulator switch)
  App.jsx                tiny URL router: /, /create, /join?code=, /mine, /x/:id
  hooks/                 useAuth, useExchange (live onSnapshot listeners)
  lib/exchanges.js       create / join / draw / wishlist writes (atomic batches)
  lib/exchanges-core.js  pure name-draw algorithm (tested)
  lib/scryfall.js        commander search + batched card images
  components/            one file per screen
firestore.rules          security rules (see test/rules.test.mjs)
scripts/migrate-legacy.mjs
legacy-v1/               the source recovered from the deployed build's source maps
```
