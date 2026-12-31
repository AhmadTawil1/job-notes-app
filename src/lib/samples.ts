import type { FieldKey, Fields, Lang, Trade } from "./types.ts";

/** Three notes from the test set, played on the home page. All names and numbers are invented. */

type Segment = [text: string, field?: FieldKey];
type Word = { text: string; start: number; field?: FieldKey };
type Moment = { field: FieldKey; start: number; end: number; text: string };
export type Sample = { trade: Trade; lang: Lang; dir: "rtl" | "ltr"; fields: Fields; words: Word[]; moments: Moment[]; total: number; bars: number[] };

const said = <T>(value: T) => ({ value, quote: null, status: "said" as const });
const none = { value: null, quote: null, status: "missing" as const };

function time(segments: Segment[]) {
  const words: Word[] = [];
  const moments: Moment[] = [];
  const spoken: [number, number][] = [];
  let t = 0.5;
  for (const [text, field] of segments) {
    const start = t;
    const parts = text.split(" ");
    parts.forEach((w, i) => {
      const length = 0.17 + w.length * 0.05;
      words.push({ text: i < parts.length - 1 ? `${w} ` : w, start: t, field });
      spoken.push([t, t + length]);
      t += length + 0.05;
    });
    words.push({ text: " ", start: t });
    if (field) moments.push({ field, start, end: t, text: text.replace(/[،,.]$/, "") });
    if (/[.،,:]$/.test(text)) t += 0.4;
  }
  const total = t + 1.1;
  const bars = Array.from({ length: 150 }, (_, i) => {
    const at = (i / 150) * total;
    return spoken.some(([a, b]) => at >= a && at <= b) ? 8 + 25 * Math.abs(Math.sin(i * 1.7) * Math.cos(i * 0.63)) : 1.5;
  });
  return { words, moments, total, bars };
}

const marble: Sample = {
  trade: "marble",
  lang: "ar",
  dir: "rtl",
  fields: {
    customer: said("أبو خالد"),
    phone: none,
    place: said("سخنين"),
    type: said("measure"),
    task: said("شايش للمطبخ"),
    sizes: said([{ item: null, symbol: "other", length_cm: 320, width_cm: 60, count: null, stands: false }]),
    material: said("كوارتز أبيض"),
    when: said({ date: "2027-01-03", time: "16:00" }),
    price: said(6000),
  },
  ...time([["سجّل عندك:"], ["أبو خالد", "customer"], ["من"], ["سخنين،", "place"], ["بدّه"], ["شايش للمطبخ،", "task"], ["ثلاث متر وعشرين بستين سانتي،", "sizes"], ["كوارتز أبيض.", "material"], ["القياس", "type"], ["يوم الأحد الساعة أربعة العصر،", "when"], ["واتفقنا على"], ["ست آلاف شيكل.", "price"]]),
};

const carpentry: Sample = {
  trade: "carpentry",
  lang: "he",
  dir: "rtl",
  fields: {
    customer: said("משפחת ביטון"),
    phone: none,
    place: said("טבריה"),
    type: said("make"),
    task: said("ארון קיר לחדר שינה"),
    sizes: said([{ item: null, symbol: "other", length_cm: 300, width_cm: 240, count: null, stands: true }]),
    material: said("עץ אלון"),
    when: said({ date: "2027-01-25", time: null }),
    price: said(13000),
  },
  ...time([["לבנות", "type"], ["ארון קיר לחדר שינה", "task"], ["של"], ["משפחת ביטון", "customer"], ["בטבריה.", "place"], ["שלושה מטר רוחב על שני מטר וארבעים גובה,", "sizes"], ["עץ אלון.", "material"], ["צריך להיות מוכן"], ["בעשרים וחמישה בינואר.", "when"], ["שלושה עשר אלף שקל,", "price"], ["שילמו מקדמה של ארבעת אלפים."]]),
};

const timed = time([["New apartment at"], ["nine Herzl Street in Nahariya,", "place"], ["for"], ["Julia.", "customer"], ["Install", "type"], ["twenty spotlights and seven sockets.", "sizes"], ["Thursday at seven in the morning.", "when"], ["Three thousand five hundred.", "price"]]);
const counted = timed.moments.find((m) => m.field === "sizes")!;
const electric: Sample = {
  trade: "electric",
  lang: "en",
  dir: "ltr",
  fields: {
    customer: said("Julia"),
    phone: none,
    place: said("Nahariya, Herzl 9"),
    type: said("install"),
    task: said("Spotlights and sockets"),
    sizes: said([
      { item: null, symbol: "light", length_cm: null, width_cm: null, count: 20, stands: false },
      { item: null, symbol: "socket", length_cm: null, width_cm: null, count: 7, stands: false },
    ]),
    material: none,
    when: said({ date: "2027-01-07", time: "07:00" }),
    price: said(3500),
  },
  ...timed,
  // The same words also say what the job is. No text, so nothing flies twice.
  moments: [...timed.moments, { ...counted, field: "task", text: "" }],
};

export const SAMPLES = [marble, carpentry, electric];

/** The 60 test notes: language, trade, noise (0 quiet, 1 noisy), voice (0 real, 1 computer). */
export const NOTES =
  "0200 0200 0000 0000 0100 0210 0210 0010 0110 0110 0201 0211 0211 0001 0011 0011 0101 0101 0111 0111 1201 1201 1201 1211 1211 1211 1001 1001 1001 1011 1011 1011 1101 1101 1101 1111 1111 1111 1211 1111 2201 2201 2201 2211 2211 2211 2001 2001 2001 2011 2011 2011 2101 2101 2101 2111 2111 2111 2211 2111".split(" ");
