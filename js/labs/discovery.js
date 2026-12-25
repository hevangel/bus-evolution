// Chapter 5 — Discovery and configuration.
import { svg, t, line, rect, box, arrow, btn, slider, select, stat, explain, bindSlider, bindClick, bindSelect } from "./core.js";
import { esc } from "../ui.js";

// ---------------------------------------------------------------------------
// Jumpers: two ISA cards, one interrupt each, set by hand.
// ---------------------------------------------------------------------------
const IRQS = [3, 5, 7, 9, 10, 11, 12, 15];
const CARD = [{ id: "snd", name: "Sound card", io: "I/O base 0x220 · DMA 1" }, { id: "nic", name: "Network card", io: "I/O base 0x300 · DMA 3" }];
const jumpers = {
  id: "jumpers",
  title: "Jumpers: the IRQ clash",
  blurb: "Before configuration space, a person set every card's interrupt with DIP switches.",
  state: () => ({ snd: 5, nic: 5 }),
  view(s) {
    const clash = s.snd === s.nic;
    const tone = clash ? "err" : "ok";
    let g = box({ x: 360, y: 24, w: 200, h: 60, title: "Interrupt controller", sub: "8259 PIC: one input per IRQ line", titleTone: "accent", size: 13 });
    CARD.forEach((c, i) => {
      const x = i === 0 ? 110 : 570, irq = s[c.id];
      g += line(x + 120, 150, i === 0 ? 410 : 510, 84, { tone, w: 3, dash: clash });
      g += t(i === 0 ? 300 : 620, 122, `IRQ ${irq}`, { anchor: "middle", mono: true, size: 13, b: true, tone });
      g += box({ x, y: 150, w: 240, h: 96, title: "ISA " + c.name.toLowerCase(), sub: c.io, tone, size: 14 });
    });
    g += t(460, 130, clash ? `BOTH DRIVE IRQ ${s.snd}` : "SEPARATE LINES ✓", { anchor: "middle", b: true, size: 13, tone });
    g += t(460, 282, clash ? "The processor cannot tell which card raised the interrupt." : "Each card owns its own interrupt input.", { anchor: "middle", sub: true });
    return {
      toolbar: [
        ...CARD.flatMap(c => [
          `<span class="lab-slider">${c.name}: </span>`,
          ...IRQS.map(q => btn(`jp${c.id}${q}`, String(q), { cls: s[c.id] === q ? "active btn sm" : "btn sm", title: `Set the ${c.name.toLowerCase()} to IRQ ${q}` })),
        ]),
        stat(clash ? `IRQ ${s.snd} COLLISION` : "no conflict", clash ? "bad" : "good"),
      ].join(""),
      stage: svg(294, g, "Two ISA cards wired to an interrupt controller"),
      note: clash
        ? "Both cards are set to <b>IRQ " + s.snd + "</b>. ISA interrupt lines are edge-triggered and cannot be shared: whichever card interrupts first makes the processor run one driver, and the other driver never runs. Users saw a hung machine or a device that silently stopped working."
        : "The cards now use different IRQ lines. Nothing told the operating system: it only works because the driver was configured to match the switches.",
      explain: [
        { tag: "Try this", html: "Move the sound card to the same IRQ as the network card. Then give the sound card <strong>IRQ 7</strong> and the network card <strong>IRQ 10</strong>: the clash is gone, and no software changed anything." },
        { tag: "Why it had to go", html: "The card could not be asked what its switches said, and the operating system could not change them. A modern bus answers both questions: configuration space can be read, and a register write replaces the switch." },
      ],
    };
  },
  wire(root, s, ctx) {
    CARD.forEach(c => IRQS.forEach(q => bindClick(root, `jp${c.id}${q}`, () => { s[c.id] = q; ctx.rebuild(); })));
  },
};

