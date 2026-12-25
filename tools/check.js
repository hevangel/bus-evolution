#!/usr/bin/env node
// Validates every protocol file against data/SCHEMA.md, syntax-checks the
// JavaScript modules, and regenerates data/protocols/index.json.
// Exit code is 1 when there is at least one error.
import { readFileSync, writeFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { dirname, join, relative, basename } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const readJSON = p => JSON.parse(readFileSync(join(root, p), "utf8"));

const meta = readJSON("data/families.json");
const FAMILIES = new Set(meta.families.map(f => f.id));
const ENUM = {
  domain: new Set(meta.domains.map(d => d.id)),
  signaling: new Set(meta.signaling.map(s => s.id)),
  media: new Set(meta.media.map(m => m.id)),
  topology: new Set(meta.topologies.map(t => t.id)),
  status: new Set(meta.statuses.map(s => s.id)),
};
const CONCEPTS = readJSON("data/concepts.json").concepts;
const VOCAB = Object.fromEntries(CONCEPTS.map(c => [c.id, new Set(c.approaches.map(a => a.label))]));
const PROBLEMS = CONCEPTS.map(c => c.id);
// Cross-protocol speed ladders. A lineage may also be a protocol's own id, for a ladder
// that stays within one page.
const LINEAGES = new Set(["pc-slot", "cpu-fabric", "amd-fabric", "ethernet", "wifi", "bluetooth", "usb", "tb", "infiniband", "ddr", "hbm", "ata", "scsi", "i2c"]);

let errors = 0, warnings = 0;
const out = [];

function walk(dir) {
  return readdirSync(dir).flatMap(name => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return walk(p);
    // index.json is generated below and is not a protocol file.
    return p.endsWith(".json") && name !== "index.json" ? [p] : [];
  });
}

// A label that quotes a rate ("10 Gb/s", "4 lanes x 5 Gb/s", "5 MB/s") has to agree with
// oneWay once lane counts are allowed for. This is what catches a right number in the wrong unit.
const UNIT_PREFIX = { "": 1, k: 1e-3, m: 1, g: 1e3, t: 1e6 };
const LANE_COUNTS = [1, 2, 3, 4, 5, 6, 7, 8, 10, 12, 16, 18, 20, 24, 32, 48, 64, 128, 256, 512];
function rateMatchesLabel(label, oneWay) {
  const rates = [];
  for (const m of String(label).matchAll(/([\d.,]+)\s*(k|m|g|t)?(b\/s|bit\/s|baud|hz)\b/gi)) {
    const unit = m[3], pre = (m[2] || "").toLowerCase();
    const bytes = /^B\/s$/.test(unit) ? 8 : 1;
    // "10 Gb/s" is already in megabits; a bare "31,250 bit/s" is not.
    const scale = pre ? UNIT_PREFIX[pre] * bytes : unit.toLowerCase() === "b/s" ? 1 : bytes * 1e-6;
    rates.push(parseFloat(m[1].replace(/,/g, "")) * scale);
  }
  if (!rates.length) return true;
  const lanes = /per\s*pin|\/pin/i.test(label) ? [...LANE_COUNTS, 1024, 2048] : LANE_COUNTS;
  return rates.some(r => lanes.some(n => Math.abs(oneWay / (r * n) - 1) < 0.1));
}

function findNulls(value, path, err) {
  if (value === null || value === undefined) err(`${path} is null`);
  else if (Array.isArray(value)) value.forEach((v, i) => findNulls(v, `${path}[${i}]`, err));
  else if (typeof value === "object") for (const [k, v] of Object.entries(value)) findNulls(v, `${path}.${k}`, err);
}

