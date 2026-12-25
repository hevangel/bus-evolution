// Lab framework. A lab is { id, title, blurb, state, view, wire }:
//   state()            -> initial state object
//   view(s)            -> { toolbar, stage, note, explain } as HTML strings
//   wire(root, s, ctx) -> attach event listeners
// ctx.draw() redraws everything except the toolbar controls, so a slider that
// is being dragged is never replaced mid-drag; spans marked data-live inside
// the toolbar are refreshed in place. ctx.rebuild() redraws everything.
import { wrap } from "../svg.js";
import { esc } from "../ui.js";

export { t, line, arrow, elbowArrow, box, rect, poly, W } from "../svg.js";

export const svg = (h, inner, label = "Interactive diagram") => wrap(h, inner, label, "lab-svg");
export const btn = (id, label, o = {}) =>
  `<button type="button" id="${id}" class="${o.cls ?? ""}${o.active ? " active" : ""}"${o.title ? ` title="${esc(o.title)}"` : ""}${o.disabled ? " disabled" : ""}>${label}</button>`;
const num = (v, dec) => (+v).toFixed(dec).replace(/\.0+$/, "").replace(/(\.\d*?)0+$/, "$1");
export const slider = (id, label, value, min, max, step, unit = "", dec = 0) =>
  `<label class="lab-slider">${label}: <strong data-live>${num(value, dec)}${unit}</strong>` +
  `<input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${value}" aria-label="${esc(label)}"/></label>`;
export const select = (id, label, options, value) =>
  `<label class="lab-slider">${label}: <select id="${id}">${options.map(o => `<option value="${o.v}"${String(o.v) === String(value) ? " selected" : ""}>${esc(o.n)}</option>`).join("")}</select></label>`;
export const stat = (html, cls = "") => `<span class="lab-stat ${cls}" data-live>${html}</span>`;
export const sep = () => `<span class="sep"></span>`;
export const explain = items => items?.length
  ? `<div class="lab-explain">${items.map(i => `<div class="explain-box"><div class="etag">${esc(i.tag)}</div><p>${i.html}</p></div>`).join("")}</div>` : "";

export function bindSlider(root, id, key, ctx, map = v => +v) {
  const el = root.querySelector("#" + id);
  if (el) el.addEventListener("input", () => { ctx.state[key] = map(el.value); ctx.draw(); });
}
export function bindSelect(root, id, key, ctx, map = v => v) {
  const el = root.querySelector("#" + id);
  if (el) el.addEventListener("change", () => { ctx.state[key] = map(el.value); ctx.rebuild(); });
}
export function bindClick(root, id, fn) {
  const el = root.querySelector("#" + id);
  if (el) el.addEventListener("click", fn);
}
/** Run `fn(sel, element)` for every element matching sel under root. */
export function each(root, sel, fn) {
  root.querySelectorAll(sel).forEach(el => fn(sel, el));
}

export function mountLab(root, lab, state) {
  const s = state ?? lab.state?.() ?? {};
  const ctx = { state: s, lab };
  const paint = () => {
    const v = lab.view(s);
    const stage = root.querySelector(".lab-stage");
    if (stage) stage.innerHTML = v.stage;
    const note = root.querySelector(".lab-note");
    if (note) { note.innerHTML = v.note ?? ""; note.hidden = !v.note; }
    const ex = root.querySelector(".lab-explain");
    if (ex) ex.innerHTML = explain(v.explain);
    const tpl = document.createElement("template");
    tpl.innerHTML = `<div>${v.toolbar}</div>`;
    const fresh = tpl.content.querySelectorAll("[data-live]");
    root.querySelectorAll(".lab-toolbar [data-live]").forEach((el, i) => {
      if (!fresh[i]) return;
      el.innerHTML = fresh[i].innerHTML;
      el.className = fresh[i].className;
    });
  };
  ctx.draw = paint;
  ctx.rebuild = () => mountLab(root, lab, s);
  const v = lab.view(s);
  root.innerHTML =
    `<div class="lab-toolbar">${v.toolbar}</div><div class="lab-stage">${v.stage}</div>` +
    `<div class="lab-note"${v.note ? "" : " hidden"}>${v.note ?? ""}</div>${explain(v.explain)}`;
  lab.wire?.(root, s, ctx);
  return ctx;
}

/** <pre> block with a copy button, for showing command output in a lab. */
export const codeBlock = (text, label = "Output") =>
  `<div class="codeblock"><div class="codehead">${esc(label)}</div><pre>${esc(text)}</pre></div>`;
