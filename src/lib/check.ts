import { z } from "zod";
import type { Field, Order, Size, When } from "./types.ts";

/**
 * Step 2 of the pipeline: our own code checks what the model returned. No AI here.
 * A value is trusted only if the words it came from are really in the transcript.
 */

const text = z.string().nullish().transform((s) => s?.trim() || null);
const base = { quote: text, clear: z.boolean().nullish().transform((c) => c !== false) };
const num = z.number().finite().nullish().transform((n) => n ?? null);

export const rawSchema = z.object({
  is_job: z.boolean(),
  second_job: z.boolean().nullish().transform(Boolean),
  trade: z.enum(["marble", "carpentry", "electric", "other"]).catch("other"),
  transcript: z.string().nullish().transform((s) => s?.trim() ?? ""),
  customer: z.object({ value: text, ...base }),
  phone: z.object({ value: text, ...base }),
  place: z.object({ value: text, ...base }),
  type: z.object({ value: z.enum(["measure", "make", "install", "repair"]).nullish().catch(null).transform((v) => v ?? null), ...base }),
  task: z.object({ value: text, ...base }),
  sizes: z.object({
    value: z
      .array(
        z.object({
          item: text,
          symbol: z.enum(["light", "socket", "other"]).catch("other"),
          length_cm: num,
          width_cm: num,
          count: num,
          stands: z.boolean().nullish().transform(Boolean),
        }),
      )
      .nullish()
      .transform((v) => (v?.length ? v : null)),
    ...base,
  }),
  material: z.object({ value: text, ...base }),
  when: z.object({ date: text, time: text, ...base }),
  price: z.object({ value: num, ...base }),
});
export type Raw = z.infer<typeof rawSchema>;

/** Same words, different spelling marks: "أبو خالد،" and "ابو خالد" must match. */
export function normalize(s: string): string {
  return s
    .normalize("NFKD")
    .replace(/[\u0300-\u036f\u0591-\u05c7\u0640\u064b-\u065f\u0670]/g, "")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

export const wasSaid = (quote: string | null, transcript: string): boolean => {
  const q = quote ? normalize(quote) : "";
  return q.length > 0 && normalize(transcript).includes(q);
};

const DAYS: string[][] = [
  ["الاحد", "יום ראשון", "ביום ראשון", "sunday"],
  ["الاثنين", "الاتنين", "יום שני", "monday"],
  ["الثلاثاء", "الثلاثا", "التلاتا", "יום שלישי", "tuesday"],
  ["الاربعاء", "الاربعا", "יום רביעי", "wednesday"],
  ["الخميس", "יום חמישי", "thursday"],
  ["الجمعه", "יום שישי", "friday"],
  ["السبت", "יום שבת", "saturday"],
];
const TODAY = ["اليوم", "היום", "today"];
const TOMORROW = ["بكرا", "بكره", "غدا", "מחר", "tomorrow"];
const AFTER_TOMORROW = ["بعد بكرا", "بعد بكره", "بعد غد", "מחרתיים", "day after tomorrow"];

const dayMs = 86_400_000;
const parse = (iso: string): number | null => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const t = Date.parse(`${iso}T00:00:00Z`);
  return Number.isNaN(t) || new Date(t).toISOString().slice(0, 10) !== iso ? null : t;
};

/** The date must be real, must not be in the past, and must fit the day that was said. */
export function dateFits(iso: string, quote: string, today: string): boolean {
  const d = parse(iso);
  const now = parse(today);
  if (d === null || now === null) return false;
  const ahead = Math.round((d - now) / dayMs);
  if (ahead < 0 || ahead > 550) return false;
  const q = ` ${normalize(quote)} `;
  const has = (words: string[]) => words.some((w) => q.includes(` ${normalize(w)} `) || q.includes(`ב${normalize(w)} `));
  if (has(AFTER_TOMORROW)) return ahead === 2;
  if (has(TOMORROW)) return ahead === 1;
  if (has(TODAY)) return ahead === 0;
  const day = DAYS.findIndex(has);
  return day === -1 || new Date(d).getUTCDay() === day;
}

export function cleanPhone(value: string): string {
  const digits = value.replace(/\D/g, "");
  return digits.startsWith("972") ? `0${digits.slice(3)}` : digits;
}
export const phoneFits = (digits: string) => /^0(5\d{8}|7\d{8}|[2-489]\d{7})$/.test(digits);

const sizeFits = (s: Size) => {
  const ok = (n: number | null, max: number) => n === null || (n > 0 && n <= max);
  const something = s.length_cm !== null || s.width_cm !== null || s.count !== null;
  return something && ok(s.length_cm, 10_000) && ok(s.width_cm, 10_000) && ok(s.count, 1_000) && Number.isInteger(s.count ?? 1);
};

export function buildOrder(raw: Raw, today: string): Order {
  const field = <T>(value: T | null, meta: { quote: string | null; clear: boolean }, fits: (v: T) => boolean = () => true): Field<T> => {
    if (value === null) return { value: null, quote: null, status: "missing" };
    const said = wasSaid(meta.quote, raw.transcript);
    return { value, quote: said ? meta.quote : null, status: said && meta.clear && fits(value) ? "said" : "unclear" };
  };
  const phone = raw.phone.value ? cleanPhone(raw.phone.value) : null;
  const time = raw.when.time && /^([01]\d|2[0-3]):[0-5]\d$/.test(raw.when.time) ? raw.when.time : null;
  const date = raw.when.date && parse(raw.when.date) !== null ? raw.when.date : null;
  const when: When | null = date || time ? { date, time } : null;

  return {
    trade: raw.trade,
    transcript: raw.transcript,
    secondJob: raw.second_job,
    fields: {
      customer: field(raw.customer.value, raw.customer),
      phone: field(phone || null, raw.phone, phoneFits),
      place: field(raw.place.value, raw.place),
      type: field(raw.type.value, raw.type),
      task: field(raw.task.value, raw.task),
      sizes: field(raw.sizes.value, raw.sizes, (v) => v.every(sizeFits)),
      material: field(raw.material.value, raw.material),
      when: field(when, raw.when, (w) => !w.date || dateFits(w.date, raw.when.quote ?? "", today)),
      price: field(raw.price.value === null ? null : Math.round(raw.price.value), raw.price, (p) => p > 0 && p < 10_000_000),
    },
  };
}
