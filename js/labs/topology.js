// Chapter 3 — Topology and addressing.
import { svg, t, line, rect, box, btn, slider, select, stat, explain, bindSlider, bindClick, bindSelect } from "./core.js";

// ---------------------------------------------------------------------------
// Topology playground. One drawing, six topologies. Click a link or a node to
// take it down and see which pairs can still reach each other.
// ---------------------------------------------------------------------------
const KINDS = [
  { id: "p2p", label: "Point-to-point" },
  { id: "bus", label: "Shared bus" },
  { id: "chain", label: "Daisy chain" },
  { id: "switched", label: "Switched star" },
  { id: "ring", label: "Ring" },
  { id: "mesh", label: "Mesh" },
];

function build(kind, n, cutX) {
  const nodes = [...Array(n)].map((_, i) => ({ id: "n" + i, down: false }));
  const sw = { id: "S", down: false };
  const pos = {};
  const cx = 460, cy = 150, R = 112;
  if (kind === "bus") {
    nodes.forEach((nd, i) => { pos[nd.id] = [200 + (i * 520) / Math.max(1, n - 1), 214]; });
    pos.busY = 112;
  } else if (kind === "chain") {
    nodes.forEach((nd, i) => { pos[nd.id] = [170 + (i * 580) / Math.max(1, n - 1), 150]; });
  } else if (kind === "switched") {
    pos.S = [cx, cy];
    nodes.forEach((nd, i) => { const a = -Math.PI / 2 + (i * 2 * Math.PI) / n; pos[nd.id] = [cx + Math.cos(a) * (R + 36), cy + Math.sin(a) * (R + 36)]; });
  } else {
    nodes.forEach((nd, i) => { const a = -Math.PI / 2 + (i * 2 * Math.PI) / n; pos[nd.id] = [cx + Math.cos(a) * R, cy + Math.sin(a) * R]; });
  }
  const links = [];
  const seg = n > 1 ? [...Array(n - 1)].map((_, i) => ["n" + i, "n" + (i + 1)]) : [];
  if (kind === "p2p") links.push({ a: "n0", b: "n1", key: "l0" });
  if (kind === "bus") nodes.forEach(nd => links.push({ a: "BUS", b: nd.id, key: "t" + nd.id }));
  if (kind === "chain") seg.forEach(([a, b], i) => links.push({ a, b, key: "l" + i }));
  if (kind === "switched") nodes.forEach(nd => links.push({ a: "S", b: nd.id, key: "s" + nd.id }));
  if (kind === "ring") { seg.forEach(([a, b], i) => links.push({ a, b, key: "l" + i })); links.push({ a: "n" + (n - 1), b: "n0", key: "loop" }); }
  if (kind === "mesh") nodes.forEach((a, i) => nodes.slice(i + 1).forEach(b => links.push({ a: a.id, b: b.id, key: "m" + a.id + b.id })));
  // which parts of the shared bus each tap reaches: a cut at cutX splits it
  return { nodes, sw, pos, links };
}

function reach(kind, g, down) {
  const adj = new Map();
  const add = (a, b) => { if (!adj.has(a)) adj.set(a, new Set()); adj.get(a).add(b); };
  const alive = id => !down.has(id);
  if (kind === "bus") {
    const live = g.nodes.filter(nd => alive(nd.id));
    const cut = down.get("BUS");                     // a cut splits the medium at this x position
    for (const x of live) for (const y of live) {
      const px = g.pos[x.id][0], py = g.pos[y.id][0];
      if (cut !== undefined && (px < cut) !== (py < cut)) continue;
      add(x.id, y.id);
    }
    return adj;
  }
  for (const l of g.links) {
    if (down.has(l.key) || !alive(l.a) || !alive(l.b)) continue;
    add(l.a, l.b); add(l.b, l.a);
  }
  return adj;
}

