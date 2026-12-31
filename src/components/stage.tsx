"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { DICT } from "@/lib/i18n";
import { fieldText, sizeText } from "@/lib/format";
import { SAMPLES } from "@/lib/samples";
import { specOf } from "@/lib/scene";
import { FIELD_KEYS, type Lang } from "@/lib/types";
import { Drawing } from "./drawing";

const FLY = 0.65; // seconds a phrase needs to travel to its field
const clamp = (x: number) => Math.max(0, Math.min(1, x));
const ease = (x: number) => 1 - (1 - clamp(x)) ** 3;
const bars = (heights: number[]) => heights.map((h, i) => `M${4 + i * 8} ${(36 - h).toFixed(1)}V${(36 + h).toFixed(1)}`).join("") || "M0 0";
const FIRST: Record<Lang, number> = { ar: 0, he: 1, en: 2 };
const SPECS = SAMPLES.map((s) => specOf(s.fields, s.trade)!);

/** Plays a sample note: words light up, fly into the work order, and the job is drawn. Everything follows from `t`. */
export function Stage({ lang }: { lang: Lang }) {
  const t = DICT[lang];
  const [index, setIndex] = useState(FIRST[lang]);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const flyer = useRef<HTMLDivElement>(null);
  const still = useRef(false);
  const sample = SAMPLES[index];
  const done = time >= sample.total - 0.05;

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const apply = () => {
      still.current = query.matches;
      setPlaying(!query.matches);
      if (query.matches) setTime(SAMPLES[FIRST[lang]].total);
    };
    apply();
    query.addEventListener("change", apply);
    return () => query.removeEventListener("change", apply);
  }, [lang]);

  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      if (now - last > 28) {
        const passed = Math.min(0.1, (now - last) / 1000);
        last = now;
        setTime((x) => Math.min(sample.total, x + passed));
      }
      frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [playing, sample]);

  useEffect(() => {
    if (playing && time >= sample.total) setPlaying(false);
  }, [playing, time, sample]);

  const flying = sample.moments.find((m) => m.text && time >= m.end && time < m.end + FLY);
  useLayoutEffect(() => {
    const box = stage.current;
    const el = flyer.current;
    if (!box || !el) return;
    const from = flying && box.querySelector(`[data-said="${flying.field}"]`);
    const to = flying && box.querySelector(`[data-value="${flying.field}"]`);
    if (!flying || !from || !to) {
      el.style.opacity = "0";
      return;
    }
    const r = box.getBoundingClientRect();
    const a = from.getBoundingClientRect();
    const b = to.getBoundingClientRect();
    const p = clamp((time - flying.end) / FLY);
    const q = p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2;
    const w = el.offsetWidth;
    const x0 = sample.dir === "ltr" ? a.left - r.left : a.right - r.left - w;
    const x1 = t.dir === "ltr" ? b.left - r.left : b.right - r.left - w;
    const y0 = a.top - r.top;
    const y1 = b.top - r.top - 4;
    el.style.opacity = String(p < 0.85 ? 1 : (1 - p) / 0.15);
    el.style.transform = `translate(${x0 + (x1 - x0) * q}px, ${y0 + (y1 - y0) * q - Math.sin(q * Math.PI) * 36}px)`;
  });

  const play = (next: number, from: number) => {
    setIndex(next);
    setTime(still.current ? SAMPLES[next].total : from);
    setPlaying(!still.current);
  };
  const moment = (key: string) => sample.moments.find((m) => m.field === key);
  const landed = (key: string) => {
    const m = moment(key);
    return !!m && time >= m.end + FLY - 0.08;
  };
  const size = moment("sizes")!;
  const middle = size.start + (size.end - size.start) * 0.55;
  const material = moment("material");
  const progress = {
    first: ease((time - size.start) / (middle - size.start)),
    second: ease((time - middle) / (size.end - middle)),
    material: material ? ease((time - material.start) / (material.end - material.start)) : 0,
  };

  return (
    <>
      <div className="tabs" role="group" aria-label={t.pickTrade}>
        {t.trades.map((name, i) => (
          <button key={name} type="button" aria-pressed={i === index} onClick={() => play(i, 0)}>
            {name}
          </button>
        ))}
      </div>
      <div className="stage" ref={stage}>
        <div className="stage-draw">
          <Drawing spec={SPECS[index]} progress={progress} sway={7 * Math.sin(time * 0.35)} lang={lang} alt={t.drawAlt(sizeText(sample.fields.sizes.value!, lang))} />
          <p className="said" dir={sample.dir} lang={sample.lang}>
            {sample.words.map((w, i) => {
              const m = w.field && moment(w.field);
              return (
                <span key={i} data-said={w.field} className={m && time >= m.end ? "hit" : time >= w.start ? "now" : undefined}>
                  {w.text}
                </span>
              );
            })}
          </p>
        </div>
        <section className="sheet" aria-label={t.sheet}>
          <div className="sheet-head">
            <h2>{t.sheet}</h2>
            <span>{t.countOf(FIELD_KEYS.filter(landed).length)}</span>
          </div>
          {FIELD_KEYS.map((key) => {
            const has = landed(key);
            const missing = !moment(key) && done;
            const fresh = has && time < moment(key)!.end + FLY + 0.35;
            return (
              <div key={key} className={`row${missing ? " yellow" : fresh ? " fresh" : ""}`}>
                <span>{t.fields[key]}</span>
                <bdi data-value={key}>{has ? fieldText(sample.fields, key, lang) : missing ? t.missing : "\u00a0"}</bdi>
              </div>
            );
          })}
          <p className="small">{t.sample}</p>
        </section>
        <div className="flyer" ref={flyer} aria-hidden="true">{flying?.text}</div>
      </div>
      <div className="player" dir="ltr">
        <button type="button" className="play" aria-label={playing ? t.pause : t.play} onClick={() => (playing ? setPlaying(false) : play(index, done ? 0 : time))}>
          <svg aria-hidden="true" viewBox="0 0 24 24"><path d={playing ? "M6 4h4v16H6zM14 4h4v16h-4z" : "M7 3.5v17l14-8.5z"} /></svg>
        </button>
        <div className="scrub">
          <svg aria-hidden="true" viewBox="0 0 1200 72" preserveAspectRatio="none">
            <path d={bars(sample.bars)} stroke="#2B5670" />
            <path d={bars(sample.bars.slice(0, Math.floor((time / sample.total) * 150)))} stroke="#4FC3EC" />
          </svg>
          <input
            type="range"
            aria-label={t.position}
            min={0}
            max={1000}
            value={Math.round((time / sample.total) * 1000)}
            onChange={(e) => {
              setPlaying(false);
              setTime((Number(e.target.value) / 1000) * sample.total);
            }}
          />
        </div>
        <span className="clock">0:{String(Math.floor(time)).padStart(2, "0")}</span>
      </div>
    </>
  );
}
