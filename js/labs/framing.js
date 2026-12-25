// Chapter 2 — Framing.
import { svg, t, line, rect, box, btn, slider, stat, explain, bindSlider, bindClick, bindSelect, select } from "./core.js";
import { renderDiagram } from "../diagram.js";
import { store, concept } from "../store.js";
import { esc, clamp } from "../ui.js";

const hex = n => "0x" + n.toString(16).toUpperCase().padStart(2, "0");

// ---------------------------------------------------------------------------
// UART framing: where the receiver samples with a slightly wrong baud rate.
// ---------------------------------------------------------------------------
const uart = {
  id: "uart",
  title: "UART framing",
  blurb: "No clock wire. A start bit, eight data bits and a stop bit, timed by an agreed baud rate.",
  state: () => ({ byte: 0x55, err: 0 }),
  view(s) {
    const bits = [1, 0, ...[...Array(8)].map((_, i) => (s.byte >> i) & 1), 1, 1]; // idle, start, d0..d7, stop, idle
    const names = ["idle", "start", "D0", "D1", "D2", "D3", "D4", "D5", "D6", "D7", "stop", "idle"];
    const rxT = 1 + s.err / 100;                       // receiver's bit cell, in transmitter cells
    const samples = [...Array(10)].map((_, k) => {
      const a = 1 + (k + 0.5) * rxT;                   // position in transmitter cells
      const cell = clamp(Math.floor(a), 0, 11);
      return { k, a, ok: cell === k + 1, value: bits[cell] };
    });
    const startOk = samples[0].ok;
    const data = samples.slice(1, 9).reduce((acc, x, i) => acc | (x.value << i), 0);
    const stopOk = samples[9].ok && samples[9].value === 1;
    const good = startOk && stopOk;
    const x0 = 96, cw = 68;
    const yHi = 54, yLo = 104;
    let g = "";
    names.forEach((n, j) => { g += t(x0 + j * cw + cw / 2, 28, n, { anchor: "middle", sub: true, mono: true }); });
    const pts = [[x0, yHi]];
    bits.forEach((b, j) => { const y = b ? yHi : yLo; pts.push([x0 + j * cw, y], [x0 + (j + 1) * cw, y]); });
    g += `<polyline points="${pts.map(p => p.join(",")).join(" ")}" class="ln s-accent" stroke-width="2.6"/>`;
    bits.slice(1, 11).forEach((b, i) => { g += t(x0 + (i + 1) * cw + cw / 2, b ? yHi - 8 : yLo + 18, b, { anchor: "middle", mono: true, size: 12, tone: "accent" }); });
    samples.forEach(sm => {
      const x = x0 + sm.a * cw;
      g += line(x, 40, x, 150, { tone: sm.ok ? "ok" : "err", dash: true, thin: true });
      g += t(x, 164, sm.value, { anchor: "middle", mono: true, size: 12, b: true, tone: sm.ok ? "ok" : "err" });
    });
    g += t(x0 - 10, yHi + 4, "TX", { anchor: "end", b: true, tone: "accent" });
    g += t(x0 - 10, 164, "RX", { anchor: "end", b: true, tone: sm0(samples) });
    g += t(x0, 196, "dashed lines: where the receiver samples, at the middle of its own bit cells", { sub: true });
    g += t(x0, 216, sm0(samples) === "ok" ? "every sample lands in its own bit" : "a sample drifted into the neighbouring bit", { sub: true, tone: sm0(samples) });
    const margin = Math.max(0, 10 - 9.5 * rxT) * 100;
    const ch = good && data >= 32 && data < 127 ? ` '${String.fromCharCode(data)}'` : "";
    return {
      toolbar: [
        `<label class="lab-slider">Byte: <input type="number" id="uByte" min="0" max="255" step="1" value="${s.byte}" aria-label="Byte to send"/></label>`,
        btn("uRand", "Random byte", { cls: "btn sm" }),
        slider("uErr", "Receiver clock error", s.err, -10, 10, 0.5, "%", 1),
        stat(good ? `decoded ${hex(data)}${ch} · stop-bit sample ${margin.toFixed(0)}% into the stop bit` : "framing error: bad stop bit", good ? "good" : "bad"),
      ].join(""),
      stage: svg(226, g, "UART waveform with receiver sampling points"),
      explain: [
        { tag: "The frame", html: "The line idles high. A falling edge is the <strong>start bit</strong>; the receiver waits half a bit cell, then samples every cell: eight data bits, least significant first, then a <strong>stop bit</strong> that must be high. There is no clock wire and no address." },
        { tag: "Try this", html: "Drag <strong>Receiver clock error</strong> out to ±5%. The receiver samples at the middle of its own, slightly wrong, bit cells, so the error accumulates: by the tenth sample it has drifted into a neighbouring bit. UARTs work because both ends only have to agree to within a few percent." },
        { tag: "Why it did not scale", html: "Ten bit cells carry eight bits, every byte pays a start and a stop bit, and nothing identifies the receiver. SPI drops framing altogether; I²C replaces bit cells with start and stop conditions that data cannot imitate." },
      ],
    };
  },
  wire(root, s, ctx) {
    const inp = root.querySelector("#uByte");
    if (inp) inp.addEventListener("change", () => { s.byte = clamp(Math.round(+inp.value || 0), 0, 255); ctx.rebuild(); });
    bindClick(root, "uRand", () => { s.byte = Math.floor(Math.random() * 256); ctx.rebuild(); });
    bindSlider(root, "uErr", "err", ctx);
  },
};
const sm0 = samples => (samples.every(x => x.ok) ? "ok" : "err");