const topo = {
  id: "topo",
  title: "Topology playground",
  blurb: "Six ways to connect the same devices. Cut a link and see who is left talking.",
  state: () => ({ kind: "bus", n: 5, down: new Map() }),
  view(s) {
    const n = s.kind === "p2p" ? 2 : s.n;
    const g = build(s.kind, n);
    const down = s.down;
    const adj = reach(s.kind, g, down);
    const pairs = (n * (n - 1)) / 2;
    let cut = 0;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const ok = adj.get("n" + i)?.has("n" + j);
      if (!ok) cut++;
    }
    const isolated = g.nodes.filter(nd => ![...Array(n)].some((_, j) => j !== +nd.id.slice(1) && (adj.get(nd.id)?.has("n" + j) || adj.get("n" + j)?.has(nd.id)))).length;
    const wireCount = s.kind === "bus" ? 1 : s.kind === "switched" ? n : s.kind === "mesh" ? pairs : s.kind === "ring" ? n : Math.max(1, n - 1);
    const d = n => (down.has(n) ? "err" : "ok");
    let out = "";
    const boxAt = (id, label, sub) => {
      const [x, y] = g.pos[id];
      return box({ x: x - 36, y: y - 19, w: 72, h: 38, title: label, sub, tone: d(id), dash: down.has(id), size: 12, attrs: `class="hit" data-node="${id}"` });
    };
    if (s.kind === "bus") {
      const cutX = down.get("BUS");
      const busLabel = y => `<line x1="120" y1="${y}" x2="800" y2="${y}" class="ln s-transparent" stroke-width="22" data-bus="1"/>`;
      if (cutX !== undefined && cutX > 120 && cutX < 800) {
        out += line(120, g.pos.busY, cutX - 7, g.pos.busY, { tone: "accent", w: 6 }) + line(cutX + 7, g.pos.busY, 800, g.pos.busY, { tone: "accent", w: 6 });
        out += line(cutX - 7, g.pos.busY - 8, cutX + 7, g.pos.busY + 8, { tone: "err", w: 3 }) + line(cutX - 7, g.pos.busY + 8, cutX + 7, g.pos.busY - 8, { tone: "err", w: 3 });
        out += t(460, g.pos.busY - 12, `medium cut at x = ${Math.round(cutX)}: devices on opposite sides cannot reach each other`, { anchor: "middle", sub: true, tone: "err" });
      } else {
        out += line(120, g.pos.busY, 800, g.pos.busY, { tone: "accent", w: 6 });
        out += t(460, g.pos.busY - 12, "one shared medium: click it to cut it where you click", { anchor: "middle", sub: true, tone: "accent" });
      }
      out += busLabel(g.pos.busY);
      g.nodes.forEach((nd, i) => {
        out += line(g.pos[nd.id][0], g.pos.busY, g.pos[nd.id][0], g.pos[nd.id][1] - 19, { tone: d(nd.id), w: 2.5, dash: down.has(nd.id) });
        out += `<line x1="${g.pos[nd.id][0]}" y1="${g.pos.busY}" x2="${g.pos[nd.id][0]}" y2="${g.pos[nd.id][1] - 19}" class="ln s-transparent" stroke-width="16" data-node="${nd.id}"/>`;
        out += boxAt(nd.id, "Device " + (i + 1), nd.id === "n0" ? "controller" : undefined);
      });
    } else if (s.kind === "switched") {
      g.links.forEach(l => {
        const a = g.pos[l.a], b = g.pos[l.b], dead = down.has(l.key) || down.has(l.a) || down.has(l.b);
        out += line(a[0], a[1], b[0], b[1], { tone: dead ? "err" : "accent", dash: dead });
        out += `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" class="ln s-transparent" stroke-width="16" data-link="${l.key}"/>`;
      });
      out += box({ x: g.pos.S[0] - 48, y: g.pos.S[1] - 24, w: 96, h: 48, title: "Switch", sub: "n − 1 ports", tone: d("S"), dash: down.has("S"), size: 12.5, attrs: `class="hit" data-node="S"` });
      g.nodes.forEach((nd, i) => { out += boxAt(nd.id, "Device " + (i + 1)); });
    } else {
      g.links.forEach(l => {
        const a = g.pos[l.a], b = g.pos[l.b], dead = down.has(l.key) || down.has(l.a) || down.has(l.b);
        out += line(a[0], a[1], b[0], b[1], { tone: dead ? "err" : "accent", dash: dead });
        out += `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" class="ln s-transparent" stroke-width="16" data-link="${l.key}"/>`;
      });
      g.nodes.forEach((nd, i) => { out += boxAt(nd.id, "Device " + (i + 1)); });
    }
    const survives = (() => {
      // survives any single failure if every one-out case leaves all pairs connected
      const all = s.kind === "bus" ? ["BUS", ...g.nodes.map(nd => nd.id)] : [...g.links.map(l => l.key), ...g.nodes.map(nd => nd.id)];
      return all.every(x => { const a = reach(s.kind, g, new Map([[x, x === "BUS" ? 500 : true]])); return pairsOk(a, n); });
    })();
    return {
      toolbar: [
        ...KINDS.map(k => btn("tp" + k.id, k.label, { cls: k.id === s.kind ? "active btn sm" : "btn sm" })),
        slider("tpN", "Devices", s.n, 3, 8, 1),
        btn("tpFix", "Repair all", { cls: "btn sm" }),
        stat(`${wireCount} link${wireCount === 1 ? "" : "s"} · ${cut} of ${pairs} pairs cut off · ${isolated} isolated`, cut ? "bad" : "good"),
      ].join(""),
      stage: svg(300, out, "Topology with clickable links and nodes"),
      note: survives
        ? "This topology keeps every device reachable after <b>any single link failure</b>."
        : s.kind === "mesh"
          ? `A full mesh of ${n} devices keeps talking until ${n - 1} links fail. It costs ${pairs} links for ${n} devices.`
          : "Some single failures split this network. Try clicking a link, or the switch itself.",
      explain: [
        { tag: "Try this", html: "Pick <strong>Ring</strong> and cut one link: nothing is lost. Cut a second and the ring splits. In <strong>Switched star</strong>, one dead link costs one device, but click the <strong>switch</strong> and everything is gone. On a <strong>shared bus</strong>, click the medium itself to cut it where you click." },
        { tag: "What a topology buys", html: "Wires against resilience against hop count. A shared bus is one wire and no redundancy; a mesh is n(n−1)/2 wires and total redundancy. Everything else is a compromise: the PC slot chose a bus, USB a tree of point-to-point links, Ethernet moved from a shared cable to a tree of switched links, and AI clusters went to meshes." },
        { tag: "Addresses make it work", html: "A topology only carries data if each node can be named: a pin strap for a two-device link, one of 112 I²C addresses, a slot number, a 48-bit MAC, or a bus, device and function." },
      ],
    };
  },
  wire(root, s, ctx) {
    KINDS.forEach(k => bindClick(root, "tp" + k.id, () => { s.kind = k.id; s.down = new Map(); ctx.rebuild(); }));
    bindClick(root, "tpFix", () => { s.down = new Map(); ctx.rebuild(); });
    bindSlider(root, "tpN", "n", ctx, v => { s.down = new Map(); return +v; });
    const flip = (map, key, val = true) => { if (map.has(key)) map.delete(key); else map.set(key, val); };
    root.querySelectorAll("[data-link]").forEach(el => el.addEventListener("click", () => { flip(s.down, el.dataset.link); ctx.rebuild(); }));
    root.querySelectorAll("[data-node]").forEach(el => el.addEventListener("click", () => { flip(s.down, el.dataset.node); ctx.rebuild(); }));
    root.querySelectorAll("[data-bus]").forEach(el => el.addEventListener("click", e => {
      // The click cannot go through the hit line if the medium is already cut; toggling is done by the visible line.
      const r = el.ownerSVGElement.getBoundingClientRect();
      const x = ((e.clientX - r.left) / r.width) * 920;
      s.down = new Map([["BUS", Math.round(x)]]);
      ctx.rebuild();
    }));
  },
};
const pairsOk = (adj, n) => { for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (!adj.get("n" + i)?.has("n" + j)) return false; return true; };

export const topologyLabs = [topo];
