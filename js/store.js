// Loads every data file at run time and keeps the small amount of state that
// has to survive navigation: theme, visited protocols, compare selection.
import { esc } from "./ui.js";

export const PROBLEMS = ["physical", "framing", "topology", "access", "discovery", "flow", "error", "timing", "tunneling", "software"];

export const store = {
  protocols: [], byId: new Map(), families: new Map(), meta: null,
  concepts: [], conceptById: new Map(), legacy: null,
};

export async function loadData() {
  const get = async path => {
    const r = await fetch(path, { cache: "no-cache" });
    if (!r.ok) throw new Error(`${path} returned HTTP ${r.status}`);
    return r.json();
  };
  const [meta, concepts, index, legacy] = await Promise.all([
    get("data/families.json"), get("data/concepts.json"), get("data/protocols/index.json"), get("data/legacy_compare.json"),
  ]);
  store.meta = meta;
  store.concepts = concepts.concepts;
  store.legacy = legacy;
  meta.families.forEach(f => store.families.set(f.id, f));
  store.concepts.forEach(c => store.conceptById.set(c.id, c));
  const list = await Promise.all(index.protocols.map(f => get("data/protocols/" + f)));
  list.sort((a, b) => a.year - b.year || a.name.localeCompare(b.name));
  store.protocols = list;
  list.forEach(p => store.byId.set(p.id, p));
}

const MEMO = {};
export function labelOf(group, id) {
  if (!MEMO[group]) MEMO[group] = Object.fromEntries(store.meta[group].map(x => [x.id, x.label]));
  return MEMO[group][id] ?? id;
}
export const fam = p => store.families.get(p.family);
export const concept = id => store.conceptById.get(id);
export const firstV = p => p.versions[0];
export const lastV = p => p.versions[p.versions.length - 1];
/** Both directions added together. An asymmetric version (V.90, ADSL, GPON, GMSL) counts only its stated, faster direction. */
export const aggOf = (p, v) => ((v.duplex ?? p.duplex) === "full" && !v.asymmetric ? 2 : 1) * v.oneWay;
/** How to qualify a rate: "each way", "total", or "the faster direction" for an asymmetric version. */
export const dirWord = (p, v = lastV(p)) => (v?.asymmetric ? "the faster direction" : p.duplex === "full" ? "each way" : "total");
/** True for protocols with no inherent speed, where the numbers describe one example configuration. */
export const approx = p => /^implementation-defined/i.test(p.bandwidth?.note ?? "");
/** "128 Gb/s in 2010 → 256 Gb/s in 2017"; a protocol that never sped up says so once. */
export const rateSpan = (p, withYears = true) => {
  const a = firstV(p), b = lastV(p), about = approx(p) ? "about " : "", yr = v => (withYears ? ` in ${v.year}` : "");
  if (a === b) return `${about}${fmt(a.oneWay)}${yr(a)}, ${dirWord(p, a)}`;
  if (dirWord(p, a) === dirWord(p, b)) return `${about}${fmt(a.oneWay)}${yr(a)} → ${fmt(b.oneWay)}${yr(b)}, ${dirWord(p, b)}`;
  return `${about}${fmt(a.oneWay)}${yr(a)}, ${dirWord(p, a)} → ${fmt(b.oneWay)}${yr(b)}, ${dirWord(p, b)}`;
};
const fmt = mb => {
  const r = Number(mb);
  if (r < 0.001) return Math.round(r * 1e6) + " b/s";
  if (r < 1) return Math.round(r * 1000) + " kb/s";
  if (r < 1000) return (r >= 10 ? r.toFixed(1) : r.toFixed(2)).replace(/\.0+$/, "") + " Mb/s";
  if (r < 1e6) return (r / 1000).toFixed(r / 1000 >= 100 ? 0 : 2).replace(/\.0+$/, "") + " Gb/s";
  return (r / 1e6).toFixed(1) + " Tb/s";
};

export const protocolsUsing = (problem, approach) => store.protocols.filter(p => p.problems?.[problem]?.approach === approach);

/** Protocols a concept page should send the reader to, most useful first. */
export function coreProtocols(problem) {
  const c = concept(problem);
  if (c?.readNext?.length) return c.readNext.map(r => store.byId.get(r.id)).filter(Boolean);
  return store.protocols.filter(p => p.core).slice(0, 6);
}

// ---- events ----------------------------------------------------------------------
const listeners = new Map();
export const on = (evt, fn) => { if (!listeners.has(evt)) listeners.set(evt, new Set()); listeners.get(evt).add(fn); };
export const emit = (evt, data) => (listeners.get(evt) ?? []).forEach(fn => fn(data));
/** Ask the router to render the current route again, keeping the scroll position. */
export const refresh = () => window.dispatchEvent(new CustomEvent("be:refresh"));

// ---- persistence --------------------------------------------------------------------
const KEY = { theme: "be-theme", visited: "be-visited", compare: "be-compare" };
const readJSON = (k, fallback) => { try { return JSON.parse(localStorage.getItem(k)) ?? fallback; } catch { return fallback; } };
const writeJSON = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage unavailable */ } };

export const theme = {
  get: () => document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark",
  init() {
    const saved = localStorage.getItem(KEY.theme);
    const t = saved || (window.matchMedia?.("(prefers-color-scheme: light)").matches ? "light" : "dark");
    document.documentElement.setAttribute("data-theme", t);
  },
  toggle() {
    const t = this.get() === "light" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", t);
    try { localStorage.setItem(KEY.theme, t); } catch { /* ignore */ }
    emit("theme", t);
  },
};

export const progress = {
  all() { return readJSON(KEY.visited, {}); },
  has: id => Object.prototype.hasOwnProperty.call(progress.all(), id),
  count() { return Object.keys(this.all()).filter(id => store.byId.has(id)).length; },
  mark(id) { const v = this.all(); v[id] = Date.now(); writeJSON(KEY.visited, v); emit("visited", id); },
  last() {
    const v = this.all();
    let best = null;
    for (const id of Object.keys(v)) if (store.byId.has(id) && (!best || v[id] > v[best])) best = id;
    return best ? store.byId.get(best) : null;
  },
  clear() { writeJSON(KEY.visited, {}); emit("visited", null); },
};

export const compare = {
  max: 4,
  ids: readJSON(KEY.compare, []).filter(id => typeof id === "string"),
  has(id) { return this.ids.includes(id); },
  toggle(id) {
    if (this.ids.includes(id)) this.ids = this.ids.filter(x => x !== id);
    else if (this.ids.length >= this.max) { emit("compare-full"); return; }
    else this.ids = [...this.ids, id];
    writeJSON(KEY.compare, this.ids);
    emit("compare", this.ids);
  },
  remove(id) { if (this.ids.includes(id)) this.toggle(id); },
  clear() { this.ids = []; writeJSON(KEY.compare, []); emit("compare", []); },
};

/** A link to a protocol, safe for ids that might not exist. */
export const plink = id => store.byId.has(id) ? `<a href="#/protocol/${esc(id)}">${esc(store.byId.get(id).short)}</a>` : esc(id);
