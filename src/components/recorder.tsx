"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { DICT } from "@/lib/i18n";
import { toWav } from "@/lib/audio";
import { MAX_SECONDS, type ErrorCode, type Lang, type NoteResponse, type Order } from "@/lib/types";
import { MicIcon } from "./mic-icon";
import { OrderView } from "./order-view";

type Phase = "idle" | "recording" | "checking" | "order" | "error";

const RAYS = 72;
const CX = 195;
const CY = 215;
/** Each ray of the circle has a place in one of nine lines: the work order it turns into. */
const SLOT: number[] = [];
{
  const rays = Array.from({ length: RAYS }, (_, i) => ({ i, a: (i / RAYS) * Math.PI * 2 - Math.PI / 2 })).sort((p, q) => Math.sin(p.a) - Math.sin(q.a));
  for (let k = 0; k < RAYS; k += 8)
    rays.slice(k, k + 8).sort((p, q) => Math.cos(q.a) - Math.cos(p.a)).forEach((ray, c) => (SLOT[ray.i] = k + c));
}
const smooth = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);

function drawRays(levels: number[], morph: number, time: number): string {
  let d = "";
  for (let i = 0; i < RAYS; i++) {
    const a = (i / RAYS) * Math.PI * 2 - Math.PI / 2;
    const row = Math.floor(SLOT[i] / 8);
    const x0 = 366 - (SLOT[i] % 8) * 43;
    const m = smooth(Math.max(0, Math.min(1, morph * 1.5 - (row / 8) * 0.5)));
    const wave = m === 1 ? Math.sin(time * 4 - row * 0.7 + (SLOT[i] % 8) * 0.5) * 2.5 : 0;
    const y = 14 + row * 49 + wave;
    const mix = (from: number, to: number) => (from + (to - from) * m).toFixed(1);
    d += `M${mix(CX + Math.cos(a) * 92, x0)} ${mix(CY + Math.sin(a) * 92, y)}L${mix(CX + Math.cos(a) * (92 + levels[i]), x0 - 41)} ${mix(CY + Math.sin(a) * (92 + levels[i]), y)}`;
  }
  return d;
}

