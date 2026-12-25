// Chapter 10 — What the CPU sees.
import { svg, t, line, rect, box, arrow, btn, stat, explain, bindClick } from "./core.js";

// ---------------------------------------------------------------------------
// The descriptor ring: how a modern driver hands work to a device.
// ---------------------------------------------------------------------------
const N = 8;
const ring = {
  id: "ring",
  title: "The descriptor ring",
  blurb: "A ring of small descriptors in memory and two indices. This is how NICs, GPUs and NVMe drives are driven.",
  state: () => ({ prod: 0, cons: 0, cpu: 0, done: 0, msg: "" }),
  view(s) {
    const count = (s.prod - s.cons + 64) % 64;
    let g = "";
    for (let i = 0; i < N; i++) {
      const pending = ((i - s.cons + N) % N) < count;
      const x = 30 + i * 108;
      g += box({
        x, y: 60, w: 96, h: 66, size: 11.5, rx: 8,
        title: "slot " + i,
        sub: pending ? "ready" : "empty",
        tone: pending ? "accent" : undefined, fill: pending ? "accent" : undefined, dash: !pending,
        subTone: pending ? "accent" : undefined, titleTone: pending ? undefined : "muted",
      });
      if (pending) g += t(x + 48, 84, "■■■", { anchor: "middle", mono: true, tone: "accent" });
    }
    const pi = s.prod % N, ci = s.cons % N;
    g += arrow(30 + pi * 108 + 48, 190, 30 + pi * 108 + 48, 130, { tone: "ok" });
    g += t(30 + pi * 108 + 48, 208, "driver posts here", { anchor: "middle", sub: true, tone: "ok", b: true });
    g += arrow(30 + ci * 108 + 48, 24, 30 + ci * 108 + 48, 56, { tone: "accent2" });
    g += t(30 + ci * 108 + 48, 16, "device takes here", { anchor: "middle", sub: true, tone: "accent2", b: true });
    g += t(460, 250, `${count} of ${N - 1} slots in use`, { anchor: "middle", sub: true, mono: true });
    const cost = s.done ? (s.cpu / s.done).toFixed(2) : "–";
    return {
      toolbar: [
        btn("rgPost", "Driver posts one descriptor", { cls: "btn-ok", disabled: count >= N - 1 }),
        btn("rgRun", "Device processes one", { cls: "", disabled: count === 0 }),
        btn("rgRst", "Reset", { cls: "btn sm" }),
        stat(`${s.cpu} CPU writes · ${s.done} done · ${cost} writes per transfer`),
      ].join(""),
      stage: svg(262, g, "A ring of eight descriptor slots with producer and consumer indices"),
      note: s.msg || "The driver <b>writes a descriptor</b> into the next free slot and rings the doorbell. The device <b>reads it with DMA</b>, does the work, and advances its own index. The two never wait for each other.",
      explain: [
        { tag: "Try this", html: "Post four descriptors, then let the device process them. Post until the ring is full: the driver must wait, because the device has not caught up. The indices wrap around the end of the ring; a slot count modulo 8 is all the bookkeeping there is." },
        { tag: "Why it beat programmed I/O", html: "<strong>Programmed I/O:</strong> for every word, the processor reads the device and writes memory: two bus operations per word, all of it stolen from real work. <strong>Single DMA:</strong> three or four register writes per transfer and one interrupt. <strong>Descriptor ring:</strong> about one write per transfer, a doorbell per batch, and an interrupt per batch. NVMe has up to 65,535 of these rings; a GPU driver queues entire command buffers this way." },
        { tag: "The same shape everywhere", html: "The idea is a lock-free queue shared between a processor and a device: VirtIO rings for virtual machines, NIC receive and transmit rings, doorbell queues of InfiniBand channel adapters, and the completion queues of an NVMe SSD. Different names, same two indices." },
      ],
    };
  },
  wire(root, s, ctx) {
    bindClick(root, "rgPost", () => {
      if ((s.prod - s.cons + 64) % 64 >= N - 1) return;
      s.prod++; s.cpu++;
      s.msg = "The driver wrote one descriptor (source, destination, length) and, since the device was idle, wrote the doorbell register.";
      ctx.rebuild();
    });
    bindClick(root, "rgRun", () => {
      if (s.prod === s.cons) return;
      s.cons++; s.done++;
      s.msg = "The device fetched the descriptor over DMA, moved the data, and advanced its index. It will raise <b>one interrupt per batch</b>, not per descriptor.";
      ctx.rebuild();
    });
    bindClick(root, "rgRst", () => { s.prod = s.cons = s.cpu = s.done = 0; s.msg = ""; ctx.rebuild(); });
  },
};

export const softwareLabs = [ring];
