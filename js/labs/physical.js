// Chapter 1 — Representing bits.
import { svg, t, line, rect, box, btn, slider, select, stat, explain, bindSlider, bindSelect, bindClick } from "./core.js";
import { mulberry32, gauss, log10Q, clamp } from "../ui.js";

// ---------------------------------------------------------------------------
// Parallel skew. A common-clock parallel bus with realistic numbers: 6.5 ps of
// propagation per millimetre of FR-4, and a budget for everything else that
// eats the bit cell (clock-tree skew, slot-to-slot flight time, setup and hold,
// jitter). A wire whose cell edge reaches the sampling edge is read one bit
// early or late, so the receiver sees a neighbouring bit, not an inverted one.
// ---------------------------------------------------------------------------
const K = [0, -0.35, 0.25, -0.85, 0.5, -0.15, -0.95, 0.4]; // each wire's share of the mismatch
const PS_PER_MM = 6.5;
const STREAM = [0xa5, 0x3c, 0x5a, 0xc3, 0x0f, 0xf0];
const hex = n => "0x" + n.toString(16).toUpperCase().padStart(2, "0");

const skew = {
  id: "skew",
  title: "Parallel skew",
  blurb: "Eight wires and one clock: what length matching buys, and where it stops helping.",
  state: () => ({ f: 133, mm: 40, budget: 3 }),
  view(s) {
    const T = (1e6 / s.f);                          // bit cell, ps
    const band = (s.budget * 1000) / 2;             // lost on each side of the sampling edge, ps
    const x0 = 150, cw = 100, y0 = 64, rh = 30, cols = STREAM.length;
    const wires = K.map((k, i) => {
      const delay = k * s.mm * PS_PER_MM;
      const bad = T / 2 - Math.abs(delay) - band <= 0;
      const read = STREAM.map((byte, c) => {
        if (!bad) return (byte >> i) & 1;
        const src = delay > 0 ? c - 1 : c + 1;      // a late wire still shows the previous bit
        return src < 0 || src >= cols ? 0 : (STREAM[src] >> i) & 1;
      });
      return { i, delay, bad, read, margin: T / 2 - Math.abs(delay) - band };
    });
    const readBytes = STREAM.map((_, c) => wires.reduce((a, w, i) => a | (w.read[c] << i), 0));
    const badBytes = readBytes.filter((b, c) => b !== STREAM[c]).length;
    const bottom = y0 + 8 * rh, bandPx = clamp((band / T) * cw, 0, cw);

    let g = "";
    STREAM.forEach((b, c) => { g += t(x0 + c * cw + cw / 2, 34, `byte ${c} · ${hex(b)}`, { anchor: "middle", sub: true, mono: true }); });
    STREAM.forEach((_, c) => {
      const cx = x0 + c * cw + cw / 2;
      g += rect(cx - bandPx / 2, y0 - 6, bandPx, bottom - y0 + 12, { cls: "f-warn o12" });
      g += line(cx, y0 - 6, cx, bottom + 6, { tone: "warn", dash: true, thin: true });
    });
    wires.forEach(w => {
      const y = y0 + w.i * rh;
      g += t(x0 - 12, y + rh / 2 + 4, "D" + w.i, { anchor: "end", mono: true, sub: true });
      g += line(x0, y + rh / 2, x0 + cols * cw, y + rh / 2, { thin: true });
      const shift = clamp((w.delay / T) * cw, -cw, cw);
      STREAM.forEach((byte, c) => {
        const x = x0 + c * cw + 1.5 + shift;
        g += rect(x, y + 4, cw - 3, rh - 8, { cls: `cell ${w.bad ? "f-err o30 s-err" : "f-accent o18 s-accent"}`, rx: 4 });
        g += t(x + (cw - 3) / 2, y + rh / 2 + 4, (byte >> w.i) & 1, { anchor: "middle", mono: true, size: 11 });
      });
      g += t(x0 + cols * cw + 10, y + rh / 2 + 4, w.bad ? (w.delay > 0 ? "late: reads previous bit" : "early: reads next bit") : `ok · margin ${Math.round(w.margin)} ps`,
        { sub: true, tone: w.bad ? "err" : "ok" });
    });
    readBytes.forEach((b, c) => {
      const bad = b !== STREAM[c];
      g += t(x0 + c * cw + cw / 2, bottom + 30, `reads ${hex(b)}`, { anchor: "middle", mono: true, size: 11.5, b: bad, tone: bad ? "err" : "ok" });
    });
    g += t(x0, 14, "sent", { sub: true, mono: true });
    g += t(x0 + bandPx / 2 + 6, 14, "amber = lost to clock skew, flight time, setup and hold", { sub: true, tone: "warn" });

    const free = Math.max(0, T / 2 - band);
    const freeMm = Math.round(free / (PS_PER_MM * 0.95));
    return {
      toolbar: [
        slider("skF", "Clock", s.f, 10, 1000, 1, " MHz"),
        slider("skMm", "Trace mismatch", s.mm, 0, 400, 5, " mm"),
        slider("skB", "Everything else", s.budget, 0.5, 12, 0.5, " ns", 1),
        stat(`bit cell ${(T / 1000).toFixed(2)} ns · room for mismatch ${freeMm} mm`, badBytes ? "bad" : "good"),
      ].join(""),
      stage: svg(bottom + 42, g, "Eight parallel wires carrying a stream of bytes, sampled on a shared clock"),
      explain: [
        { tag: "What you are seeing", html: "Eight wires carry one byte per clock (the digits). The dashed line is the <strong>shared sampling edge</strong>. The amber band is the part of every bit cell already lost to clock-tree skew, the different flight times from slot to slot, setup and hold, and jitter. Each wire is shifted by its share of the trace mismatch, about <code>6.5 ps</code> per millimetre on FR-4." },
        { tag: "Try this", html: "At <strong>133 MHz</strong> with the default 3 ns budget, about 350 mm of mismatch is tolerable. Go to <strong>266 MHz</strong>: the band fills most of the cell and 60 mm corrupts a byte. At <strong>333 MHz</strong> the band fills the whole cell and no amount of length matching helps. Slide <strong>Everything else</strong> down to 0.5 ns to see how better parts and shorter traces buy a little more." },
        { tag: "Why it reads the wrong bit, not an inverted one", html: "A wire that arrives late is still showing the <strong>previous</strong> byte's bit when the clock edge comes. Parallel errors are <strong>bit slips</strong>. That ceiling is what pushed PCI-X to source-synchronous strobes and PCIe to serial lanes with embedded clocks." },
      ],
    };
  },
  wire(root, s, ctx) {
    bindSlider(root, "skF", "f", ctx);
    bindSlider(root, "skMm", "mm", ctx);
    bindSlider(root, "skB", "budget", ctx);
  },
};

