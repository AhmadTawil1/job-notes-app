"use client";

import { useEffect, useMemo, useState } from "react";
import { DICT } from "@/lib/i18n";
import { fieldText, orderText, sizeText } from "@/lib/format";
import { specOf } from "@/lib/scene";
import { FIELD_KEYS, type FieldKey, type Lang, type Order } from "@/lib/types";
import { Drawing } from "./drawing";

const ease = (x: number) => 1 - (1 - Math.max(0, Math.min(1, x))) ** 3;

export function OrderView({ order, lang, onAgain }: { order: Order; lang: Lang; onAgain: () => void }) {
  const t = DICT[lang];
  const [open, setOpen] = useState<FieldKey | null>(null);
  const [draft, setDraft] = useState("");
  const [edits, setEdits] = useState<Partial<Record<FieldKey, string>>>({});
  const [copied, setCopied] = useState(false);
  const [time, setTime] = useState(0);
  const spec = useMemo(() => (order.fields.sizes.status === "missing" ? null : specOf(order.fields, order.trade)), [order]);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const id = requestAnimationFrame(() => setTime(9));
      return () => cancelAnimationFrame(id);
    }
    const begin = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      setTime((now - begin) / 1000);
      if (now - begin < 2600) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  const toggle = (key: FieldKey) => {
    setOpen(open === key ? null : key);
    setDraft(edits[key] ?? fieldText(order.fields, key, lang));
  };
  const save = (key: FieldKey) => {
    const value = draft.trim();
    if (value) setEdits({ ...edits, [key]: value });
    setOpen(null);
    setCopied(false);
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(orderText(order, edits, lang));
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <main className="order wrap">
      <div className="order-side">
        {spec && <Drawing spec={spec} progress={{ first: ease(time / 0.9), second: ease((time - 0.7) / 0.8), material: ease((time - 1.4) / 0.8) }} lang={lang} alt={t.drawAlt(sizeText(order.fields.sizes.value!, lang))} />}
        <div className="transcript">
          <h2>{t.transcript}</h2>
          <p dir="auto">{order.transcript}</p>
        </div>
      </div>
      <section className="sheet" aria-label={t.sheet}>
        <div className="sheet-head">
          <h1>{t.sheet}</h1>
          <span>{t.tapRow}</span>
        </div>
        {order.secondJob && <p className="second">{t.second}</p>}
        {FIELD_KEYS.map((key) => {
          const f = order.fields[key];
          const edited = edits[key];
          const alert = !edited && f.status !== "said";
          return (
            <div key={key} className={`line${alert ? " yellow" : open === key ? " open" : ""}`}>
              <button type="button" className="row" aria-expanded={open === key} onClick={() => toggle(key)}>
                <span>{t.fields[key]}</span>
                <bdi>
                  {edited ?? (f.status === "missing" ? t.missing : fieldText(order.fields, key, lang))}
                  {!edited && f.status === "unclear" && <small>{t.unclear}</small>}
                </bdi>
                {alert && open !== key && <em>{f.status === "missing" ? t.add : t.edit}</em>}
              </button>
              {open === key && (
                <div className="detail">
                  {f.quote && (
                    <p>
                      {t.youSaid}: <q dir="auto">{f.quote}</q>
                    </p>
                  )}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      save(key);
                    }}
                  >
                    <input dir={key === "phone" ? "ltr" : "auto"} type={key === "phone" ? "tel" : "text"} maxLength={160} aria-label={t.fields[key]} value={draft} onChange={(e) => setDraft(e.target.value)} />
                    <button type="submit">{t.save}</button>
                  </form>
                </div>
              )}
            </div>
          );
        })}
      </section>
      <div className="order-actions">
        <button type="button" className="pill pill-blue" onClick={copy}>{copied ? t.copied : t.copy}</button>
        <button type="button" className="pill pill-line" onClick={onAgain}>{t.again}</button>
      </div>
    </main>
  );
}
