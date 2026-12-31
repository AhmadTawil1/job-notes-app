import assert from "node:assert/strict";
import { test } from "node:test";
import { buildOrder, cleanPhone, dateFits, phoneFits, rawSchema, wasSaid } from "../src/lib/check.ts";
import { orderText, sizeText, whenText } from "../src/lib/format.ts";
import { buildPrompt, parseAnswer } from "../src/lib/gemini.ts";
import { buildScene, specOf } from "../src/lib/scene.ts";
import { SAMPLES } from "../src/lib/samples.ts";
import { encodeWav, wavSeconds } from "../src/lib/wav.ts";
import { allow } from "../src/lib/limits.ts";

const today = "2026-12-31"; // a Thursday
const transcript = "سجّل عندك: أبو خالد من سخنين، بدّه شايش للمطبخ، ثلاث متر وعشرين بستين سانتي، كوارتز أبيض. القياس يوم الأحد الساعة أربعة العصر، واتفقنا على ست آلاف شيكل.";
const none = { value: null, quote: null, clear: true };
const answer = {
  transcript, is_job: true, second_job: false, trade: "marble",
  customer: { value: "أبو خالد", quote: "ابو خالد", clear: true },
  phone: { value: "0541234567", quote: "صفر خمسة أربعة", clear: true },
  place: { value: "سخنين", quote: "سخنين", clear: true },
  type: { value: "measure", quote: "القياس", clear: true },
  task: { value: "شايش للمطبخ", quote: "شايش للمطبخ", clear: true },
  sizes: { value: [{ item: null, symbol: "other", length_cm: 320, width_cm: 60, count: null, stands: false }], quote: "ثلاث متر وعشرين بستين سانتي", clear: true },
  material: { value: "كوارتز أبيض", quote: "كوارتز أبيض", clear: false },
  when: { date: "2027-01-03", time: "16:00", quote: "يوم الأحد الساعة أربعة العصر", clear: true },
  price: { value: 6000, quote: "ست آلاف شيكل", clear: true },
};

test("words match without marks, and an invented quote does not", () => {
  assert.ok(wasSaid("ابو خالد", transcript));
  assert.ok(!wasSaid("أبو سامر", transcript));
  assert.ok(!wasSaid("", transcript));
});

test("a value nobody said turns unclear, a missing one stays missing", () => {
  const f = buildOrder(rawSchema.parse(answer), today).fields;
  assert.equal(f.customer.status, "said");
  assert.equal(f.phone.status, "unclear");
  assert.equal(f.phone.quote, null);
  assert.equal(f.material.status, "unclear");
  assert.equal(f.when.status, "said");
  assert.equal(f.sizes.status, "said");
  assert.equal(buildOrder(rawSchema.parse({ ...answer, phone: none }), today).fields.phone.status, "missing");
});

test("the date must fit the day that was said", () => {
  assert.ok(dateFits("2027-01-03", "يوم الأحد الساعة أربعة", today));
  assert.ok(!dateFits("2027-01-04", "يوم الأحد الساعة أربعة", today));
  assert.ok(dateFits("2027-01-01", "بكرا الصبح", today));
  assert.ok(dateFits("2027-01-01", "מחר בתשע", today));
  assert.ok(!dateFits("2027-01-02", "tomorrow at noon", today));
  assert.ok(dateFits("2026-12-31", "اليوم الساعة ستة", today));
  assert.ok(dateFits("2027-01-05", "ביום שלישי בעשר", today));
  assert.ok(!dateFits("2027-01-06", "ביום שלישי בעשר", today));
  assert.ok(!dateFits("2026-12-30", "Wednesday", today));
  assert.ok(!dateFits("2027-02-30", "", today));
  assert.ok(dateFits("2027-01-25", "בעשרים וחמישה בינואר", today));
});

test("phone numbers", () => {
  assert.equal(cleanPhone("+972 54-000-5678"), "0540005678");
  assert.ok(phoneFits("0540005678"));
  assert.ok(phoneFits("049881234"));
  assert.ok(!phoneFits("05400056"));
});

test("broken and unusual answers", () => {
  assert.throws(() => parseAnswer("sorry"));
  assert.throws(() => parseAnswer('{"is_job": true}'));
  const raw = parseAnswer("```json\n" + JSON.stringify({ ...answer, sizes: { value: [], quote: null, clear: true } }) + "\n```");
  assert.equal(buildOrder(raw, today).fields.sizes.status, "missing");
  const bad = rawSchema.parse({ ...answer, sizes: { ...answer.sizes, value: [{ ...answer.sizes.value[0], length_cm: -5 }] } });
  assert.equal(buildOrder(bad, today).fields.sizes.status, "unclear");
});

test("text in three languages", () => {
  const f = SAMPLES[0].fields;
  assert.equal(whenText(f.when.value!, "ar"), "الأحد 3.1، الساعة 16:00");
  assert.equal(whenText(f.when.value!, "en"), "Sunday 3.1, at 16:00");
  assert.match(sizeText(f.sizes.value!, "he"), /320 × 60/);
  const copy = orderText({ trade: "marble", transcript, secondJob: false, fields: f }, { phone: "0540005678" }, "ar");
  assert.match(copy, /التلفون: 0540005678/);
  assert.equal(copy.split("\n").length, 10);
  assert.match(buildPrompt(today), /Today is Thursday, 2026-12-31/);
});

test("drawings have no broken numbers", () => {
  const words = { cm: "cm", lights: "l", sockets: "s", depth: "d" };
  const flat = (l: number, w: number, stands = false) => ({ ...SAMPLES[0].fields, sizes: { value: [{ item: null, symbol: "other" as const, length_cm: l, width_cm: w, count: 14, stands }], quote: null, status: "said" as const } });
  const specs = [...SAMPLES.map((s) => specOf(s.fields, s.trade)), specOf(flat(110, 33), "marble"), specOf(flat(80, 210, true), "carpentry"), specOf(flat(1200, 900), "marble")];
  for (const spec of specs) for (const q of [0, 0.3, 1]) for (const yaw of [-48, 0, 48]) {
    assert.ok(spec);
    assert.doesNotMatch(JSON.stringify(buildScene(spec, yaw, { first: q, second: q, material: q }, words)), /NaN|Infinity|null,"y"/);
  }
  assert.equal(specOf({ ...SAMPLES[0].fields, sizes: { value: null, quote: null, status: "missing" } }, "marble"), null);
});

test("wav length and limits", () => {
  assert.equal(wavSeconds(encodeWav(new Float32Array(32_000), 16_000)), 2);
  assert.equal(wavSeconds(new Uint8Array(100)), null);
  const now = Date.parse("2026-12-31T10:00:00Z");
  for (let i = 0; i < 12; i++) assert.ok(allow("1.1.1.1", now));
  assert.ok(!allow("1.1.1.1", now));
  assert.ok(allow("2.2.2.2", now));
  assert.ok(allow("1.1.1.1", now + 3_700_000));
});