// ---------------------------------------------------------------------------
// Differential pairs and PAM4. The time-domain traces show a differential
// pair with and without common-mode noise; the eye diagram overlays many
// 2-UI windows of a low-pass filtered random stream with Gaussian noise, so
// the eye closes as the rate and the noise rise. BER is Q(d/sigma).
// ---------------------------------------------------------------------------
const serial = {
  id: "serial",
  title: "Differential pairs and PAM4",
  blurb: "One pair instead of thirty-two wires: why noise cancels, where the clock went, and what PAM4 costs.",
  state: () => ({ pam4: false, noise: 0.3, rate: 16, cm: false }),
  view(s) {
    const rng = mulberry32(11);
    const spp = 16, nSym = 160;
    const levels = s.pam4 ? [-1.5, -0.5, 0.5, 1.5] : [-1, 1];
    const syms = [];
    for (let k = 0; k < nSym; k++) {
      const a = rng() < 0.5 ? 0 : 1;
      if (!s.pam4) { syms.push(a ? 1 : -1); continue; }
      const b = rng() < 0.5 ? 0 : 1;                 // Gray mapping 00, 01, 11, 10
      syms.push(levels[a ? (b ? 2 : 3) : b ? 1 : 0]);
    }
    const tau = 0.04 + 0.3 * (s.rate / 64);          // channel time constant, in unit intervals
    const alpha = 1 - Math.exp(-1 / (spp * tau));
    const sig = []; let y = 0;
    syms.forEach(v => { for (let j = 0; j < spp; j++) { y += (v - y) * alpha; sig.push(y); } });
    const sigma = 0.03 + s.noise * 0.25 * (1 + s.rate / 48);
    const d = (levels[1] - levels[0]) / 2;
    const logBer = log10Q(d / sigma) + Math.log10(s.pam4 ? 0.75 : 1);

    // time domain: 16 unit intervals, 30 px per interval, 18 px per volt-ish unit
    let g = "";
    const tx = 40, pxUI = 30, scale = 17, lane = c => c;
    const bump = u => (u > 5.5 && u < 8.5) ? 0.9 * 0.5 * (1 - Math.cos((2 * Math.PI * (u - 5.5)) / 3)) : 0;
    const trace = (cy, fn, tone, name) => {
      const pts = [];
      for (let i = 0; i <= 16 * spp; i += 4) {
        const u = i / spp;
        pts.push([tx + u * pxUI, cy - fn(sig[Math.min(i, sig.length - 1)], u) * scale]);
      }
      g += `<polyline points="${pts.map(p => p.map(v => Math.round(v * 10) / 10).join(",")).join(" ")}" class="ln s-${tone}" stroke-width="2"/>`;
      g += t(tx - 8, cy + 4, name, { anchor: "end", mono: true, size: 11.5, tone });
    };
    g += t(460, 16, "TX+ and TX− on a differential pair", { anchor: "middle", sub: true });
    trace(lane(62), (v, u) => v + (s.cm ? bump(u) : 0), "accent", "TX+");
    trace(lane(136), (v, u) => -v + (s.cm ? bump(u) : 0), "accent2", "TX−");
    trace(lane(210), v => v, "ok", "TX+ − TX−");
    if (s.cm) {
      const x = tx + 7 * pxUI;
      g += line(x, 30, x, 160, { tone: "err", dash: true, thin: true });
      g += t(x + 6, 28, "same noise on both wires", { sub: true, tone: "err" });
    }

    // eye diagram
    const ex = 580, ew = 310, ey = 136, es = 54;
    g += t(ex + ew / 2, 16, `Eye at the receiver (${s.pam4 ? "PAM4" : "NRZ"})`, { anchor: "middle", sub: true });
    levels.forEach(v => { g += line(ex, ey - v * es, ex + ew, ey - v * es, { thin: true, dash: true, tone: "muted" }); });
    for (let k = 0; k < 46; k++) {
      const i0 = Math.floor(rng() * (sig.length - 2 * spp - 1));
      const pts = [];
      for (let x = 0; x <= 2 * spp; x++) {
        pts.push([ex + (x / (2 * spp)) * ew, ey - (sig[i0 + x] + sigma * gauss(rng)) * es]);
      }
      g += `<polyline points="${pts.map(p => p.map(v => Math.round(v * 10) / 10).join(",")).join(" ")}" class="ln thin s-accent o25"/>`;
    }
    for (let j = 0; j < levels.length - 1; j++) {
      const mid = ey - ((levels[j] + levels[j + 1]) / 2) * es, hh = ((levels[j + 1] - levels[j]) * es) / 2;
      g += rect(ex + ew / 4, mid - hh / 2, ew / 2, hh, { cls: "s-ok dash thin", rx: 3 });
    }
    const names = s.pam4 ? ["11", "10", "01", "00"] : ["1", "0"];
    levels.forEach((v, j) => { g += t(ex + ew + 6, ey - v * es + 4, names[j], { mono: true, sub: true }); });
    g += t(ex + ew / 2, 258, "green box: the opening a receiver needs", { anchor: "middle", sub: true });

    const needsFec = logBer > -9;
    const eyePct = s.pam4 ? 33 : 100;
    return {
      toolbar: [
        btn("srCm", s.cm ? "Common-mode noise: on" : "Inject common-mode noise", { cls: s.cm ? "active" : "" }),
        btn("srPam", s.pam4 ? "Signalling: PAM4 (PCIe 6.0)" : "Signalling: NRZ (PCIe 1.0 to 5.0)", { cls: s.pam4 ? "btn-warn active" : "" }),
        slider("srN", "Noise", s.noise, 0, 1, 0.05, "", 2),
        slider("srR", "Line rate", s.rate, 8, 64, 8, " Gb/s"),
        stat(`raw bit error rate ≈ 10<sup>${logBer.toFixed(1).replace("-", "−")}</sup> · eye height ${eyePct}%`, needsFec ? "bad" : "good"),
      ].join(""),
      stage: svg(272, g, "Differential pair waveforms and the resulting eye diagram"),
      explain: [
        { tag: "Why differential", html: "Press <strong>Inject common-mode noise</strong>. The disturbance lifts <code>TX+</code> and <code>TX−</code> equally, so the receiver subtracts them and the noise is gone. Single-ended buses reference every wire to ground, where ground bounce and crosstalk look exactly like data." },
        { tag: "Where the clock went", html: "Only one pair carries all the bits in sequence, so there is nothing to skew against. The receiver recovers the clock from the data transitions (CDR), drawn here as the horizontal axis of the eye." },
        { tag: "What PAM4 costs", html: "Switch to <strong>PAM4</strong>: four levels in the same swing leave three eyes, each a third as tall. The bit error rate jumps from about 10<sup>-14</sup> to 10<sup>-5</sup> at the default settings. That is why PCIe 6.0 adds forward error correction, and why raising the <strong>line rate</strong> closes even the NRZ eye: the channel's loss smears the transitions." },
      ],
    };
  },
  wire(root, s, ctx) {
    bindClick(root, "srCm", () => { s.cm = !s.cm; ctx.rebuild(); });
    bindClick(root, "srPam", () => { s.pam4 = !s.pam4; ctx.rebuild(); });
    bindSlider(root, "srN", "noise", ctx);
    bindSlider(root, "srR", "rate", ctx);
  },
};

