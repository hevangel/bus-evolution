// SVG string primitives shared by the static diagrams and the labs.
// Everything is drawn with classes from css/style.css, so the theme variables
// apply and a theme switch needs no redraw.
import { esc } from "./ui.js";

export const W = 920;

/** Text. o: { size, anchor, b, sub, mono, tone } */
export const t = (x, y, s, o = {}) =>
  `<text x="${r2(x)}" y="${r2(y)}" class="${[o.sub ? "sub" : "", o.mono ? "mono" : "", o.b ? "b" : "", o.tone ? "t-" + o.tone : ""].join(" ").trim()}"` +
  `${o.size ? ` font-size="${o.size}"` : ""}${o.anchor ? ` text-anchor="${o.anchor}"` : ""}>${esc(String(s))}</text>`;

/** Line. o: { tone, w, dash, thin }  tone defaults to the border colour. */
export const line = (x1, y1, x2, y2, o = {}) =>
  `<line x1="${r2(x1)}" y1="${r2(y1)}" x2="${r2(x2)}" y2="${r2(y2)}" class="ln ${o.tone ? "s-" + o.tone : "s-border"}${o.dash ? " dash" : ""}${o.thin ? " thin" : ""}"${o.w ? ` stroke-width="${o.w}"` : ""}/>`;

export const rect = (x, y, w, h, o = {}) =>
  `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(Math.max(0, w))}" height="${r2(Math.max(0, h))}" rx="${o.rx ?? 0}"` +
  ` class="${o.cls ?? ""}"${o.attrs ? " " + o.attrs : ""}${o.title ? `><title>${esc(o.title)}</title></rect>` : "/>"}`;

export const poly = (points, o = {}) =>
  `<polyline points="${points.map(p => `${r2(p[0])},${r2(p[1])}`).join(" ")}" class="ln ${o.tone ? "s-" + o.tone : "s-border"}${o.dash ? " dash" : ""}${o.thin ? " thin" : ""}"${o.w ? ` stroke-width="${o.w}"` : ""}/>`;

/** Straight arrow with a triangular head. o: { tone, w, dash, head } */
export function arrow(x1, y1, x2, y2, o = {}) {
  const ang = Math.atan2(y2 - y1, x2 - x1), L = o.head ?? 9;
  const bx = x2 - Math.cos(ang) * L, by = y2 - Math.sin(ang) * L;
  const px = -Math.sin(ang), py = Math.cos(ang), hw = L * 0.48;
  return line(x1, y1, bx, by, o) +
    `<polygon points="${r2(x2)},${r2(y2)} ${r2(bx + px * hw)},${r2(by + py * hw)} ${r2(bx - px * hw)},${r2(by - py * hw)}" class="f-${o.tone || "muted"}"/>`;
}

/** Orthogonal arrow: horizontal, then vertical, then horizontal. */
export function elbowArrow(x1, y1, x2, y2, o = {}) {
  const mx = (x1 + x2) / 2;
  const ang = Math.atan2(0, x2 - x1), L = o.head ?? 9;
  const bx = x2 - Math.cos(ang) * L, by = y2 - Math.sin(ang) * L;
  const px = -Math.sin(ang), py = Math.cos(ang), hw = L * 0.48;
  return `<path d="M${r2(x1)},${r2(y1)} H${r2(mx)} V${r2(y2)} H${r2(bx)}" class="ln ${o.tone ? "s-" + o.tone : "s-border"}${o.dash ? " dash" : ""}"/>` +
    `<polygon points="${r2(x2)},${r2(y2)} ${r2(bx + px * hw)},${r2(by + py * hw)} ${r2(bx - px * hw)},${r2(by - py * hw)}" class="f-${o.tone || "muted"}"/>`;
}

/** A labelled rounded box. o: { title, sub, tone, on, dash, fill, size, subMono, titleTone, subTone, rx, attrs, titleText } */
export function box(o) {
  const cx = o.x + o.w / 2, cy = o.y + o.h / 2;
  const hasSub = !!o.sub;
  const inner =
    `<rect x="${r2(o.x)}" y="${r2(o.y)}" width="${r2(o.w)}" height="${r2(o.h)}" rx="${o.rx ?? 10}" class="box${o.on ? " box-on" : ""}${o.tone ? " s-" + o.tone : ""}${o.dash ? " dash" : ""}${o.fill ? " f-" + o.fill : ""}"${o.titleText ? `><title>${esc(o.titleText)}</title></rect>` : "/>"}` +
    (o.title ? t(cx, cy + (hasSub ? -3 : 4.5), o.title, { anchor: "middle", b: true, size: o.size ?? 13, tone: o.titleTone }) : "") +
    (hasSub ? t(cx, cy + 15, o.sub, { anchor: "middle", sub: true, mono: o.subMono, tone: o.subTone }) : "");
  return `<g${o.attrs ? ` ${o.attrs}` : ""}>${inner}</g>`;
}

/** Approximate rendered width of a string. */
export const textW = (s, size = 12.5, mono = false) => String(s).length * size * (mono ? 0.6 : 0.56);

/** Shrink, then truncate, a label so it fits in maxW. */
export function fit(s, maxW, size = 12.5, min = 9) {
  const str = String(s);
  let fs = size;
  while (fs > min && textW(str, fs) > maxW) fs -= 0.5;
  if (textW(str, fs) <= maxW) return { text: str, size: fs };
  const n = Math.max(1, Math.floor(maxW / (fs * 0.56)));
  return { text: str.slice(0, n - 1) + "…", size: fs };
}

export const wrap = (h, inner, label, cls = "") =>
  `<svg class="dg ${cls}" viewBox="0 0 ${W} ${r2(h)}" role="img" aria-label="${esc(label)}">${inner}</svg>`;

export const r2 = v => Math.round(v * 100) / 100;
