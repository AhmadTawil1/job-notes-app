"use client";

import { useRef, useState, type PointerEvent } from "react";
import { DICT } from "@/lib/i18n";
import { buildScene, gridStep, type Progress, type Spec } from "@/lib/scene";
import type { Lang } from "@/lib/types";

/** The job, drawn to scale. Drag to turn it. */
export function Drawing({ spec, progress, sway = 0, lang, alt }: { spec: Spec; progress: Progress; sway?: number; lang: Lang; alt: string }) {
  const t = DICT[lang];
  const [yaw, setYaw] = useState(-16);
  const drag = useRef<{ x: number; yaw: number } | null>(null);
  const s = buildScene(spec, yaw + sway, progress, { cm: t.cm, lights: t.lights, sockets: t.sockets, depth: t.depth });
  const start = (e: PointerEvent<SVGSVGElement>) => {
    drag.current = { x: e.clientX, yaw };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent) => {
    if (drag.current) setYaw(Math.max(-48, Math.min(48, drag.current.yaw - (e.clientX - drag.current.x) * 0.25)));
  };
  const stop = () => {
    drag.current = null;
  };
  const edge = { stroke: "#4FC3EC", strokeWidth: 1.6, strokeLinejoin: "round" as const };
  return (
    <figure className="drawing">
      <svg role="img" aria-label={alt} viewBox="0 0 760 430" onPointerDown={start} onPointerMove={move} onPointerUp={stop} onPointerCancel={stop}>
        <path d={s.grid} stroke="#1D4A64" />
        <path d={s.shadow} fill="#030E17" />
        <path d={s.dash} stroke="#F2C14E" strokeWidth="1.6" strokeDasharray="6 6" fill="none" />
        <path d={s.side} fill={s.sideFill} {...edge} />
        <path d={s.front} fill={s.frontFill} {...edge} />
        <path d={s.top} fill={s.topFill} {...edge} />
        <path d={s.vein} stroke={s.veinColor} strokeWidth="1.8" strokeLinecap="round" fill="none" opacity={s.veinOpacity} />
        <path d={s.cones} fill="#FFE9A8" opacity="0.1" />
        <path d={s.pools} fill="#FFE9A8" opacity="0.28" />
        <path d={s.off} fill="#061826" stroke="#4FC3EC" strokeWidth="1.4" />
        <path d={s.on} fill="#FFF3CF" />
        <path d={s.sockets} fill="#FCFFFF" />
        <path d={s.dims} stroke="#FCFFFF" strokeWidth="1.6" fill="none" />
        {s.labels.map((l, i) => (
          <text key={i} x={l.x} y={l.y}>{l.text}</text>
        ))}
        {s.warning && <text className="warn" x={s.warning.x} y={s.warning.y}>{s.warning.text}</text>}
      </svg>
      <figcaption>{spec.kind === "room" ? t.roomNote : spec.kind === "slab" ? t.gridNote(gridStep(spec.length)) : spec.showDepth ? t.depthNote : t.turnNote}</figcaption>
    </figure>
  );
}