// ---------------------------------------------------------------------------
// Line coding overhead.
// ---------------------------------------------------------------------------
const CODES = [
  { id: "none", label: "None", data: 8, total: 8, eg: "raw bits" },
  { id: "4b5b", label: "4B/5B", data: 4, total: 5, eg: "100BASE-TX, FDDI" },
  { id: "8b10b", label: "8B/10B", data: 8, total: 10, eg: "PCIe 1.0 and 2.0, SATA, USB 3.0, HDMI TMDS" },
  { id: "64b66b", label: "64B/66B", data: 64, total: 66, eg: "10GBASE-R, Thunderbolt" },
  { id: "128b130b", label: "128B/130B", data: 128, total: 130, eg: "PCIe 3.0 to 5.0, USB 3.1, SAS 12Gb/s" },
  { id: "16b18b", label: "16B/18B", data: 16, total: 18, eg: "HDMI 2.1 FRL" },
];

const coding = {
  id: "coding",
  title: "Line coding overhead",
  blurb: "Clock recovery and DC balance are bought with extra bits. See what each scheme costs.",
  state: () => ({ code: "8b10b", payload: 100 }),
  view(s) {
    const c = CODES.find(x => x.id === s.code);
    const ratio = c.total / c.data, wire = s.payload * ratio, over = (ratio - 1) * 100;
    const x0 = 40, w = 840, dw = (w * c.data) / c.total;
    let g = rect(x0, 40, dw, 56, { cls: "cell f-accent o25 s-accent", rx: 6 });
    g += t(x0 + dw / 2, 74, `${c.data} data bits`, { anchor: "middle", b: true });
    if (c.total > c.data) {
      g += rect(x0 + dw, 40, w - dw, 56, { cls: "cell f-warn o30 s-warn", rx: 6 });
      g += t(Math.min(x0 + w + 8, 910), 74, `+${c.total - c.data}`, { anchor: "end", b: true, tone: "warn" });
    }
    g += t(x0, 122, `One block on the wire: ${c.label}`, { sub: true });
    g += t(x0, 146, `Payload ${s.payload} Gb/s becomes ${Math.round(wire)} Gb/s on the wire.`, { size: 13 });
    g += t(x0, 170, `Used by: ${c.eg}`, { sub: true });
    return {
      toolbar: [
        `<span class="lab-slider">Code: </span>`,
        ...CODES.map(x => btn("cd" + x.id, x.label, { cls: x.id === s.code ? "active" : "btn sm" })),
        sep0(),
        slider("cdP", "Payload", s.payload, 1, 800, 1, " Gb/s"),
        stat(`overhead +${over.toFixed(over < 3 ? 1 : 0)}%`, over >= 15 ? "bad" : "good"),
      ].join(""),
      stage: svg(186, g, "One block of a line code with its overhead bits"),
      explain: [
        { tag: "Why pay for it", html: "A receiver recovering the clock needs transitions, and a coupling capacitor or a DC-coupled receiver needs as many ones as zeros. Line codes guarantee both, and <code>8B/10B</code> also provides special symbols that cannot occur in data, which PCIe 1.0 used for framing." },
        { tag: "The tax over time", html: "PCIe 1.0 and 2.0 gave up <strong>20%</strong>. PCIe 3.0 moved to <code>128B/130B</code>, and with scrambling instead of a DC-balanced code it pays <strong>1.6%</strong>, which is where a good part of that generation's speed-up came from. Ethernet made the same move from <code>8B/10B</code> to <code>64B/66B</code> for 10GBASE-R." },
      ],
    };
  },
  wire(root, s, ctx) {
    CODES.forEach(x => bindClick(root, "cd" + x.id, () => { s.code = x.id; ctx.rebuild(); }));
    bindSlider(root, "cdP", "payload", ctx);
  },
};
const sep0 = () => `<span class="sep"></span>`;

