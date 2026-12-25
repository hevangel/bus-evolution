// Page views. Each view returns { title, html, mount(root) }.
import { store, fam, concept, protocolsUsing, firstV, lastV, aggOf, dirWord, rateSpan, approx, labelOf, progress, compare as cmp, PROBLEMS, refresh } from "./store.js";
import { esc, md, fmtRate, icon, copyBtn, wireCopy, matchesAll } from "./ui.js";
import { renderDiagram } from "./diagram.js";
import { LABS, findLab } from "./labs/index.js";
import { mountLab } from "./labs/core.js";

// ---------------------------------------------------------------------------
// Shared pieces
// ---------------------------------------------------------------------------
const plural = (n, s, p = s + "s") => `${n} ${n === 1 ? s : p}`;
const statusBadge = p => `<span class="status s-${p.status}">${esc(labelOf("statuses", p.status))}</span>`;
const famTag = p => `<span class="fam-tag">${esc(fam(p).label)}</span>`;
const seenMark = () => `<span class="seen" title="You have read this">${icon("check")}</span>`;
const OS = { linux: "Linux", windows: "Windows", any: "Any" };

/** Which lab shows an approach in action. */
const LAB_FOR = {
  physical: { "Parallel single-ended": "skew", "Parallel differential": "skew", "Serial differential (NRZ)": "serial", "Multi-level (PAM)": "serial", "Modulated analog channel": "modem" },
  framing: { "Start & stop bits": "uart", "Flags & escaping": "stuff" },
  topology: {},
  access: { "Daisy-chain grant": "daisy", "Central arbiter": "central", "Switched fabric": "credits", "CSMA/CD": "csma", "Wired-AND priority": "i2carb", "Random access (unsensed)": "aloha" },
  discovery: { "Jumpers & switches": "jumpers", "Config space (BDF)": "bdf", "Link training": "linktrain", "Auto-negotiation": "linktrain" },
  flow: { "Clock stretching": "handshake", "Ready / wait-state handshake": "readyvalid", "Asynchronous handshake": "handshake", "Stop-and-wait / ACK": "window", "Sliding window": "window", "Credits": "credits" },
  error: { "Parity": "parity", "CRC + retransmit": "replay", "CRC (detect only)": "crc", "FEC + CRC": "fec" },
  timing: { "Common clock": "sync", "Scheduled / TDMA": "slots", "Periodic (isochronous)": "slots" },
  tunneling: { "Tunneling": "usb4" },
  software: { "Descriptor rings": "ring" },
};
const LEGACY = {
  physical: ["pins", [["parallel_cable", "Cables: IBM System/360 Bus and Tag"], ["parallel_slot", "Slots: ISA, EISA, NuBus and PCI"], ["serial_lane", "Serial lanes: PCIe"]]],
  access: ["arbitration", [["daisychain", "Daisy chain: IBM 360 and UNIBUS"], ["central_arb", "Central arbiter: MCA, EISA, PCI"], ["credit_fabric", "Credits: PCIe, HyperTransport, QPI, CXL"]]],
  discovery: ["discovery", [["manual", "Jumpers: ISA and before"], ["config_space", "Configuration space: PCI"], ["dvsec_tunnel", "DVSEC and tunneling: CXL, USB4"]]],
  error: ["errorControl", [["none_nmi", "Nothing: S-100, ISA, VLB"], ["parity", "Parity: IBM 360, PCI"], ["crc_replay", "CRC and replay: PCIe"]]],
  timing: ["controlProtocol", [["async_tag", "Asynchronous handshake: IBM 360, UNIBUS, GPIB"], ["sync_strobe", "Common clock: ISA, PCI"], ["packet_layer", "Layered packets: PCIe, CXL"]]],
};

