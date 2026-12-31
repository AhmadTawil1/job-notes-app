import { MAX_SECONDS } from "./types";
import { encodeWav } from "./wav";

const RATE = 16_000;

/** Any audio the browser can open becomes a small mono WAV. Throws "too_long" or "bad_audio". */
export async function toWav(blob: Blob): Promise<Uint8Array<ArrayBuffer>> {
  if (blob.size > 40_000_000) throw new Error("too_long");
  const context = new AudioContext();
  let sound: AudioBuffer;
  try {
    sound = await context.decodeAudioData(await blob.arrayBuffer());
  } catch {
    throw new Error("bad_audio");
  } finally {
    void context.close();
  }
  if (sound.duration > MAX_SECONDS + 1) throw new Error("too_long");
  const offline = new OfflineAudioContext(1, Math.max(1, Math.ceil(sound.duration * RATE)), RATE);
  const source = offline.createBufferSource();
  source.buffer = sound;
  source.connect(offline.destination);
  source.start();
  return encodeWav((await offline.startRendering()).getChannelData(0), RATE);
}
