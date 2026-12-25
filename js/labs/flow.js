// Chapter 6 — Flow control.
import { svg, t, line, rect, box, btn, slider, stat, explain, bindSlider, bindClick } from "./core.js";

// ---------------------------------------------------------------------------
// Asynchronous handshake: UNIBUS MSYN / SSYN.
// ---------------------------------------------------------------------------
const HSTEPS = [
  { title: "Master asserts MSYN", desc: "The master puts address <code>0x1000</code> on the bus and raises MSYN. No clock is running anywhere." },
  { title: "Slave answers with SSYN", desc: "The slave decodes the address, taking as long as it needs (try <b>Slave speed</b>), places data <code>0x42</code> on the bus and raises SSYN." },
  { title: "Master latches the data and drops MSYN", desc: "The master sees SSYN, copies <code>0x42</code> into its register, and lowers MSYN: <em>got it</em>." },
  { title: "Slave drops SSYN", desc: "The slave sees MSYN fall, releases the data lines, and lowers SSYN. The bus is free for the next transfer." },
];
const handshake = {
  id: "handshake",
  title: "Asynchronous handshake",
  blurb: "Two signals and four edge crossings move one word, with no clock at all.",
  state: () => ({ step: 0, delay: 2 }),
  view(s) {
    const d = s.delay * 70, x1 = 180, x2 = x1 + d, x3 = x2 + 170, x4 = x3 + 110;
    const cur = [x1, x2, x3, x4][s.step];
    let g = t(24, 96, "MSYN (master)", { mono: true, size: 11.5, tone: "accent", b: true });
    g += `<polyline points="150,106 ${x1},106 ${x1},64 ${x3},64 ${x3},106 880,106" class="ln s-accent" stroke-width="3"/>`;
    g += t(24, 176, "SSYN (slave)", { mono: true, size: 11.5, tone: "ok", b: true });
    g += `<polyline points="150,186 ${x2},186 ${x2},144 ${x4},144 ${x4},186 880,186" class="ln s-ok" stroke-width="3"/>`;
    g += line(cur, 44, cur, 208, { tone: "warn", dash: true });
    g += `<circle cx="${cur}" cy="${s.step % 2 === 0 ? 82 : 162}" r="7" class="f-warn"/>`;
    g += t(150 + (d / 2), 224, "slave thinks", { anchor: "middle", sub: true, mono: true });
    g += line(x1, 214, x2, 214, { tone: "muted", w: 3 });
    g += t(x2 + 85, 224, "master reacts", { anchor: "middle", sub: true, mono: true });
    g += line(x2, 214, x3, 214, { tone: "muted", w: 3 });
    return {
      toolbar: [btn("hkPrev", "← Back", { cls: "btn sm", disabled: s.step === 0 }), btn("hkNext", `Step (${s.step + 1} of 4) →`, { cls: "btn sm active" }), slider("hkD", "Slave speed", s.delay, 1, 3, 1), stat(`one transfer = 4 signal crossings`)],
      stage: svg(236, g, "MSYN and SSYN handshake timing"),
      note: `<b>Step ${s.step + 1}: ${HSTEPS[s.step].title}.</b> ${HSTEPS[s.step].desc}`,
      explain: [
        { tag: "What the four edges buy", html: "The transfer takes exactly as long as the <strong>slowest side</strong> needs. A tape controller and a fast register share one bus with no wait-state counters, because speed is negotiated per transfer." },
        { tag: "Why it did not scale", html: "Every word pays a round trip across the wires, so the propagation delay sets the top speed no matter how fast the devices are. Synchronous buses replaced the handshake with a shared clock and wait states; serial links embed the clock in the data. AXI's <code>VALID</code>/<code>READY</code> is the same handshake, sampled on a clock." },
      ],
    };
  },
  wire(root, s, ctx) {
    bindClick(root, "hkNext", () => { s.step = (s.step + 1) % 4; ctx.rebuild(); });
    bindClick(root, "hkPrev", () => { s.step = Math.max(0, s.step - 1); ctx.rebuild(); });
    bindSlider(root, "hkD", "delay", ctx);
  },
};

