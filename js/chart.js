// The bandwidth-over-time chart. One point per version of each protocol, a line through
// each speed ladder (lineages), colours by family. All points are ordinary links, so the
// chart works with the keyboard.
import { store, fam, aggOf, approx } from "./store.js";
import { esc, fmtRate } from "./ui.js";

const W = 920, H = 480, padL = 82, padR = 30, padT = 30, padB = 42;
const Y0 = 1960, Y1 = 2028;

const hidden = new Set();
let both = false;

function points() {
  const out = [];
  for (const p of store.protocols) {
    if (hidden.has(p.family)) continue;
    p.versions.forEach(v => out.push({
      p, v, year: v.year, rate: both ? aggOf(p, v) : v.oneWay,
      label: `${p.short} · ${v.label}`,
    }));
  }
  return out;
}

export function chartHTML() {
  const pts = points();
  const x = year => padL + ((year - Y0) / (Y1 - Y0)) * (W - padL - padR);
  const logs = pts.map(d => Math.log10(d.rate));
  const lo = Math.floor(Math.min(...logs)) - 0.15, hi = Math.ceil(Math.max(...logs)) + 0.15;
  const y = rate => H - padB - ((Math.log10(rate) - lo) / (hi - lo)) * (H - padT - padB);
  let g = "";
  for (let d = Math.ceil(lo); d <= Math.floor(hi); d++) {
    const py = y(10 ** d);
    g += `<line x1="${padL}" y1="${py}" x2="${W - padR}" y2="${py}" class="ln s-border thin dash"/>`;
    g += `<text x="${padL - 10}" y="${py + 4}" text-anchor="end" class="mono sub">${fmtRate(10 ** d)}</text>`;
  }
  for (let yr = 1960; yr <= 2025; yr += 10) {
    g += `<line x1="${x(yr)}" y1="${padT}" x2="${x(yr)}" y2="${H - padB}" class="ln s-border thin o45"/>`;
    g += `<text x="${x(yr)}" y="${H - 16}" text-anchor="middle" class="mono sub">${yr}</text>`;
  }

  // lines through ladders: heavier where one ladder spans pages (ISA to PCIe), fainter where
  // it stays inside one protocol's own versions; each segment in the earlier protocol's colour
  const lineages = new Map();
  for (const p of store.protocols) if (p.lineage && !hidden.has(p.family)) {
    if (!lineages.has(p.lineage)) lineages.set(p.lineage, []);
    lineages.get(p.lineage).push(...p.versions.map(v => ({ p, v, year: v.year, rate: both ? aggOf(p, v) : v.oneWay })));
  }
  for (const arr of lineages.values()) {
    if (arr.length < 2) continue;
    arr.sort((a, b) => a.year - b.year || a.rate - b.rate);
    for (let i = 1; i < arr.length; i++) {
      const a = arr[i - 1], b = arr[i];
      if (a.year === b.year && a.rate === b.rate) continue;
      const within = a.p.id === b.p.id && a.p.lineage === a.p.id;
      g += `<line x1="${x(a.year)}" y1="${y(a.rate)}" x2="${x(b.year)}" y2="${y(b.rate)}" stroke="${fam(a.p).color}" stroke-width="${within ? 1.5 : 2.5}" opacity="${within ? 0.42 : 0.8}"/>`;
    }
  }

  // Labels for the guided-path protocols go on top of everything. Each one takes the first
  // spot that hides no other point, and settles for one that hides no other label.
  const placed = [], dots = pts.map(d => [x(d.year), y(d.rate)]);
  let labels = "";
  const overlaps = (a, b) => !(a.x > b.x + b.w || a.x + a.w < b.x || a.y > b.y + b.h || a.y + a.h < b.y);
  const covers = (r, px, py) => px > r.x - 7 && px < r.x + r.w + 7 && py > r.y - 7 && py < r.y + r.h + 7;
  pts.forEach((d, index) => {
    const cx = dots[index][0], cy = dots[index][1], color = fam(d.p).color;
    const tip = `<b>${esc(d.p.name)}</b><span class="mono">${esc(d.v.label)}</span><br>${d.year} · ${approx(d.p) ? "about " : ""}${fmtRate(d.rate)} ${d.v.asymmetric && both ? "the faster direction" : d.p.duplex === "full" && both ? "both directions" : d.p.duplex === "full" ? "each way" : "total"}<br><span class="muted">click to open</span>`;
    g += `<a class="pt" href="#/protocol/${d.p.id}" data-tip="${esc(tip)}" aria-label="${esc(d.label)}, ${d.year}, ${fmtRate(d.rate)}"><circle cx="${cx}" cy="${cy}" r="5.5" fill="${color}" stroke="var(--card)" stroke-width="1.5"/></a>`;
    if (!d.p.core || d.v !== d.p.versions[d.p.versions.length - 1]) return;
    const tw = d.p.short.length * 6.6 + 4;
    const spots = [[10, 4], [10, 16], [-tw - 10, 4], [-tw - 10, 16], [2, -11], [2, 21], [14, -20], [14, 33], [-tw - 14, -20], [-tw - 14, 33], [24, 10], [-tw - 24, 10], [8, -30], [8, 43], [-tw - 8, -30], [-tw - 8, 43]];
    for (const strict of [true, false]) {
      const spot = spots
        .map(([dx, dy]) => ({ dx, dy, r: { x: cx + dx - 3, y: cy + dy - 11, w: tw, h: 14 } }))
        .find(s => s.r.x >= padL && s.r.x + s.r.w <= W - padR && s.r.y >= padT
          && !placed.some(o => overlaps(s.r, o))
          && (!strict || !dots.some(([px, py], i) => i !== index && covers(s.r, px, py))));
      if (!spot) continue;
      placed.push(spot.r);
      labels += `<text x="${cx + spot.dx}" y="${cy + spot.dy}" class="pt-label" style="fill:${color}">${esc(d.p.short)}</text>`;
      break;
    }
  });
  g += labels;

  const legend = store.meta.families.map(f => {
    const n = store.protocols.filter(p => p.family === f.id).length;
    if (!n) return "";
    return `<button type="button" class="chip ${hidden.has(f.id) ? "off" : ""}" data-fam="${f.id}" style="--fam:${f.color}" aria-pressed="${!hidden.has(f.id)}"><span class="dot"></span>${esc(f.label)} <span class="k">${n}</span></button>`;
  }).join("");

  return {
    html: `
      <div class="section-head"><div><div class="eyebrow">Timeline</div><h1>Line rate over time</h1>
        <p class="lede">Every point is one version of a protocol, plotted in the year it appeared, on a decimal log scale. Thin lines follow one protocol's own versions; heavy lines follow ladders that span pages, such as the PC slot from ISA to PCIe.</p></div>
        <label class="chip"><input type="checkbox" id="chBoth" ${both ? "checked" : ""}/> both directions added together</label></div>
      <div class="timeline-wrap" id="chWrap"><svg class="dg" id="chSvg" viewBox="0 0 ${W} ${H}" role="group" aria-label="Line rate of each protocol version against year">${g}</svg></div>
      <div class="legend" id="chLegend">${legend}</div>
      <p class="hint">Hover or focus a point for details; click to open the protocol. The checkbox counts full-duplex links in both directions, so a PCIe x16 link doubles and a shared bus does not. Links whose two directions differ, such as DSL or PON, stay at their faster direction.</p>`,
  };
}