function checkDiagram(d, err) {
  const kinds = ["waveform", "packet", "bus", "tree", "chain", "link", "pins", "layers"];
  if (!d || !kinds.includes(d.kind)) return err(`diagram.kind must be one of ${kinds.join(", ")}`);
  const has = (o, k) => o && typeof o[k] === "string" && o[k].trim();
  switch (d.kind) {
    case "waveform": {
      const n = d.cells?.length;
      if (!n || n > 24) err("diagram.cells needs 1 to 24 entries");
      if (!d.signals?.length || d.signals.length > 4) err("diagram.signals needs 1 to 4 entries");
      d.signals?.forEach((s, i) => {
        if (!has(s, "name")) err(`diagram.signals[${i}].name`);
        if (!Array.isArray(s.bits) || s.bits.length !== n) err(`diagram.signals[${i}].bits must have one entry per cell (${n})`);
        s.bits?.forEach((b, j) => { if (b !== 0 && b !== 1 && b !== "clk") err(`diagram.signals[${i}].bits[${j}] must be 0, 1 or "clk"`); });
      });
      (d.marks || []).forEach((m, i) => { if (!has(m, "label") || typeof m.at !== "number") err(`diagram.marks[${i}] needs at and label`); });
      break;
    }
    case "packet": {
      if (!d.rows?.length || d.rows.length > 3) err("diagram.rows needs 1 to 3 entries");
      d.rows?.forEach((r, i) => {
        if (!has(r, "name")) err(`diagram.rows[${i}].name`);
        if (!r.fields?.length || r.fields.length > 9) err(`diagram.rows[${i}].fields needs 1 to 9 entries`);
        r.fields?.forEach((f, j) => {
          if (!has(f, "label") || !has(f, "size") || !(f.w > 0)) err(`diagram.rows[${i}].fields[${j}] needs label, size and w > 0`);
          if (!["addr", "data", "control", "error", "timing", "id"].includes(f.role)) err(`diagram.rows[${i}].fields[${j}].role is not one of addr, data, control, error, timing, id`);
        });
      });
      break;
    }
    case "bus": {
      if (!d.nodes?.length || d.nodes.length > 8) err("diagram.nodes needs 2 to 8 entries");
      d.nodes?.forEach((n, i) => { if (!has(n, "label")) err(`diagram.nodes[${i}].label`); });
      if (!has(d, "label")) err("diagram.label (the shared medium)");
      break;
    }
    case "tree": {
      let leaves = 0, depth = 0;
      (function visit(n, level) {
        depth = Math.max(depth, level);
        if (!has(n, "label")) err("every tree node needs a label");
        if (n.children?.length) n.children.forEach(c => visit(c, level + 1)); else leaves++;
      })(d.root, 1);
      if (!d.root) err("diagram.root");
      if (leaves > 12) err(`diagram tree has ${leaves} leaves; 12 at most`);
      if (depth > 3) err(`diagram tree is ${depth} levels deep; 3 at most`);
      break;
    }
    case "chain": {
      if (!d.nodes?.length || d.nodes.length < 2) err("diagram.nodes needs 2 or more entries");
      d.nodes?.forEach((n, i) => { if (!has(n, "label")) err(`diagram.nodes[${i}].label`); });
      break;
    }
    case "link": {
      if (!has(d.left || {}, "label") || !has(d.right || {}, "label")) err("diagram.left.label and diagram.right.label");
      if (!d.wires?.length || d.wires.length > 8) err("diagram.wires needs 1 to 8 entries");
      d.wires?.forEach((w, i) => {
        if (!has(w, "label")) err(`diagram.wires[${i}].label`);
        if (!["right", "left", "both"].includes(w.dir)) err(`diagram.wires[${i}].dir must be right, left or both`);
      });
      break;
    }
    case "pins": {
      if (!d.pins?.length || d.pins.length > 32) err("diagram.pins needs 1 to 32 entries");
      d.pins?.forEach((p, i) => {
        if (!has(p, "n") || !has(p, "name")) err(`diagram.pins[${i}] needs n and name`);
        if (!["power", "ground", "clock", "data", "control", "addr"].includes(p.role)) err(`diagram.pins[${i}].role is not power, ground, clock, data, control or addr`);
      });
      break;
    }
    case "layers": {
      if (!d.stacks?.length || d.stacks.length > 2) err("diagram.stacks needs 1 or 2 entries");
      d.stacks?.forEach((s, i) => {
        if (!has(s, "name") || !s.layers?.length || s.layers.length > 6) err(`diagram.stacks[${i}] needs a name and 1 to 6 layers`);
        s.layers?.forEach((l, j) => { if (!has(l, "label")) err(`diagram.stacks[${i}].layers[${j}].label`); });
      });
      break;
    }
  }
}