// ---------------------------------------------------------------------------
// PCI enumeration: walking the bus and sizing a BAR.
// ---------------------------------------------------------------------------
const BSTEPS = [
  "Power-on. The operating system knows nothing except that bus 0 exists, owned by the root complex.",
  "The bus is scanned for bridges. <code>00:01.0</code> answers: it is a root port, a PCI-to-PCI bridge. It is given secondary bus number 1.",
  "Bus 1 is scanned. <code>01:00.0</code> answers with vendor <code>0x10DE</code> and device <code>0x2684</code>: a GPU.",
  "To size BAR0 the OS writes all ones to it and reads back. The card keeps the address bits it needs and returns <code>0xF0000000</code>: a 256 MB window.",
  "The OS programs BAR0 with a free window, <code>0xE0000000</code>, and sets the memory-space enable bit. The GPU's registers are now memory-mapped.",
];
const bdf = {
  id: "bdf",
  title: "PCI enumeration and BAR sizing",
  blurb: "How the operating system finds every device and gives each one an address, with no jumpers.",
  state: () => ({ step: 0 }),
  view(s) {
    const k = s.step;
    let g = box({ x: 40, y: 22, w: 300, h: 54, title: "Root complex", sub: "bus 0", titleTone: "accent", size: 13 });
    g += line(100, 76, 100, 118, { tone: "ok", w: 3 });
    g += box({ x: 40, y: 118, w: 120, h: 56, title: "00:01.0", sub: k >= 1 ? "root port · bus 1" : "unscanned", tone: k >= 1 ? "ok" : undefined, subTone: k >= 1 ? "ok" : undefined, size: 12 });
    g += box({ x: 220, y: 118, w: 120, h: 56, title: "00:02.0", sub: k >= 2 ? "NVMe port: next" : "unscanned", tone: k >= 2 ? "accent" : undefined, size: 12 });
    g += line(100, 174, 100, 212, { tone: k >= 2 ? "accent2" : "border", w: 3 });
    const sub = k < 2 ? "waiting to be probed" : k === 2 ? "vendor 0x10DE, device 0x2684" : k === 3 ? "BAR0 wants 256 MB" : "BAR0 = 0xE0000000";
    g += box({ x: 40, y: 212, w: 300, h: 62, title: "01:00.0  GPU endpoint", sub, tone: k >= 4 ? "ok" : k >= 2 ? "accent2" : undefined, size: 13 });
    // configuration space of the GPU
    g += rect(380, 22, 500, 252, { cls: "box", rx: 12 });
    g += t(400, 46, "GPU configuration space (bus 1, device 0, function 0)", { sub: true, mono: true });
    const rows = [
      ["0x00", "Vendor / Device ID", k >= 2 ? "10DE : 2684" : "", k >= 2 ? "ok" : "muted"],
      ["0x02", "Class code", k >= 2 ? "03 00 00 (display)" : "", k >= 2 ? "ok" : "muted"],
      ["0x04", "Command", k >= 4 ? "0x0007  memory space, bus master" : k >= 2 ? "0x0000  disabled" : "", k >= 4 ? "ok" : "muted"],
      ["0x10", "BAR0", k >= 4 ? "0xE0000000  assigned" : k === 3 ? "0xF0000000  after writing all ones" : k >= 2 ? "0x00000000  unset" : "", k >= 4 ? "ok" : k === 3 ? "warn" : "muted"],
    ];
    rows.forEach(([off, name, val, tone], i) => {
      const y = 72 + i * 46;
      g += rect(392, y, 476, 38, { cls: `cell ${val ? "f-" + tone + " o12 s-" + tone : "s-border"}`, rx: 6 });
      g += t(404, y + 24, off, { mono: true, size: 11.5, tone: "accent", b: true });
      g += t(462, y + 24, name, { size: 12 });
      g += val ? t(856, y + 24, val, { anchor: "end", mono: true, size: 11.5, b: true, tone }) : "";
    });
    return {
      toolbar: [btn("bdPrev", "← Back", { cls: "btn sm", disabled: k === 0 }), btn("bdNext", k === 4 ? "Start over" : `Next step (${k + 1} of 4) →`, { cls: "btn sm active" }), stat(`step ${k} of 4`)],
      stage: svg(292, g, "PCI bus topology during enumeration and the GPU configuration space"),
      note: BSTEPS[k],
      explain: [
        { tag: "What to notice", html: "The card is never asked for a switch setting. The operating system <strong>writes to the card's registers</strong> to size its memory window, then writes again to place it. Two cards can no longer claim the same address, because one program hands out addresses to everyone." },
        { tag: "Why it has lasted", html: "PCIe kept this model exactly: bus, device, function, configuration space, BARs. PCIe 1.0 extended the space from 256 bytes to 4 KB, and the same enumeration code finds a GPU on a PCIe 6.0 board today. Run <code>lspci</code> or look at a device's Location information in Device Manager and you are reading the output of this walk." },
      ],
    };
  },
  wire(root, s, ctx) {
    bindClick(root, "bdNext", () => { s.step = s.step >= 4 ? 0 : s.step + 1; ctx.rebuild(); });
    bindClick(root, "bdPrev", () => { s.step = Math.max(0, s.step - 1); ctx.rebuild(); });
  },
};

