// The compare page and the concept matrix.
import { store, fam, concept, firstV, lastV, labelOf, approx, dirWord, compare as cmpState, PROBLEMS } from "./store.js";
import { esc, md, fmtRate, icon } from "./ui.js";

const rate = p => `${approx(p) ? "about " : ""}${fmtRate(firstV(p).oneWay)} <span class="muted">${dirWord(p, firstV(p))}</span>`;

// ---------------------------------------------------------------------------
// Compare: a shareable table of up to four protocols.
// ---------------------------------------------------------------------------
export function compareView(params) {
  const ids = [...new Set((params.get("ids") ?? cmpState.ids.join(",")).split(",").map(s => s.trim()).filter(id => store.byId.has(id)))].slice(0, 4);
  const showProblems = params.get("problems") !== "0", showProse = params.get("prose") === "1";
  const list = ids.map(id => store.byId.get(id));
  // Ids are plain slugs, so the commas can stay literal and the address stays readable.
  const url = (ids2, p = showProblems, pr = showProse) =>
    `#/compare?ids=${ids2.join(",")}${p ? "" : "&problems=0"}${pr ? "&prose=1" : ""}`;
  const optGroups = store.meta.families.map(f => {
    const ps = store.protocols.filter(p => p.family === f.id && !ids.includes(p.id));
    return ps.length ? `<optgroup label="${esc(f.label)}">${ps.map(p => `<option value="${p.id}">${esc(p.name)} (${p.year})</option>`).join("")}</optgroup>` : "";
  }).join("");
  const quick = store.protocols.filter(p => p.core && !ids.includes(p.id)).slice(0, 12);

  const groups = [
    ["Basics", [
      ["Introduced", p => String(p.year)],
      ["Rate at introduction", rate],
      ["Fastest version", p => `${lastV(p).year} · ${esc(lastV(p).label)}`],
      ["Topology", p => labelOf("topologies", p.topology)],
      ["Signalling", p => `${labelOf("signaling", p.signaling)} on ${p.media.map(m => labelOf("media", m)).join(" or ").toLowerCase()}`],
      ["Where it lives", p => p.domains.map(d => labelOf("domains", d)).join(", ")],
      ["Width", p => esc(p.width)],
      ["Status", p => `<span class="status s-${p.status}">${labelOf("statuses", p.status)}</span> <span class="muted">${esc(p.statusNote)}</span>`],
    ]],
    ...(showProblems ? [["The ten problems", PROBLEMS.map(pid => [concept(pid).title, p => {
      const e = p.problems[pid];
      return `<a class="approach" href="#/concept/${pid}">${esc(e.approach)}</a><p>${md(e.summary)}</p>`;
    }])]] : []),
    ...(showProse ? [["Why it exists and what it cost", [
      ["Why it was invented", p => md(p.whyInvented)],
      ["Core trade-off", p => md(p.coreTradeoff)],
      ["Why it still matters", p => md(p.aiAngle)],
      ["Pins and connector", p => md(p.pins)],
      ["What it fixed", p => md(p.solved)],
      ["How it aged", p => md(p.aged)],
    ]]] : []),
  ];

  let table = "";
  if (list.length) {
    table = `<div class="tbl-wrap"><table class="tbl compare-table"><thead><tr><th class="row"></th>${list.map(p => {
      const f = fam(p);
      return `<th><span class="fam" style="--fam:${f.color}"><a href="#/protocol/${p.id}">${esc(p.name)}</a></span><button type="button" class="icon-btn rm" data-rm="${p.id}" title="Remove ${esc(p.short)}" aria-label="Remove ${esc(p.short)}">${icon("x")}</button></th>`;
    }).join("")}</tr></thead><tbody>` +
      groups.map(([g, rows]) => `<tr class="grp"><th class="row" colspan="${list.length + 1}">${g}</th></tr>` +
        rows.map(([label, fn]) => `<tr><th class="row">${label}</th>${list.map(p => `<td>${fn(p)}</td>`).join("")}</tr>`).join("")).join("") +
      `</tbody></table></div>`;
  }

  return {
    title: "Compare",
    html: `
      <div class="section-head"><div><div class="eyebrow">Side by side</div><h1>Compare protocols</h1>
        <p class="lede">Up to four at a time, by the questions they answer. The selection lives in the address, so a comparison can be bookmarked or shared.</p></div>
        <div class="picker">${list.length < 4 ? `<label class="lab-slider">Add: <select id="cmpAdd"><option value="">choose a protocol…</option>${optGroups}</select></label>` : ""}
          <label class="chip"><input type="checkbox" id="cmpProblems" ${showProblems ? "checked" : ""}/> ten problems</label>
          <label class="chip"><input type="checkbox" id="cmpProse" ${showProse ? "checked" : ""}/> why and what it cost</label></div></div>
      ${list.length < 2 ? `<div class="panel"><p><strong>Pick at least two protocols.</strong> Tick <em>Compare</em> on any protocol card, or start from one of these:</p><div class="quick">${quick.map(p => `<a class="chip" href="#/compare?ids=${[...ids, p.id].join(",")}">${esc(p.short)}</a>`).join("")}</div></div>` : ""}
      ${table}
      <p class="hint">Tick <em>Compare</em> on protocol cards anywhere in the site to build a selection; the bar at the bottom of the page brings you here.</p>`,
    mount(root) {
      const add = root.querySelector("#cmpAdd");
      if (add) add.addEventListener("change", () => { if (add.value) location.hash = url([...ids, add.value]); });
      root.querySelectorAll("[data-rm]").forEach(b => b.addEventListener("click", () => {
        const rest = ids.filter(id => id !== b.dataset.rm);
        if (cmpState.has(b.dataset.rm)) cmpState.remove(b.dataset.rm);
        location.hash = rest.length ? url(rest) : "#/protocols";
      }));
      const pb = root.querySelector("#cmpProblems"), sb = root.querySelector("#cmpProse");
      if (pb) pb.addEventListener("change", () => { location.hash = url(ids, pb.checked, showProse); });
      if (sb) sb.addEventListener("change", () => { location.hash = url(ids, showProblems, sb.checked); });
    },
  };
}

