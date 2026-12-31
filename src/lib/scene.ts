import type { Fields, Size, Trade } from "./types.ts";

/** Draws only what was said: a flat slab, a standing piece, or a room with lights and sockets. */

export type Spec =
  | { kind: "slab" | "panel"; length: number; width: number; material: string | null; showDepth: boolean; count: number }
  | { kind: "room"; lights: number; sockets: number };

export function specOf(fields: Fields, trade: Trade): Spec | null {
  const sizes = fields.sizes.value ?? [];
  const piece = sizes.find((s): s is Size & { length_cm: number; width_cm: number } => !!s.length_cm && !!s.width_cm);
  if (piece) {
    const shape = Math.max(piece.length_cm, piece.width_cm) / Math.min(piece.length_cm, piece.width_cm);
    if (shape > 30) return null;
    return { kind: piece.stands ? "panel" : "slab", length: piece.length_cm, width: piece.width_cm, material: fields.material.value, showDepth: piece.stands && trade === "carpentry", count: piece.count ?? 1 };
  }
  const sum = (symbol: Size["symbol"]) => sizes.filter((s) => s.symbol === symbol).reduce((n, s) => n + (s.count ?? 0), 0);
  const lights = Math.min(80, sum("light"));
  const sockets = Math.min(24, sum("socket"));
  return lights || sockets ? { kind: "room", lights, sockets } : null;
}

type Rgb = [number, number, number];
type Look = { top: Rgb; front: Rgb; side: Rgb; vein: string; pattern: "stone" | "wood" };
const BLUE: Look = { top: [11, 46, 68], front: [8, 36, 54], side: [7, 30, 46], vein: "#0B2E44", pattern: "stone" };
const LOOKS: [RegExp, Look][] = [
  [/جوز|אגוז|walnut/i, { top: [122, 82, 52], front: [122, 82, 52], side: [92, 60, 38], vein: "#54351F", pattern: "wood" }],
  [/خشب أبيض|עץ לבן|white wood/i, { top: [240, 238, 232], front: [240, 238, 232], side: [206, 204, 198], vein: "#CFCBC0", pattern: "wood" }],
  [/خشب|سنديان|بلوط|زان|صنوبر|עץ|אלון|אורן|בוק|wood|oak|pine|beech/i, { top: [193, 143, 88], front: [193, 143, 88], side: [156, 112, 66], vein: "#94683A", pattern: "wood" }],
  [/أسود|اسود|سودا|שחור|black/i, { top: [46, 52, 58], front: [30, 35, 40], side: [22, 26, 30], vein: "#77828B", pattern: "stone" }],
  [/رمادي|אפור|gr[ae]y/i, { top: [160, 170, 177], front: [122, 133, 141], side: [101, 111, 119], vein: "#7D8A93", pattern: "stone" }],
  [/بيج|בז|beige/i, { top: [226, 210, 183], front: [195, 177, 148], side: [170, 153, 126], vein: "#BFA67E", pattern: "stone" }],
];
const WHITE: Look = { top: [252, 255, 255], front: [196, 214, 224], side: [160, 184, 198], vein: "#C3D5DE", pattern: "stone" };
const lookOf = (material: string | null): Look => (material ? (LOOKS.find(([r]) => r.test(material))?.[1] ?? WHITE) : BLUE);

export type Progress = { first: number; second: number; material: number };
type Label = { x: number; y: number; text: string };
export type Scene = {
  grid: string; shadow: string; dash: string; side: string; front: string; top: string; vein: string; cones: string; pools: string; off: string; on: string; sockets: string; dims: string;
  sideFill: string; frontFill: string; topFill: string; veinColor: string; veinOpacity: number;
  labels: Label[]; warning: Label | null;
};

type P2 = [number, number];
const STEPS = [5, 10, 20, 50, 100, 200, 500, 1000];
export const gridStep = (length: number) => STEPS.find((s) => length / s <= 18) ?? 1000;