function checkProtocol(file, allIds) {
  const rel = relative(join(root, "data", "protocols"), file).replace(/\\/g, "/");
  const local = [];
  const err = m => local.push(m);
  let p;
  try { p = JSON.parse(readFileSync(file, "utf8")); } catch (e) { out.push(`ERROR ${rel}: invalid JSON: ${e.message}`); errors++; return; }

  if (/PLACEHOLDER/.test(readFileSync(file, "utf8"))) err("still contains placeholder text");
  if (p._legacy) err("still contains the temporary _legacy block; remove it");
  findNulls(p, "", err);

  const str = ["id", "name", "short", "family", "status", "statusNote", "type", "width", "pins", "mentalModel",
    "whyInvented", "coreTradeoff", "aiAngle", "solved", "changed", "aged"];
  str.forEach(k => { if (typeof p[k] !== "string" || !p[k].trim()) err(`${k} must be a non-empty string`); });

  if (p.id !== basename(file, ".json")) err(`id "${p.id}" does not match file name`);
  if (!FAMILIES.has(p.family)) err(`family "${p.family}" is not one of ${[...FAMILIES].join(", ")}`);
  else if (!rel.startsWith(p.family + "/")) err(`file is in the wrong folder for family "${p.family}"`);
  if (p.lineage && !LINEAGES.has(p.lineage) && !allIds.has(p.lineage)) err(`lineage "${p.lineage}" is neither a named ladder nor a protocol id`);
  if (typeof p.core !== "boolean") err("core must be true or false");
  if (typeof p.short === "string" && p.short.length > 22) err(`short "${p.short}" is longer than 22 characters`);
  if (typeof p.short === "string" && p.short.length > 18) out.push(`WARN  ${rel}: short "${p.short}" is over 18 characters and may crowd the chart`);
  if (!ENUM.status.has(p.status)) err(`status "${p.status}" must be current, legacy, niche or obsolete`);

  ["domains", "media"].forEach(k => {
    if (!Array.isArray(p[k]) || !p[k].length) err(`${k} must be a non-empty array`);
    else p[k].forEach(v => { if (!ENUM[k === "domains" ? "domain" : k].has(v)) err(`${k}: "${v}" is not a known value`); });
  });
  [["signaling", "signaling"], ["topology", "topology"]].forEach(([k, e]) => { if (!ENUM[e].has(p[k])) err(`${k} "${p[k]}" is not a known value`); });
  if (!["full", "half"].includes(p.duplex)) err('duplex must be "full" or "half"');

  const b = p.bandwidth || {};
  if (!(b.introOneWay > 0) || !(b.peakOneWay > 0)) err("bandwidth.introOneWay and peakOneWay must be positive numbers in Mb/s");
  if (typeof b.note !== "string" || !b.note.trim()) err("bandwidth.note must say which configuration the numbers describe");
  if (!Array.isArray(p.versions) || !p.versions.length) err("versions needs at least one entry");
  else {
    p.versions.forEach((v, i) => {
      if (!Number.isInteger(v.year)) err(`versions[${i}].year must be an integer`);
      if (typeof v.label !== "string" || !v.label.trim()) err(`versions[${i}].label`);
      if (!(v.oneWay > 0)) err(`versions[${i}].oneWay must be a positive number in Mb/s`);
      if (v.duplex && !["full", "half"].includes(v.duplex)) err(`versions[${i}].duplex must be full or half`);
      if (v.asymmetric !== undefined && typeof v.asymmetric !== "boolean") err(`versions[${i}].asymmetric must be true or false`);
      if (v.asymmetric && (v.duplex ?? p.duplex) !== "full") err(`versions[${i}] is marked asymmetric but is not full duplex`);
      if (!rateMatchesLabel(v.label, v.oneWay)) err(`versions[${i}]: the label quotes a rate that does not match oneWay ${v.oneWay} Mb/s`);
      if (i && v.year < p.versions[i - 1].year) err(`versions must be ordered by year (version ${i})`);
      if (i && v.oneWay < p.versions[i - 1].oneWay) err(`versions[${i}].oneWay is lower than the previous version; list the speed ladder, and mention slower side modes in prose`);
    });
    const first = p.versions[0], last = p.versions[p.versions.length - 1];
    if (p.year !== first.year) err(`year (${p.year}) must equal versions[0].year (${first.year})`);
    if (b.introOneWay !== first.oneWay) err(`bandwidth.introOneWay (${b.introOneWay}) must equal versions[0].oneWay (${first.oneWay})`);
    if (b.peakOneWay !== last.oneWay) err(`bandwidth.peakOneWay (${b.peakOneWay}) must equal the last version's oneWay (${last.oneWay})`);
  }

  if (!p.problems || typeof p.problems !== "object") err("problems is missing");
  else {
    const keys = Object.keys(p.problems);
    PROBLEMS.forEach(k => { if (!keys.includes(k)) err(`problems.${k} is missing`); });
    keys.forEach(k => { if (!PROBLEMS.includes(k)) err(`problems.${k} is not one of the ten concepts`); });
    PROBLEMS.forEach(k => {
      const e = p.problems[k];
      if (!e) return;
      if (typeof e.approach !== "string" || !e.approach.trim()) err(`problems.${k}.approach is missing`);
      else if (!VOCAB[k].has(e.approach)) err(`problems.${k}.approach "${e.approach}" is not a label from data/concepts.json`);
      if (typeof e.summary !== "string" || !e.summary.trim()) err(`problems.${k}.summary is missing`);
      else if (e.summary.length > 420) out.push(`WARN  ${rel}: problems.${k}.summary is ${e.summary.length} characters; keep it under about 420`);
    });
  }

  if (p.diagram === null) err("diagram is missing; see the diagram kinds in data/SCHEMA.md");
  else checkDiagram(p.diagram, err);

  if (!p.tryIt || typeof p.tryIt.intro !== "string" || !p.tryIt.steps?.length) err("tryIt needs an intro and at least one step");
  else if (p.tryIt.steps.length > 4) err("tryIt has more than four steps");
  else p.tryIt.steps.forEach((s, i) => {
    if (!["linux", "windows", "any"].includes(s.os)) err(`tryIt.steps[${i}].os must be linux, windows or any`);
    if (typeof s.title !== "string" || !s.title.trim()) err(`tryIt.steps[${i}].title`);
    if (typeof s.cmd !== "string" && typeof s.do !== "string") err(`tryIt.steps[${i}] needs cmd or do`);
    if (typeof s.expect !== "string" || !s.expect.trim()) err(`tryIt.steps[${i}].expect`);
  });

  if (!Array.isArray(p.prompts) || p.prompts.length < 2) err("prompts needs at least two questions");
  if (!Array.isArray(p.related)) err("related must be an array of ids");
  else p.related.forEach(id => { if (!allIds.has(id)) err(`related "${id}" does not exist`); });
  if (!Array.isArray(p.references) || !p.references.length) err("references needs at least one entry");
  else p.references.forEach((r, i) => {
    if (typeof r?.url !== "string" || !r.url.startsWith("https://")) err(`references[${i}].url must be an https URL`);
    else if (/example\.(com|org)|PLACEHOLDER/i.test(r.url)) err(`references[${i}].url is not a real source`);
    if (typeof r?.label !== "string" || !r.label.trim()) err(`references[${i}].label`);
  });

  if (local.length) { errors += local.length; out.push(`ERROR ${rel}:\n      ` + local.join("\n      ")); }
}

