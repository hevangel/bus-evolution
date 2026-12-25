// Turns the declarative `diagram` object of a protocol file (see data/SCHEMA.md)
// into an SVG string. Eight kinds: bus, tree, chain, link, packet, pins, waveform, layers.
import { t, line, arrow, rect, box, fit, wrap, textW, W, r2 } from "./svg.js";
import { esc } from "./ui.js";

const noteLines = (notes, x, y) => (notes ?? []).map((n, i) => t(x, y + i * 16, "· " + n, { sub: true })).join("");

function bus(d) {
  const n = d.nodes.length, both = n > 4;
  const yMid = both ? 150 : 104, nodeW = 110, nodeH = 54;
  const xs = n === 1 ? [460] : d.nodes.map((_, i) => 200 + (i * 490) / (n - 1));
  let out = `<line x1="174" y1="${yMid}" x2="746" y2="${yMid}" class="ln s-accent" stroke-width="5"/>`;
  out += box({ x: 24, y: yMid - 26, w: 150, h: 52, title: d.ends?.[0] ?? "Driver", size: 12.5 });
  out += box({ x: 746, y: yMid - 26, w: 150, h: 52, title: d.ends?.[1] ?? "End", size: 12.5 });
  d.nodes.forEach((node, i) => {
    const up = both && i % 2 === 0;
    const ny = up ? yMid - 30 - nodeH : yMid + 30;
    out += line(xs[i], yMid, xs[i], up ? ny + nodeH : ny, { tone: "muted" });
    out += box({ x: xs[i] - nodeW / 2, y: ny, w: nodeW, h: nodeH, title: node.label, sub: node.sub, size: 12.5 });
  });
  const H = both ? yMid + 30 + nodeH + 36 : yMid + 30 + nodeH + 34;
  out += t(W / 2, H - 12, d.label, { anchor: "middle", sub: true, mono: true });
  return wrap(H, out, d.title ?? "Shared bus");
}

function layoutTree(d) {
  const NW = 200, NH = 44;
  let leaf = 0, maxDepth = 1;
  const nodes = [];
  const walk = (n, depth) => {
    maxDepth = Math.max(maxDepth, depth);
    const node = { label: n.label, sub: n.sub, depth, children: [] };
    if (n.children?.length) {
      n.children.forEach(c => node.children.push(walk(c, depth + 1)));
      node.k = (node.children[0].k + node.children[node.children.length - 1].k) / 2;
    } else node.k = leaf++;
    nodes.push(node);
    return node;
  };
  const root = walk(d.root, 1);
  const leaves = Math.max(1, leaf);
  const gapY = leaves > 7 ? 50 : 62;
  const yOf = k => 30 + k * gapY + gapY / 2;
  const xOf = depth => 30 + (depth - 1) * (NW + 90);
  return { root, nodes, NW, NH, yOf, xOf, H: 30 + leaves * gapY + 20 };
}

function tree(d) {
  const L = layoutTree(d);
  let out = "";
  const draw = node => {
    const px = L.xOf(node.depth) + L.NW, py = L.yOf(node.k);
    node.children.forEach(c => {
      const cx = L.xOf(c.depth), cy = L.yOf(c.k), mx = (px + cx) / 2;
      out += `<path d="M${px},${py} H${mx} V${cy} H${cx - 6}" class="ln s-muted thin"/><polygon points="${cx},${cy} ${cx - 7},${cy - 4} ${cx - 7},${cy + 4}" class="f-muted"/>`;
    });
  };
  L.nodes.forEach(draw);
  L.nodes.forEach(node => {
    const f = fit(node.label, L.NW - 16, 12.5);
    out += box({ x: L.xOf(node.depth), y: L.yOf(node.k) - L.NH / 2, w: L.NW, h: L.NH, title: f.text, size: f.size, sub: node.sub ? fit(node.sub, L.NW - 16, 10.5, 9).text : undefined, titleTone: node === L.root ? "accent" : undefined });
  });
  if (d.note) out += t(W / 2, L.H - 4, d.note, { anchor: "middle", sub: true });
  return wrap(L.H + (d.note ? 14 : 0), out, d.title ?? "Tree topology");
}

