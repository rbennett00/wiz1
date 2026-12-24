# Wizardry I for IBM PC — community bug fixes

We aim to reconstruct the IBM PC game's source and distribute individual
fixes that preserve players' saves. The entire `SYSTEM.PASCAL` file currently
reassembles byte for byte from local p-code listings. High-level Pascal
recovery is underway.

See the [level-up investigation](docs/level-up.md), [character format](docs/roster.md)
and [disk layout and research plan](docs/disk-layout.md).

## Available fixes

| Fix | Scope | Instructions |
| --- | --- | --- |
| [Level-up stat loss v0.2](patches/level-up/) | Correct the age roll in CASTLE 37. Other uses of the random generator stay unchanged. | [Download ZIP](https://github.com/rbennett00/wiz1/releases/download/v0.2/wiz1-level-up-v0.2.zip) · [Apply and undo](patches/level-up/#apply-or-undo) |

## Project layout

| Directory | Contents |
| --- | --- |
| `src/` | Shared code for decoding p-code, reading character records and modeling rules |
| `tools/` | Command-line tools for inspection, reconstruction and packaging |
| `patches/<fix>/` | One standalone patcher, player instructions and technical notes per fix |
| `tests/` | Node tests by feature, including checks that use local disks when available |
| `docs/` | Disk layout, record formats and investigations |
| `Game Executables/` | Private originals and saves |
| `work/` | Private p-code, Pascal reconstruction, emulator runs and review drafts |
| `build/` | Private playable copies, assembled code and release archives |

Git ignores the last three directories. Keep a separate backup of saves.
See [Contributing](CONTRIBUTING.md) for the branch, test and release workflow.

## Inspect a local copy

Place `WIZ1.COM` and `WIZ1.DSK` in `Game Executables/` under the repository root.
The inspector also compares `SAVE1.DSK` and `dead.DSK` if present.
Run this from the repository root with Node.js (tested with 22.12.0).

```sh
node tools/inspect.mjs
```

To inspect another folder, pass its path as the first argument. No packages
are required. The tool checks the loader and disk against the initial SHA-256
fingerprints, lists files and code segments, checks procedure references,
and reports changed blocks. It never launches the game or writes files.
A fingerprint mismatch means the build needs separate identification.

## Read a roster and reproduce the research

```sh
node tools/roster.mjs
node tools/roster.mjs "Game Executables/dead.DSK" --json
node tools/calls.mjs CASTLE.37
node tools/level-up.mjs
node --test
```

The roster command defaults to `SAVE1.DSK`. JSON includes inventory and spell
fields. The call map accepts any segment and procedure number, or no argument
for the entire graph. The level-up experiment changes only an in-memory copy.

## Rebuild SYSTEM.PASCAL

Run `node tools/source.mjs extract` once on a fresh checkout. It creates
`work/pcode/` with one segment dictionary and 16 segment files. The extractor
refuses to replace an existing tree.

```sh
node tools/source.mjs check
node tools/source.mjs build
```

`check` compares every byte to the base disk. `build` accepts same-size edits
and creates `build/SYSTEM.PASCAL` only if the output does not already exist.
Both validate procedure boundaries and branch targets. Neither creates a disk.

Each `.pasm` row gives the absolute disk address in hex, an opcode mnemonic
and raw operand bytes in hex. Edit the mnemonic or operand bytes. Comments
after `;` are informational. `.data` preserves dictionaries, attributes, jump
tables and padding. The assembler does not relocate code. The DOS loader
and native interpreter are separate binaries outside this rebuild.
