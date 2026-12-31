import { buildOrder } from "@/lib/check";
import { GeminiError, listen } from "@/lib/gemini";
import { allow } from "@/lib/limits";
import { MAX_SECONDS, type ErrorCode, type NoteResponse } from "@/lib/types";
import { wavSeconds } from "@/lib/wav";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_BYTES = 4_200_000; // Vercel stops at 4.5 MB. Two minutes of our WAV is 3.84 MB.

const answer = (body: NoteResponse, status: number) => Response.json(body, { status, headers: { "cache-control": "no-store" } });
const fail = (code: ErrorCode, status: number) => answer({ ok: false, code }, status);

/** Voice note in, work order out. The audio is only held in memory and never saved. */
export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (!origin || !host || !URL.canParse(origin) || new URL(origin).host !== host) return fail("bad_audio", 403);

  const key = process.env.GEMINI_API_KEY;
  if (!key) return fail("setup", 503);

  if (request.headers.get("content-type") !== "audio/wav") return fail("bad_audio", 415);
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BYTES) return fail("too_long", 413);

  const ip = request.headers.get("x-real-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
  if (!allow(ip)) return fail("limit", 429);

  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.byteLength > MAX_BYTES) return fail("too_long", 413);
  const seconds = wavSeconds(bytes);
  if (seconds === null) return fail("bad_audio", 400);
  if (seconds > MAX_SECONDS + 2) return fail("too_long", 413);
  if (seconds < 0.6) return fail("no_job", 200);

  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem" }).format(new Date());
  try {
    const raw = await listen({ key, model: process.env.JOB_NOTES_MODEL, wavBase64: Buffer.from(bytes).toString("base64"), today });
    if (!raw.is_job || !raw.transcript) return fail("no_job", 200);
    return answer({ ok: true, order: buildOrder(raw, today) }, 200);
  } catch (error) {
    const status = error instanceof GeminiError ? error.status : undefined;
    console.error(`note: ${(error as Error).message}`);
    return status === 401 || status === 403 || status === 404 ? fail("setup", 503) : fail("busy", 502);
  }
}