// ---------------------------------------------------------------------------
// Stop-and-wait versus a sliding window.
// ---------------------------------------------------------------------------
const window = {
  id: "window",
  title: "Stop-and-wait versus a window",
  blurb: "A fast link over a long distance is mostly empty unless several frames are in flight.",
  state: () => ({ rate: 10, delay: 5, kb: 4, win: 8 }),
  view(s) {
    const bits = s.kb * 1024 * 8, tf = bits / (s.rate * 1000), rtt = 2 * s.delay, W = Math.min(s.win, 64);
    const N = 7, send = [0];
    for (let i = 1; i < N; i++) send.push(Math.max(send[i - 1] + tf, i >= W ? send[i - W] + tf + rtt : send[i - 1] + tf));
    const tEnd = send[N - 1] + tf + rtt;
    const swTput = bits / (tf + rtt), winTput = Math.min(s.rate * 1000, (W * bits) / (tf + rtt)), bdpBytes = (s.rate * 1000 * rtt) / 8;
    const X = time => 130 + (time / tEnd) * 750;
    let g = t(100, 70, "sender", { anchor: "end", b: true, sub: true }) + t(100, 240, "receiver", { anchor: "end", b: true, sub: true });
    g += line(130, 82, 900, 82, { tone: "border", thin: true }) + line(130, 228, 900, 228, { tone: "border", thin: true });
    send.forEach((ts, i) => {
      const x0 = X(ts), x1 = X(ts + Math.min(tf, tEnd * 0.012));
      g += `<polygon points="${x0},82 ${x1},82 ${x1 + (X(ts + s.delay) - x0)},228 ${x0 + (X(ts + s.delay) - x0)},228" class="f-accent o25 s-accent thin"/>`;
      g += t((x0 + x1) / 2 + 10, 74, "#" + (i + 1), { mono: true, size: 10.5, tone: "accent" });
      const xa = X(ts + tf + s.delay), xb = X(ts + tf + rtt);
      g += line(xa, 228, xb, 82, { tone: "ok", dash: true, thin: true });
    });
    g += t(460, 262, "blue: frames going right · green dashed: acknowledgements coming back", { anchor: "middle", sub: true });
    const bar = (y, label, value, tone) => {
      const pct = value / (s.rate * 1000);
      g += t(130, y - 5, label, { sub: true });
      g += rect(130, y, 640, 16, { cls: "s-border", rx: 4 });
      g += rect(130, y, Math.max(2, 640 * Math.min(1, pct)), 16, { cls: `f-${tone} o45`, rx: 4 });
      g += t(780, y + 13, `${value.toFixed(1)} Mb/s (${Math.round(pct * 100)}%)`, { mono: true, size: 11, tone });
    };
    bar(298, "stop-and-wait, one frame in flight", swTput, "warn");
    bar(342, `sliding window of ${W} frames`, winTput, "ok");
    return {
      toolbar: [
        slider("wdR", "Line rate", s.rate, 1, 100, 1, " Gb/s"),
        slider("wdD", "One-way delay", s.delay, 1, 100, 1, " µs"),
        slider("wdK", "Frame size", s.kb, 1, 64, 1, " KB"),
        slider("wdW", "Window", s.win, 1, 64, 1, " frames"),
        stat(`link holds ${bdpBytes >= 1048576 ? (bdpBytes / 1048576).toFixed(2) + " MB" : Math.round(bdpBytes / 1024) + " KB"} in flight`, winTput / s.rate < 0.5 ? "bad" : "good"),
      ].join(""),
      stage: svg(366, g, "Space-time diagram of frames and acknowledgements, with a throughput comparison"),
      note: `A frame takes ${tf.toFixed(2)} µs to send and the acknowledgement returns ${rtt} µs later. With one frame in flight the link is busy ${((tf / (tf + rtt)) * 100).toFixed(0)}% of the time. With ${W} in flight it reaches <b>${((winTput / (s.rate * 1000)) * 100).toFixed(0)}%</b>. The window must cover the <b>bandwidth-delay product</b>: ${bdpBytes >= 1048576 ? (bdpBytes / 1048576).toFixed(2) + " MB" : Math.round(bdpBytes / 1024) + " KB"} of data are on the wire at once when the link is full.`,
      explain: [
        { tag: "Try this", html: "Set <strong>line rate</strong> to 100 Gb/s and <strong>delay</strong> to 50 µs, about 10 km of fiber. The link holds 320 frames of 4 KB in flight, so even the 64-frame window this lab allows fills only a fifth of it. This is why TCP has window scaling and why RDMA libraries warn about register sizes." },
        { tag: "Credits are a window", html: "PCIe's credit counter, InfiniBand's per-virtual-lane credits and TCP's receive window are the same idea with different units: the receiver tells the sender how much is outstanding, and the sender stops at the limit." },
      ],
    };
  },
  wire(root, s, ctx) {
    ["wdR:rate", "wdD:delay", "wdK:kb", "wdW:win"].forEach(p => { const [id, key] = p.split(":"); bindSlider(root, id, key, ctx); });
  },
};