export function Recorder({ lang }: { lang: Lang }) {
  const t = DICT[lang];
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState<ErrorCode | "mic">("busy");
  const [order, setOrder] = useState<Order | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [late, setLate] = useState(false);
  const rays = useRef<SVGPathElement>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const analyser = useRef<AnalyserNode | null>(null);
  const cleanup = useRef<() => void>(() => {});
  const saved = useRef<Blob | null>(null);
  const run = useRef(0);

  const fail = useCallback((code: ErrorCode | "mic") => {
    setError(code);
    setPhase("error");
  }, []);

  const send = useCallback(
    async (blob: Blob) => {
      const id = ++run.current;
      saved.current = blob;
      setLate(false);
      setPhase("checking");
      const began = Date.now();
      const settle = async (then: () => void) => {
        await new Promise((r) => setTimeout(r, Math.max(0, 2200 - (Date.now() - began))));
        if (run.current === id) then();
      };
      let wav: Uint8Array<ArrayBuffer>;
      try {
        wav = await toWav(blob);
      } catch (e) {
        return settle(() => fail((e as Error).message === "too_long" ? "too_long" : "bad_audio"));
      }
      try {
        const response = await fetch("/api/note", { method: "POST", headers: { "content-type": "audio/wav" }, body: wav });
        // The Vercel firewall answers 429 with a web page, not with our JSON.
        if (response.status === 429) return settle(() => fail("limit"));
        const body = (await response.json()) as NoteResponse;
        return settle(() => {
          if (!body.ok) return fail(body.code);
          setOrder(body.order);
          setPhase("order");
          window.scrollTo(0, 0);
        });
      } catch {
        return settle(() => fail("busy"));
      }
    },
    [fail],
  );

  const start = async () => {
    const id = ++run.current;
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } catch {
      return fail("mic");
    }
    if (run.current !== id) return stream.getTracks().forEach((track) => track.stop());
    const context = new AudioContext();
    const node = context.createAnalyser();
    node.fftSize = 512;
    context.createMediaStreamSource(stream).connect(node);
    analyser.current = node;
    const rec = new MediaRecorder(stream);
    const chunks: Blob[] = [];
    const timer = setInterval(() => {
      const passed = Math.floor((Date.now() - began) / 1000);
      setSeconds(passed);
      if (passed >= MAX_SECONDS && rec.state === "recording") rec.stop();
    }, 200);
    cleanup.current = () => {
      clearInterval(timer);
      stream.getTracks().forEach((track) => track.stop());
      if (context.state !== "closed") void context.close();
      analyser.current = null;
      cleanup.current = () => {};
    };
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.onstop = () => {
      cleanup.current();
      if (run.current === id) void send(new Blob(chunks, { type: rec.mimeType }));
    };
    const began = Date.now();
    recorder.current = rec;
    rec.start();
    setSeconds(0);
    setPhase("recording");
  };

  useEffect(
    () => () => {
      run.current += 1;
      cleanup.current();
    },
    [],
  );

  // The circle is drawn straight into the SVG, so React does not re-render 60 times a second.
  useEffect(() => {
    if (phase === "order" || phase === "error") return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const data = new Uint8Array(256);
    const levels = new Array<number>(RAYS).fill(phase === "checking" ? 14 : 3);
    const begin = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const time = (now - begin) / 1000;
      if (phase === "recording" && analyser.current) {
        analyser.current.getByteFrequencyData(data);
        for (let i = 0; i < RAYS; i++) {
          const mirrored = i <= RAYS / 2 ? i : RAYS - i;
          levels[i] += (3 + (data[2 + mirrored * 2] / 255) * 40 - levels[i]) * 0.35;
        }
      } else if (phase === "idle") for (let i = 0; i < RAYS; i++) levels[i] = still ? 4 : 3 + 2.5 * Math.sin(time * 2 + i * 0.35);
      rays.current?.setAttribute("d", drawRays(levels, phase === "checking" ? (still ? 1 : Math.min(1, time / 1.7)) : 0, still ? 0 : time));
      if (!still || phase === "recording") frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    const timer = phase === "checking" ? setTimeout(() => setLate(true), 1500) : undefined;
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  }, [phase]);

  if (phase === "order" && order) return <OrderView order={order} lang={lang} onAgain={() => { run.current += 1; setPhase("idle"); }} />;

  if (phase === "error") {
    const [title, help] = t.errors[error];
    const canResend = error === "busy" && saved.current;
    return (
      <main className="record">
        <div className="record-text" role="alert">
          <h1>{title}</h1>
          <p>{help}</p>
        </div>
        <div className="record-actions">
          {canResend && <button type="button" className="pill pill-light" onClick={() => void send(saved.current!)}>{t.retry}</button>}
          <button type="button" className={`pill ${canResend ? "pill-line" : "pill-light"}`} onClick={() => setPhase("idle")}>{t.again}</button>
        </div>
      </main>
    );
  }

  const recording = phase === "recording";
  const checking = phase === "checking";
  return (
    <main className="record">
      <div className="record-text" aria-live="polite">
        <h1>{checking ? (late ? t.step2 : t.step1) : recording ? t.recording : t.recTitle}</h1>
        <p>{checking ? "\u00a0" : recording ? t.recordingSub : t.recSub}</p>
      </div>
      <div className="circle">
        <svg aria-hidden="true" viewBox="0 0 390 430"><path ref={rays} /></svg>
        {!checking && (
          <button type="button" className="rec" aria-label={recording ? t.stop : t.start} onClick={() => (recording ? recorder.current?.stop() : void start())}>
            {recording ? <span /> : <MicIcon />}
          </button>
        )}
      </div>
      <div className="record-foot" hidden={checking}>
        <p className="under">{recording ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}` : t.pressStart}</p>
        {!recording && (
          <label className="file">
            {t.pickFile}
            <input
              type="file"
              accept="audio/*,.ogg,.opus,.m4a,.mp3,.wav"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) void send(file);
              }}
            />
          </label>
        )}
        <p className="small">{t.privacy}</p>
      </div>
    </main>
  );
}
