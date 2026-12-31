import { rawSchema, type Raw } from "./check.ts";

/** Step 1 of the pipeline, and the only file that talks to Gemini. Plain fetch, no SDK. */

export const DEFAULT_MODEL = "gemini-3.5-flash-lite";

export class GeminiError extends Error {
  readonly status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.status = status;
  }
}

const str = { type: ["string", "null"] };
const withQuote = (props: Record<string, unknown>) => ({
  type: "object",
  properties: { ...props, quote: str, clear: { type: "boolean" } },
  required: [...Object.keys(props), "quote", "clear"],
});
const plain = withQuote({ value: str });

export const jsonSchema = {
  type: "object",
  properties: {
    transcript: { type: "string" },
    is_job: { type: "boolean" },
    second_job: { type: "boolean" },
    trade: { type: "string", enum: ["marble", "carpentry", "electric", "other"] },
    customer: plain,
    phone: plain,
    place: plain,
    type: withQuote({ value: { type: ["string", "null"], enum: ["measure", "make", "install", "repair", null] } }),
    task: plain,
    sizes: withQuote({
      value: {
        type: "array",
        items: {
          type: "object",
          properties: {
            item: str,
            symbol: { type: "string", enum: ["light", "socket", "other"] },
            length_cm: { type: ["number", "null"] },
            width_cm: { type: ["number", "null"] },
            count: { type: ["integer", "null"] },
            stands: { type: "boolean" },
          },
          required: ["item", "symbol", "length_cm", "width_cm", "count", "stands"],
        },
      },
    }),
    material: plain,
    when: withQuote({ date: str, time: str }),
    price: withQuote({ value: { type: ["number", "null"] } }),
  },
  required: ["transcript", "is_job", "second_job", "trade", "customer", "phone", "place", "type", "task", "sizes", "material", "when", "price"],
};

export function buildPrompt(today: string): string {
  const weekday = new Date(`${today}T00:00:00Z`).toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" });
  return `You turn a tradesman's voice note into a work order. He works with marble, carpentry or electricity in northern Israel. He speaks Palestinian Arabic (often mixed with Hebrew work words), Hebrew or English.

Today is ${weekday}, ${today}.

First write "transcript": every word exactly as spoken, in the language and script it was spoken in. Keep dialect words. Do not translate, tidy up or summarise. Write numbers as words, the way they were said.

Trade words, to help you spell what you hear. Use one only if it was really said:
- Marble: شايش، كوارتز، جرانيت، بورسلان، رخام، كرارا، درج، عتبة، كيور، مغسلة / שיש, קוורץ, גרניט, פורצלן, משטח, כיור, חיפוי / quartz, granite, porcelain, countertop
- Carpentry: خزانة، سنديان، زان، صنوبر، جوز، مفصلة، جوارير / ארון, אלון, אורן, אגוז, ציר, מגירות / wardrobe, oak, pine, walnut, hinge
- Electricity: سبوت، شكعات، إبريز، لوح، ثلاثة فاز، كابل / ספוטים, שקעים, לוח, תלת פאזי, פחת, כבל / spotlights, sockets, panel, breaker

Then fill the fields from the transcript only.

Rules for every field:
- Never guess. If it was not said, value is null and quote is null. A missing field is a correct answer.
- "quote" is the exact words from your transcript that the value comes from, copied character by character, one continuous piece.
- "clear" is false if noise, mumbling or a contradiction makes you unsure of what was said.
- If the speaker corrects himself ("no, wait..."), use only the corrected value and quote the correction.
- Names, places, tasks and materials stay in the language they were spoken in, without filler words or attached prefixes such as "from" or "in".

Fields:
- customer: the person or family the job is for.
- phone: digits only.
- place: the town, with the street and number if said.
- type: measure (go and measure), make (build or produce), install (put in place), repair (fix). If a visit to measure is arranged now, it is "measure". null if not clear from the note.
- task: what to do, in a few words.
- sizes: one entry per piece. Convert to centimetres (three metres twenty = 320). For a flat piece length_cm is the longer side and width_cm the other. For a piece that stands against a wall (wardrobe, door, wall cladding, shelves) stands is true, length_cm is how wide it is and width_cm is how high. count is how many, or null if not said. symbol is "light" for spots and lamps, "socket" for power sockets, otherwise "other". If no size and no quantity was said, value is an empty array.
- material: the material and colour.
- when: the date as YYYY-MM-DD and the time as 24-hour HH:MM. A weekday means the next one after today. Use null for the part that was not said.
- price: the agreed total in shekels as a number. A deposit is not the price.

is_job is false when there is no speech, or the note is not about a job. second_job is true if the note holds two separate jobs; then fill in only the first one.`;
}

const TIMEOUT_MS = 25_000;

async function call(key: string, model: string, body: unknown): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      signal: controller.signal,
      headers: { "content-type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify(body),
    });
    if (!response.ok) {
      // The status and Google's reason only. Never the audio or the transcript.
      const reason = ((await response.json().catch(() => null)) as { error?: { message?: string } } | null)?.error?.message;
      console.error(`gemini ${model}: HTTP ${response.status} ${reason?.slice(0, 200) ?? ""}`);
      throw new GeminiError("provider", response.status);
    }
    const data = (await response.json()) as { candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[] };
    const text = (data.candidates?.[0]?.content?.parts ?? []).filter((p) => !p.thought).map((p) => p.text ?? "").join("");
    if (!text) throw new GeminiError("empty");
    return text;
  } catch (error) {
    if (error instanceof GeminiError) throw error;
    throw new GeminiError((error as Error).name === "AbortError" ? "timeout" : "network");
  } finally {
    clearTimeout(timer);
  }
}

export function parseAnswer(text: string): Raw {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end <= start) throw new GeminiError("bad_json");
  try {
    return rawSchema.parse(JSON.parse(text.slice(start, end + 1)));
  } catch {
    throw new GeminiError("bad_json");
  }
}

/** Sends the recording once, with one retry if Google is busy or the answer is broken. */
export async function listen(options: { key: string; model?: string; wavBase64: string; today: string }): Promise<Raw> {
  const model = options.model || DEFAULT_MODEL;
  const body = (strict: boolean) => ({
    systemInstruction: { parts: [{ text: buildPrompt(options.today) }] },
    contents: [
      {
        role: "user",
        parts: [
          { inlineData: { mimeType: "audio/wav", data: options.wavBase64 } },
          { text: strict ? "Fill in the work order for this voice note." : `Fill in the work order for this voice note. Answer with one JSON object that follows this JSON Schema:\n${JSON.stringify(jsonSchema)}` },
        ],
      },
    ],
    generationConfig: {
      temperature: 0,
      maxOutputTokens: 6000,
      responseMimeType: "application/json",
      ...(strict ? { responseJsonSchema: jsonSchema } : {}),
    },
  });
  try {
    return parseAnswer(await call(options.key, model, body(true)));
  } catch (error) {
    const status = error instanceof GeminiError ? error.status : undefined;
    // A wrong key or a missing model will not fix itself. 400 can mean the schema was refused.
    if (status === 401 || status === 403 || status === 404) throw error;
    return parseAnswer(await call(options.key, model, body(status !== 400)));
  }
}