function chain(d) {
  const per = 5, n = d.nodes.length, rows = Math.ceil(n / per);
  const bw = (W - 60 - (Math.min(per, n) - 1) * 30) / Math.min(per, n), bh = 54;
  const pos = i => {
    const row = Math.floor(i / per); let j = i % per;
    if (row % 2 === 1) j = per - 1 - j;
    return { x: 30 + j * (bw + 30), y: 24 + row * 96, row };
  };
  const H = 24 + rows * 96 + (d.ring ? 44 : 8);
  let out = "";
  for (let i = 0; i < n - 1; i++) {
    const a = pos(i), b = pos(i + 1);
    if (a.row === b.row) {
      const ltr = a.x < b.x;
      out += arrow(ltr ? a.x + bw : a.x, a.y + bh / 2, ltr ? b.x - 2 : b.x + bw + 2, b.y + bh / 2, { tone: "accent" });
    } else {
      out += arrow(a.x + bw / 2, a.y + bh, b.x + bw / 2, b.y - 2, { tone: "accent" });
    }
  }
  d.nodes.forEach((node, i) => {
    const p = pos(i), f = fit(node.label, bw - 12, 12.5);
    out += box({ x: p.x, y: p.y, w: bw, h: bh, title: f.text, size: f.size, sub: node.sub ? fit(node.sub, bw - 12, 10.5, 9).text : undefined });
  });
  if (d.ring && n > 2) {
    const a = pos(n - 1), b = pos(0), yb = H - 16;
    const ax = a.x + bw / 2, ay = a.y + bh, bx = b.x + bw / 2, by = b.y + bh;
    if (rows === 1) out += `<path d="M${ax},${ay} V${yb} H${bx} V${ay + 4}" class="ln s-ok dash"/><polygon points="${bx},${ay} ${bx - 4},${ay + 7} ${bx + 4},${ay + 7}" class="f-ok"/>`;
    else out += `<path d="M${ax},${ay} V${yb} H14 V${b.y + bh / 2} H${b.x - 2}" class="ln s-ok dash"/><polygon points="${b.x},${b.y + bh / 2} ${b.x - 7},${b.y + bh / 2 - 4} ${b.x - 7},${b.y + bh / 2 + 4}" class="f-ok"/>`;
    out += t(W - 30, yb - 5, "back to the start", { anchor: "end", sub: true, tone: "ok" });
  }
  if (d.note) out += t(W / 2, H + 4, d.note, { anchor: "middle", sub: true });
  return wrap(H + (d.note ? 16 : 0), out, d.title ?? "Chain");
}

function link(d) {
  const nw = d.wires.length;
  const top = 34, step = 36, cy = top + ((nw - 1) * step) / 2, bh = Math.max(110, nw * step - 10);
  let out = box({ x: 30, y: cy - bh / 2, w: 190, h: bh, title: d.left.label, sub: d.left.sub, titleTone: "accent" });
  out += box({ x: 700, y: cy - bh / 2, w: 190, h: bh, title: d.right.label, sub: d.right.sub, titleTone: "accent" });
  d.wires.forEach((w, i) => {
    const y = top + i * step, x1 = 224, x2 = 696;
    if (w.dir === "left") out += arrow(x2, y, x1, y, { tone: "accent" });
    else if (w.dir === "both") out += arrow(x1, y, x2, y, { tone: "accent" }) + `<polygon points="${x1},${y} ${x1 + 8},${y - 4} ${x1 + 8},${y + 4}" class="f-accent"/>`;
    else out += arrow(x1, y, x2, y, { tone: "accent" });
    const label = w.note ? `${w.label}  (${w.note})` : w.label;
    out += t(460, y - 6, label, { anchor: "middle", sub: true, mono: true });
  });
  if (d.note) out += t(W / 2, cy + bh / 2 + 24, d.note, { anchor: "middle", sub: true });
  return wrap(cy + bh / 2 + (d.note ? 34 : 10), out, d.title ?? "Point-to-point link");
}

const ROLES = ["addr", "data", "control", "error", "timing", "id"];
function packet(d) {
  let y = 18;
  let out = "";
  // Fields are drawn after the row name, so the name column must be wide enough for the longest name.
  const x0 = Math.min(250, Math.max(96, Math.max(...d.rows.map(r => textW(r.name, 12) * 1.12)) + 38));
  d.rows.forEach(row => {
    out += t(20, y + 27, row.name, { b: true, size: 12 });
    const total = row.fields.reduce((s, f) => s + f.w, 0);
    let x = x0;
    row.fields.forEach(f => {
      const w = (f.w / total) * (W - 20 - x0);
      out += rect(x, y, w, 46, { cls: `cell r-${ROLES.includes(f.role) ? f.role : "control"}` });
      const f1 = fit(f.label, w - 6, 12.5);
      out += t(x + w / 2, y + 20, f1.text, { anchor: "middle", size: f1.size, b: true });
      if (f.size && w > 34) out += t(x + w / 2, y + 36, f.size, { anchor: "middle", sub: true, mono: true });
      x += w;
    });
    y += 62;
  });
  if (d.notes?.length) { y += 2; out += noteLines(d.notes, 96, y); y += d.notes.length * 16; }
  return wrap(y + 6, out, d.title ?? "Frame layout");
}

const PIN_TONE = { power: "warn", ground: "muted", clock: "accent2", data: "accent", control: "muted", addr: "ok" };
function pins(d) {
  const n = d.pins.length, cols = n <= 6 ? 2 : n <= 15 ? 3 : 4, rows = Math.ceil(n / cols);
  const cw = (W - 40) / cols - 8, ch = 40, x0 = 20, y0 = 18;
  let out = "";
  d.pins.forEach((p, i) => {
    const c = i % cols, r = Math.floor(i / cols), x = x0 + c * (cw + 8), y = y0 + r * (ch + 8);
    out += rect(x, y, cw, ch, { cls: "box" });
    out += rect(x, y, 4, ch, { cls: `f-${PIN_TONE[p.role] ?? "muted"}`, rx: 2 });
    out += t(x + 14, y + 17, p.n, { mono: true, size: 11, tone: "accent", b: true });
    out += t(x + 14, y + 32, p.name, { size: 12.5, b: true });
  });
  const H = y0 + rows * (ch + 8) + (d.note ? 22 : 0);
  if (d.note) out += t(x0, H - 6, d.note, { sub: true });
  return wrap(H, out, d.title ?? "Connector pins");
}