// ---------------------------------------------------------------------------
// Matrix: every protocol against the ten questions, one cell per answer.
// ---------------------------------------------------------------------------
export function matrixView(params) {
  const fams = (params.get("family") ?? "").split(",").filter(Boolean);
  const order = store.meta.families.map(f => f.id);
  const rows = store.protocols.filter(p => !fams.length || fams.includes(p.family))
    .sort((a, b) => order.indexOf(a.family) - order.indexOf(b.family) || a.year - b.year);
  const cell = (p, pid) => {
    const e = p.problems[pid], idx = concept(pid).approaches.findIndex(a => a.label === e.approach);
    const plain = idx < 0 || e.approach.startsWith("None");
    return `<td class="${plain ? "none" : ""}" style="${plain ? "" : `background: hsl(${(idx * 41) % 360} 72% 48% / 0.17)`}" title="${esc(e.summary)}"><a href="#/concept/${pid}?p=${p.id}">${esc(e.approach)}</a></td>`;
  };
  const chips = store.meta.families.map(f => {
    const n = store.protocols.filter(p => p.family === f.id).length;
    return n ? `<a class="chip ${fams.includes(f.id) ? "active" : ""}" href="#/matrix${fams.length ? "?family=" + (fams.includes(f.id) ? fams.filter(x => x !== f.id) : [...fams, f.id]).join(",") : "?family=" + f.id}" style="--fam:${f.color}"><span class="dot"></span>${esc(f.label)} <span class="k">${n}</span></a>` : "";
  }).join("");
  return {
    title: "The matrix",
    html: `
      <div class="section-head"><div><div class="eyebrow">One glance</div><h1>Every protocol, ten questions</h1>
        <p class="lede">Read down a column to see how one problem is solved across the field; read across a row for one protocol's complete design. Hover a cell for the summary, click it to open the chapter.</p></div></div>
      <div class="legend">${chips}<a class="chip ${fams.length ? "" : "active"}" href="#/matrix" aria-label="Show every family">All families</a></div>
      <div class="tbl-wrap"><table class="tbl matrix"><thead><tr><th class="row">Protocol</th>${PROBLEMS.map(pid => `<th><a href="#/concept/${pid}">${esc(concept(pid).title)}</a></th>`).join("")}</tr></thead><tbody>
        ${rows.map(p => `<tr><th class="row"><a class="rowlink" href="#/protocol/${p.id}" style="--fam:${fam(p).color}"><span class="fam">${esc(p.short)}</span></a><span class="famcol">${esc(fam(p).label)} · ${p.year}</span></th>${PROBLEMS.map(pid => cell(p, pid)).join("")}</tr>`).join("")}
      </tbody></table></div>`,
  };
}
