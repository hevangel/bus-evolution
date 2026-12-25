// Router, navigation, search and the compare bar.
import { loadData, store, fam, theme, compare, on } from "./store.js";
import { esc, icon, matchesAll } from "./ui.js";
import { homeView, conceptsView, conceptView, protocolsView, protocolView, notFoundView } from "./views.js";
import { timelineRoot, mountChart, hideTip } from "./chart.js";
import { compareView, matrixView } from "./compare.js";

const app = document.getElementById("app");

function parse() {
  const raw = location.hash.replace(/^#\/?/, "");
  const [path, qs] = raw.split("?");
  return { parts: path.split("/").filter(Boolean).map(decodeURIComponent), params: new URLSearchParams(qs ?? "") };
}

function route() {
  const { parts, params } = parse();
  const [a, b, c] = parts;
  if (!a) return homeView();
  if (a === "concepts" && !b) return conceptsView();
  if (a === "concept" && b) return conceptView(b, c, params);
  if (a === "protocols" && !b) return protocolsView(params);
  if (a === "protocol" && b) return protocolView(b);
  if (a === "timeline") return { title: "Timeline", html: timelineRoot(), mount: root => mountChart(root) };
  if (a === "matrix") return matrixView(params);
  if (a === "compare") return compareView(params);
  return notFoundView("page", a);
}

let cleanup = null;
function render(keepScroll = false) {
  const y = window.scrollY;
  hideTip();
  if (typeof cleanup === "function") cleanup();
  cleanup = null;
  const v = route();
  app.innerHTML = v.html;
  document.title = v.title ? `${v.title} · Bus Evolution` : "Bus Evolution";
  const c = v.mount?.(app);
  if (typeof c === "function") cleanup = c;
  markNav();
  updateCompareUI();
  closeSearch();
  window.scrollTo(0, keepScroll ? y : 0);
}

function markNav() {
  const [a, b] = parse().parts;
  const key = a === "concept" || (a === "protocols" && b) ? "concepts" : a === "protocol" ? "protocols" : a ?? "home";
  document.querySelectorAll("[data-nav]").forEach(el => {
    const on = el.dataset.nav === key || (key === "protocols" && el.dataset.nav === "protocols");
    el.classList.toggle("active", on);
    if (on) el.setAttribute("aria-current", "page"); else el.removeAttribute("aria-current");
  });
}

// ---- compare bar and nav badge -------------------------------------------------------
function updateCompareUI() {
  const ids = compare.ids.filter(id => store.byId.has(id));
  const badge = document.getElementById("navCompare");
  badge.hidden = !ids.length;
  badge.textContent = ids.length;
  document.querySelectorAll("[data-compare]").forEach(cb => { cb.checked = compare.has(cb.dataset.compare); });
  const bar = document.getElementById("compareBar");
  bar.hidden = !ids.length;
  const at = location.hash.startsWith("#/compare");
  if (ids.length && !at) {
    bar.innerHTML = `<span class="names">${ids.length === 1 ? "one selected: " : ""}${ids.map(id => esc(store.byId.get(id).short)).join(" · ")}</span>
      <a class="btn sm primary" href="#/compare?ids=${ids.join(",")}" ${ids.length < 2 ? 'aria-disabled="true" style="pointer-events:none;opacity:.55"' : ""}>Compare${ids.length < 2 ? " (pick one more)" : ""}</a>
      <button type="button" class="btn sm" id="barClear">Clear</button>`;
    bar.querySelector("#barClear").addEventListener("click", () => compare.clear());
  } else bar.innerHTML = "";
}
on("compare", updateCompareUI);
// A refused pick still flips its checkbox, so put the boxes back before explaining why.
on("compare-full", () => { updateCompareUI(); toast(`Compare holds up to ${compare.max} protocols. Remove one first.`); });

let toastTimer;
function toast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 2400);
}