export function buildScene(spec: Spec, yawDeg: number, p: Progress, words: { cm: string; lights: string; sockets: string; depth: string }): Scene {
  const o: Scene = { grid: "", shadow: "", dash: "", side: "", front: "", top: "", vein: "", cones: "", pools: "", off: "", on: "", sockets: "", dims: "", sideFill: "none", frontFill: "none", topFill: "none", veinColor: "#fff", veinOpacity: p.material, labels: [], warning: null };
  const a = (yawDeg * Math.PI) / 180;
  let pitch = 24, k = 1, cx = 380, cy = 316, gx = 240, gz = 160, step = 20;
  if (spec.kind === "slab") {
    pitch = 50;
    k = Math.min(560 / (spec.length + spec.width * 0.3), 250 / ((spec.length * 0.28 + spec.width) * 0.77));
    cy = 214;
    step = gridStep(spec.length);
    gx = (Math.ceil(spec.length / 2 / step) + 2) * step;
    gz = (Math.ceil(spec.width / 2 / step) + 3) * step;
  } else if (spec.kind === "panel") {
    pitch = 17;
    k = Math.min(372 / spec.length, 285 / spec.width);
    cy = 345;
    gx = 170 / k; gz = 85 / k; step = 17 / k;
    gx = Math.max(gx, (spec.length / 2) * 1.15);
    gx = Math.ceil(gx / step) * step;
  }
  const b = (pitch * Math.PI) / 180;
  const P = (x: number, y: number, z: number): P2 => {
    const X = x * Math.cos(a) - z * Math.sin(a);
    const Z = x * Math.sin(a) + z * Math.cos(a);
    return [cx + X * k, cy - y * k * Math.cos(b) + Z * k * Math.sin(b)];
  };
  const n = (q: P2) => `${q[0].toFixed(1)} ${q[1].toFixed(1)}`;
  const poly = (...ps: P2[]) => `M${ps.map(n).join("L")}Z`;
  const line = (q: P2, r: P2) => `M${n(q)}L${n(r)}`;
  const mix = (from: Rgb, to: Rgb) => `rgb(${from.map((c, i) => Math.round(c + (to[i] - c) * p.material)).join(",")})`;
  const dim = (q: P2, r: P2, ox: number, oy: number) => {
    const A: P2 = [q[0] + ox, q[1] + oy];
    const B: P2 = [r[0] + ox, r[1] + oy];
    const len = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1;
    const u: P2 = [(-(B[1] - A[1]) / len) * 7, ((B[0] - A[0]) / len) * 7];
    const tick = (c: P2) => line([c[0] - u[0], c[1] - u[1]], [c[0] + u[0], c[1] + u[1]]);
    return line(A, B) + tick(A) + tick(B);
  };
  for (let x = -gx; x <= gx + 0.01; x += step) o.grid += line(P(x, 0, -gz), P(x, 0, gz));
  for (let z = -gz; z <= gz + 0.01; z += step) o.grid += line(P(-gx, 0, z), P(gx, 0, z));
  const cm = (v: number) => `${Math.round(v)} ${words.cm}`;
  const s = a >= 0 ? 1 : -1;

  if (spec.kind === "slab" && p.first > 0) {
    const look = lookOf(spec.material);
    const L = Math.max(spec.length * 0.012, spec.length * p.first);
    const W = spec.width * (0.05 + 0.95 * p.second);
    const H = 13 / k;
    const x0 = -spec.length / 2, x1 = x0 + L, z0 = -spec.width / 2, z1 = z0 + W, sx = s > 0 ? x1 : x0, d = 14 / k;
    o.shadow = poly(P(x0, 0, z0), P(x1 + d, 0, z0 + d), P(x1 + d, 0, z1 + d), P(x0 + d / 2, 0, z1 + d));
    o.top = poly(P(x0, H, z0), P(x1, H, z0), P(x1, H, z1), P(x0, H, z1));
    o.front = poly(P(x0, H, z1), P(x1, H, z1), P(x1, 0, z1), P(x0, 0, z1));
    o.side = poly(P(sx, H, z0), P(sx, H, z1), P(sx, 0, z1), P(sx, 0, z0));
    o.topFill = mix(BLUE.top, look.top);
    o.frontFill = mix(BLUE.front, look.front);
    o.sideFill = mix(BLUE.side, look.side);
    o.veinColor = look.vein;
    if (p.first >= 1 && p.second >= 0.99) {
      const v = (fx: number, fz: number) => P(fx * (spec.length / 2), H, fz * (spec.width / 2));
      if (look.pattern === "wood") for (const f of [-0.7, -0.35, 0, 0.35, 0.7]) o.vein += `M${n(v(-1, f))}Q${n(v(-0.2, f + 0.16))} ${n(v(0.1, f))}T${n(v(1, f + 0.05))}`;
      else for (const [x, z, qx, qz, ex, ez] of [[-0.87, -1, -0.6, 0.2, -0.37, 1], [-0.25, -1, -0.06, -0.13, 0.25, 1], [0.44, -1, 0.52, 0.06, 0.8, 0.73], [0.06, 0.4, 0.37, 0.6, 0.6, 1]]) o.vein += `M${n(v(x, z))}Q${n(v(qx, qz))} ${n(v(ex, ez))}`;
    }
    const q = P(x0, 0, z1), r = P(x1, 0, z1);
    o.dims += dim(q, r, 0, 26);
    o.labels.push({ x: (q[0] + r[0]) / 2, y: (q[1] + r[1]) / 2 + 58, text: cm(spec.length * p.first) });
    if (p.second > 0) {
      const c = P(sx, 0, z0), e = P(sx, 0, z1);
      o.dims += dim(c, e, 20 * s, 0);
      o.labels.push({ x: (c[0] + e[0]) / 2 + 66 * s, y: (c[1] + e[1]) / 2 + 8, text: cm(spec.width * p.second) });
    }
  }

  if (spec.kind === "panel" && p.first > 0) {
    const look = lookOf(spec.material);
    const L = Math.max(spec.length * 0.012, spec.length * p.first);
    const H = Math.max(spec.width * 0.025, spec.width * p.second);
    const x0 = -spec.length / 2, x1 = x0 + L, D = -73 / k, sx = s > 0 ? x1 : x0;
    o.front = poly(P(x0, H, 0), P(x1, H, 0), P(x1, 0, 0), P(x0, 0, 0));
    o.frontFill = mix(BLUE.top, look.front);
    o.veinColor = look.vein;
    if (p.first >= 1 && p.second >= 0.99) {
      const v = (fx: number, fy: number) => P(x0 + fx * spec.length, fy * spec.width, 0);
      if (look.pattern === "wood") for (let i = 1; i < 10; i++) { const r = 0.02 * Math.sin(i * 2.3); o.vein += `M${n(v(i / 10, 0.99))}C${n(v(i / 10 + r, 0.67))} ${n(v(i / 10 - r * 1.6, 0.37))} ${n(v(i / 10 + r / 2, 0.01))}`; }
      else for (const [x, y, qx, qy, ex, ey] of [[0.05, 1, 0.2, 0.5, 0.42, 0.3], [0.42, 0.3, 0.6, 0.15, 0.7, 0], [0.55, 1, 0.66, 0.7, 1, 0.52]]) o.vein += `M${n(v(x, y))}Q${n(v(qx, qy))} ${n(v(ex, ey))}`;
      if (spec.showDepth) {
        o.dash = line(P(x0, H, 0), P(x0, H, D)) + line(P(x1, H, 0), P(x1, H, D)) + line(P(x0, H, D), P(x1, H, D)) + line(P(sx, 0, 0), P(sx, 0, D)) + line(P(sx, H, D), P(sx, 0, D));
        const c = P((x0 + x1) / 2, H, D);
        o.warning = { x: c[0], y: c[1] - 14, text: words.depth };
      }
    }
    const q = P(x0, 0, 0), r = P(x1, 0, 0);
    o.dims += dim(q, r, 0, 22);
    o.labels.push({ x: (q[0] + r[0]) / 2, y: (q[1] + r[1]) / 2 + 52, text: cm(spec.length * p.first) });
    if (p.second > 0) {
      const xs = s > 0 ? x0 : x1, c = P(xs, 0, 0), e = P(xs, H, 0);
      o.dims += dim(c, e, -22 * s, 0);
      o.labels.push({ x: c[0] - 76 * s, y: (c[1] + e[1]) / 2 + 8, text: cm(spec.width * p.second) });
    }
  }
  if (spec.kind !== "room" && spec.count > 1 && p.second >= 1) o.labels.push({ x: 90, y: 40, text: `×${spec.count}` });

  if (spec.kind === "room") {
    const H = 210, X = 240, Z = 160;
    o.side = poly(P(-X, H, -Z), P(X, H, -Z), P(X, H, Z), P(-X, H, Z)) + line(P(-X, 0, -Z), P(-X, H, -Z)) + line(P(X, 0, -Z), P(X, H, -Z));
    const oval = (c: P2, r: number, f: number) => `M${(c[0] - r).toFixed(1)} ${c[1].toFixed(1)}a${r} ${(r * f).toFixed(1)} 0 1 0 ${2 * r} 0a${r} ${(r * f).toFixed(1)} 0 1 0 ${-2 * r} 0Z`;
    const lit = Math.floor(p.first * spec.lights + 0.001);
    const cols = Math.max(1, Math.ceil(Math.sqrt(spec.lights * 1.25)));
    const rows = Math.max(1, Math.ceil(spec.lights / cols));
    const dx = (2 * X) / cols, dz = (2 * Z) / rows, r = Math.min(34, dx * 0.36);
    for (let i = 0; i < spec.lights; i++) {
      const x = -X + dx * ((i % cols) + 0.5), z = -Z + dz * (Math.floor(i / cols) + 0.5), c = P(x, H, z), g = P(x, 0, z);
      if (i < lit) {
        o.on += oval(c, 6, 0.6);
        o.cones += `M${n(c)}L${n([g[0] - r, g[1]])}L${n([g[0] + r, g[1]])}Z`;
        o.pools += oval(g, Number(r.toFixed(1)), 0.42);
      } else o.off += oval(c, 5, 0.6);
    }
    const plugged = Math.floor(p.second * spec.sockets + 0.001);
    for (let i = 0; i < plugged; i++) {
      const x = -X + ((2 * X) / spec.sockets) * (i + 0.5), h = Math.min(7, X / spec.sockets / 1.5);
      o.sockets += poly(P(x - h, 42, -Z), P(x + h, 42, -Z), P(x + h, 28, -Z), P(x - h, 28, -Z));
    }
    if (lit) o.labels.push({ x: 100, y: 34, text: `${lit} ${words.lights}` });
    if (plugged) o.labels.push({ x: lit ? 236 : 100, y: 34, text: `${plugged} ${words.sockets}` });
  }
  return o;
}
