"use client";

import { useState } from "react";
import { DICT } from "@/lib/i18n";
import { NOTES } from "@/lib/samples";
import type { Lang } from "@/lib/types";

const HEIGHT = 8.6; // in dot widths; the row is 20 dots wide

export function Dots({ lang }: { lang: Lang }) {
  const t = DICT[lang];
  const [sort, setSort] = useState(0);
  const names = t.groups[sort];
  const groups = names.map((_, g) => NOTES.flatMap((code, id) => (Number(code[sort]) === g ? [id] : [])));
  const used = groups.reduce((n, g) => n + 1.05 + Math.ceil(g.length / 20), 0);
  const gap = Math.min(1.1, (HEIGHT - used) / (groups.length - 1));
  const place = new Map<number, [number, number]>();
  const tops: number[] = [];
  let y = 0;
  for (const g of groups) {
    tops.push(y);
    y += 1.05;
    g.forEach((id, k) => place.set(id, [k % 20, y + Math.floor(k / 20)]));
    y += Math.ceil(g.length / 20) + gap;
  }
  const pct = (v: number, of: number) => `${((v / of) * 100).toFixed(2)}%`;
  return (
    <section className="dots">
      <div className="wrap split">
        <div className="split-text">
          <h2>{t.dotsH}</h2>
          <p className="lead">{t.dotsP}</p>
          <div className="chips" role="group" aria-label={t.sortBy}>
            {t.sorts.map((name, i) => (
              <button key={name} type="button" aria-pressed={i === sort} onClick={() => setSort(i)}>
                {name}
              </button>
            ))}
          </div>
        </div>
        <div className="split-side">
          <div className="field" role="img" aria-label={names.map((name, g) => `${name} ${groups[g].length}`).join(", ")}>
            {names.map((name, g) => (
              <b key={g} style={{ top: pct(tops[g], HEIGHT) }}>
                {name}: {groups[g].length}
              </b>
            ))}
            {NOTES.map((code, id) => {
              const [col, row] = place.get(id)!;
              return <i key={id} className={code[2] === "0" ? "quiet" : undefined} style={{ insetInlineStart: pct(col, 20), top: pct(row, HEIGHT), transitionDelay: `${(id % 20) * 12}ms` }} />;
            })}
          </div>
          <p className="small">{t.dotsKey}</p>
        </div>
      </div>
    </section>
  );
}