// ---------------------------------------------------------------------------
// Link training and auto-negotiation.
// ---------------------------------------------------------------------------
const GT = [2.5, 5, 8, 16];
const channelMax = loss => (loss <= 12 ? 16 : loss <= 24 ? 8 : loss <= 32 ? 5 : 2.5);
const linktrain = {
  id: "linktrain",
  title: "Link training",
  blurb: "Nobody configures the speed. The two ends probe the link and settle on the fastest rate it can carry.",
  state: () => ({ loss: 12, dev: 8 }),
  view(s) {
    const speed = Math.min(s.dev, 16, channelMax(s.loss));
    const limited = channelMax(s.loss) < s.dev ? "the channel" : s.dev < 16 ? "the endpoint" : "nothing";
    const PH = [["Detect", "receiver sees the far end"], ["Polling", "both ends send training patterns"], ["Config", "link number and width agreed"], ["Equalisation", "above 8 GT/s: tune the equaliser"], ["L0", "link up"]];
    let g = box({ x: 30, y: 40, w: 200, h: 76, title: "Root port", sub: "advertises 16 GT/s", titleTone: "accent", size: 13 });
    g += box({ x: 690, y: 40, w: 200, h: 76, title: "Endpoint", sub: `advertises ${s.dev} GT/s`, titleTone: "accent", size: 13 });
    const hot = s.loss > 24 ? "err" : s.loss > 12 ? "warn" : "ok";
    g += line(230, 78, 690, 78, { tone: hot, w: 4 });
    g += t(460, 66, `channel loss ${s.loss} dB`, { anchor: "middle", mono: true, size: 12, b: true, tone: hot });
    g += t(460, 100, `supports up to ${channelMax(s.loss)} GT/s (illustrative thresholds)`, { anchor: "middle", sub: true });
    g += t(460, 136, `negotiated: ${speed} GT/s · limited by ${limited}`, { anchor: "middle", b: true, size: 13, tone: speed === s.dev || speed === 16 ? "ok" : "warn" });
    PH.forEach(([name, sub], i) => {
      const x = 30 + i * 180, y = 176, eq = name === "Equalisation" && speed <= 8;
      g += box({ x, y, w: 150, h: 62, title: name, sub, size: 12.5, tone: eq ? undefined : "accent", dash: eq, subTone: eq ? "muted" : undefined });
      if (eq) g += t(x + 75, y + 52, "skipped at this rate", { anchor: "middle", sub: true });
      if (i < 4) g += arrow(x + 152, y + 31, x + 176, y + 31, { tone: "muted" });
    });
    const lspci = `# lspci -vv -s 01:00.0\nLnkCap:\tPort #0, Speed 8GT/s, Width x4\nLnkSta:\tSpeed ${speed}GT/s (ok), Width x4\n\t (negotiated at ${speed}GT/s; the port could do 16GT/s)`;
    return {
      toolbar: [slider("ltLoss", "Channel loss", s.loss, 0, 40, 1, " dB"), select("ltDev", "Endpoint's best rate", GT.map(v => ({ v, n: v + " GT/s" })), s.dev), stat(`${speed} GT/s`, speed === Math.min(s.dev, 16) ? "good" : "bad")],
      stage: svg(256, g, "Two ends of a link negotiating a speed, and the training phases"),
      note: `The link comes up at <b>${speed} GT/s</b>. The root port can do 16, the endpoint ${s.dev}, and the channel ${channelMax(s.loss)}. Link training takes the <b>lowest of the three</b>, so a good card in a bad slot is slow but correct, and the same card moved to a better slot speeds up with nothing reconfigured.`,
      explain: [
        { tag: "Try this", html: "Drag <strong>channel loss</strong> from 0 to 40 dB: a long trace or a cheap cable forces the link down one step at a time. Ethernet's auto-negotiation solves the same problem with exchanged capability codes, and USB does it by detecting the chirp of a high-speed device." },
        { tag: "What the OS sees", html: "<code>LnkCap</code> in the panel below is what the port could do; <code>LnkSta</code> is what it got. When a GPU or SSD benchmarks below expectations, this pair of lines is the first thing to check. <pre class='inline-pre'>" + esc(lspci) + "</pre>" },
      ],
    };
  },
  wire(root, s, ctx) {
    bindSlider(root, "ltLoss", "loss", ctx);
    bindSelect(root, "ltDev", "dev", ctx, v => +v);
  },
};

