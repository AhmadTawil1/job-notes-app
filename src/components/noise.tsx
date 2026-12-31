"use client";

import { useState } from "react";
import { DICT } from "@/lib/i18n";
import { fieldText } from "@/lib/format";
import { SAMPLES } from "@/lib/samples";
import type { FieldKey, Lang } from "@/lib/types";

const COUNT = 64;
const VOICE = Array.from({ length: COUNT }, (_, i) => 5 + 40 * Math.abs(Math.sin(i * 0.9) * Math.cos(i * 0.31)));
const path = (heights: number[]) => heights.map((h, i) => `M${5 + i * 10} ${(75 - h).toFixed(1)}V${(75 + h).toFixed(1)}`).join("");
/** The noise level at which each field gets lost. Only an illustration, and the page says so. */
const LOST: [FieldKey, number][] = [["customer", 92], ["sizes", 48], ["when", 78], ["price", 63]];

export function Noise({ lang }: { lang: Lang }) {
  const t = DICT[lang];
  const [noise, setNoise] = useState(35);
  const wall = VOICE.map((_, i) => 2 + (noise / 100) * (34 + 36 * Math.abs(Math.sin(i * 2.7 + noise * 0.11))));
  return (
    <section className="noise">
      <div className="wrap split">
        <div className="split-text">
          <h2>{t.noiseH}</h2>
          <p className="lead">{t.noiseP}</p>
          <label htmlFor="noise">
            {t.noiseLabel}: {t.noiseWords[Math.min(3, Math.floor(noise / 25))]}
          </label>
          <input id="noise" type="range" min={0} max={100} value={noise} onChange={(e) => setNoise(Number(e.target.value))} />
          <p className="small">{t.noiseNote}</p>
        </div>
        <div className="split-side">
          <svg aria-hidden="true" viewBox="0 0 640 150" strokeWidth="5" strokeLinecap="round">
            <path d={path(wall)} stroke="#F0B6D6" />
            <path d={path(VOICE)} stroke="#04729A" />
          </svg>
          <div className="noise-rows" aria-live="polite">
            {LOST.map(([key, limit]) => (
              <div key={key} className={noise >= limit ? "yellow" : undefined}>
                <span>{t.fields[key]}</span>
                <bdi>{fieldText(SAMPLES[0].fields, key, lang)}</bdi>
                <em>{noise >= limit ? t.unclear : t.heard}</em>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
