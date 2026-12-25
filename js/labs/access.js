// Chapter 4 — Medium access.
import { svg, t, line, rect, poly, box, arrow, btn, slider, select, stat, explain, bindSlider, bindClick, bindSelect } from "./core.js";
import { mulberry32, esc } from "../ui.js";

const DEV = ["A", "B", "C"];

// ---------------------------------------------------------------------------
// Daisy-chained grant (IBM 360 select-out, UNIBUS bus grant).
// ---------------------------------------------------------------------------
const daisy = {
  id: "daisy",
  title: "Daisy-chain grant",
  blurb: "One grant line walks down the chain. The first requester keeps it.",
  state: () => ({ req: [true, false, true], cycle: 0, waitC: 0, pulled: false }),
  view(s) {
    const winner = s.req[0] ? 0 : (!s.pulled && s.req[1] ? 1 : (!s.pulled && s.req[2] ? 2 : -1));
    const pass = [true, !s.req[0], !s.req[0] && !s.pulled && !s.req[1]];
    let g = box({ x: 24, y: 100, w: 140, h: 90, title: "CPU / channel", sub: "issues the grant", titleTone: "accent", size: 13 });
    const seg = [[164, 250], [390, 480], [620, 710]];
    seg.forEach(([x1, x2], i) => {
      const on = pass[i];
      g += arrow(x1, 130, x2 - 4, 130, { tone: on ? "ok" : "muted", dash: !on, w: on ? 4 : 2 });
    });
    DEV.forEach((d, i) => {
      const x = 250 + i * 230, pulled = s.pulled && i === 1, win = winner === i;
      const starved = i === 2 && s.req[2] && !win && s.waitC >= 2;
      const label = pulled ? "EMPTY SLOT" : "Device " + d;
      const sub = pulled ? "chain broken" : win ? "has the bus ✓" : starved ? "STARVED" : s.req[i] ? "waiting" : "idle";
      const tone = pulled ? "err" : win ? "ok" : starved ? "err" : undefined;
      g += box({ x, y: 95, w: 140, h: 100, title: label, sub, tone, dash: pulled, size: 13, subTone: tone, titleTone: pulled ? "err" : undefined });
    });
    g += t(460, 60, "The grant travels left to right. A requesting card keeps it; an idle card passes it on.", { anchor: "middle", sub: true });
    const note = winner < 0
      ? "Nobody can use the bus: card B is out of its slot, so the grant never reaches card C."
      : `The grant reaches <b>Device ${DEV[winner]}</b> and stops there.${winner > 0 ? " Device A is idle, so it passed the grant on." : ""}`;
    return {
      toolbar: [
        ...DEV.map((d, i) => btn("dz" + i, `Device ${d} requests: ${s.req[i] ? "on" : "off"}`, { active: s.req[i] })),
        btn("dzPull", s.pulled ? "Put card B back" : "Pull card B (empty slot)", { cls: "btn-err" + (s.pulled ? " active" : "") }),
        btn("dzStep", "Step one bus cycle →", { cls: "btn-ok" }),
        stat(`cycle ${s.cycle} · C has waited ${s.waitC}`, s.waitC >= 2 ? "bad" : ""),
      ].join(""),
      stage: svg(215, g, "A grant line passing through three cards in a chain"),
      note,
      explain: [
        { tag: "Try this", html: "Leave <strong>A</strong> and <strong>C</strong> requesting and step a few cycles: C starves forever, because A is physically closer. Then <strong>pull card B</strong>: the chain is broken and nothing beyond the empty slot ever sees a grant. UNIBUS and S-100 machines needed grant-continuity cards in empty slots for exactly this reason." },
        { tag: "Trade-off", html: "<strong>Pros:</strong> no arbiter pins on the processor and no per-slot request lines; one grant out and one back is enough. <strong>Cons:</strong> priority is where the card sits, far cards can starve, and the chain fails open." },
      ],
    };
  },
  wire(root, s, ctx) {
    DEV.forEach((_, i) => bindClick(root, "dz" + i, () => { s.req[i] = !s.req[i]; ctx.rebuild(); }));
    bindClick(root, "dzPull", () => { s.pulled = !s.pulled; ctx.rebuild(); });
    bindClick(root, "dzStep", () => {
      s.cycle++;
      const w = s.req[0] ? 0 : (!s.pulled && s.req[1] ? 1 : (!s.pulled && s.req[2] ? 2 : -1));
      s.waitC = s.req[2] && w !== 2 ? s.waitC + 1 : 0;
      ctx.rebuild();
    });
  },
};