// ---------------------------------------------------------------------------
// CXL discovery on top of PCIe.
// ---------------------------------------------------------------------------
const CSTEPS = [
  "The device boots as an ordinary PCIe endpoint. It is enumerated by bus, device and function, exactly like the GPU in the previous lab.",
  "During link training the two ends exchange capability bits. Both support an alternate protocol: CXL. The link switches from PCIe FLITs to CXL flits.",
  "The operating system walks the extended capabilities and finds CXL DVSEC headers. They describe a device with 512 GB of memory to share.",
  "The Flex Bus port now multiplexes three protocols over the same wires: CXL.io for registers and DMA, CXL.cache for coherence, CXL.mem for the attached memory.",
];
const cxl = {
  id: "cxl",
  title: "CXL: discovery on top of PCIe",
  blurb: "A new protocol that the operating system already knows how to find, because it boots as PCIe.",
  state: () => ({ step: 0 }),
  view(s) {
    const k = s.step;
    let g = box({ x: 40, y: 86, w: 210, h: 124, title: "1 · PCIe boot", sub: "standard enumeration", tone: k >= 0 ? "accent" : undefined, size: 13 });
    g += arrow(250, 148, 341, 148, { tone: k >= 1 ? "accent2" : "border", w: 4 });
    g += box({ x: 345, y: 86, w: 220, h: 124, title: "2 · DVSEC headers", sub: k >= 2 ? "512 GB pool found ✓" : "waiting", tone: k >= 2 ? "accent2" : undefined, subTone: k >= 2 ? "accent2" : undefined, size: 13 });
    g += arrow(565, 148, 651, 148, { tone: k >= 3 ? "ok" : "border", w: 4 });
    g += box({ x: 655, y: 58, w: 230, h: 176, title: "3 · Flex Bus active", sub: k >= 3 ? "CXL.io  ·  CXL.cache  ·  CXL.mem" : "not yet multiplexing", tone: k >= 3 ? "ok" : undefined, subTone: k >= 3 ? "ok" : undefined, size: 13 });
    g += t(460, 266, "Same connector, same wires, same enumeration code as PCIe.", { anchor: "middle", sub: true });
    return {
      toolbar: [btn("cxNext", k === 3 ? "Start over" : `Next (${k + 1} of 3) →`, { cls: "btn sm active" }), stat(`step ${k} of 3`)],
      stage: svg(280, g, "CXL booting as PCIe and then switching protocols"),
      note: CSTEPS[k],
      explain: [
        { tag: "Why reuse PCIe", html: "A device that enumerates as PCIe plugs into existing firmware and existing kernels. The new capability lives in a <strong>Designated Vendor-Specific Extended Capability</strong> header, which every operating system already knows how to walk past." },
        { tag: "The same move elsewhere", html: "Thunderbolt and USB4 enumerate as a PCIe router and tunnel other protocols through it. USB devices report nested descriptors. CXL, USB and Thunderbolt all keep the discovery model the software already trusts and put the novelty behind it." },
      ],
    };
  },
  wire(root, s, ctx) { bindClick(root, "cxNext", () => { s.step = (s.step + 1) % 4; ctx.rebuild(); }); },
};

export const discoveryLabs = [jumpers, bdf, linktrain, cxl];