export function protocolCard(p) {
  const f = fam(p);
  return `<article class="pcard" style="--fam:${f.color}" data-id="${p.id}">
    <div class="pcard-top"><span class="year">${p.year}</span>${famTag(p)}${p.core ? `<span class="core-tag">start here</span>` : ""}${progress.has(p.id) ? seenMark() : ""}</div>
    <h3><a href="#/protocol/${p.id}">${esc(p.name)}</a></h3>
    <p class="pmeta">${esc(p.type)} · ${rateSpan(p, false)}</p>
    <p class="pmodel">${md(p.mentalModel)}</p>
    <div class="pcard-foot"><span>${statusBadge(p)} <span class="status-note">${esc(p.statusNote)}</span></span>
      <label class="cmp"><input type="checkbox" data-compare="${p.id}"${cmp.has(p.id) ? " checked" : ""}/> Compare</label></div>
  </article>`;
}

function wireCompareBoxes(root) {
  root.querySelectorAll("[data-compare]").forEach(cb => cb.addEventListener("change", () => cmp.toggle(cb.dataset.compare)));
}
function wireScrollLinks(root) {
  root.querySelectorAll("[data-scroll]").forEach(a => a.addEventListener("click", e => {
    e.preventDefault();
    document.getElementById(a.dataset.scroll)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }));
}

function chapterCard(c) {
  const read = (c.readNext ?? []).map(r => store.byId.get(r.id)).filter(Boolean);
  const done = read.length > 0 && read.every(p => progress.has(p.id));
  const started = read.some(p => progress.has(p.id));
  return `<a class="chapter${done ? " done" : started ? " started" : ""}" href="#/concept/${c.id}">
    <div class="chapter-num">Chapter ${c.num}${done ? `<span class="done">${icon("check")} read</span>` : started ? `<span class="done" style="color:var(--accent)">started</span>` : ""}</div>
    <h3>${esc(c.title)}</h3><p class="q">${esc(c.question)}</p>
    <div class="meta"><span>${plural((LABS[c.id] ?? []).length, "lab")}</span><span>${plural(read.length, "protocol")} to read</span></div></a>`;
}

const familyChips = () => store.meta.families.map(f => {
  const n = store.protocols.filter(p => p.family === f.id).length;
  return n ? `<a class="chip" href="#/protocols?family=${f.id}" style="--fam:${f.color}"><span class="dot"></span>${esc(f.label)} <span class="k">${n}</span></a>` : "";
}).join("");

const promptList = prompts => `<ul class="prompt-list">${prompts.map(q => `<li><span>“${esc(q)}”</span>${copyBtn(q)}</li>`).join("")}</ul>`;

export function notFoundView(what, id) {
  return { title: "Not found", html: `<div class="panel error-box"><h1>Not found</h1><p>There is no ${esc(what)} called <code>${esc(id)}</code>.</p><p><a class="btn" href="#/">Back to the start</a> <a class="btn" href="#/protocols">All protocols</a></p></div>` };
}

// ---------------------------------------------------------------------------
// Home
// ---------------------------------------------------------------------------
export function homeView() {
  const total = store.protocols.length, seenN = progress.count(), last = progress.last();
  const chDone = store.concepts.filter(c => { const r = (c.readNext ?? []).map(x => store.byId.get(x.id)).filter(Boolean); return r.length > 0 && r.every(p => progress.has(p.id)); }).length;
  const chStarted = store.concepts.filter(c => (c.readNext ?? []).some(r => progress.has(r.id))).length;
  return {
    title: "Bus Evolution",
    html: `
      <section class="hero hero-bd">
        <div class="eyebrow">A field guide to the links that move bits</div>
        <h1>How bits get from A to B</h1>
        <p class="lede">From a dial-up modem on a phone line and two chips talking over I²C to GPUs talking over NVLink in a rack, every link answers the same ten questions. Learn the questions here, with ${total} real protocols as the case studies.</p>
        <div class="cta-row">
          <a class="btn primary" href="#/concept/physical">Start with chapter 1 ${icon("arrow")}</a>
          ${last ? `<a class="btn" href="#/protocol/${last.id}">Continue with ${esc(last.short)}</a>` : ""}
          <a class="btn" href="#/protocols">All ${total} protocols</a>
          <a class="btn" href="#/timeline">Timeline</a>
        </div>
      </section>
      <div class="progress-strip"><span><b>${seenN}</b> of ${total} protocols read</span><div class="bar"><i style="width:${total ? (seenN / total) * 100 : 0}%"></i></div>
        <span><b>${chDone}</b> of 10 chapters finished${chStarted > chDone ? `, ${chStarted - chDone} started` : ""}</span>${seenN ? `<button type="button" class="copy-btn" data-reset-progress>reset progress</button>` : ""}</div>
      <section class="section"><div class="sec-head"><h2>Ten questions, ten chapters</h2><a href="#/concepts">about the chapters</a></div>
        <div class="chapter-grid">${store.concepts.map(chapterCard).join("")}</div></section>
      <section class="section"><div class="sec-head"><h2>Browse by family</h2><a href="#/protocols">with search and filters</a></div>
        <div class="family-strip">${familyChips()}</div></section>`,
    mount(root) {
      wireCompareBoxes(root);
      root.querySelector("[data-reset-progress]")?.addEventListener("click", () => { progress.clear(); refresh(); });
    },
  };
}