// ---------------------------------------------------------------------------
// Central arbiter with per-master request/grant pairs (PCI).
// ---------------------------------------------------------------------------
const central = {
  id: "central",
  title: "Central arbiter (PCI)",
  blurb: "Every slot gets its own request and grant pair. Fairness becomes a policy, not a slot position.",
  state: () => ({ req: [true, true, true], rr: 0 }),
  view(s) {
    const act = [0, 1, 2].filter(i => s.req[i]);
    const win = act.length ? act[s.rr % act.length] : -1;
    const nxt = act.length > 1 ? act[(s.rr + 1) % act.length] : -1;
    let g = box({ x: 350, y: 24, w: 220, h: 72, title: "Central arbiter", sub: "round-robin", titleTone: "accent", size: 14 });
    [0, 1, 2].forEach(i => {
      const x = 130 + i * 260, isW = win === i, isN = nxt === i;
      g += line(x + 50, 185, 410 + i * 50, 98, { tone: s.req[i] ? "accent" : "border", w: s.req[i] ? 3 : 1.5 });
      g += arrow(425 + i * 50, 98, x + 90, 181, { tone: isW ? "ok" : isN ? "warn" : "border", w: isW || isN ? 3 : 1.5, dash: isN });
      const sub = isW ? "USING BUS ✓" : isN ? "GNT# next" : s.req[i] ? "REQ# asserted" : "idle";
      g += box({ x, y: 185, w: 140, h: 84, title: "Slot " + (i + 1), sub, tone: isW ? "ok" : isN ? "warn" : undefined, subTone: isW ? "ok" : isN ? "warn" : undefined, size: 13 });
      g += t(x + 50, 200, "REQ#", { sub: true, mono: true });
      g += t(x + 92, 200, "GNT#", { sub: true, mono: true });
    });
    g += t(460, 296, "Arbitration runs while another slot is still transferring, so no clock is lost between masters.", { anchor: "middle", sub: true });
    return {
      toolbar: [
        ...[0, 1, 2].map(i => btn("ce" + i, `Slot ${i + 1} REQ#: ${s.req[i] ? "on" : "off"}`, { active: s.req[i] })),
        btn("ceStep", "Step round-robin →", { cls: "btn-ok" }),
        stat(`active: ${win >= 0 ? "slot " + (win + 1) : "none"} · pre-granted: ${nxt >= 0 ? "slot " + (nxt + 1) : "—"}`),
      ].join(""),
      stage: svg(308, g, "Three slots each wired to a central arbiter"),
      note: "The arbiter grants the bus to the next requester <b>before</b> the current one finishes. An empty slot costs nothing, and no slot can starve.",
      explain: [
        { tag: "Compare with the chain", html: "Step with all three slots requesting: the grant rotates. A card's position no longer decides priority, and pulling a card breaks nothing. The price is two wires per slot, which is why PCI motherboards had few slots." },
        { tag: "What it did not fix", html: "Fairness is better, but still <strong>one card talks at a time</strong> on shared copper. The next step is to stop sharing: give every device its own link and let a switch forward packets." },
      ],
    };
  },
  wire(root, s, ctx) {
    [0, 1, 2].forEach(i => bindClick(root, "ce" + i, () => { s.req[i] = !s.req[i]; ctx.rebuild(); }));
    bindClick(root, "ceStep", () => { s.rr++; ctx.rebuild(); });
  },
};

