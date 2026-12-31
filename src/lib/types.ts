export const LANGS = ["ar", "he", "en"] as const;
export type Lang = (typeof LANGS)[number];
export const isLang = (x: string): x is Lang => (LANGS as readonly string[]).includes(x);

export const FIELD_KEYS = ["customer", "phone", "place", "type", "task", "sizes", "material", "when", "price"] as const;
export type FieldKey = (typeof FIELD_KEYS)[number];

export type JobType = "measure" | "make" | "install" | "repair";
export type Trade = "marble" | "carpentry" | "electric" | "other";

export type Size = {
  item: string | null;
  symbol: "light" | "socket" | "other";
  length_cm: number | null;
  width_cm: number | null;
  count: number | null;
  /** Stands against a wall (wardrobe, door, cladding), so it is drawn upright. */
  stands: boolean;
};
export type When = { date: string | null; time: string | null };

/** said: heard and checked. unclear: the worker should look. missing: nobody said it. */
export type Status = "said" | "unclear" | "missing";
export type Field<T> = { value: T | null; quote: string | null; status: Status };

export type Fields = {
  customer: Field<string>;
  phone: Field<string>;
  place: Field<string>;
  type: Field<JobType>;
  task: Field<string>;
  sizes: Field<Size[]>;
  material: Field<string>;
  when: Field<When>;
  price: Field<number>;
};

export type Order = { trade: Trade; transcript: string; secondJob: boolean; fields: Fields };

export type ErrorCode = "no_job" | "too_long" | "bad_audio" | "limit" | "busy" | "setup";
export type NoteResponse = { ok: true; order: Order } | { ok: false; code: ErrorCode };

export const MAX_SECONDS = 120;