// ---------------------------------------------------------------------------
// Concepts overview
// ---------------------------------------------------------------------------
export function conceptsView() {
  return {
    title: "The ten questions",
    html: `
      <div class="page-head"><div class="eyebrow">The ten questions</div><h1>Every link answers the same ten questions</h1>
        <p class="lede">A protocol is a set of answers. Each chapter takes one question, shows it in a lab, and then compares how real protocols answer it.</p></div>
      <div class="concept-list">${store.concepts.map(c => {
        const used = new Set(store.protocols.map(p => p.problems[c.id]?.approach));
        return `<article class="panel concept-row" id="${c.id}">
          <div class="eyebrow">Chapter ${c.num}</div><h2><a href="#/concept/${c.id}">${esc(c.title)}</a></h2>
          <p class="lede">${esc(c.question)}</p><p>${esc(c.short)}</p>
          <div class="pill-list">${(LABS[c.id] ?? []).map(l => `<a class="chip" href="#/concept/${c.id}/${l.id}">${esc(l.title)}</a>`).join("")}</div>
          <p class="hint">${plural([...used].length, "approach")} in use · ${plural((c.readNext ?? []).length, "protocol")} to read</p></article>`;
      }).join("")}</div>`,
  };
}

// ---------------------------------------------------------------------------
// One concept
// ---------------------------------------------------------------------------
function pnCard(c, dir) {
  return `<a class="pn ${dir}" href="#/concept/${c.id}"><span class="dir">${dir === "next" ? "Next chapter" : "Previous chapter"}</span><span class="n">${c.num}. ${esc(c.title)}</span></a>`;
}
export function conceptView(id, labId, params) {
  const c = concept(id);
  if (!c) return notFoundView("chapter", id);
  const labs = LABS[id] ?? [];
  const lab = findLab(id, labId) ?? labs[0];
  const hl = params.get("p");
  const approaches = c.approaches.map(a => ({ ...a, ps: protocolsUsing(id, a.label) })).filter(a => a.ps.length);
  const legacy = store.legacy && LEGACY[id] ? LEGACY[id][1].map(([k, title]) => ({ title, text: store.legacy[LEGACY[id][0]]?.[k] })).filter(x => x.text) : [];
  const read = (c.readNext ?? []).map(r => ({ why: r.why, p: store.byId.get(r.id) })).filter(x => x.p);
  const prev = store.concepts[c.num - 2], next = store.concepts[c.num];
  return {
    title: `Chapter ${c.num}: ${c.title}`,
    html: `
      <div class="breadcrumb"><a href="#/">Home</a> / <a href="#/concepts">Concepts</a> / <span>Chapter ${c.num}</span></div>
      <div class="page-head"><div class="eyebrow">Chapter ${c.num} of 10</div><h1>${esc(c.title)}</h1><p class="lede">${esc(c.question)}</p></div>
      <div class="with-toc"><div class="main">
        <div class="prose">${(c.intro ?? []).map(p => `<p>${md(p)}</p>`).join("")}</div>
        <section class="section" id="labs"><h2>Try it</h2>
          <div class="lab"><div class="lab-tabs">${labs.map(l => `<a class="chip${l.id === lab?.id ? " active" : ""}" href="#/concept/${id}/${l.id}${hl ? "?p=" + hl : ""}"${l.id === lab?.id ? ' aria-current="page"' : ""}>${esc(l.title)}</a>`).join("")}</div>
            ${lab ? `<p class="hint"><b>${esc(lab.title)}.</b> ${esc(lab.blurb)}</p><div id="labRoot"></div>` : `<p class="empty">No labs yet.</p>`}</div></section>
        <section class="section" id="approaches"><h2>How real protocols answer it</h2>
          <p class="hint">${plural(store.protocols.length, "protocol")} grouped by the mechanism they use for this question.</p>
          <div class="approach-grid">${approaches.map(a => `<div class="appr"><h4>${esc(a.label)}</h4><p>${esc(a.blurb)}</p>
            <div class="pill-list">${a.ps.map(p => `<a class="chip${progress.has(p.id) ? " seen" : ""}${hl === p.id ? " hl" : ""}" href="#/protocol/${p.id}" style="--fam:${fam(p).color}">${esc(p.short)}</a>`).join("")}</div></div>`).join("")}</div></section>
        ${legacy.length ? `<details class="more"><summary>From the PC slot: three generations compared</summary><div class="inner"><div class="legacy-grid">${legacy.map(l => `<div><h4>${esc(l.title)}</h4><p>${esc(l.text)}</p></div>`).join("")}</div></div></details>` : ""}
        <section class="section" id="readnext"><h2>Read these as the case studies</h2>
          <div class="readnext">${read.map(({ p, why }) => `<a href="#/protocol/${p.id}"><span class="n">${esc(p.name)}</span><span class="w">${esc(why)}</span>${progress.has(p.id) ? `<span class="seen">${icon("check")} read</span>` : ""}</a>`).join("") || `<p class="hint">Coming with the content.</p>`}</div></section>
        <section class="section" id="prompts"><h2>Ask your AI</h2>${promptList(c.prompts ?? [])}</section>
        <nav class="prevnext">${prev ? pnCard(prev, "prev") : "<span></span>"}${next ? pnCard(next, "next") : ""}</nav>
      </div>
      <aside class="toc"><div class="toc-title">On this page</div>
        <a href="#/concept/${id}" data-scroll="labs">Try it</a><a href="#/concept/${id}" data-scroll="approaches">How protocols answer it</a><a href="#/concept/${id}" data-scroll="readnext">Case studies</a><a href="#/concept/${id}" data-scroll="prompts">Ask your AI</a>
        <div class="toc-title" style="margin-top:18px">Chapters</div>${store.concepts.map(x => `<a href="#/concept/${x.id}"${x.id === id ? ' style="color:var(--accent);border-color:var(--accent)"' : ""}>${x.num}. ${esc(x.title)}</a>`).join("")}</aside></div>`,
    mount(root) {
      wireScrollLinks(root);
      wireCopy(root);
      if (lab) mountLab(root.querySelector("#labRoot"), lab);
      if (hl) requestAnimationFrame(() => root.querySelector(".chip.hl")?.scrollIntoView({ block: "center" }));
    },
  };
}