// ---------------------------------------------------------------------------
// Credits on a switched fabric (PCIe, HyperTransport, QPI, CXL).
// ---------------------------------------------------------------------------
const EP = ["GPU 0", "GPU 1", "NVMe SSD"];
const credits = {
  id: "credits",
  title: "Credits on a switched link",
  blurb: "Every device gets its own link. The receiver's buffer space is advertised as credits.",
  state: () => ({ cr: [3, 3, 3], sent: [0, 0, 0], paused: [0, 0, 0] }),
  view(s) {
    let g = box({ x: 28, y: 106, w: 140, h: 86, title: "CPU root", sub: "memory / host", titleTone: "accent", size: 13 });
    g += line(168, 149, 310, 149, { tone: "ok", w: 4 });
    g += box({ x: 310, y: 88, w: 220, h: 122, title: "Switch", sub: "per-port receive buffers", titleTone: "accent", size: 14 });
    g += t(420, 200, "returns credits with flow-control packets", { anchor: "middle", sub: true, mono: true });
    EP.forEach((name, i) => {
      const y = 30 + i * 86, cr = s.cr[i], blocked = cr === 0;
      g += arrow(670, y + 34, 534, 116 + i * 33, { tone: blocked ? "warn" : "accent", w: 3.5, dash: blocked });
      g += box({ x: 670, y, w: 222, h: 68, title: `${name} · sent ${s.sent[i]}`, sub: blocked ? "0 credits: paused, nothing lost" : `${cr} of 3 credits`, tone: blocked ? "warn" : "accent2", subTone: blocked ? "warn" : "ok", size: 13 });
      for (let k = 0; k < 3; k++) g += `<circle cx="${760 + k * 22}" cy="${y + 42}" r="6" class="${k < cr ? "f-ok" : "f-err o30"}"/>`;
    });
    g += t(782, 286, "Concurrent links: 3 of 3 active. There is no shared bus.", { anchor: "middle", sub: true });
    return {
      toolbar: [
        ...EP.map((n, i) => btn("crS" + i, `${n} sends a packet`, { cls: "btn-ok", disabled: s.cr[i] === 0 })),
        btn("crD", "Switch drains its buffers (+1 credit each)", { cls: "btn-sm active" }),
        stat(`credits left: ${s.cr.join(" / ")}`, s.cr.every(c => c === 0) ? "bad" : "good"),
      ].join(""),
      stage: svg(298, g, "Three endpoints feeding a switch with credits"),
      note: s.cr.some(c => c === 0)
        ? "A device with zero credits <b>stops sending</b>. The others keep going at full speed, and no packet is dropped."
        : "Each packet consumes one credit. When the switch has forwarded the data it returns the credit.",
      explain: [
        { tag: "Try this", html: "Press <strong>GPU 0 sends a packet</strong> three times. GPU 0 pauses cleanly at zero credits while GPU 1 and the SSD keep transmitting in parallel. <strong>Drain the buffers</strong> to hand the credits back." },
        { tag: "Why credits instead of a shared bus", html: "A shared bus prevents overflow by letting only one master talk. A switched fabric lets everyone talk, so the receiver must advertise its buffer space instead. PCIe, HyperTransport, QPI, CXL and InfiniBand all do this." },
      ],
    };
  },
  wire(root, s, ctx) {
    EP.forEach((_, i) => bindClick(root, "crS" + i, () => {
      if (s.cr[i] <= 0) return;
      s.cr[i]--; s.sent[i]++;
      ctx.rebuild();
    }));
    bindClick(root, "crD", () => { s.cr = s.cr.map(v => Math.min(3, v + 1)); ctx.rebuild(); });
  },
};

// ---------------------------------------------------------------------------
// CSMA/CD: classic Ethernet on shared coax, simulated with the real rules.
// Time in microseconds at 10 Mb/s. A slot time is 512 bit times. After a
// collision every collider jams and picks a backoff of 0..2^k-1 slots.
// ---------------------------------------------------------------------------
// Classic half-duplex Ethernet at 10 Mb/s, in microseconds. Every station is busy: the
// moment it finishes a frame its next one turns up at a random time within the next few
// slot times, so stations become ready while others talk and then all start together
// the instant the cable goes quiet. That is where collisions come from.
function simEthernet(n, frame, seed) {
  const rng = mulberry32(seed);
  const bit = 0.1, slot = 51.2, jam = 32 * bit, frameT = (frame + 8) * 8 * bit, ifg = 12 * 8 * bit;
  const gap = () => rng() * n * slot;
  // has: a frame is waiting. backoff: slot times still to count down while the cable is idle.
  const st = Array.from({ length: n }, () => ({ has: false, readyAt: rng() * n * slot, k: 0, backoff: 0 }));
  const target = 300, events = [];
  let done = 0, t = 0, collisions = 0, idleSlots = 0, aborts = 0;
  const ev = (k, len = 1) => { const e = events.at(-1); if (e && e.k === k) e.len += len; else events.push({ k, len }); };
  const arrive = () => st.forEach(x => { if (!x.has && x.readyAt <= t) { x.has = true; x.k = 0; x.backoff = 0; } });
  while (done < target) {
    arrive();
    const ready = st.filter(x => x.has && x.backoff === 0);
    if (ready.length === 0) {
      // Nobody may transmit now, so the cable sits idle for one slot time and counters tick.
      st.forEach(x => { if (x.has && x.backoff > 0) x.backoff--; });
      t += slot; idleSlots++; ev("idle");
      continue;
    }
    if (ready.length === 1) {
      // One talker: the frame takes the cable, then the inter-frame gap. Counters of
      // stations that are waiting do not move while the cable is busy.
      const x = ready[0];
      t += frameT + ifg;
      x.has = false; x.k = 0; x.backoff = 0; x.readyAt = t + gap();
      done++; ev("ok");
      continue;
    }
    // Two or more started at once. Everyone jams, then each backs off for a random number
    // of slots out of a range that doubles with every collision, and gives up after 16.
    t += jam + slot; collisions += ready.length;
    ready.forEach(x => {
      x.k++;
      if (x.k > 16) { x.has = false; x.k = 0; x.backoff = 0; x.readyAt = t + gap(); aborts++; }
      else x.backoff = Math.floor(rng() * 2 ** Math.min(x.k, 10));
    });
    ev("col");
  }
  return { eff: (done * frame * 8 * bit) / t, cpf: collisions / done, events, aborts, idleSlots, t };
}

