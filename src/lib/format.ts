import { DICT } from "./i18n.ts";
import type { FieldKey, Fields, Lang, Order, Size, When } from "./types.ts";
import { FIELD_KEYS } from "./types.ts";

export function sizeText(sizes: Size[], lang: Lang): string {
  const t = DICT[lang];
  return sizes
    .map((s) => {
      const dims = [s.length_cm, s.width_cm].filter((n) => n !== null);
      if (!dims.length) {
        const name = s.symbol === "light" ? t.lights : s.symbol === "socket" ? t.sockets : (s.item ?? "");
        return `${s.count ?? ""} ${name}`.trim();
      }
      const size = `${dims.join(" × ")} ${t.cm}`;
      return s.count && s.count > 1 ? `${size} (×${s.count})` : size;
    })
    .join(`${t.comma} `);
}

export function whenText(when: When, lang: Lang): string {
  const t = DICT[lang];
  const parts: string[] = [];
  if (when.date) {
    const d = new Date(`${when.date}T00:00:00Z`);
    const day = d.toLocaleDateString(lang === "ar" ? "ar-u-nu-latn" : lang, { weekday: "long", timeZone: "UTC" });
    parts.push(`${day} ${d.getUTCDate()}.${d.getUTCMonth() + 1}`);
  }
  if (when.time) parts.push(`${t.at} ${when.time}`);
  return parts.join(`${t.comma} `);
}

export function fieldText(fields: Fields, key: FieldKey, lang: Lang): string {
  const v = fields[key].value;
  if (v === null) return "";
  if (key === "type") return DICT[lang].types[fields.type.value!];
  if (key === "sizes") return sizeText(fields.sizes.value!, lang);
  if (key === "when") return whenText(fields.when.value!, lang);
  if (key === "price") return `${fields.price.value!.toLocaleString("en-US")} ₪`;
  return String(v);
}

/** The order as plain text, for WhatsApp. `edits` are the worker's own corrections. */
export function orderText(order: Order, edits: Partial<Record<FieldKey, string>>, lang: Lang): string {
  const t = DICT[lang];
  const lines = FIELD_KEYS.map((key) => {
    const edited = edits[key];
    const value = edited ?? fieldText(order.fields, key, lang);
    const note = !edited && order.fields[key].status === "unclear" ? ` (${t.unclear})` : "";
    return `${t.fields[key]}: ${value || t.missing}${note}`;
  });
  return [t.sheet, ...lines].join("\n");
}