// ---------------------------------------------------------------------------
// A modem in somebody else's channel. A telephone call passes about 300 to
// 3400 Hz and one cable-TV channel is 6 MHz wide. Shannon's limit,
// C = B·log2(1 + S/N), is the most bits per second such a channel can carry
// without errors. A modem gets close to it by packing more bits into each
// symbol, a bigger constellation, when the line is quiet, and fewer when it is not.
// ---------------------------------------------------------------------------
const LINES = [
  { v: 0, n: "Dial-up 1991 (V.32bis)", bw: 3100, baud: 2400, at: "2400 baud", hz: "3.1 kHz" },
  { v: 1, n: "Dial-up 1996 (V.34)", bw: 3100, baud: 3200, at: "3200 baud", hz: "3.1 kHz" },
  { v: 2, n: "Cable modem 1997 (DOCSIS)", bw: 6e6, baud: 5.36e6, at: "5.36 Mbaud", hz: "6 MHz" },
];
const CONST = [["QPSK", 2], ["16-QAM", 4], ["64-QAM", 6], ["256-QAM", 8], ["1024-QAM", 10]].map(([n, b]) => ({ v: b, n: `${n} (${b} bits)` }));
const bitRate = v => (v >= 1e6 ? (v / 1e6).toFixed(v >= 1e7 ? 0 : 1) + " Mb/s" : v >= 1e3 ? (v / 1e3).toFixed(v >= 1e5 ? 0 : 1) + " kb/s" : Math.round(v) + " b/s");
const oneIn = p => {
  const n = p > 0 ? 1 / p : Infinity;
  if (!Number.isFinite(n) || n >= 1e12) return `fewer than 1 in 10^${Number.isFinite(n) ? Math.floor(Math.log10(n)) : 300}`;
  return `about 1 in ${n >= 1e9 ? Math.round(n / 1e9) + " billion" : n >= 1e6 ? Math.round(n / 1e6) + " million" : n >= 1e3 ? Math.round(n / 1e3) + ",000" : Math.round(n)}`;
};