const csma = {
  id: "csma",
  title: "CSMA/CD: one cable, many talkers",
  blurb: "Classic Ethernet before switches. Listen, talk, and stop when two stations collide.",
  state: () => ({ n: 10, frame: 64 }),
  view(s) {
    const r = simEthernet(s.n, s.frame, 5);
    const swEff = s.frame / (s.frame + 8 + 12);
    const ev = r.events.slice(0, 64);
    const cw = Math.min(12, 820 / Math.max(1, ev.length));
    let g = t(40, 22, "the cable over time: green = a frame delivered, red = a collision, grey = cable idle", { sub: true });
    ev.forEach((e, i) => {
      const x = 40 + i * cw;
      g += rect(x, 34, cw - 1.5, 34, { cls: `cell ${e.k === "ok" ? "f-ok o35 s-ok" : e.k === "col" ? "f-err o40 s-err" : "f-muted o25 s-border"}`, rx: 3 });
    });
    const bx = 40, bw = 640;
    // value is in units of one 10 Mb/s cable; the bar fills at `scale` cables.
    const bar = (y, label, value, tone, text, scale = 1) => {
      g += t(bx, y - 6, label, { sub: true });
      g += rect(bx, y, bw, 18, { cls: "s-border", rx: 4 });
      g += rect(bx, y, Math.max(2, bw * Math.min(1, value / scale)), 18, { cls: `f-${tone} o45`, rx: 4 });
      g += t(bx + bw + 12, y + 14, text, { mono: true, size: 11, tone });
    };
    bar(92, `${s.n} stations on one cable, ${s.frame}-byte frames`, r.eff, "warn", `${(r.eff * 100).toFixed(0)}% of 10 Mb/s`);
    bar(146, "one switched link carrying the same frames", swEff, "ok", `${(swEff * 100).toFixed(0)}% of 10 Mb/s`);
    const total = swEff * s.n;
    bar(200, `${s.n} switched links, combined (full bar = 30 Mb/s)`, total, "accent", `${(total * 10).toFixed(0)} Mb/s`, 3);
    return {
      toolbar: [
        slider("csN", "Stations", s.n, 2, 64, 1),
        select("csF", "Frame size", [64, 128, 256, 512, 1500].map(v => ({ v, n: v + " bytes" })), s.frame),
        stat(`goodput ${(r.eff * 10).toFixed(2)} of 10 Mb/s · ${r.cpf.toFixed(2)} collisions per frame`, r.eff < 0.5 ? "bad" : "good"),
      ].join(""),
      stage: svg(232, g, "A timeline of Ethernet channel events and a throughput comparison"),
      note: `With <b>${s.n} stations</b> and <b>${s.frame}-byte frames</b>, a shared 10BASE-T cable delivers about <b>${(r.eff * 100).toFixed(0)}%</b> of its line rate: ${r.cpf.toFixed(1)} collisions per frame and ${r.idleSlots} idle slot${r.idleSlots === 1 ? "" : "s"} while stations back off. The same frames on a switched link reach ${(swEff * 100).toFixed(0)}%.`,
      explain: [
        { tag: "How the simulation works", html: "Every station is busy. The moment it finishes a frame its next one turns up at a random moment within the next few slot times, so stations become ready while others are talking. A station transmits only when the cable is quiet and its backoff counter has reached zero, which is why stations that became ready during the same frame all start together and collide. When two transmit in the same slot time they detect the collision, jam for 32 bits, and each picks a random wait of 0 to 2<sup>k</sup>−1 slots, where k is the number of collisions so far; after 16 it drops the frame. These are the rules of 10 Mb/s half-duplex Ethernet, with a 51.2 µs slot time." },
        { tag: "Try this", html: "Raise <strong>stations</strong> to 64: throughput falls. Switch to <strong>1500-byte frames</strong>: one frame is 30 slot times long, so a collision costs little and the cable recovers. That is why the rule of thumb was that Ethernet was fine for big transfers and poor for chatty protocols." },
        { tag: "Why switches won", html: "A switch gives every port a private collision domain with exactly one talker, so collisions disappear and full duplex doubles the rate. CSMA/CD was removed from gigabit and faster Ethernet altogether; Wi-Fi, which cannot hear and talk at once, still lives with CSMA/CA." },
      ],
    };
  },
  wire(root, s, ctx) {
    bindSlider(root, "csN", "n", ctx);
    bindSelect(root, "csF", "frame", ctx, v => +v);
  },
};