function waveform(d) {
  const n = d.cells.length, x0 = 116, cw = (W - 20 - x0) / n, rowH = 60, top = 34;
  let out = "";
  d.cells.forEach((c, j) => {
    if (cw >= 36 || j % 2 === 0) {
      const f = fit(c, cw - 2, 10.5, 8.5);
      out += t(x0 + j * cw + cw / 2, 18, f.text, { anchor: "middle", sub: true, mono: true, size: f.size });
    }
  });
  const gridBottom = top + d.signals.length * rowH - 14;
  for (let j = 0; j <= n; j++) out += line(x0 + j * cw, 26, x0 + j * cw, gridBottom, { thin: true });
  d.signals.forEach((s, i) => {
    const yHi = top + i * rowH, yLo = yHi + 36;
    out += t(x0 - 14, yHi + 23, s.name, { anchor: "end", b: true, size: 12 });
    const bits = s.bits.slice(0, n);
    let pts = [[x0, bits[0] === 0 ? yLo : yHi]];
    bits.forEach((b, j) => {
      const xa = x0 + j * cw, xm = xa + cw / 2, xe = xa + cw;
      if (b === "clk") {
        pts.push([xa, yLo], [xm, yLo], [xm, yHi], [xe, yHi]);
      } else {
        const y = b === 1 ? yHi : yLo;
        pts.push([xa, y], [xe, y]);
      }
    });
    out += `<polyline points="${pts.map(p => `${r2(p[0])},${p[1]}`).join(" ")}" class="ln ${i % 2 ? "s-accent2" : "s-accent"}" stroke-width="2.4"/>`;
    if (cw >= 24) bits.forEach((b, j) => {
      if (b === "clk") return;
      out += t(x0 + j * cw + cw / 2, b === 1 ? yHi - 5 : yLo + 15, b, { anchor: "middle", sub: true, mono: true, size: 10 });
    });
  });
  let y = gridBottom + 8;
  (d.marks ?? []).forEach((m, k) => {
    const x = x0 + m.at * cw;
    if (x < x0 - 1 || x > W - 18) return;
    out += line(x, 26, x, gridBottom, { tone: "warn", dash: true, thin: true });
    const yl = y + 14 + (k % 2) * 15, left = x > W / 2;
    out += t(left ? x - 5 : x + 5, yl, m.label, { anchor: left ? "end" : "start", size: 10.5, tone: "warn" });
  });
  if (d.marks?.length) y += 14 + ((d.marks.length > 1) ? 15 : 0);
  if (d.notes?.length) { y += 14; out += noteLines(d.notes, x0, y); y += d.notes.length * 16 - 14; }
  return wrap(y + 10, out, d.title ?? "Signal waveform");
}

function layers(d) {
  const two = d.stacks.length === 2, sw = two ? 320 : 340, sx = two ? [60, 540] : [(W - sw) / 2];
  const lh = 46, gap = 8, top = 30, count = Math.max(...d.stacks.map(s => s.layers.length));
  let out = "";
  d.stacks.forEach((s, i) => {
    if (two) out += t(sx[i] + sw / 2, top - 8, s.name, { anchor: "middle", b: true, tone: "accent" });
    s.layers.forEach((l, j) => {
      const y = top + 10 + j * (lh + gap);
      const f = fit(l.label, sw - 20, 13), fs = l.sub ? fit(l.sub, sw - 20, 10.5, 9) : null;
      out += box({ x: sx[i], y, w: sw, h: lh, title: f.text, size: f.size, sub: fs?.text });
      if (two && i === 0 && j < d.stacks[1].layers.length) {
        out += line(sx[0] + sw + 6, y + lh / 2, sx[1] - 6, y + lh / 2, { tone: "muted", dash: true, thin: true });
      }
    });
  });
  if (two) out += t(W / 2, top + 10 + count * (lh + gap) + 6, "dashed lines: peer layers talk to each other", { anchor: "middle", sub: true });
  const H = top + 10 + count * (lh + gap) + (two ? 18 : 0) + (d.note ? 24 : 0);
  if (d.note) out += t(W / 2, H - 6, d.note, { anchor: "middle", sub: true });
  return wrap(H, out, d.title ?? "Protocol layers");
}

const RENDER = { bus, tree, chain, link, packet, pins, waveform, layers };

/** Returns `<figure>` HTML for a protocol's diagram, or "" when it has none. */
export function renderDiagram(d) {
  if (!d || !RENDER[d.kind]) return "";
  return `<figure class="diagram">${RENDER[d.kind](d)}${d.title ? `<figcaption><b>${esc(d.title)}</b></figcaption>` : ""}</figure>`;
}