const modem = {
  id: "modem",
  title: "A modem in a narrow channel",
  blurb: "How many bits a phone line or a cable channel can carry, and how a constellation gets close to the limit.",
  state: () => ({ line: 0, bits: 4, snr: 28 }),
  view(s) {
    const L = LINES[s.line], M = 2 ** s.bits, k = Math.sqrt(M), name = CONST[(s.bits - 2) / 2].n.split(" (")[0];
    const lin = 10 ** (s.snr / 10), limit = L.bw * Math.log2(1 + lin), rate = L.baud * s.bits;
    // Square QAM with ideal points 2h apart. The argument of Q() is half that distance
    // measured in noise sigmas, which is the usual approximation for square QAM.
    const arg = Math.sqrt((3 * lin) / (M - 1)), ser = 4 * (1 - 1 / k) * 10 ** log10Q(arg);
    const rng = mulberry32(7), size = 250, h = size / 2 / k, cx = 60 + size / 2, cy = 44 + size / 2, px = v => Math.round(v * 10) / 10;
    const SAMPLES = 900, sigma = (h * Math.sqrt(M - 1)) / Math.sqrt(3 * lin);
    let g = t(cx, 28, `${name}: ${M} points, ${s.bits} bits in every symbol, ${s.snr} dB signal to noise`, { anchor: "middle", sub: true });
    g += rect(60, 44, size, size, { cls: "s-border" });
    // decision boundaries, for the constellations small enough to show them
    if (k <= 4) for (let i = 1; i < k; i++) {
      g += line(60 + i * 2 * h, 44, 60 + i * 2 * h, 44 + size, { tone: "muted", dash: true, thin: true });
      g += line(60, 44 + i * 2 * h, 60 + size, 44 + i * 2 * h, { tone: "muted", dash: true, thin: true });
    }
    let wrong = 0;
    for (let i = 0; i < SAMPLES; i++) {
      const ix = (2 * Math.floor(rng() * k) - k + 1) * h, iy = (2 * Math.floor(rng() * k) - k + 1) * h;
      const nx = ix + gauss(rng) * sigma, ny = iy + gauss(rng) * sigma;
      if (Math.abs(nx - ix) > h || Math.abs(ny - iy) > h) wrong++;
      g += `<circle cx="${px(cx + nx)}" cy="${px(cy + ny)}" r="1.8" class="f-accent o45"/>`;
    }
    for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) {
      g += rect(cx + (2 * a - k + 1) * h - 1.5, cy + (2 * b - k + 1) * h - 1.5, 3, 3, { attrs: 'fill="var(--text)"' });
    }
    g += t(60, 44 + size + 22, "Each dot is one received symbol; one that crosses a dashed line is read as its neighbour.", { sub: true });

    const bx = 60 + size + 44, bw = 400, scale = Math.max(rate, limit) * 1.05;
    const bar = (y, label, value, tone, text) => {
      g += t(bx, y - 6, label, { sub: true });
      g += rect(bx, y, bw, 20, { cls: "s-border", rx: 4 });
      g += rect(bx, y, Math.max(2, (bw * value) / scale), 20, { cls: `f-${tone} o45`, rx: 4 });
      g += t(bx + bw + 14, y + 15, text, { mono: true, size: 11.5, tone });
    };
    bar(130, `This modem: ${L.at} × ${s.bits} bits on a ${L.hz} channel`, rate, "accent", bitRate(rate));
    bar(186, `Shannon's limit on that channel at ${s.snr} dB`, limit, rate <= limit ? "ok" : "err", bitRate(limit));
    g += t(bx, 248, "Limit = bandwidth × log₂(1 + S/N): a wider or a quieter channel carries more.", { sub: true });
    const share = ((rate / limit) * 100).toFixed(0);
    const works = ser < 0.01;
    return {
      toolbar: [
        select("mdL", "Line", LINES.map(l => ({ v: l.v, n: l.n })), s.line),
        slider("mdS", "Signal to noise", s.snr, 0, 45, 1, " dB"),
        select("mdC", "Constellation", CONST, s.bits),
        stat(`${bitRate(rate)} · ${share}% of the limit`, works ? (rate / limit > 0.5 ? "good" : "") : "bad"),
      ].join(""),
      stage: svg(44 + size + 40, g, "A received constellation with noise, and the modem's rate against Shannon's limit"),
      note: works
        ? `<b>It works.</b> ${name} at ${L.at} carries <b>${bitRate(rate)}</b>, ${share}% of what Shannon allows on this channel at ${s.snr} dB, so error correction and retransmission have little to do (wrong symbols: ${oneIn(ser)}).`
        : `<b>Too ambitious.</b> At ${s.snr} dB, ${(ser * 100).toFixed(0)}% of ${name} symbols land in the wrong cell (${wrong} of ${SAMPLES} in the picture). A real modem measures the line while it trains and falls back to a smaller constellation, which is the scratchy renegotiation at the start of a dial-up call.`,
      explain: [
        { tag: "The limit", html: "A dial-up line has about 3.1 kHz of bandwidth and a signal-to-noise ratio of roughly 35 to 38 dB, so Shannon's formula allows about 30 to 37 kb/s. That is why V.34 stopped at 33.6 kb/s: it had reached the limit of the channel. V.90 reached 56 kb/s in one direction only by removing the local analogue loop from the path." },
        { tag: "Bits per symbol", html: "Each extra bit doubles the number of points, so they sit closer together and need about <strong>3 dB more</strong> signal-to-noise ratio for the same error rate. Try <strong>16-QAM at 28 dB</strong>, then <strong>1024-QAM</strong>: the dots merge into one cloud. Raise the ratio by 12 dB, four bits times 3 dB, and the points separate again." },
        { tag: "Why DSL and cable are faster", html: "Not by better constellations, but by more bandwidth: the limit grows with B. Cable uses a 6 MHz channel with 256-QAM, about 43 Mb/s. DSL spreads data over thousands of tones 4.3125 kHz apart and gives each tone the constellation its own noise allows." },
      ],
    };
  },
  wire(root, s, ctx) {
    bindSelect(root, "mdL", "line", ctx, v => +v);
    bindSlider(root, "mdS", "snr", ctx);
    bindSelect(root, "mdC", "bits", ctx, v => +v);
  },
};

export const physicalLabs = [skew, serial, coding, modem];
