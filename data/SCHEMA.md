# Protocol data schema

Every protocol is one JSON file in `data/protocols/<family>/<id>.json`.
The page loads all of them at run time; there is no build step.

To add a protocol:

1. Copy `data/protocols/board/i2c.json` to the right family folder and rename it to `<id>.json`.
2. Fill in every field. Leave nothing `null`.
3. Run `node tools/check.js`. It regenerates `data/protocols/index.json` and reports every problem.

Plain-text fields may use two marks: `` `code` `` for signal names, registers and commands,
and `**bold**` for the one phrase that matters. Nothing else is interpreted.

## Writing rules

- **Audience:** engineers who can ask an AI for the how-to. Give them the why, the what
  actually happens on the wires, and the trade-offs.
- **Be concrete.** Name real signals (`FRAME#`, `SDA`), real units, real years, real pin names.
- **Be accurate.** If you are not certain of a number or a year, look it up. If you still cannot
  confirm it, leave it out or say "about". A tutorial that is wrong is worse than one that is brief.
- **No hype.** No "blazingly", "seamless", "revolutionary", "legendary". State what it does.
- **State the trade-off.** Every protocol pays something for what it buys.
- **Second person** is fine ("you can see"). Present tense for how it works.
- A `summary` is one or two sentences, at most about 45 words. Prose fields are one to three
  sentences. Say the important thing first.

## Bandwidth conventions

All rates are **decimal megabits per second** (`10^6` bit/s), written `Mb/s`.

- `oneWay` is the rate of **one link or bus in one direction**, for the widest common
  configuration (PCIe x16, a 64-bit DDR channel, a 4x InfiniBand port). Say which configuration
  in `bandwidth.note`.
- `duplex` is `"full"` when both directions can carry data at once (`PCIe`, `UART`, `Ethernet`
  on twisted pair) and `"half"` when the medium is shared in time (`I²C`, `CAN`, a multidrop
  bus). The page computes the aggregate rate from these two fields.
- `versions` lists the speed ladder of the standard, oldest first, one entry per real jump.
  The first entry is the version as introduced; the last is the fastest version ever shipped.
  `bandwidth.introOneWay` and `bandwidth.peakOneWay` must equal the first and last entries.
- A version may set `"asymmetric": true` when its two directions carry different rates (V.90,
  ADSL, GPON, GMSL). `oneWay` is then the faster direction: the site stops doubling it and
  says "the faster direction" instead of "each way". A version may also set its own `"duplex"`
  when the ladder changes from one-way to two-way part-way through.

## Fields

| Field | Type | Notes |
|---|---|---|
| `id` | string | Same as the file name. Lowercase, digits and hyphens. |
| `name` | string | Full name. |
| `short` | string | Label for charts and cards. 18 characters or fewer. |
| `family` | string | Folder name; see `data/families.json`. |
| `lineage` | string? | Draws a line on the timeline through the speed ladder. Use the protocol's own `id` for a ladder that stays within one page. Use a shared name only when the ladder spans pages: `pc-slot`, `cpu-fabric`, `amd-fabric`, `ethernet`, `wifi`, `bluetooth`, `usb`, `tb`, `infiniband`, `ddr`, `hbm`, `ata`, `scsi`, `i2c`. |
| `core` | boolean | `true` only for protocols on the guided path. |
| `year` | int | Year the first version was published or shipped. Equals `versions[0].year`. |
| `status` | string | `current`, `legacy`, `niche` or `obsolete`. |
| `statusNote` | string | A few words on where it is found today. |
| `type` | string | Short architecture description, as on a spec sheet. |
| `width` | string | Bits per transfer, or wire count. |
| `pins` | string | Connector and pin description. |
| `domains` | string[] | One or two of: `chip`, `board`, `chassis`, `storage`, `lan`, `wan`, `peripheral`, `field`. |
| `signaling` | string | `parallel`, `serial`, `analog`, `optical`, `radio`. |
| `media` | string[] | Any of `copper`, `fiber`, `wireless`, `silicon`. |
| `topology` | string | `point-to-point`, `multidrop`, `daisy-chain`, `switched`, `star`, `ring`, `mesh`. |
| `duplex` | string | `full` or `half`. |
| `bandwidth` | object | `introOneWay`, `peakOneWay`, `note`. |
| `versions` | object[] | `{ year, label, oneWay, duplex? }`. `duplex` overrides the protocol default for that version. At least one entry. |
| `mentalModel` | string | One or two sentences that make the reader say "oh, it's that". |
| `whyInvented` | string | The problem that existed before it. |
| `coreTradeoff` | string | What it pays for what it buys. |
| `aiAngle` | string | Why an engineer working on AI systems in the 2020s should care. |
| `solved` | string | One sentence: the thing it fixed. |
| `changed` | string | One sentence: the idea it introduced. |
| `aged` | string | One sentence: how it held up. |
| `problems` | object | All ten concepts. See below. |
| `diagram` | object | One of the kinds below. |
| `tryIt` | object | `intro` plus one to four `steps`. |
| `prompts` | string[] | Two or three questions worth asking an AI about this protocol. |
| `related` | string[] | Ids of protocols to read next. Must exist. |
| `references` | object[] | `{ label, url }`. The spec, the standards body, or a solid overview. One to three. |