// ---------------------------------------------------------------------------
// Bit stuffing.
// ---------------------------------------------------------------------------
const stuff = {
  id: "stuff",
  title: "Bit stuffing",
  blurb: "A flag must never appear in the data. One inserted bit keeps it out.",
  state: () => ({ mode: "can", hex: "FF F0 7E" }),
  view(s) {
    let bytes = s.hex.trim().split(/[\s,]+/).filter(Boolean).map(h => parseInt(h, 16));
    bytes = bytes.filter(n => Number.isFinite(n)).slice(0, 8).map(n => n & 0xff);
    const raw = bytes.flatMap(b => [...Array(8)].map((_, i) => (b >> (7 - i)) & 1));
    const out = []; let run = 0, prev = null;
    raw.forEach(bit => {
      out.push({ bit, ins: false });
      run = bit === prev ? run + 1 : 1; prev = bit;
      if (run === 5 && (s.mode === "can" || bit === 1)) {
        const ins = s.mode === "can" ? 1 - bit : 0;
        out.push({ bit: ins, ins: true }); run = 1; prev = ins;
      }
    });
    const cw = Math.min(26, 820 / Math.max(1, out.length)), x0 = 50;
    const row = (y, arr) => arr.map((b, i) => {
      const x = x0 + i * cw;
      return rect(x, y, cw - 1, 30, { cls: `cell ${b.ins ? "f-warn o35 s-warn" : b.bit ? "f-accent o30 s-accent" : "s-border"}`, rx: 3 }) +
        (cw >= 13 ? t(x + (cw - 1) / 2, y + 20, b.bit, { anchor: "middle", mono: true, size: 11 }) : "");
    }).join("");
    const rawStr = raw.join("");
    const hasFlag = s.mode === "hdlc" ? /111111/.test(rawStr) : /(00000|11111)/.test(rawStr);
    let g = t(x0 - 10, 38, "data", { anchor: "end", b: true, sub: true }) + row(20, raw.map(bit => ({ bit, ins: false })));
    g += t(x0 - 10, 98, "wire", { anchor: "end", b: true, sub: true }) + row(80, out);
    g += t(x0, 134, `data: ${raw.length} bits · on the wire: ${out.length} bits · ${out.filter(b => b.ins).length} inserted`, { sub: true, mono: true });
    return {
      toolbar: [
        `<label class="lab-slider">Bytes (hex): <input type="text" id="stHex" value="${esc(s.hex)}" spellcheck="false" aria-label="Bytes to encode, in hex"/></label>`,
        btn("stGo", "Encode", { cls: "btn sm" }),
        btn("stCan", "CAN", { cls: s.mode === "can" ? "active btn sm" : "btn sm" }),
        btn("stHd", "HDLC", { cls: s.mode === "hdlc" ? "active btn sm" : "btn sm" }),
        stat(`+${(((out.length / Math.max(1, raw.length)) - 1) * 100).toFixed(1)}%`),
      ].join(""),
      stage: svg(146, g, "Data bits and the same bits after stuffing"),
      note: s.mode === "can"
        ? `CAN forbids six equal bits in a row, because the receiver's clock is recovered from transitions. After <b>five equal bits</b> the transmitter inserts the opposite bit and the receiver removes it. ${hasFlag ? "Your input contained five equal bits, so " + out.filter(b => b.ins).length + " bit(s) had to be inserted." : "This input needed no stuffing."}`
        : `HDLC marks frame edges with the flag <code>01111110</code>. After <b>five 1s</b> the transmitter inserts a 0, so the flag can never occur in the payload. ${hasFlag ? "Your input contained the flag pattern; without stuffing the receiver would have ended the frame early." : "This input needed no stuffing."}`,
      explain: [
        { tag: "Why it matters", html: "Once a reserved pattern cannot occur inside the payload, <strong>one pattern marks the end of a frame</strong> and no length field is needed. The receiver finds the flag, strips the stuffed bits, and is aligned again after every frame." },
        { tag: "The cost", html: "Stuffing makes the frame length depend on the data. CAN controllers accept a small overhead; protocols that need a fixed size instead scramble the data (PCIe 3.0 and later) or use special coded symbols (PCIe 1.0's <code>8B/10B</code> commas) that data cannot produce." },
      ],
    };
  },
  wire(root, s, ctx) {
    bindClick(root, "stGo", () => { const v = root.querySelector("#stHex")?.value ?? ""; s.hex = v; ctx.rebuild(); });
    bindClick(root, "stCan", () => { s.mode = "can"; ctx.rebuild(); });
    bindClick(root, "stHd", () => { s.mode = "hdlc"; ctx.rebuild(); });
  },
};