// ---- run -------------------------------------------------------------------------------
const dir = join(root, "data", "protocols");
const files = existsSync(dir) ? walk(dir).sort() : [];
const parsed = files.map(f => { try { return JSON.parse(readFileSync(f, "utf8")); } catch { return null; } });
const allIds = new Set(parsed.filter(Boolean).map(p => p.id));
files.forEach(f => checkProtocol(f, allIds));

// duplicate names / shorts
for (const key of ["short", "name"]) {
  const seen = new Map();
  parsed.filter(Boolean).forEach(p => {
    if (typeof p[key] !== "string") return;
    if (seen.has(p[key])) { out.push(`WARN  ${p.id}: ${key} "${p[key]}" is also used by ${seen.get(p[key])}`); warnings++; }
    else seen.set(p[key], p.id);
  });
}

// chapter prose
if (new Set(PROBLEMS).size !== PROBLEMS.length) { errors++; out.push("ERROR concepts.json: duplicate concept id"); }
const isText = (v, n) => Array.isArray(v) && v.length >= n && v.every(x => typeof x === "string" && x.trim());
CONCEPTS.forEach((c, i) => {
  const local = [];
  if (c.num !== i + 1) local.push(`num is ${c.num}, expected ${i + 1}`);
  if (!isText(c.intro, 2)) local.push("intro needs at least two paragraphs");
  if (!isText(c.prompts, 2)) local.push("prompts needs at least two questions");
  if (!Array.isArray(c.approaches) || !c.approaches.length || !c.approaches.every(a => typeof a?.label === "string" && a.label.trim())) local.push("approaches needs at least one label");
  if (!Array.isArray(c.readNext) || !c.readNext.length) local.push("readNext needs at least one protocol");
  else c.readNext.forEach(r => {
    if (!allIds.has(r?.id)) local.push(`readNext id "${r?.id}" does not exist`);
    if (typeof r?.why !== "string" || !r.why.trim()) local.push(`readNext ${r?.id} needs a why`);
  });
  if (local.length) { errors += local.length; out.push(`ERROR concepts.json (${c.id}):\n      ` + local.join("\n      ")); }
});

// syntax-check the JavaScript modules
const jsDir = join(root, "js");
if (existsSync(jsDir)) {
  for (const f of walk(jsDir)) {
    const r = spawnSync(process.execPath, ["--input-type=module", "--check"], { input: readFileSync(f, "utf8"), encoding: "utf8" });
    if (r.status !== 0) { errors++; out.push(`ERROR ${relative(root, f)}: syntax error\n      ${r.stderr.trim().split("\n").slice(0, 4).join("\n      ")}`); }
  }
}

// regenerate the index
if (files.length) {
  writeFileSync(join(dir, "index.json"), JSON.stringify({ protocols: files.map(f => relative(dir, f).replace(/\\/g, "/")) }, null, 2) + "\n");
}

if (out.length) console.log(out.join("\n") + "\n");
console.log(`${files.length} protocol files, ${allIds.size} unique ids, ${errors} error(s), ${warnings} warning(s). index.json ${files.length ? "written" : "not written"}.`);
process.exit(errors ? 1 : 0);
