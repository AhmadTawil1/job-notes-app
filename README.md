# Job Notes

A Proofline concept project. A worker sends a voice note in Arabic, Hebrew or English, and Job Notes turns it into a work order with nine fields. If something was not said, it writes "not mentioned". It never guesses.

## Run it

Needs Node 22 or newer.

1. Copy `.env.example` to `.env.local` and add `GEMINI_API_KEY` (from a project on the paid Gemini plan).
2. `npm install`
3. `npm run dev`, then open http://localhost:3000

`npm run check` runs the type check and the tests. `npm run compare -- note.wav` sends one recording to two models and prints both work orders.

## How it works

1. **Listen** (`src/lib/gemini.ts`): the browser turns the recording into a small WAV, and Gemini returns the transcript and nine fields, each with the exact words it came from.
2. **Check** (`src/lib/check.ts`): our own code, no AI. The quoted words must really be in the transcript, the phone number must be valid, and the date must fit the day that was said.
3. **Show** (`src/components/order-view.tsx`): fields that fail a check turn yellow, and the worker can correct them. Sizes are drawn to scale (`src/lib/scene.ts`).

The model is set in `src/lib/gemini.ts`. The texts in all three languages are in `src/lib/i18n.ts`.

## Privacy and limits

The recording is sent to Google Gemini and is not saved by this app. Notes are limited to two minutes. Visitor limits (`src/lib/limits.ts`) are counted in memory per server, so also set a spending limit on the Gemini key and a rate limit rule in the Vercel firewall.

## Status

The accuracy test on 60 notes is not finished. No accuracy numbers are claimed yet.