// ---------------------------------------------------------------------------
// Frame explorer: the packet diagrams that ship with the protocol files.
// ---------------------------------------------------------------------------
const frames = {
  id: "frames",
  title: "Frames on real protocols",
  blurb: "Pick a protocol and read its frame field by field.",
  state: () => ({ id: "ethernet" }),
  view(s) {
    const list = store.protocols.filter(p => p.diagram?.kind === "packet");
    const p = store.byId.get(s.id)?.diagram?.kind === "packet" ? store.byId.get(s.id) : list[0];
    if (!p) return { toolbar: "", stage: `<p class="empty">No packet diagrams yet.</p>`, note: "", explain: "" };
    const f = p.problems.framing;
    return {
      toolbar: [
        select("frId", "Protocol", list.map(x => ({ v: x.id, n: `${x.short} (${x.year})` })), p.id),
        stat(`<a href="#/protocol/${p.id}">open ${esc(p.short)}</a>`),
      ].join(""),
      stage: renderDiagram(p.diagram),
      note: `<b>${esc(f.approach)}.</b> ${esc(f.summary)}`,
      explain: [
        { tag: "How to read it", html: "Coloured fields by role: <strong>addresses</strong> pick the recipient, <strong>data</strong> is the payload, <strong>control</strong> fields say what to do with it, and <strong>error</strong> fields protect it. Fields marked <em>timing</em> exist only to prepare the receiver." },
        { tag: "Compare", html: "Ethernet sends a preamble and then trusts a length field; CAN ends when the bus goes idle again; TCP has no frame edges at all because IP already delimited the segment. Each choice follows from what the layer below already guarantees." },
      ],
    };
  },
  wire(root, s, ctx) { bindSelect(root, "frId", "id", ctx); },
};