// ---------------------------------------------------------------------------
// VALID / READY, the clocked descendant of the handshake (AXI, and every
// synchronous bus with a ready line).
// ---------------------------------------------------------------------------
const PRESETS = {
  steady: { valid: [1, 1, 1, 1, 1, 1, 1, 1], ready: [1, 1, 1, 1, 1, 1, 1, 1] },
  bursty: { valid: [1, 1, 0, 0, 1, 0, 1, 1], ready: [1, 1, 1, 1, 1, 1, 1, 1] },
  slow: { valid: [1, 1, 1, 1, 1, 1, 1, 1], ready: [1, 0, 0, 1, 0, 1, 1, 0] },
  both: { valid: [1, 1, 0, 1, 1, 1, 0, 1], ready: [1, 0, 1, 0, 1, 1, 1, 0] },
};
const readyvalid = {
  id: "readyvalid",
  title: "VALID and READY",
  blurb: "Click the cells. A transfer happens only when both sides agree on the same clock edge.",
  state: () => ({ valid: [...PRESETS.slow.valid], ready: [...PRESETS.slow.ready] }),
  view(s) {
    const x0 = 150, cw = 92;
    let g = "";
    for (let i = 0; i < 8; i++) g += t(x0 + i * cw + cw / 2, 24, "clk " + (i + 1), { anchor: "middle", sub: true, mono: true });
    const row = (y, name, arr, tone, key) => {
      g += t(x0 - 14, y + 26, name, { anchor: "end", mono: true, size: 12, b: true, tone });
      arr.forEach((v, i) => {
        g += rect(x0 + i * cw + 2, y, cw - 4, 40, { cls: `cell hit ${v ? "f-" + tone + " o35 s-" + tone : "s-border"}`, rx: 6, attrs: `data-bit="${key}:${i}" role="button" tabindex="0" aria-label="${key} cycle ${i + 1} is ${v}"` });
        g += t(x0 + i * cw + cw / 2, y + 26, v, { anchor: "middle", mono: true, size: 14, b: true, tone: v ? tone : "muted" });
      });
    };
    row(36, "VALID", s.valid, "accent", "valid");
    row(90, "READY", s.ready, "accent2", "ready");
    let beat = 0, held = 0, idle = 0;
    g += t(x0 - 14, 170, "transfer", { anchor: "end", mono: true, size: 12, b: true });
    for (let i = 0; i < 8; i++) {
      const v = s.valid[i], r = s.ready[i], cx = x0 + i * cw + cw / 2;
      if (v && r) { g += rect(x0 + i * cw + 14, 146, cw - 28, 40, { cls: "cell f-ok o25 s-ok", rx: 6 }); g += t(cx, 171, "beat " + beat++, { anchor: "middle", mono: true, size: 11.5, b: true, tone: "ok" }); }
      else if (v && !r) { held++; g += t(cx, 171, "held", { anchor: "middle", mono: true, size: 11.5, tone: "warn" }); }
      else { idle++; g += t(cx, 171, "idle", { anchor: "middle", mono: true, size: 11.5, tone: "muted" }); }
    }
    g += t(x0, 212, "VALID=1, READY=0: the producer must keep the same data on the bus until a clock where READY is also 1.", { sub: true });
    return {
      toolbar: [
        stat(`${beat} transfers in 8 cycles (${Math.round((beat / 8) * 100)}%) · ${held} stalled · ${idle} idle`),
        ...Object.entries({ steady: "Steady", bursty: "Bursty producer", slow: "Slow consumer", both: "Both stall" }).map(([k, n]) => btn("rv" + k, n, { cls: "btn sm" })),
      ].join(""),
      stage: svg(224, g, "VALID and READY signals over eight clock cycles"),
      note: "The rule is one line: <b>data transfers on every clock where VALID and READY are both high</b>. Either side may deassert its signal in any cycle, and the other side simply waits. Nothing is lost and nothing is sent twice.",
      explain: [
        { tag: "Why it replaced the four-edge handshake", html: "The same information, <em>I have data</em> and <em>I can take it</em>, is exchanged on a shared clock, so there is no round trip through the wires and no dependence on propagation delay. It is how AXI, the on-chip buses of nearly every modern SoC, and the ready lines of PCI (<code>IRDY#</code>, <code>TRDY#</code>) work." },
        { tag: "A rule with teeth", html: "Once <code>VALID</code> is high it must stay high, with the same payload, until <code>READY</code> comes. Breaking that rule is one of the most common bugs in RTL and in FPGA IP: the consumer sees a half-presented beat. Formal checks for exactly this rule ship with every AXI verification library." },
      ],
    };
  },
  wire(root, s, ctx) {
    const flip = el => { const [k, i] = el.dataset.bit.split(":"); s[k][+i] ^= 1; ctx.rebuild(); };
    root.querySelectorAll("[data-bit]").forEach(el => {
      el.addEventListener("click", () => flip(el));
      el.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); flip(el); } });
    });
    Object.keys(PRESETS).forEach(k => bindClick(root, "rv" + k, () => { s.valid = [...PRESETS[k].valid]; s.ready = [...PRESETS[k].ready]; ctx.rebuild(); }));
  },
};

export const flowLabs = [handshake, window, readyvalid];