// ---------------------------------------------------------------------------
// I²C multi-master arbitration: wired-AND on the address bits.
// ---------------------------------------------------------------------------
const i2cLab = {
  id: "i2carb",
  title: "Wired-AND arbitration (I²C)",
  blurb: "Two masters start at once and lose nothing: the lower address wins, bit by bit.",
  state: () => ({ a1: 0x50, a2: 0x28, step: 0 }),
  view(s) {
    const b = k => [...Array(7)].map((_, i) => (k >> (6 - i)) & 1);
    const b1 = b(s.a1), b2 = b(s.a2);
    let in1 = true, in2 = true, lostAt = [null, null];
    const bus = b1.map((v, i) => {
      if (!in1 && !in2) return null;
      const m = (in1 ? v : 1) & (in2 ? b2[i] : 1);
      if (in1 && v === 1 && m === 0) { in1 = false; lostAt[0] = i; }
      if (in2 && b2[i] === 1 && m === 0) { in2 = false; lostAt[1] = i; }
      return m;
    });
    const shown = bus.slice(0, s.step);
    let inA = true, inB = true;
    const rows = b1.map((v, i) => {
      if (i >= s.step) return { v1: null, v2: null, bus: null };
      const m = shown[i];
      const r = { v1: inA ? v : null, v2: inB ? b2[i] : null, bus: m, lost1: inA && v === 1 && m === 0, lost2: inB && b2[i] === 1 && m === 0 };
      if (r.lost1) inA = false; if (r.lost2) inB = false;
      return r;
    });
    const x0 = 190, cw = 84;
    let g = t(x0 + 7 * cw / 2 + cw / 2, 26, "address bits, most significant first", { anchor: "middle", sub: true });
    ["A6", "A5", "A4", "A3", "A2", "A1", "A0"].forEach((n, i) => { g += t(x0 + i * cw + cw / 2 + cw / 2, 46, n, { anchor: "middle", sub: true, mono: true }); });
    const rowY = { m1: 78, m2: 138, bus: 198 };
    const drawRow = (y, name, vals, cls) => {
      g += t(x0 - 12, y + 26, name, { anchor: "end", b: true, size: 12 });
      vals.forEach((v, i) => {
        const x = x0 + i * cw + cw / 2;
        if (v === null || v === undefined) { g += rect(x, y, cw, 40, { cls: "s-border dash", rx: 5 }); return; }
        g += rect(x, y, cw, 40, { cls, rx: 5 });
        g += t(x + cw / 2, y + 26, v.label ?? v, { anchor: "middle", mono: true, size: 14, b: true, tone: v.tone });
      });
    };
    drawRow(rowY.m1, "Master 1 SDA", rows.map((r, i) => r.v1 === null ? { label: r.lost1 ? "lost" : i < s.step ? "off" : "", tone: "muted" } : r.v1), "cell f-accent o18 s-accent");
    drawRow(rowY.m2, "Master 2 SDA", rows.map((r, i) => r.v2 === null ? { label: r.lost2 ? "lost" : i < s.step ? "off" : "", tone: "muted" } : r.v2), "cell f-accent2 o18 s-accent2");
    drawRow(rowY.bus, "Bus (wired-AND)", rows.map(r => r.bus), "cell f-ok o18 s-ok");
    g += t(x0 - 12, 60, `0x${s.a1.toString(16).toUpperCase().padStart(2, "0")}`, { anchor: "end", sub: true, mono: true });
    const done = s.step >= 7;
    const both = done && in1 && in2;
    const result = both
      ? "Both addresses are identical, so nobody loses. Both masters will now transmit data on top of each other. I²C requires unique addresses."
      : done
        ? `Master ${in1 ? 1 : 2} holds the bus after 7 bits. The loser saw a 0 where it wrote a 1, gave up immediately, and tries again when the bus is free. No bit was corrupted.`
        : rows.some(r => r.lost1 || r.lost2)
          ? `One master has already dropped out. Finish the address bits to see the winner continue alone.`
          : "Both masters drive the same line. Press Step to send the next address bit.";
    return {
      toolbar: [
        `<label class="lab-slider">Master 1: <strong data-live>0x${s.a1.toString(16).toUpperCase().padStart(2, "0")}</strong><input type="range" id="ia1" min="0" max="127" step="1" value="${s.a1}" aria-label="Master 1 address"/></label>`,
        `<label class="lab-slider">Master 2: <strong data-live>0x${s.a2.toString(16).toUpperCase().padStart(2, "0")}</strong><input type="range" id="ia2" min="0" max="127" step="1" value="${s.a2}" aria-label="Master 2 address"/></label>`,
        btn("iaStep", "Send one address bit →", { cls: "btn-ok", disabled: done }),
        btn("iaRst", "Reset", { cls: "btn sm" }),
        stat(done ? (both ? "data collision" : `master ${in1 ? 1 : 2} wins`) : `bit ${s.step} of 7`, done && both ? "bad" : ""),
      ].join(""),
      stage: svg(250, g, "Two I²C masters arbitrating on the address bits"),
      note: result,
      explain: [
        { tag: "Why it is lossless", html: "Every device can only pull SDA low. A master that writes 1 releases the line, then reads it back. If it reads 0, some other master with a lower address is still talking, so the first master stops without having disturbed anything. The winner never even knows there was a contest." },
        { tag: "The same trick elsewhere", html: "CAN arbitrates on the whole identifier, every frame, so urgent messages have low identifiers. NuBus used open-collector arbitration lines with a rotating priority. The shared idea: <strong>let the electrical dominant level vote</strong>, and no clock cycles are spent on arbitration." },
      ],
    };
  },
  wire(root, s, ctx) {
    bindSlider(root, "ia1", "a1", ctx, v => { s.step = 0; return +v; });
    bindSlider(root, "ia2", "a2", ctx, v => { s.step = 0; return +v; });
    bindClick(root, "iaStep", () => { s.step = Math.min(7, s.step + 1); ctx.rebuild(); });
    bindClick(root, "iaRst", () => { s.step = 0; ctx.rebuild(); });
  },
};

