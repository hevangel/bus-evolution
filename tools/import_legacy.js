#!/usr/bin/env node
// One-shot migration: pulls CROSS_COMPARE and BUSES out of the original
// single-file index.html into data/protocols/<family>/<id>.json stubs.
// Fields the migration cannot derive are left null; tools/check.js flags
// them until they are filled in. Safe to re-run; it only writes stubs for
// protocol files that do not exist yet.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const html = readFileSync(join(root, "index.html"), "utf8");
const start = html.indexOf("const CROSS_COMPARE = {");
const end = html.indexOf("const labState = {");
if (start < 0 || end < 0) throw new Error("Could not find CROSS_COMPARE / labState in index.html");

const { CROSS_COMPARE, BUSES } = vm.runInNewContext(
  html.slice(start, end) + "\n;({ CROSS_COMPARE, BUSES })",
  {}
);

const META = {
  ibm360:   { family: "mainframe", short: "IBM 360 I/O" },
  unibus:   { family: "mainframe", short: "UNIBUS" },
  gpib:     { family: "mainframe", short: "GPIB" },
  s100:     { family: "parallel",  short: "S-100" },
  isa8:     { family: "parallel",  short: "ISA 8-bit",  lineage: "pc-slot" },
  isa16:    { family: "parallel",  short: "ISA 16-bit", lineage: "pc-slot" },
  nubus:    { family: "parallel",  short: "NuBus" },
  mca:      { family: "parallel",  short: "MCA" },
  eisa:     { family: "parallel",  short: "EISA" },
  vlb:      { family: "parallel",  short: "VLB" },
  pci:      { family: "parallel",  short: "PCI",        lineage: "pc-slot" },
  agp:      { family: "parallel",  short: "AGP" },
  pcix:     { family: "parallel",  short: "PCI-X",      lineage: "pc-slot" },
  fsb:      { family: "cpu",       short: "FSB",        lineage: "cpu-fabric" },
  ht:       { family: "cpu",       short: "HyperTransport", lineage: "amd-fabric" },
  qpi:      { family: "cpu",       short: "QPI / UPI",  lineage: "cpu-fabric" },
  pcie1:    { family: "pcie",      short: "PCIe 1.0",   lineage: "pc-slot" },
  pcie2:    { family: "pcie",      short: "PCIe 2.0",   lineage: "pc-slot" },
  pcie3:    { family: "pcie",      short: "PCIe 3.0",   lineage: "pc-slot" },
  pcie4:    { family: "pcie",      short: "PCIe 4.0",   lineage: "pc-slot" },
  pcie5:    { family: "pcie",      short: "PCIe 5.0",   lineage: "pc-slot" },
  pcie6:    { family: "pcie",      short: "PCIe 6.0",   lineage: "pc-slot" },
  tb:       { family: "serial",    short: "Thunderbolt / USB4" },
  cxl:      { family: "fabric",    short: "CXL" },
};

const PROBLEMS = ["physical", "framing", "topology", "access", "discovery", "flow", "error", "timing", "tunneling", "software"];
const nullProblem = () => ({ approach: null, summary: null });

let written = 0;
for (const b of BUSES) {
  const m = META[b.id];
  if (!m) throw new Error("No metadata for " + b.id);
  const file = join(root, "data", "protocols", m.family, b.id + ".json");
  if (existsSync(file)) continue; // never overwrite finished work
  const problems = Object.fromEntries(PROBLEMS.map(p => [p, nullProblem()]));
  // The old per-bus text for the three dimensions it covered well is kept as
  // raw material under _legacy; the finished file must not contain _legacy.
  const out = {
    id: b.id,
    name: b.name,
    short: m.short,
    family: m.family,
    ...(m.lineage ? { lineage: m.lineage } : {}),
    core: false,
    year: b.year,
    status: b.stillAround,
    type: b.type,
    width: b.width,
    pins: b.pins,
    domains: null,
    signaling: null,
    media: null,
    topology: null,
    duplex: null,
    bandwidth: { oneWay: null, aggregate: null, note: null },
    versions: [],
    mentalModel: b.mentalModel,
    whyInvented: b.whyInvented,
    coreTradeoff: b.coreTradeoff,
    aiAngle: b.aiAngle,
    solved: b.solved,
    changed: b.changed,
    aged: b.aged,
    problems,
    diagram: null,
    tryIt: null,
    prompts: b.prompts,
    related: [],
    references: [],
    _legacy: {
      "legacy_bwMBs": b.bwMBs,
      "arbitration": b.arbitration, "discovery": b.discovery, "errorControl": b.errorControl,
      "controlProtocol": b.controlProtocol, "pinsCmp": b.pinsCmp, "arbCmp": b.arbCmp,
      "discCmp": b.discCmp, "errCmp": b.errCmp, "ctrlCmp": b.ctrlCmp,
    },
  };
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(out, null, 2) + "\n");
  written++;
}

const legacyCompare = join(root, "data", "legacy_compare.json");
if (!existsSync(legacyCompare)) {
  writeFileSync(legacyCompare, JSON.stringify(CROSS_COMPARE, null, 2) + "\n");
}
console.log(`Legacy import: ${written} stub(s) written, ${BUSES.length} buses in source.`);