// ---------------------------------------------------------------------------
// Protocol index
// ---------------------------------------------------------------------------
const split = v => (v ?? "").split(",").filter(Boolean);
const FILTER_KEYS = ["family", "domain", "signaling", "topology"];

export function protocolsView(params) {
  const st = { q: params.get("q") ?? "", family: split(params.get("family")), domain: split(params.get("domain")), signaling: split(params.get("signaling")), topology: split(params.get("topology")), core: params.get("core") === "1" };
  let root;
  const chipRow = (key, items, label) => `<div class="fgroup"><span class="fname">${label}</span>${items.map(x => `<button type="button" class="chip${st[key].includes(x.id) ? " active" : ""}" data-f="${key}:${x.id}" aria-pressed="${st[key].includes(x.id)}">${esc(x.label)}</button>`).join("")}</div>`;
  const filterHTML = () => `
        <input type="search" id="pfQ" placeholder="Search: a name, a signal like FRAME#, a phrase like clock stretching…" value="${esc(st.q)}" aria-label="Search protocols"/>
        <div class="fgroup"><span class="fname">Family</span><button type="button" class="chip${st.family.length ? "" : " active"}" data-f="family:" aria-pressed="${!st.family.length}">All</button>${store.meta.families.filter(f => store.protocols.some(p => p.family === f.id)).map(f => `<button type="button" class="chip${st.family.includes(f.id) ? " active" : ""}" data-f="family:${f.id}" style="--fam:${f.color}" aria-pressed="${st.family.includes(f.id)}"><span class="dot"></span>${esc(f.label)}</button>`).join("")}</div>
        <details class="more" id="pfMore" style="margin:0"><summary>More filters <span class="result-count" id="pCount"></span></summary><div class="inner">
          ${chipRow("domain", store.meta.domains, "Where")}${chipRow("signaling", store.meta.signaling, "Signalling")}${chipRow("topology", store.meta.topologies, "Topology")}
          <div class="fgroup"><span class="fname">Guided path</span><button type="button" class="chip${st.core ? " active" : ""}" data-f="core:1" aria-pressed="${st.core}">Start-here protocols only</button>
          <button type="button" class="chip" data-clear="1">Clear every filter</button></div></div></details>`;
  const haystack = new Map(store.protocols.map(p => [p.id, [p.name, p.short, p.type, p.mentalModel, fam(p).label, p.pins, ...PROBLEMS.map(k => p.problems[k]?.approach + " " + p.problems[k]?.summary)].join(" ").toLowerCase()]));
  const apply = () => {
    const q = st.q.trim().toLowerCase();
    const list = store.protocols.filter(p =>
      (!st.family.length || st.family.includes(p.family)) &&
      (!st.domain.length || p.domains.some(d => st.domain.includes(d))) &&
      (!st.signaling.length || st.signaling.includes(p.signaling)) &&
      (!st.topology.length || st.topology.includes(p.topology)) &&
      (!st.core || p.core) && matchesAll(haystack.get(p.id), q));
    const out = root.querySelector("#results");
    out.innerHTML = list.length ? store.meta.families.map(f => {
      const ps = list.filter(p => p.family === f.id);
      return ps.length ? `<div class="group-head" style="--fam:${f.color}"><h3>${esc(f.label)}</h3><span class="blurb">${esc(f.blurb)}</span><span class="result-count">${plural(ps.length, "protocol")}</span></div><div class="cards">${ps.map(protocolCard).join("")}</div>` : "";
    }).join("") : `<div class="empty">Nothing matches these filters. <button type="button" class="copy-btn" data-clear="1">Clear every filter</button></div>`;
    const total = store.protocols.length;
    root.querySelector("#pTitle").textContent = list.length === total ? `All ${plural(total, "protocol")}` : `${list.length} of ${total} protocols`;
    root.querySelector("#pCount").textContent = plural(list.length, "protocol");
    wireCompareBoxes(out);
    out.querySelectorAll("[data-clear]").forEach(b => b.addEventListener("click", clearAll));
    syncURL();
  };
  const clearAll = () => { st.q = ""; for (const k of FILTER_KEYS) st[k] = []; st.core = false; redrawFilters(); };
  const syncURL = () => {
    // Slugs are plain, so list values keep literal commas and the address stays readable.
    const parts = [];
    if (st.q.trim()) parts.push("q=" + encodeURIComponent(st.q.trim()));
    for (const k of FILTER_KEYS) if (st[k].length) parts.push(k + "=" + st[k].join(","));
    if (st.core) parts.push("core=1");
    history.replaceState(null, "", "#/protocols" + (parts.length ? "?" + parts.join("&") : ""));
  };
  const redrawFilters = () => {
    const open = root.querySelector("#pfMore")?.open;
    const box = root.querySelector(".filters");
    box.innerHTML = filterHTML();
    if (open !== undefined) box.querySelector("#pfMore").open = open;
    wireFilters();
    apply();
  };
  const wireFilters = () => {
    root.querySelector("#pfQ").addEventListener("input", e => { st.q = e.target.value; apply(); });
    root.querySelectorAll("[data-f],[data-clear]").forEach(b => b.addEventListener("click", () => {
      if (b.dataset.clear) { clearAll(); return; }
      const [key, val] = b.dataset.f.split(":");
      if (key === "core") st.core = !st.core;
      else if (!val) st[key] = [];
      else st[key] = st[key].includes(val) ? st[key].filter(x => x !== val) : [...st[key], val];
      redrawFilters();
    }));
  };
  return {
    title: "Protocols",
    html: `
      <div class="page-head"><div class="eyebrow">Case studies</div><h1 id="pTitle">All ${plural(store.protocols.length, "protocol")}</h1>
        <p class="lede">Search, or narrow by family and by what the link looks like. Tick <em>Compare</em> to put protocols side by side.</p></div>
      <div class="filters">${filterHTML()}</div>
      <div id="results"></div>`,
    mount(r) {
      root = r;
      wireFilters();
      apply();
    },
  };
}

