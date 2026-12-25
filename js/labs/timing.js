// Chapter 8 — Timing and quality of service.
import { svg, t, line, rect, box, btn, slider, stat, explain, bindSlider, bindClick } from "./core.js";

// ---------------------------------------------------------------------------
// Common-clock burst with a wait state (PCI FRAME# / IRDY# / TRDY#).
// ---------------------------------------------------------------------------
const sync = {
  id: "sync",
  title: "Common-clock burst",
  blurb: "PCI spends one clock on the address and then streams one word per clock, until the target asks for a wait.",
  state: () => ({ cycle: 0, wait: false }),
  view(s) {
    const phases = [
      "<b>T1 · Address phase.</b> The master drives <code>FRAME#</code> low and puts the address on <code>AD0–AD31</code>.",
      "<b>T2 · Data beat 1.</b> <code>IRDY#</code> and <code>TRDY#</code> are both low, so a 32-bit word transfers on this clock edge.",
      s.wait ? "<b>T3 · Wait state.</b> The target holds <code>TRDY#</code> high because its buffer is busy. No data moves this clock." : "<b>T3 · Data beat 2.</b> The burst continues at one word per clock. No further address phase is needed.",
      "<b>T4 · Data beat.</b> Another word moves on the next clock edge.",
      "<b>T5 · Last beat.</b> The master raises <code>FRAME#</code> to say this is the final word.",
      "<b>T6 · Turnaround.</b> The bus returns to idle so the next master can drive it safely.",
    ];
    const curX = 185 + s.cycle * 110;
    const trdy = s.wait ? "140,152 240,152 240,178 350,178 350,152 460,152 460,178 680,178 680,152 840,152" : "140,152 240,152 240,178 680,178 680,152 840,152";
    let g = "";
    for (let i = 0; i < 6; i++) {
      const x = 185 + i * 110;
      g += line(x, 28, x, 206, { tone: i === s.cycle ? "warn" : "border", dash: true, thin: i !== s.cycle, w: i === s.cycle ? 2.5 : 1 });
      g += t(x, 20, "T" + (i + 1), { anchor: "middle", sub: true, mono: true, tone: i === s.cycle ? "warn" : undefined, b: i === s.cycle });
    }
    g += t(24, 66, "CLK (33 MHz)", { mono: true, sub: true }) + `<polyline points="140,72 185,72 185,48 240,48 240,72 295,72 295,48 350,48 350,72 405,72 405,48 460,48 460,72 515,72 515,48 570,48 570,72 625,72 625,48 680,48 680,72 735,72 735,48 790,48 790,72 840,72" class="ln s-muted thin"/>`;
    g += t(24, 112, "FRAME# (low = active)", { mono: true, sub: true, tone: "accent" }) + `<polyline points="140,104 185,104 185,130 625,130 625,104 840,104" class="ln s-accent"/>`;
    g += t(24, 166, "TRDY# (low = ready)", { mono: true, sub: true, tone: "ok" }) + `<polyline points="${trdy}" class="ln s-ok"/>`;
    g += line(curX, 28, curX, 206, { tone: "warn" });
    g += t(460, 236, "A shared clock, active-low control lines, and a burst that needs one address phase in total.", { anchor: "middle", sub: true });
    return {
      toolbar: [btn("syNext", `Next clock edge (T${(s.cycle + 1) % 6 + 1}) →`, { cls: "btn sm active" }), btn("syWait", s.wait ? "Target wait state at T3: on" : "Insert a wait state at T3", { cls: "btn-warn" + (s.wait ? " active" : "") }), stat("T" + (s.cycle + 1))],
      stage: svg(246, g, "PCI burst timing: clock, FRAME# and TRDY#"),
      note: phases[s.cycle],
      explain: [
        { tag: "Why multiplexed lines worked", html: "Step <strong>T1 → T5</strong>. The address and data share 32 lines, halving the connector, and because a burst sends the address once the cost is one clock in many. The old page called this <em>cutting the pin count in half</em>." },
        { tag: "The same trade-off at 10 times the speed", html: "A target that is not ready just holds <code>TRDY#</code> high: a wait state costs one clock and nothing else. DDR memory does exactly this with <code>RD</code> and <code>DQS</code>, and AXI does it with <code>READY</code>. What this scheme cannot survive is a clock too fast for the wires, which is the story of chapter 1." },
      ],
    };
  },
  wire(root, s, ctx) {
    bindClick(root, "syNext", () => { s.cycle = (s.cycle + 1) % 6; ctx.rebuild(); });
    bindClick(root, "syWait", () => { s.wait = !s.wait; ctx.rebuild(); });
  },
};