// ---------------------------------------------------------------------------
// ALOHA: send a packet the moment it is ready, and send it again if it
// collided. With G attempts per packet time, counting repeats, a pure-ALOHA
// packet survives when no other attempt starts within one packet time on
// either side, so S = G·e^(−2G). Slotted ALOHA only lets packets start on a
// slot boundary, which halves the vulnerable period: S = G·e^(−G).
// ---------------------------------------------------------------------------
const ALOHA_WINDOW = 12, ALOHA_RUN = 4000, ALOHA_LANES = 6;
const pureS = g => g * Math.exp(-2 * g), slotS = g => g * Math.exp(-g);
// Poisson attempts at rate g per packet time: the gaps are exponential.
function poissonArrivals(g, span, rng) {
  const out = [];
  for (let t = -Math.log(1 - rng()) / g; t < span; t += -Math.log(1 - rng()) / g) out.push(t);
  return out;
}
function simAloha(g, slotted) {
  const starts = poissonArrivals(g, ALOHA_RUN, mulberry32(11));
  if (!slotted) {
    return starts.filter((s, i) => (i === 0 || s - starts[i - 1] > 1) && (i === starts.length - 1 || starts[i + 1] - s > 1)).length / ALOHA_RUN;
  }
  const perSlot = new Map();
  starts.forEach(s => { const k = Math.floor(s); perSlot.set(k, (perSlot.get(k) ?? 0) + 1); });
  return [...perSlot.values()].filter(n => n === 1).length / ALOHA_RUN;
}

