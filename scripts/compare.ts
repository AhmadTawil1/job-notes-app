/**
 * Sends one recording to two models and prints both work orders side by side.
 *   npm run compare -- path/to/note.wav
 */
import { readFileSync } from "node:fs";
import { buildOrder } from "../src/lib/check.ts";
import { fieldText } from "../src/lib/format.ts";
import { listen } from "../src/lib/gemini.ts";
import { FIELD_KEYS } from "../src/lib/types.ts";

const file = process.argv[2];
const key = process.env.GEMINI_API_KEY;
if (!file || !key) {
  console.error("Use: npm run compare -- note.wav   (and GEMINI_API_KEY in .env.local)");
  process.exit(1);
}
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem" }).format(new Date());
const wavBase64 = readFileSync(file).toString("base64");
for (const model of ["gemini-3.5-flash-lite", "gemini-3.8-flash"]) {
  const began = Date.now();
  try {
    const raw = await listen({ key, model, wavBase64, today });
    const order = buildOrder(raw, today);
    console.log(`\n${model}  ${((Date.now() - began) / 1000).toFixed(1)} s  job: ${raw.is_job}\n${order.transcript}`);
    for (const k of FIELD_KEYS) console.log(`  ${k.padEnd(9)} ${order.fields[k].status.padEnd(8)} ${fieldText(order.fields, k, "ar")}`);
  } catch (error) {
    console.log(`\n${model}  failed: ${(error as Error).message}`);
  }
}
