# Bus Evolution

An interactive field guide to how bits get from point A to point B, told through 116 real protocols: I²C, SPI, UART, PCI, PCIe, USB, Ethernet, Wi-Fi, CAN, DDR, NVMe, CXL, NVLink, dial-up modems, DSL, Zigbee, NFC and more. The protocols are the teaching material; the organizing idea is that every link, from a 1964 mainframe channel to a 2025 GPU fabric, has to answer the same ten questions.

- **Live site (GitHub Pages):** https://hevangel.github.io/bus-evolution/
- **Static site, no build step:** plain HTML, CSS and ES modules. Data lives in JSON files that are fetched at run time, so open it through a web server (GitHub Pages, or any local one); opening `index.html` from the file system will not load the data.

## What is in it

- **116 protocols in 13 families**, from the IBM System/360 channel (1964) to UFS 5.0 and GDDR7 (2025): mainframe and minicomputer buses, PC slots, CPU interconnects, PCIe, chiplets, external ports, board and chip links, storage, LANs, wireless, the phone line and last mile, displays, and industrial, vehicle and aerospace buses. Each has the same page: the problem it solved, how it answers the ten questions, a diagram, its speed ladder, commands to try on your own machine, and references.
- **10 chapters**, one per question: representing bits, framing, topology and addressing, medium access, discovery and configuration, flow control, error control, timing and QoS, multiplexing and tunneling, and what the CPU sees.
- **31 interactive labs** inside the chapters: trace skew, an eye diagram with PAM4, bit stuffing, CSMA/CD with real collisions, pure against slotted ALOHA, a modem's constellation against Shannon's limit, I²C arbitration, PCI enumeration, PCIe link training, a sliding window, CRC-32, the three ARQ strategies, a USB4 tunnel budget and a descriptor ring, among others.
- **A guided path** of 17 protocols for readers who want one route through the material, with progress remembered in the browser.
- **A timeline** with one point per version, a thin line through each protocol's own versions and heavy lines through ladders that span pages (ISA to PCIe, ATA to SATA); a **matrix** of every protocol against the ten questions; and a **compare** page for up to four protocols at a time, with the selection kept in the address so it can be shared.
- Dark and light themes, search, and filters by family, signalling, topology and where the link lives.

## Viewing it locally

Any static file server works:

```bash
python -m http.server 8000
# then open http://localhost:8000/
```

Routing uses the part of the address after `#`, so the site also works when it is hosted under a subpath such as `/bus-evolution/`.

## Layout

```text
index.html              page shell: navigation, search, theme, compare bar
css/style.css           all styling; theme colours are CSS variables on <html data-theme>
js/main.js              hash router, search, compare bar, theme
js/store.js             loads the data; theme, progress and compare state
js/views.js             home, chapter pages, protocol list and protocol pages
js/chart.js             timeline
js/compare.js           compare table and matrix
js/diagram.js           turns a protocol's `diagram` object into SVG
js/svg.js, js/ui.js     small drawing and formatting helpers
js/labs/                one file per chapter's labs, sharing js/labs/core.js
data/concepts.json      the ten chapters: question, introduction, vocabulary of approaches
data/families.json      protocol families, their colours, and the allowed values of each enum
data/protocols/         one JSON file per protocol, grouped by family, plus a generated index.json
data/legacy_compare.json  the original three-generation PC slot comparison
data/SCHEMA.md          the contract every protocol file follows
tools/check.js          validator: run it after any change to the data or the JavaScript
```

## Adding or changing a protocol

1. Copy `data/protocols/board/i2c.json` (short) or `data/protocols/parallel/pci.json` (complete) to `data/protocols/<family>/<id>.json` and edit it. Every field is described in [data/SCHEMA.md](data/SCHEMA.md).
2. Keep the conventions the whole site relies on:
   - Rates are line rates in decimal **Mb/s**. `oneWay` is one link in one direction at its widest common configuration; say in `bandwidth.note` which configuration the numbers describe. Full-duplex links are marked `"duplex": "full"` and the site doubles them where both directions are counted. A version whose two directions differ (V.90, ADSL, GPON, GMSL) is marked `"asymmetric": true` and is never doubled.
   - `versions` is the speed ladder, oldest first, one entry per real jump. The first entry is the protocol as introduced, the last is the fastest version ever shipped, and `bandwidth.introOneWay` and `peakOneWay` must equal them. Set `lineage` to the protocol's own id when it has two or more versions, so the timeline draws a line through them.
   - Approach labels under `problems` must come from the chapter's vocabulary in `data/concepts.json`.
   - Every "try it" step names its operating system (`windows`, `linux` or `any`), and `expect` describes the output to look for, including what a machine without that hardware shows. Run a command yourself before adding it. When the hardware is rare, the step says what to open instead: a Wireshark sample capture, a recording, a figure in the standard.
3. Run the validator:

   ```bash
   node tools/check.js
   ```

   It checks every file against the schema and the vocabularies, that the speed ladder is monotonic, that a rate quoted in a version label agrees with the stored value (this is what catches a right number in the wrong unit), that `related` ids and `lineage` names exist, that references are real `https` sources, and it syntax-checks every JavaScript module. It also regenerates `data/protocols/index.json`. Exit code 0 means everything passed.
4. Add the protocol to a chapter's `readNext` list in `data/concepts.json` if it is a good case study for that question, and set `"core": true` only if it belongs on the guided path.

## Adding a lab

A lab is an object with `id`, `title`, `blurb`, `state`, `view`, and optionally `wire`, exported from the file for its chapter in `js/labs/`. `view(s)` returns a toolbar, an SVG stage, a note and a list of explanation boxes for the current state; `wire` connects controls to state changes and calls `ctx.draw()` to repaint without rebuilding the toolbar (so sliders keep dragging) or `ctx.rebuild()` when the controls themselves change. Register the lab id under an approach label in `LAB_FOR` in `js/views.js` so protocol pages can link to it. Chapter routes are `#/concept/<chapter>/<lab>`.
