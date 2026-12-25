// Chapter 7 — Error control.
import { svg, t, line, rect, box, arrow, btn, slider, select, stat, explain, bindSlider, bindClick, bindSelect } from "./core.js";
import { mulberry32 } from "../ui.js";

const pop = a => a.reduce((x, v) => x + v, 0);

// Clickable bit rows shared by the parity and CRC labs.
function bitRows(s, opts) {
  const n = s.rx.length, x0 = 150, cw = Math.min(60, 760 / n);
  let g = "";
  const row = (y, name, bits, tone, click, label) => {
    g += t(x0 - 14, y + 24, name, { anchor: "end", mono: true, size: 12, b: true, tone });
    bits.forEach((v, i) => {
      const cls = click ? `cell hit ${v !== s.tx[i] ? "f-err o40 s-err" : "f-" + tone + " o18 s-" + tone}` : `cell f-${tone} o18 s-${tone}`;
      g += rect(x0 + i * cw + 1, y, cw - 2, 36, { cls, rx: 4, attrs: click ? `data-flip="${i}" role="button" tabindex="0" aria-label="bit ${i} is ${v}"` : "" });
      if (cw >= 20) g += t(x0 + i * cw + cw / 2, y + 23, v, { anchor: "middle", mono: true, size: 13, b: true });
    });
    if (label) g += t(x0 + n * cw + 12, y + 23, label, { mono: true, size: 12, tone });
    return x0 + n * cw;
  };
  const a = row(34, "sent", s.tx, "accent", false, opts.txExtra);
  const b = row(96, "received", s.rx, "accent2", true, opts.rxExtra);
  g += t(x0, 162, opts.hint, { sub: true });
  return svg(174, g, opts.label);
}
function wireFlip(root, s, ctx) {
  const flip = el => { s.rx[+el.dataset.flip] ^= 1; ctx.rebuild(); };
  root.querySelectorAll("[data-flip]").forEach(el => {
    el.addEventListener("click", () => flip(el));
    el.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); flip(el); } });
  });
}
const flipRandom = (s, k) => {
  const idx = [...s.rx.keys()];
  for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
  idx.slice(0, k).forEach(i => { s.rx[i] ^= 1; });
};

// ---------------------------------------------------------------------------
// Parity.
// ---------------------------------------------------------------------------
const parity = {
  id: "parity",
  title: "Parity",
  blurb: "One extra bit per byte. It catches most single errors, and it cannot fix anything.",
  state: () => ({ tx: [1, 0, 1, 1, 0, 1, 0, 0], rx: [1, 0, 1, 1, 0, 1, 0, 0] }),
  view(s) {
    const p = pop(s.tx) % 2, seen = pop(s.rx) + p, ok = seen % 2 === 0, changed = s.rx.some((v, i) => v !== s.tx[i]);
    return {
      toolbar: [
        btn("py1", "Flip 1 bit", { cls: "btn sm" }), btn("py2", "Flip 2 bits", { cls: "btn sm" }), btn("py3", "Flip 3 bits", { cls: "btn sm" }), btn("py0", "Reset", { cls: "btn sm" }),
        stat(changed ? (ok ? "parity matches: BAD DATA ACCEPTED" : "parity mismatch: error detected, cannot be fixed") : "parity matches: accepted", changed ? (ok ? "bad" : "") : "good"),
      ].join(""),
      stage: bitRows(s, { txExtra: `parity bit = ${p} (even)`, rxExtra: `${pop(s.rx)} ones + ${p} → ${seen % 2 ? "odd" : "even"}`, hint: "Click a received bit to flip it, or use the buttons. Red cells differ from what was sent.", label: "Parity check on one byte" }),
      note: changed
        ? (ok ? "An <b>even</b> number of bits changed, so the count of ones is still even. The receiver accepts the byte and nobody ever knows."
              : "An <b>odd</b> number of bits changed. The receiver knows the byte is wrong, but parity cannot say which bit, so the best it can do is raise an error.")
        : "Even parity: the transmitter adds a bit so that the total number of ones is even. The receiver counts.",
      explain: [
        { tag: "Try this", html: "<strong>Flip 1 bit</strong>: caught. <strong>Flip 3 bits</strong>: caught. <strong>Flip 2 bits</strong>: <b>silent data corruption</b>. Parity is blind to every even number of errors." },
        { tag: "Where it was used", html: "IBM System/360 channels, PCI (<code>PAR</code>, <code>PERR#</code>, <code>SERR#</code>) and most memory until the 1990s. It costs one wire and nothing else. What replaced it: ECC in memory, CRC with replay on serial links." },
      ],
    };
  },
  wire(root, s, ctx) {
    bindClick(root, "py1", () => { flipRandom(s, 1); ctx.rebuild(); });
    bindClick(root, "py2", () => { flipRandom(s, 2); ctx.rebuild(); });
    bindClick(root, "py3", () => { flipRandom(s, 3); ctx.rebuild(); });
    bindClick(root, "py0", () => { s.rx = [...s.tx]; ctx.rebuild(); });
    wireFlip(root, s, ctx);
  },
};