let tip = null;
function getTip() {
  if (!tip || !tip.isConnected) {
    tip = document.createElement("div");
    tip.className = "tt";
    tip.hidden = true;
    document.body.appendChild(tip);
  }
  return tip;
}
export const hideTip = () => { if (tip) tip.hidden = true; };

export function mountChart(root) {
  const tipEl = getTip();
  const show = e => {
    const a = e.currentTarget;
    tipEl.innerHTML = a.dataset.tip;
    tipEl.hidden = false;
    const r = a.getBoundingClientRect();
    const vw = window.innerWidth, vh = window.innerHeight;
    let left = r.right + 10, top = r.top - 8;
    if (left + tipEl.offsetWidth > vw - 8) left = r.left - tipEl.offsetWidth - 10;
    if (top + tipEl.offsetHeight > vh - 8) top = vh - tipEl.offsetHeight - 8;
    tipEl.style.left = Math.max(8, left) + "px";
    tipEl.style.top = Math.max(8, top) + "px";
  };
  const hide = () => { tipEl.hidden = true; };
  root.querySelectorAll("a.pt").forEach(a => {
    a.addEventListener("mouseenter", show);
    a.addEventListener("focus", show);
    a.addEventListener("mouseleave", hide);
    a.addEventListener("blur", hide);
  });
  root.querySelectorAll("[data-fam]").forEach(b => b.addEventListener("click", () => {
    const id = b.dataset.fam;
    if (hidden.has(id)) hidden.delete(id); else hidden.add(id);
    redraw(root);
  }));
  const bothBox = root.querySelector("#chBoth");
  if (bothBox) bothBox.addEventListener("change", () => { both = bothBox.checked; redraw(root); });
}

function redraw(root) {
  hideTip();
  const wrap = root.querySelector("#timeline-root") ?? root;
  wrap.innerHTML = chartHTML().html;
  mountChart(wrap);
}
export const timelineRoot = () => `<div id="timeline-root">${chartHTML().html}</div>`;
