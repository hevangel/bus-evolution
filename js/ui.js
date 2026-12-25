// Small shared helpers: escaping, light markup, number formatting, icons.

export const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/** Plain text with `code` and **bold**. Everything else is escaped. */
export const md = s => esc(s)
  .replace(/`([^`]+)`/g, "<code>$1</code>")
  .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");

/** A rate in decimal Mb/s, written with the unit a person would use. */
export function fmtRate(mbps) {
  const r = Number(mbps);
  if (!(r > 0)) return "–";
  const one = v => (v >= 100 ? Math.round(v) : +v.toFixed(v >= 10 ? 1 : 2)).toString();
  if (r < 0.001) return one(r * 1e6) + " b/s";
  if (r < 1) return one(r * 1000) + " kb/s";
  if (r < 1000) return one(r) + " Mb/s";
  if (r < 1e6) return one(r / 1000) + " Gb/s";
  return one(r / 1e6) + " Tb/s";
}

/** "x.y Gb/s" style value without the unit, for compact tables. */
export const fmtNum = mbps => fmtRate(mbps).replace(/^[^ ]+ /, "");

export function log10Q(x) {
  if (!(x > 0)) return Math.log10(0.5);
  if (x < 4) {
    const t = 1 / (1 + 0.3275911 * x / Math.SQRT2);
    const a = 0.254829592, b = -0.284496736, c = 1.421413741, d = -1.453152027, e2 = 1.061405429;
    const erfc = (a + (b + (c + (d + e2 * t) * t) * t) * t) * t * Math.exp(-x * x / 2);
    return Math.log10(0.5 * erfc);
  }
  const u = 1 / (x * x);
  return (-x * x / 2 - Math.log(x * Math.sqrt(2 * Math.PI)) + Math.log(1 - u + 3 * u * u - 15 * u ** 3)) / Math.LN10;
}

const PATHS = {
  search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
  copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>',
  check: '<path d="m5 12 5 5L20 7"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  external: '<path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
};
export const icon = name => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${PATHS[name] ?? ""}</svg>`;

export const copyBtn = (text, label = "Copy") =>
  `<button type="button" class="copy-btn" data-copy="${esc(text)}" title="Copy to clipboard">${icon("copy")}<span>${esc(label)}</span></button>`;

export function wireCopy(root) {
  root.querySelectorAll("[data-copy]").forEach(b => {
    b.addEventListener("click", async () => {
      const text = b.dataset.copy;
      let ok = false;
      try { await navigator.clipboard.writeText(text); ok = true; } catch { /* fall through */ }
      if (!ok) {
        const ta = document.createElement("textarea");
        ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
        document.body.appendChild(ta); ta.select();
        try { ok = document.execCommand("copy"); } catch { /* ignore */ }
        ta.remove();
      }
      const span = b.querySelector("span");
      if (span) { const old = span.textContent; span.textContent = ok ? "Copied" : "Press Ctrl+C"; b.classList.add(ok ? "copied" : "copy-failed"); setTimeout(() => { span.textContent = old; b.classList.remove("copied", "copy-failed"); }, 1400); }
    });
  });
}

/** Deterministic random numbers, so labs draw the same picture every time. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Standard normal sample, Box-Muller. */
export function gauss(rng) {
  const u = Math.max(rng(), 1e-12), v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/** Every whitespace-separated word of the query must appear somewhere in the haystack. */
export const matchesAll = (hay, q) => {
  const h = hay.toLowerCase();
  return q.trim().toLowerCase().split(/\s+/).filter(Boolean).every(t => h.includes(t));
};
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