// ---------------------------------------------------------------------------
// One protocol
// ---------------------------------------------------------------------------
function problemRow(p, pid) {
  const c = concept(pid), e = p.problems[pid];
  const lab = LAB_FOR[pid]?.[e.approach];
  return `<div class="problem-row"><div class="name"><span class="num">${c.num}</span><a href="#/concept/${pid}">${esc(c.title)}</a></div>
    <div class="body"><span class="approach">${esc(e.approach)}</span><p>${md(e.summary)}</p>${lab ? `<a class="lab-link" href="#/concept/${pid}/${lab}">See it in the lab: ${esc(findLab(pid, lab)?.title ?? lab)} →</a>` : ""}</div></div>`;
}
function stepHTML(s) {
  return `<div class="step"><h4><span class="os">${OS[s.os] ?? s.os}</span>${esc(s.title)}</h4>
    ${s.cmd ? `<div class="cmdbox"><pre><code>${esc(s.cmd)}</code></pre>${copyBtn(s.cmd)}</div>` : ""}
    ${s.do ? `<p class="do">${md(s.do)}</p>` : ""}
    <p class="expect">${md(s.expect)}</p></div>`;
}
export function protocolView(id) {
  const p = store.byId.get(id);
  if (!p) return notFoundView("protocol", id);
  progress.mark(p.id);
  const f = fam(p), kin = store.protocols.filter(x => x.family === p.family), i = kin.indexOf(p);
  const related = [...new Set([...(p.related ?? []), kin[i + 1]?.id, kin[i - 1]?.id])].map(r => store.byId.get(r)).filter(Boolean);
  const versions = p.versions;
  return {
    title: p.name,
    html: `
      <div class="breadcrumb"><a href="#/">Home</a> / <a href="#/protocols">Protocols</a> / <a href="#/protocols?family=${f.id}">${esc(f.label)}</a> / <span>${esc(p.short)}</span></div>
      <header class="page-head"><div class="eyebrow" style="color:${f.color}">${esc(f.label)}${p.core ? " · on the guided path" : ""}</div><h1>${esc(p.name)}</h1>
        <p class="lede">${md(p.mentalModel)}</p>
        <div class="meta-row">${[p.year, esc(p.type)].map(x => `<span class="chip">${x}</span>`).join("")}${p.domains.map(d => `<span class="chip">${esc(labelOf("domains", d))}</span>`).join("")}</div></header>
      <div class="with-toc"><div class="main">
        <div class="facts">
          <div class="fact"><div class="label">Line rate</div><div class="value">${firstV(p) === lastV(p) ? (approx(p) ? `<b>about ${fmtRate(firstV(p).oneWay)}</b> in one representative configuration, ${dirWord(p)}` : `<b>${fmtRate(firstV(p).oneWay)}</b> since ${versions[0].year}, unchanged, ${dirWord(p)}`) : `<b>${fmtRate(firstV(p).oneWay)}</b> in ${versions[0].year} → <b>${fmtRate(lastV(p).oneWay)}</b> in ${lastV(p).year}, ${dirWord(p)}`}<br><span class="hint">${esc(p.bandwidth.note)}</span></div></div>
          <div class="fact"><div class="label">Shape</div><div class="value">${esc(labelOf("topologies", p.topology))}, ${esc(labelOf("signaling", p.signaling)).toLowerCase()}, ${p.media.map(m => esc(labelOf("media", m)).toLowerCase()).join(" and ")}<br><span class="hint">${esc(p.width)}</span></div></div>
          <div class="fact"><div class="label">Today</div><div class="value">${statusBadge(p)}<br><span class="hint">${esc(p.statusNote)}</span></div></div>
        </div>
        <section class="section" id="diagram">${renderDiagram(p.diagram)}
          ${versions.length > 1 ? `<div class="tbl-wrap"><table class="versions"><thead><tr><th>Year</th><th>Version</th><th>One way</th><th>Both directions</th></tr></thead><tbody>${versions.map(v => `<tr><td>${v.year}</td><td>${esc(v.label)}</td><td>${fmtRate(v.oneWay)}</td><td>${v.asymmetric ? '<span class="muted" title="The other direction is slower; see the note above">asymmetric</span>' : fmtRate(aggOf(p, v))}</td></tr>`).join("")}</tbody></table></div>` : ""}</section>
        <section class="section" id="story"><h2>Why it exists, what it pays</h2>
          <div class="grid3">
            <div class="panel"><h3>The problem before it</h3><p>${md(p.whyInvented)}</p></div>
            <div class="panel"><h3>What it pays</h3><p>${md(p.coreTradeoff)}</p></div>
            <div class="panel"><h3>Why it still matters</h3><p>${md(p.aiAngle)}</p></div>
          </div>
          <ul class="facts-list">
            <li><b>What it fixed.</b> ${md(p.solved)}</li><li><b>What it introduced.</b> ${md(p.changed)}</li><li><b>How it aged.</b> ${md(p.aged)}</li>
            <li><b>Pins and connector.</b> ${md(p.pins)}</li></ul></section>
        <section class="section" id="problems"><h2>How it answers the ten questions</h2>
          <p class="hint">Each row opens the chapter that explains the question.</p>
          <div class="problem-list">${PROBLEMS.map(pid => problemRow(p, pid)).join("")}</div></section>
        ${p.tryIt ? `<section class="section tryit" id="tryit"><h2>Try it on your machine</h2><p class="lede">${md(p.tryIt.intro)}</p><div class="grid2">${(p.tryIt.steps ?? []).map(stepHTML).join("")}</div></section>` : ""}
        <section class="section" id="prompts"><h2>Ask your AI</h2>${promptList(p.prompts ?? [])}</section>
        <section class="section" id="next"><h2>Read next</h2>
          <nav class="prevnext">${kin[i - 1] ? `<a class="pn prev" href="#/protocol/${kin[i - 1].id}"><span class="dir">Earlier in ${esc(f.label)}</span><span class="n">${esc(kin[i - 1].name)}</span></a>` : "<span></span>"}${kin[i + 1] ? `<a class="pn next" href="#/protocol/${kin[i + 1].id}"><span class="dir">Later in ${esc(f.label)}</span><span class="n">${esc(kin[i + 1].name)}</span></a>` : ""}</nav>
          <div class="cards" style="margin-top:12px">${related.filter(x => x.id !== p.id).map(protocolCard).join("")}</div></section>
        ${(p.references ?? []).length ? `<section class="section" id="refs"><h2>References</h2><ol class="refs">${p.references.map(r => `<li><a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.label)} ${icon("external")}</a></li>`).join("")}</ol></section>` : ""}
      </div>
      <aside class="toc"><div class="toc-title">On this page</div>
        ${[["diagram", "Diagram"], ["story", "Why it exists"], ["problems", "The ten questions"], ["tryit", "Try it"], ["prompts", "Ask your AI"], ["next", "Read next"], ["refs", "References"]].map(([k, v]) => `<a href="#/protocol/${id}" data-scroll="${k}">${v}</a>`).join("")}
        <div class="toc-title" style="margin-top:18px">Compare</div>
        <label class="cmp"><input type="checkbox" data-compare="${p.id}"${cmp.has(p.id) ? " checked" : ""}/> Add to comparison</label>
        ${cmp.ids.length ? `<p class="hint" style="margin-top:8px"><a href="#/compare">Compare ${plural(cmp.ids.length, "protocol")} →</a></p>` : `<p class="hint" style="margin-top:8px">Pick at least two.</p>`}
      </aside></div>`,
    mount(root) {
      wireCopy(root);
      wireCompareBoxes(root);
      wireScrollLinks(root);
    },
  };
}