## `problems`

Exactly these ten keys: `physical`, `framing`, `topology`, `access`, `discovery`, `flow`,
`error`, `timing`, `tunneling`, `software`. Each is `{ "approach": "<label>", "summary": "<text>" }`.

`approach` must be one of the labels listed for that concept in `data/concepts.json`.
Pick the label that describes the main mechanism, then use `summary` to say how this protocol
does it, including the parts that do not fit the label.

## `diagram`

Choose the kind that teaches the most about the protocol. Fields:

- **`waveform`**: `cells` (column labels), `signals` (`[{ name, bits }]`, one entry per cell:
  `0`, `1`, `"clk"` for a rising clock edge mid-cell), optional `marks` (`[{ at, label }]`,
  `at` in cell units) and `notes`. Up to 24 cells and 4 signals.
- **`packet`**: `rows` (`[{ name, fields: [{ label, size, w, role }] }]`). `w` is the relative
  width; `role` is `addr`, `data`, `control`, `error`, `timing` or `id`. Up to 3 rows.
  Optional `notes`.
- **`bus`**: `label` (the shared medium), `ends` (two labels), `nodes` (`[{ label, sub }]`, 2 to 8 taps).
- **`tree`**: `root` (`{ label, sub?, children: [{ label, sub?, children? }] }`).
  Depth 3 at most, 12 leaves at most. Depth 1 is a star.
- **`chain`**: `nodes` (`[{ label, sub? }]`), optional `ring: true`.
- **`link`**: `left` and `right` (`{ label, sub }`), `wires` (`[{ label, dir, note? }]`,
  `dir` is `right`, `left` or `both`).
- **`pins`**: `pins` (`[{ n, name, role }]`, `role` is `power`, `ground`, `clock`, `data`,
  `control` or `addr`; the pins that matter, 32 at most), optional `note`.
- **`layers`**: `stacks` (one or two of `{ name, layers: [{ label, sub? }] }`, top first),
  optional `note`.

## `tryIt`

`steps` is one to four of `{ os, title, cmd?, do?, expect }`.

- `os` is `linux`, `windows` or `any`.
- `cmd` is a single copyable command. Quote it exactly; it will be copied and pasted.
- `do` is a plain-language instruction for steps that are not a command.
- `expect` says what the reader should see, quoting a fragment of real output in backticks.

Every protocol needs at least one step a reader can do on an ordinary PC. Windows steps use
PowerShell. Linux steps assume a common distribution; say when a package must be installed.
For hardware most people do not own, point at a simulator, a sample capture, or a simulator-free
way to see the same idea.
