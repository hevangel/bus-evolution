// Chapter 9 — Multiplexing and tunneling.
import { svg, t, line, rect, box, btn, slider, select, stat, explain, bindSlider, bindClick, bindSelect } from "./core.js";

// ---------------------------------------------------------------------------
// USB4 / Thunderbolt: one cable, three protocols, a fixed budget.
// ---------------------------------------------------------------------------
const usb4 = {
  id: "usb4",
  title: "Three protocols on one cable",
  blurb: "A USB4 cable carries PCIe, DisplayPort and USB 3 as packets. The connection manager divides it up.",
  state: () => ({ cap: 40, dp: 16, pcie: 12, usb3: 10 }),
  view(s) {
    const want = s.dp + s.pcie + s.usb3;
    // USB 3 gets its guaranteed share; DisplayPort is the elastic one and gives way first
    const dp = Math.max(0, Math.min(s.dp, s.cap - s.usb3 - s.pcie));
    const pcie = Math.max(0, Math.min(s.pcie, s.cap - s.usb3 - dp));
    const used = s.usb3 + dp + pcie, free = s.cap - used, over = want > s.cap;
    const x0 = 40, W = 840;
    let g = "";
    const parts = [["USB 3", s.usb3, "muted"], ["PCIe", pcie, "accent2"], ["DisplayPort", dp, "accent"], ["free", free, null]];
    let x = x0;
    parts.forEach(([name, v, tone]) => {
      if (v <= 0) return;
      const w = (v / s.cap) * W;
      g += rect(x, 60, w - 2, 54, { cls: tone ? `cell f-${tone} o30 s-${tone}` : "s-border dash", rx: 6 });
      if (w > 60) g += t(x + w / 2, 82, name, { anchor: "middle", b: true, size: 12.5 }) + t(x + w / 2, 100, `${v} Gb/s`, { anchor: "middle", sub: true, mono: true });
      x += w;
    });
    g += t(x0, 44, `cable capacity ${s.cap} Gb/s`, { sub: true, mono: true });
    // the three tunnels above
    const tun = [["PCIe tunnel", "NVMe, eGPU, 10GbE", "accent2", s.pcie], ["DisplayPort tunnel", "monitor", "accent", s.dp], ["USB 3 tunnel", "disks, hubs", "muted", s.usb3]];
    tun.forEach(([name, sub, tone, v], i) => {
      const cx = 180 + i * 280;
      g += box({ x: cx - 120, y: 150, w: 240, h: 58, title: `${name} asks ${v} Gb/s`, sub, tone, titleTone: tone, size: 12.5 });
      g += line(cx, 208, cx, 236, { tone, w: 2.5 });
    });
    g += box({ x: 40, y: 236, w: 840, h: 46, title: "USB4 connection manager: turns each stream into packets and shares the cable", sub: undefined, titleTone: "accent", size: 12.5 });
    return {
      toolbar: [
        select("t4C", "Cable", [{ v: 40, n: "USB4 / Thunderbolt 4 · 40 Gb/s" }, { v: 80, n: "USB4 version 2 / Thunderbolt 5 · 80 Gb/s" }], s.cap),
        slider("t4D", "DisplayPort", s.dp, 0, 80, 2, " Gb/s"),
        slider("t4P", "PCIe", s.pcie, 0, 80, 4, " Gb/s"),
        slider("t4U", "USB 3", s.usb3, 10, 40, 2, " Gb/s"),
        stat(over ? `over by ${want - s.cap} Gb/s: the display drops to a lower mode` : `fits: ${used} of ${s.cap} Gb/s used`, over ? "bad" : "good"),
      ].join(""),
      stage: svg(294, g, "Three protocol tunnels sharing one USB4 cable"),
      note: over
        ? `The streams ask for <b>${want} Gb/s</b> and the cable has <b>${s.cap}</b>. USB 3 keeps its guaranteed share and DisplayPort is the one that yields: the monitor drops to a lower resolution or refresh rate, and PCIe takes what is left.`
        : `The streams ask for <b>${want} Gb/s</b> and the cable has <b>${s.cap}</b>. Each one is cut into packets and interleaved, so a long disk transfer never blocks the mouse.`,
      explain: [
        { tag: "Try this", html: "Set the cable to <strong>80 Gb/s</strong> and everything fits. Back on 40, raise DisplayPort to the 32 Gb/s a high-refresh monitor wants: the display is the first to be cut." },
        { tag: "Why tunnel instead of adding wires", html: "One connector, one cable and one tiny PHY team can serve every device class. The tunnels carry native packets: the PCIe devices behind a Thunderbolt dock enumerate as ordinary PCI devices, and the monitor is an ordinary DisplayPort sink. The software does not know it is on a cable." },
        { tag: "The price", html: "Everything on the cable shares one budget, active cables and retimers are needed at these rates, and a dock that lets any device perform DMA is a security boundary. Operating systems had to start taking the IOMMU seriously because of Thunderbolt." },
      ],
    };
  },
  wire(root, s, ctx) {
    bindSelect(root, "t4C", "cap", ctx, v => +v);
    bindSlider(root, "t4D", "dp", ctx);
    bindSlider(root, "t4P", "pcie", ctx);
    bindSlider(root, "t4U", "usb3", ctx);
  },
};

export const tunnelingLabs = [usb4];