// ---------------------------------------------------------------------------
// PCIe's three layers: the framing story of one memory write.
// ---------------------------------------------------------------------------
const TRACE = [
  { a: "tx0", pkt: "[Hdr: MWr, Addr=0xE000] [Data: 0xCAFE]", desc: "The driver's write becomes a TLP: a memory write with an address and a payload. Nothing at this layer depends on the link speed." },
  { a: "tx1", pkt: "[Seq 07] [TLP] [32-bit LCRC]", desc: "A sequence number and a CRC are added, and a copy is kept in the replay buffer in case the wire corrupts it." },
  { a: "tx2", pkt: "[STP] [128b/130b scrambled bits] [END]", desc: "Framing tokens are added, the bits are scrambled so the clock can be recovered, and the SerDes sends them over the differential pairs." },
  { a: "wire", pkt: "differential signal, no clock wire", desc: "Only the physical layer knows what the wire looks like. Going from 2.5 to 32 GT/s changes nothing above this line." },
  { a: "rx2", pkt: "CDR → deserialise → unscramble", desc: "The receiver recovers the clock from the transitions, equalizes the signal, checks the framing tokens and hands a TLP up." },
  { a: "rx1", pkt: "LCRC ok → ACK DLLP back to the transmitter", desc: "The CRC is checked. If it matches, the sequence number is stripped and an acknowledgement goes back, freeing the replay buffer." },
  { a: "rx0", pkt: "0xCAFE → BAR0 at 0xE000", desc: "The GPU receives the same memory write the driver issued. A driver written for PCIe 1.0 still works on 6.0 because this layer never changed." },
];
const stack = {
  id: "stack",
  title: "Layered framing: a PCIe write",
  blurb: "Follow one memory write down the three layers of PCIe and up the other side.",
  state: () => ({ step: 0 }),
  view(s) {
    const cur = TRACE[s.step];
    const bx = (x, y, id, title, sub) => box({ x, y, w: 290, h: 50, title, sub, on: cur.a === id, tone: cur.a === id ? "accent" : undefined, size: 12.5 });
    let g = t(185, 20, "CPU / root complex (transmit)", { anchor: "middle", b: true, sub: true }) + t(735, 20, "GPU (receive)", { anchor: "middle", b: true, sub: true });
    g += bx(40, 30, "tx0", "Transaction layer", "TLP: memory read/write, config") + bx(40, 92, "tx1", "Data link layer", "seq, LCRC, replay, credits") + bx(40, 154, "tx2", "Physical layer", "8b/10b → 128b/130b → PAM4");
    g += bx(590, 30, "rx0", "Transaction layer", "decodes a BAR0 write") + bx(590, 92, "rx1", "Data link layer", "checks LCRC, returns ACK/NAK") + bx(590, 154, "rx2", "Physical layer", "CDR, equalization, FEC");
    g += line(330, 179, 590, 179, { tone: cur.a === "wire" ? "warn" : "ok", w: cur.a === "wire" ? 5 : 3 });
    g += t(460, 170, "TX+/− serial lanes", { anchor: "middle", sub: true, mono: true });
    g += rect(40, 222, 840, 44, { cls: "box" });
    g += t(58, 240, `packet now: ${cur.pkt}`, { mono: true, size: 11.5, tone: "accent" });
    g += t(58, 257, `stage ${s.step + 1} of 7`, { sub: true });
    return {
      toolbar: [btn("stPrev", "← Back", { cls: "btn sm" }), btn("stNext", `Next (${(s.step + 1) % 7 + 1}/7) →`, { cls: "btn sm active" }), stat(esc(cur.pkt), "")],
      stage: svg(278, g, "The three layers of PCIe on both sides of a link"),
      note: cur.desc,
      explain: [{ tag: "Why layers", html: "Each layer only talks to its neighbour. PCIe changed the physical layer three times (<code>8b/10b</code>, <code>128b/130b</code>, PAM4 with FEC) and left the transaction layer, and every driver above it, alone." }],
    };
  },
  wire(root, s, ctx) {
    bindClick(root, "stNext", () => { s.step = (s.step + 1) % 7; ctx.rebuild(); });
    bindClick(root, "stPrev", () => { s.step = (s.step + 6) % 7; ctx.rebuild(); });
  },
};

export const framingLabs = [uart, stuff, frames, stack];