// ---- search ------------------------------------------------------------------------------
const input = document.getElementById("searchInput");
const box = document.getElementById("searchResults");
let results = [];
function closeSearch() { box.hidden = true; results = []; }
function runSearch() {
  const q = input.value.trim().toLowerCase();
  if (q.length < 2) { closeSearch(); return; }
  const text = p => [p.name, p.short, p.type, p.mentalModel, fam(p).label, ...Object.values(p.problems).map(e => e.approach + " " + e.summary)].join(" ");
  const ps = store.protocols.filter(p => matchesAll(text(p), q)).slice(0, 7);
  const cs = store.concepts.filter(c => matchesAll(`${c.title} ${c.question} ${c.short}`, q)).slice(0, 3);
  results = [
    ...cs.map(c => ({ href: `#/concept/${c.id}`, n: `${c.num}. ${c.title}`, d: c.question, g: "Chapters" })),
    ...ps.map(p => ({ href: `#/protocol/${p.id}`, n: p.name, d: `${p.year} · ${fam(p).label} · ${p.type}`, g: "Protocols" })),
  ];
  box.innerHTML = results.length
    ? results.map((r, i) => `${r.g && results[i - 1]?.g !== r.g ? `<div class="sr-group">${r.g}</div>` : ""}<a class="sr-item" href="${r.href}" data-i="${i}"><span class="n">${esc(r.n)}</span><span class="d">${esc(r.d)}</span></a>`).join("")
    : `<div class="sr-empty">Nothing matches “${esc(input.value)}”.</div>`;
  box.hidden = false;
  select(-1);
}
function select(i) {
  const items = [...box.querySelectorAll(".sr-item")];
  items.forEach(el => el.classList.remove("sel"));
  const el = items[i];
  if (el) { el.classList.add("sel"); el.scrollIntoView({ block: "nearest" }); }
}
input.addEventListener("input", runSearch);
input.addEventListener("focus", () => { if (input.value.trim().length >= 2) runSearch(); });
input.addEventListener("keydown", e => {
  const items = box.querySelectorAll(".sr-item").length;
  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    if (!items) return;
    e.preventDefault();
    const cur = [...box.querySelectorAll(".sr-item")].findIndex(el => el.classList.contains("sel"));
    select(e.key === "ArrowDown" ? (cur + 1) % items : (cur - 1 + items) % items);
  } else if (e.key === "Enter") {
    const sel = box.querySelector(".sr-item.sel") ?? box.querySelector(".sr-item");
    if (sel) { location.hash = sel.getAttribute("href").slice(1); input.blur(); }
  } else if (e.key === "Escape") { closeSearch(); input.blur(); }
});
document.addEventListener("click", e => { if (!e.target.closest("#search")) closeSearch(); });
document.addEventListener("keydown", e => {
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName) || document.activeElement?.isContentEditable;
  if (((e.key === "/" && !typing) || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k")) && !e.target.closest("[data-bit],[data-flip]")) {
    e.preventDefault(); input.focus(); input.select();
  }
});

// ---- theme ---------------------------------------------------------------------------------
const themeBtn = document.getElementById("themeToggle");
function paintThemeBtn() { themeBtn.setAttribute("aria-pressed", theme.get() === "light"); themeBtn.title = theme.get() === "light" ? "Switch to dark theme" : "Switch to light theme"; }
themeBtn.addEventListener("click", () => { theme.toggle(); paintThemeBtn(); });

// ---- boot -----------------------------------------------------------------------------------
window.addEventListener("hashchange", () => render());
window.addEventListener("be:refresh", () => render(true));
paintThemeBtn();

loadData().then(() => {
  render();
}).catch(err => {
  app.innerHTML = `<div class="panel error-box"><h1>The protocol data did not load</h1><p>The site reads its data with <code>fetch</code>, so it has to be opened through a web server rather than straight from the file system.</p><pre>${esc(err.message)}</pre><p><a class="btn" href="#/">Try again</a></p></div>`;
});