// ---------------------------------------------------------------------------
// CRC-32, computed for real.
// ---------------------------------------------------------------------------
function crc32(bytes) {
  let crc = 0xffffffff;
  for (const b of bytes) {
    let c = (crc ^ b) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
const word = bits => [0, 1, 2, 3].map(k => bits.slice(k * 8, k * 8 + 8).reduce((a, v, i) => (a << 1) | v, 0));
const crc = {
  id: "crc",
  title: "Parity against CRC-32",
  blurb: "The same flipped bits, checked two ways. A polynomial catches what a count cannot.",
  state: () => ({ tx: [1, 0, 1, 1, 0, 1, 0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 0, 0, 1, 1, 1, 1, 0, 0, 1, 0, 1, 0, 1, 0, 1, 1], rx: null }),
  view(s) {
    s.rx ??= [...s.tx];
    const p = pop(s.tx) % 2;
    const parityOk = (pop(s.rx) + p) % 2 === 0;
    const sent = crc32(word(s.tx)), got = crc32(word(s.rx));
    const crcOk = sent === got;
    const changed = s.rx.some((v, i) => v !== s.tx[i]);
    const n = s.rx.filter((v, i) => v !== s.tx[i]).length;
    return {
      toolbar: [
        btn("cr1", "Flip 1", { cls: "btn sm" }), btn("cr2", "Flip 2", { cls: "btn sm" }), btn("cr3", "Flip 3", { cls: "btn sm" }), btn("cr5", "Flip 5", { cls: "btn sm" }), btn("cr0", "Reset", { cls: "btn sm" }),
        stat(`parity: ${changed ? (parityOk ? "misses it" : "detects") : "pass"} · CRC: ${changed ? (crcOk ? "misses it" : "detects") : "pass"}`, changed ? (crcOk ? "bad" : "good") : "good"),
      ].join(""),
      stage: bitRows(s, { txExtra: `CRC ${sent.toString(16).toUpperCase().padStart(8, "0")}`, rxExtra: `CRC ${got.toString(16).toUpperCase().padStart(8, "0")}`, hint: "Click received bits, or flip several at once. A 32-bit word, the Ethernet CRC-32 polynomial.", label: "Parity and CRC-32 check on a 32-bit word" }),
      note: !changed ? "Nothing has changed. Both checks pass."
        : `You flipped <b>${n}</b> bit${n === 1 ? "" : "s"}. Parity ${parityOk ? "sees nothing wrong" : "sees a wrong count"}. CRC-32 ${crcOk ? "sees nothing wrong" : "sees a different remainder"}.`,
      explain: [
        { tag: "Why the CRC wins", html: "Parity only counts ones. A CRC divides the message by a polynomial and keeps the remainder, so an error is caught unless the error pattern itself is divisible by that polynomial. For CRC-32 that rules out every error of up to five flipped bits in a message this short, and every burst of 32 bits or fewer." },
        { tag: "Detecting is not repairing", html: "A CRC says <em>wrong</em>, not <em>which bit</em>. The link then has a choice: drop the packet and let a higher layer resend (Ethernet), resend from a replay buffer in hardware (PCIe, SATA, InfiniBand), or add enough check bits to correct the error on the spot (ECC memory, and the FEC of PCIe 6.0)." },
      ],
    };
  },
  wire(root, s, ctx) {
    [["cr1", 1], ["cr2", 2], ["cr3", 3], ["cr5", 5]].forEach(([id, k]) => bindClick(root, id, () => { flipRandom(s, k); ctx.rebuild(); }));
    bindClick(root, "cr0", () => { s.rx = [...s.tx]; ctx.rebuild(); });
    wireFlip(root, s, ctx);
  },
};

// ---------------------------------------------------------------------------
// CRC plus replay, as on PCIe.
// ---------------------------------------------------------------------------
const RS = {
  clean: [
    ["Transmit", "TX sends TLP <code>seq 42</code> with a 32-bit LCRC. A copy stays in the replay buffer."],
    ["Check", "RX recomputes the CRC. It matches."],
    ["Acknowledge", "RX sends an <code>ACK</code> DLLP naming sequence 42."],
    ["Done", "TX removes sequence 42 from the replay buffer. The operating system saw none of this."],
  ],
  bad: [
    ["Transmit", "TX sends TLP <code>seq 42</code> with a 32-bit LCRC. A copy stays in the replay buffer."],
    ["Check", "RX recomputes the CRC. It does not match: the packet is dropped."],
    ["Negative acknowledge", "RX sends a <code>NAK</code> asking for sequence 42 again."],
    ["Replay", "TX resends the copy from the replay buffer. No driver was involved."],
    ["Check", "RX recomputes the CRC on the replayed packet. It matches."],
    ["Done", "RX sends <code>ACK</code>. TX removes sequence 42 from the replay buffer."],
  ],
};
const replay = {
  id: "replay",
  title: "CRC and replay",
  blurb: "A bad packet is not an interrupt. The link fixes it itself, in nanoseconds.",
  state: () => ({ bad: false, step: 0, started: false }),
  view(s) {
    const steps = s.bad ? RS.bad : RS.clean, k = s.step;
    let g = box({ x: 40, y: 54, w: 220, h: 96, title: "TX replay buffer", sub: k >= steps.length - 1 ? "sequence 42 freed" : "holds sequence 42", titleTone: "accent", size: 13 });
    g += box({ x: 660, y: 54, w: 220, h: 96, title: "RX CRC check", sub: !s.started ? "waiting" : k === 1 ? (s.bad ? "CRC mismatch" : "CRC ok") : k >= steps.length - 1 ? "delivered ✓" : s.bad ? "dropped, waiting for replay" : "delivered ✓", titleTone: "accent", size: 13 });
    g += line(260, 122, 660, 122, { tone: "accent", w: 2 });
    const toRight = (s.bad ? [0, 3] : [0]).includes(k), toLeft = (s.bad ? [2, 5] : [2]).includes(k);
    if (s.started && toRight) g += arrow(270, 112, 648, 112, { tone: k === 0 || !s.bad ? "accent" : "warn", w: 4 }) + t(460, 100, k === 0 ? "TLP seq 42 + LCRC" : "replayed TLP seq 42", { anchor: "middle", mono: true, size: 11.5, b: true });
    if (s.started && s.bad && k === 1) g += t(460, 146, "a bit flipped on the wire", { anchor: "middle", sub: true, tone: "err" });
    if (toLeft) g += arrow(650, 132, 272, 132, { tone: "ok", w: 3, dash: true }) + t(460, 170, k === 5 ? "ACK" : "NAK: resend 42", { anchor: "middle", mono: true, size: 11.5, b: true, tone: k === 5 ? "ok" : "warn" });
    if (!s.started) g += t(460, 100, "choose a packet to send", { anchor: "middle", sub: true });
    return {
      toolbar: [btn("rpClean", "Send a clean TLP", { cls: "btn-ok" }), btn("rpBad", "Send a corrupted TLP", { cls: "btn-err" }), btn("rpNext", "Next step →", { cls: "btn sm active", disabled: !s.started || k >= steps.length - 1 }), stat(s.started ? `step ${k + 1} of ${steps.length}` : "idle", s.bad && k === 1 ? "bad" : "")],
      stage: svg(170, g, "A transmitter with a replay buffer and a receiver checking CRC"),
      note: s.started ? `<b>${steps[k][0]}.</b> ${steps[k][1]}` : "The transmitter keeps a copy of every unacknowledged packet. That copy is what makes a link lossless.",
      explain: [
        { tag: "What the OS sees", html: "Nothing. Whether the wire delivered the packet the first time or the third, the device driver gets the same TLP. This is why PCIe links run for years with raw bit error rates no one ever notices." },
        { tag: "The price", html: "Replay buffer memory for every outstanding sequence number, and a latency spike of tens to hundreds of nanoseconds whenever an error happens. At 64 GT/s with PAM4 those spikes would be constant, which is why PCIe 6.0 repairs most errors before they reach the CRC." },
      ],
    };
  },
  wire(root, s, ctx) {
    bindClick(root, "rpClean", () => { s.bad = false; s.step = 0; s.started = true; ctx.rebuild(); });
    bindClick(root, "rpBad", () => { s.bad = true; s.step = 0; s.started = true; ctx.rebuild(); });
    bindClick(root, "rpNext", () => { s.step++; ctx.rebuild(); });
  },
};

// ---------------------------------------------------------------------------
// ARQ strategies: simulated stop-and-wait, go-back-N and selective repeat.
// Time is in frame-transmission times. A frame is sent in 1 unit, takes `a` to
// propagate, and is lost with probability `loss`; acknowledgements can be lost
// too. Timers fire after RTT + window + 2.
// ---------------------------------------------------------------------------
function simArq(scheme, N, loss, rtt, seed) {
  const rng = mulberry32(seed), a = rtt / 2;
  const W = scheme === "sw" ? 1 : Math.max(2, Math.ceil(rtt) + 3);
  const tOut = rtt + W + 2;
  const lost = () => rng() * 100 < loss;
  const acked = Array(N).fill(false);
  let now = 0, free = 0, next = 0, retrans = 0, rcv = 0, order = 0, guard = 0;
  const rcvd = new Set(), ev = [], timers = new Map(), log = [];
  const push = (t, k, seq) => ev.push({ t, k, seq, order: order++ });
  const sendFrame = (seq, re) => {
    const ts = Math.max(free, now); free = ts + 1;
    if (re) retrans++;
    const l = lost();
    log.push({ t0: ts, t1: ts + 1 + a, kind: "frame", seq, lost: l, re });
    if (!l) push(ts + 1 + a, "arr", seq);
    const dl = ts + 1 + tOut; timers.set(seq, dl); push(dl, "to", seq);
  };
  const sendAck = seq => { const l = lost(); log.push({ t0: now, t1: now + a, kind: "ack", seq, lost: l }); if (!l) push(now + a, "ack", seq); };
  while (next < Math.min(W, N)) sendFrame(next++, false);
  while (acked.some(x => !x)) {
    if (guard++ > 100000) break;
    ev.sort((p, q) => p.t - q.t || p.order - q.order);
    const e = ev.shift(); if (!e) break;
    now = e.t;
    if (e.k === "arr") {
      if (scheme === "sr") {
        // The receiver keeps whatever arrives at or below its window and always answers:
        // a repeat means the earlier acknowledgement was lost.
        if (e.seq < rcv + W) {
          rcvd.add(e.seq);
          if (e.seq === rcv) while (rcvd.has(rcv)) rcv++;
          sendAck(e.seq);
        }
      } else if (e.seq === rcv) { rcv++; sendAck(scheme === "sw" ? e.seq : rcv - 1); }
      else if (e.seq < rcv) sendAck(scheme === "sw" ? e.seq : rcv - 1);
    } else if (e.k === "ack") {
      if (scheme === "sr") { acked[e.seq] = true; timers.delete(e.seq); }
      else for (let k = scheme === "sw" ? e.seq : 0; k <= e.seq; k++) { acked[k] = true; timers.delete(k); }
      const base = acked.indexOf(false);
      if (base < 0) break;
      while (next < N && next <= base + W - 1) sendFrame(next++, false);
    } else if (e.k === "to") {
      if (acked[e.seq] || timers.get(e.seq) !== e.t) continue;
      if (scheme === "sr") sendFrame(e.seq, true);
      else for (let k = e.seq; k < next; k++) if (!acked[k]) sendFrame(k, true);
    }
  }
  return { T: now, retrans, eff: N / now, log, W };
}

const SCHEMES = [["sw", "Stop-and-wait"], ["gbn", "Go-back-N"], ["sr", "Selective repeat"]];
const ARQNAME = { sw: "stop-and-wait", gbn: "go-back-N", sr: "selective repeat" };
const arq = {
  id: "arq",
  title: "Three ways to resend",
  blurb: "Once an error is detected, what gets sent again: one frame, a whole window, or only the missing one?",
  state: () => ({ loss: 10, rtt: 4, scheme: "gbn" }),
  view(s) {
    const N = 400, o = { loss: s.loss, rtt: s.rtt, seed: 9 };
    const res = Object.fromEntries(SCHEMES.map(([k]) => [k, simArq(k, N, s.loss, s.rtt, 9)]));
    const cur = res[s.scheme];
    const entries = cur.log.slice(0, 16);
    const tEnd = Math.max(...entries.map(e => e.t1), 1);
    const X = time => 130 + (time / tEnd) * 750;
    let g = t(100, 70, "sender", { anchor: "end", b: true, sub: true }) + t(100, 226, "receiver", { anchor: "end", b: true, sub: true });
    g += line(130, 82, 900, 82, { tone: "border", thin: true }) + line(130, 214, 900, 214, { tone: "border", thin: true });
    entries.forEach(e => {
      const isFrame = e.kind === "frame", y0 = isFrame ? 82 : 214, y1 = isFrame ? 214 : 82;
      const tone = e.lost ? "err" : isFrame ? (e.re ? "warn" : "accent") : "ok";
      g += line(X(e.t0), y0, X(e.t1), y1, { tone, thin: true, dash: e.lost || e.re });
      g += t((X(e.t0) + X(e.t1)) / 2 + 7, (y0 + y1) / 2 + 4, (isFrame ? "" : "ack ") + e.seq + (e.lost ? " ✕" : e.re ? " again" : ""), { mono: true, size: 10, tone });
    });
    g += t(460, 254, `${ARQNAME[s.scheme]}: the first ${entries.length} transmissions. Red with ✕ = lost, amber dashed = retransmitted, green = acknowledgement.`, { anchor: "middle", sub: true });
    const bar = (y, label, r, tone) => {
      g += t(130, y - 5, `${label}  (${r.retrans} retransmissions)`, { sub: true });
      g += rect(130, y, 640, 16, { cls: "s-border", rx: 4 });
      g += rect(130, y, Math.max(2, 640 * Math.min(1, r.eff)), 16, { cls: `f-${tone} o45`, rx: 4 });
      g += t(780, y + 13, `${(r.eff * 100).toFixed(1)}%`, { mono: true, size: 11, tone });
    };
    bar(294, "stop-and-wait", res.sw, "warn");
    bar(336, `go-back-N, window ${res.gbn.W}`, res.gbn, "accent");
    bar(378, `selective repeat, window ${res.sr.W}`, res.sr, "ok");
    return {
      toolbar: [slider("aqL", "Loss", s.loss, 0, 40, 1, "%"), slider("aqR", "Round-trip time", s.rtt, 1, 20, 1, " frame times"), stat(`${N} frames · ${ARQNAME[s.scheme]} sends ${cur.retrans} extra frames`)],
      stage: svg(398, g, "Retransmission strategies, simulated"),
      note: `With <b>${s.loss}% loss</b> and a round trip of <b>${s.rtt} frame times</b>, delivering 400 frames takes <b>${res.sw.T.toFixed(0)}</b> frame times with stop-and-wait, <b>${res.gbn.T.toFixed(0)}</b> with go-back-N and <b>${res.sr.T.toFixed(0)}</b> with selective repeat.`,
      explain: [
        { tag: "Try this", html: "Set loss to 0: stop-and-wait still wastes the line, because one frame at a time cannot cover the round trip. Raise loss to 20%: go-back-N resends frames that arrived fine, selective repeat resends only what was lost." },
        { tag: "Who uses which", html: "USB bulk transfers and Modbus are stop-and-wait. Older HDLC links and TCP without selective acknowledgement behave like go-back-N. Modern links choose selective repeat: TCP SACK, PCIe's replay (which only resends after a NAK), RLC in 5G. The cost is a receiver that buffers out-of-order frames." },
      ],
    };
  },
  wire(root, s, ctx) {
    bindSlider(root, "aqL", "loss", ctx);
    bindSlider(root, "aqR", "rtt", ctx);
  },
};

// ---------------------------------------------------------------------------
// Forward error correction (PCIe 6.0).
// ---------------------------------------------------------------------------
const fec = {
  id: "fec",
  title: "Forward error correction",
  blurb: "At PAM4 speeds the replay buffer would be busy all day. Fix the errors before they need a resend.",
  state: () => ({ mode: "clean" }),
  view(s) {
    const m = s.mode, one = m === "one", many = m === "many";
    const st = one ? "single symbol error: repaired in flight ✓" : many ? "more symbols than FEC can repair!" : "clean flit ✓";
    let g = box({ x: 30, y: 96, w: 200, h: 100, title: "256-byte FLIT", sub: "236 B data · 8 B CRC · 6 B FEC", titleTone: "accent", size: 13 });
    g += arrow(230, 146, 321, 146, { tone: one ? "warn" : many ? "err" : "ok", w: 4 });
    g += t(275, 134, m === "clean" ? "clean" : one ? "1 symbol flipped" : "3 symbols flipped", { anchor: "middle", sub: true, tone: one ? "warn" : many ? "err" : "ok" });
    g += box({ x: 325, y: 96, w: 230, h: 100, title: "Reed-Solomon FEC", sub: st, subTone: many ? "err" : "ok", tone: many ? "err" : "ok", size: 13 });
    g += arrow(555, 146, 636, 146, { tone: many ? "warn" : "ok", w: 4 });
    g += box({ x: 640, y: 96, w: 250, h: 100, title: many ? "CRC catches it → replay" : "Delivered", sub: "latency cost: under 2 ns", tone: many ? "warn" : "ok", size: 13 });
    g += t(460, 232, "FEC adds redundant symbols to every flit. The receiver solves for the error instead of asking for a resend.", { anchor: "middle", sub: true });
    return {
      toolbar: [btn("feC", "Send a clean flit", { cls: "btn-ok" + (m === "clean" ? " active" : "") }), btn("fe1", "Flip 1 symbol", { cls: "btn-warn" + (one ? " active" : "") }), btn("feM", "Flip 3 symbols", { cls: "btn-err" + (many ? " active" : "") }), stat(st, many ? "bad" : "good")],
      stage: svg(246, g, "A flit passing through FEC and CRC"),
      note: m === "clean" ? "Even a clean flit pays for FEC: six extra bytes in every 256, and the decoder's latency in every flit."
        : one ? "One flipped symbol is <b>repaired by the FEC</b>. No replay, no round trip. The CRC that follows confirms the repair."
        : "The FEC can correct only a limited number of symbols. This flit is left with errors, the <b>CRC detects them</b>, and the link replays the flit. That is the last line of defence, and it is rarely needed.",
      explain: [
        { tag: "Why PCIe 6.0 needed it", html: "PAM4's three small eyes raise the raw bit error rate from about 10<sup>-12</sup> to 10<sup>-6</sup>. At 64 GT/s that would mean a replay every few microseconds. FEC repairs most errors on the fly, and the CRC plus replay handles the rest." },
        { tag: "The trade-off", html: "FEC costs redundancy on every packet and forces fixed-size flits so the code has a fixed shape. Wi-Fi, 25G-and-faster Ethernet lanes, USB4 version 2 and cellular all made the same choice for the same reason: at high rates, <strong>repairing is cheaper than resending</strong>." },
      ],
    };
  },
  wire(root, s, ctx) {
    bindClick(root, "feC", () => { s.mode = "clean"; ctx.rebuild(); });
    bindClick(root, "fe1", () => { s.mode = "one"; ctx.rebuild(); });
    bindClick(root, "feM", () => { s.mode = "many"; ctx.rebuild(); });
  },
};

export const errorLabs = [parity, crc, replay, arq, fec];