const aloha = {
  id: "aloha",
  title: "ALOHA: send, collide, try again",
  blurb: "The first random-access channel: no carrier sense and no arbiter, only retries. Pure against slotted.",
  state: () => ({ g: 0.6, n: 12, slotted: false, seed: 1 }),
  view(s) {
    const theory = s.slotted ? slotS(s.g) : pureS(s.g), sim = simAloha(s.g, s.slotted);
    // One window of the channel. Attempts are generated from one packet time before the
    // window so that a packet just outside it can still collide with one inside.
    const rng = mulberry32(100 + s.seed), lanes = Math.min(ALOHA_LANES, s.n);
    const all = poissonArrivals(s.g, ALOHA_WINDOW + 1, rng).map(start => ({ start: start - 1, lane: Math.floor(rng() * lanes) })).sort((a, b) => a.start - b.start);
    all.forEach(a => { a.hit = all.some(b => b !== a && (s.slotted ? Math.floor(b.start) === Math.floor(a.start) : Math.abs(b.start - a.start) < 1)); });
    const shown = all.filter(a => a.start >= 0 && a.start < ALOHA_WINDOW - 1);
    const lost = shown.filter(a => a.hit).length;

    const x0 = 104, pw = 700 / ALOHA_WINDOW, top = 56, lh = 30;
    let g = t(x0, 26, `${s.n > lanes ? `${s.n} terminals share one radio channel and ${lanes} are shown` : `${lanes} terminals share one radio channel`}. Each block is one packet; red packets overlapped another and are lost.`, { sub: true });
    const axisY = top + lanes * lh;
    for (let i = 0; i < lanes; i++) {
      g += t(x0 - 12, top + i * lh + 18, "terminal " + (i + 1), { anchor: "end", sub: true, mono: true });
      g += rect(x0, top + i * lh, 700, 24, { cls: "s-border", rx: 3 });
    }
    if (s.slotted) for (let i = 0; i <= ALOHA_WINDOW; i++) g += line(x0 + i * pw, top - 6, x0 + i * pw, axisY + 6, { tone: "muted", dash: true, thin: true });
    shown.forEach(a => {
      const x = s.slotted ? x0 + Math.floor(a.start) * pw : x0 + a.start * pw;
      g += rect(x + 1, top + a.lane * lh + 2, pw - 2, 20, { cls: `cell ${a.hit ? "f-err o45 s-err" : "f-ok o45 s-ok"}`, rx: 3 });
    });
    for (let i = 0; i <= ALOHA_WINDOW; i++) g += t(x0 + i * pw, axisY + 24, i, { anchor: "middle", sub: true, mono: true });
    g += t(x0 - 12, axisY + 24, "packet times", { anchor: "end", sub: true });

    // Throughput against offered load: both curves, the chosen G, theory and the simulation.
    const cx0 = x0, cy0 = axisY + 64, cw = 480, ch = 150;
    const gx = v => cx0 + (v / 3) * cw, sy = v => cy0 + ch - (v / 0.45) * ch;
    const curve = fn => { const pts = []; for (let i = 0; i <= 120; i++) { const v = (i / 120) * 3; pts.push([gx(v), sy(fn(v))]); } return pts; };
    g += t(cx0, cy0 - 10, "Good packets per packet time, against attempts per packet time (G)", { sub: true });
    for (const v of [0.1, 0.2, 0.3, 0.4]) {
      g += line(cx0, sy(v), cx0 + cw, sy(v), { thin: true });
      g += t(cx0 - 8, sy(v) + 4, Math.round(v * 100) + "%", { anchor: "end", sub: true, mono: true });
    }
    g += rect(cx0, cy0, cw, ch, { cls: "s-border" });
    for (const v of [0.5, 1, 2, 3]) g += t(gx(v), cy0 + ch + 18, v === 0.5 ? "0.5" : String(v), { anchor: "middle", sub: true, mono: true });
    g += t(cx0 + cw, cy0 + ch + 18, "G", { sub: true, mono: true });
    g += poly(curve(pureS), { tone: "warn", w: s.slotted ? 1.5 : 2.5 });
    g += poly(curve(slotS), { tone: "ok", w: s.slotted ? 2.5 : 1.5 });
    g += line(gx(s.g), cy0, gx(s.g), cy0 + ch, { tone: "accent", dash: true });
    g += rect(gx(s.g) - 4, sy(theory) - 4, 8, 8, { cls: `s-${s.slotted ? "ok" : "warn"}`, rx: 2, attrs: 'fill="var(--card)" stroke-width="2"' });
    const sx = gx(s.g), syy = sy(sim);
    g += line(sx - 6, syy - 6, sx + 6, syy + 6, { tone: "accent", w: 2.5 }) + line(sx - 6, syy + 6, sx + 6, syy - 6, { tone: "accent", w: 2.5 });
    const lg = cx0 + cw + 26;
    g += t(lg, cy0 + 18, "Pure ALOHA: S = G·e^(−2G)", { tone: "warn", size: 12, b: true });
    g += t(lg, cy0 + 38, "peak 18.4% of the channel at G = 0.5", { sub: true });
    g += t(lg, cy0 + 66, "Slotted ALOHA: S = G·e^(−G)", { tone: "ok", size: 12, b: true });
    g += t(lg, cy0 + 86, "peak 36.8% of the channel at G = 1", { sub: true });
    g += t(lg, cy0 + 114, `□ theory: ${(theory * 100).toFixed(1)}%`, { sub: true });
    g += t(lg, cy0 + 134, `× simulated: ${(sim * 100).toFixed(1)}%`, { sub: true });
    g += t(lg, cy0 + 154, `dashed line: G = ${s.g.toFixed(2)} attempts per packet time`, { tone: "accent", sub: true });

    return {
      toolbar: [
        slider("alG", "Offered load G", s.g, 0.1, 3, 0.05, "", 2),
        slider("alN", "Terminals", s.n, 4, 60, 1),
        btn("alSlot", `Slotted ALOHA: ${s.slotted ? "on" : "off"}`, { active: s.slotted }),
        btn("alNext", "Another window →", { cls: "btn sm" }),
        stat(`S = ${(theory * 100).toFixed(1)}% of the channel`, theory < 0.05 ? "bad" : theory > 0.15 ? "good" : ""),
      ].join(""),
      stage: svg(cy0 + ch + 40, g, "Terminals transmitting packets on one shared channel, and a throughput chart"),
      note: `<b>${s.slotted ? "Slotted" : "Pure"} ALOHA at G = ${s.g.toFixed(2)}</b> delivers <b>${(theory * 100).toFixed(1)}%</b> of the channel's rate in good packets, and the simulation agrees (${(sim * 100).toFixed(1)}%). In this window ${lost} of ${shown.length} packets overlapped another and must be sent again.`,
      explain: [
        { tag: "How it works", html: "Each terminal transmits the moment it has a packet, without listening. A packet is lost if any other terminal starts one within its vulnerable period: <strong>two packet times</strong> in pure ALOHA (a packet time on each side of its start) and <strong>one</strong> in slotted ALOHA, where starts are rounded to slot boundaries. If attempts arrive at G per packet time, the chance that the vulnerable period is empty is e^(−2G) or e^(−G), which gives the two curves." },
        { tag: "Try this", html: "Push <strong>G</strong> to 3. Both curves collapse: pure ALOHA carries 0.7% of the channel because nearly everything collides, and the retries only add to G. Random access only works when the repeats are spread out with a random back-off, which is what Ethernet and Wi-Fi add later." },
        { tag: "Where it lives on", html: "ALOHAnet (Hawaii, 1971) was the first packet radio network. Ethernet borrowed the idea and added carrier sense (<strong>CSMA/CD</strong>); Wi-Fi backs off instead (<strong>CSMA/CA</strong>); an RFID reader runs a slotted inventory and tunes its Q parameter; a LoRaWAN sensor's uplink is still pure ALOHA." },
      ],
    };
  },
  wire(root, s, ctx) {
    bindSlider(root, "alG", "g", ctx);
    bindSlider(root, "alN", "n", ctx);
    bindClick(root, "alSlot", () => { s.slotted = !s.slotted; ctx.rebuild(); });
    bindClick(root, "alNext", () => { s.seed++; ctx.draw(); });
  },
};

export const accessLabs = [daisy, central, credits, csma, i2cLab, aloha];