// ---------------------------------------------------------------------------
// Reserved slots against best effort.
// ---------------------------------------------------------------------------
const SLOTS = 8, CYCLES = 8;
const slots = {
  id: "slots",
  title: "Reserved slots versus best effort",
  blurb: "An audio stream needs one slot every period, forever. A file download wants everything else.",
  state: () => ({ mode: "reserved", bulk: 60, pause: false }),
  view(s) {
    const demand = Math.round((s.bulk * SLOTS) / 100);
    const grid = [], waits = [];
    let wasted = 0, served = 0, queue = [];
    for (let c = 0; c < CYCLES; c++) {
      let row;
      if (s.mode === "reserved") {
        // slot 0 is audio's, slots 1 and 2 the camera's, every period, by schedule
        row = ["A", s.pause ? "_" : "B", s.pause ? "_" : "B"];
        if (s.pause) wasted += 2;
        for (let k = 0; k < SLOTS - 3; k++) row.push(k < demand ? "C" : "_");
        waits.push(0);
      } else {
        // one queue in order of arrival; the download's backlog never has priority over audio, it is simply ahead of it
        queue.push("A");
        if (!s.pause) queue.push("B", "B");
        for (let k = 0; k < demand; k++) queue.push("C");
        waits.push(queue.indexOf("A"));
        row = [];
        for (let k = 0; k < SLOTS; k++) row.push(queue.length ? queue.shift() : "_");
      }
      served += row.filter(x => x !== "_").length;
      grid.push(row);
    }
    const worst = Math.max(...waits), glitches = waits.filter(w => w > 2).length;
    const x0 = 132, cw = 84, rh = 30;
    const color = { A: "accent", B: "accent2", C: "muted" };
    const name = { A: "audio", B: "camera", C: "download" };
    let g = "";
    for (let k = 0; k < SLOTS; k++) g += t(x0 + k * cw + cw / 2, 26, "slot " + k, { anchor: "middle", sub: true, mono: true });
    grid.forEach((row, c) => {
      const y = 40 + c * rh;
      g += t(x0 - 12, y + 20, "period " + (c + 1), { anchor: "end", sub: true, mono: true });
      row.forEach((v, k) => {
        g += rect(x0 + k * cw + 1, y, cw - 2, rh - 3, { cls: v === "_" ? "s-border dash" : `cell f-${color[v]} o25 s-${color[v]}`, rx: 3 });
        if (v !== "_") g += t(x0 + k * cw + cw / 2, y + 19, name[v], { anchor: "middle", size: 11, sub: true });
      });
      const w = waits[c];
      if (s.mode === "besteffort")
        g += t(x0 + SLOTS * cw + 10, y + 20, w === 0 ? "audio on time" : w >= SLOTS ? "audio missed the period" : `audio waits ${w} slot${w === 1 ? "" : "s"}`, { sub: true, tone: w === 0 ? "ok" : w > 2 ? "err" : "warn" });
    });
    const util = served / (SLOTS * CYCLES);
    return {
      toolbar: [
        btn("slRes", "Reserved slots (TDMA)", { cls: s.mode === "reserved" ? "active btn sm" : "btn sm" }),
        btn("slBe", "Best effort (queue)", { cls: s.mode === "besteffort" ? "active btn sm" : "btn sm" }),
        slider("slB", "Download's appetite", s.bulk, 0, 100, 5, "%"),
        btn("slP", s.pause ? "Camera: paused" : "Camera: sending", { cls: "btn-warn" + (s.pause ? " active" : "") }),
        stat(`link use ${Math.round(util * 100)}% · worst audio delay ${worst} slots · ${glitches} late period${glitches === 1 ? "" : "s"}`, glitches ? "bad" : "good"),
      ].join(""),
      stage: svg(40 + CYCLES * rh + 14, g, "Eight periods of eight time slots, coloured by which stream uses them"),
      note: s.mode === "reserved"
        ? `Slot 0 belongs to audio and slots 1 and 2 to the camera, <b>every period, by schedule</b>. The download fills what is left. ${s.pause ? `With the camera paused its two slots sit empty: ${wasted} of 64 slots are wasted, but audio is never late.` : "Nothing the download does can delay the audio."}`
        : `Everything joins one queue in order of arrival. With the download asking for ${demand} of 8 slots, audio waits <b>${worst} slot${worst === 1 ? "" : "s"}</b> at worst for its turn. ${glitches ? "A sound card that needs its sample every period runs dry: a click or a dropout." : "So far the queue is keeping up."}`,
      explain: [
        { tag: "Try this", html: "Switch to <strong>best effort</strong> and drag the download's appetite from 30% to 75%. Below about 60% the queue drains and audio is fine. Above it, the backlog grows every period and audio is late every time. No amount of average bandwidth fixes that; only a <b>guarantee</b> does." },
        { tag: "Where you meet it", html: "USB isochronous transfers reserve bus time per frame. TSN's time-aware shaper opens and closes gates for eight traffic classes on Ethernet. FlexRay divides its cycle into a static segment of fixed slots and a dynamic one. The telephone network was built entirely on reserved slots: that is what T1 and SONET are." },
        { tag: "The cost of a guarantee", html: "Reserved capacity is wasted when its owner is quiet (pause the camera to see it), and adding a stream means renegotiating the schedule. Networks therefore reserve for the few streams that cannot wait and leave the rest best effort." },
      ],
    };
  },
  wire(root, s, ctx) {
    bindClick(root, "slRes", () => { s.mode = "reserved"; ctx.rebuild(); });
    bindClick(root, "slBe", () => { s.mode = "besteffort"; ctx.rebuild(); });
    bindClick(root, "slP", () => { s.pause = !s.pause; ctx.rebuild(); });
    bindSlider(root, "slB", "bulk", ctx);
  },
};

export const timingLabs = [sync, slots];
