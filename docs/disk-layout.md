# First investigation and patch plan

## Where to look

The first target is [excessive stat loss](level-up.md). The long-term goal is
a full Pascal source tree. For a gameplay rule, locate the relevant
procedure in `SYSTEM.PASCAL` and reconstruct its logic in readable Pascal.
For a wrong item value or a saved-state problem, check `SCENARIO.DATA` first.
For keyboard or display behavior, isolate the launcher and runtime first.
The first fix can establish how much source recovery is useful for later bugs.

## Evidence from this build

The IBM PC bootstrap identifies itself as v2.0 and carries a 1987 copyright
line. The empty `.exo` marker's 1981 label is insufficient to identify this
build. The [inspector](../tools/inspect.mjs) pins the exact loader and disk.

| Input | Observation |
| --- | --- |
| `run.bat` | Chooses composite or RGB, runs `SCANCODE.COM` only for composite, then starts `wiz1`. |
| `WIZ1.COM` | 1,808-byte DOS program referencing the two disk names, boot block reads and save creation. Likely the loader. |
| `WIZ1.DSK` | 320 KiB. The `WIZBOOT` directory has 13 entries. |
| `SAVE1.DSK` and `dead.DSK` | 640 KiB each. Both contain byte-identical copies of the base image's `SYSTEM.PASCAL` and `SYSTEM.INTERP` at the same offsets. |

The directory starts at byte `0x400`. Block numbers below start at zero,
use 512-byte blocks and exclude the end block.

| Entry | Start | End | Interpretation |
| --- | ---: | ---: | --- |
| `SYSTEM.PASCAL` | 6 | 180 | 89,088 bytes including the segment dictionary and padding |
| `SCENARIO.DATA` | 234 | 308 | Contains every observed difference between the two saves |
| `SYSTEM.INTERP` | 396 | 428 | Candidate runtime for verifying the instruction set |
| `ZOT` | 428 | 1272 | Extends beyond the 640 blocks physically present in the base image |

The header declares 1,272 blocks. The saves physically contain 1,280.
Preserve these sizes and all unknown regions. A generic filesystem rewrite
could change the layout. Determine how the loader handles these ranges
before attempting to rebuild a disk.

The code file matches the [UCSD Pascal segment dictionary layout](https://bitsavers.org/pdf/univOfCalSanDiego/UCSD_PASCAL_II.0_Users_Manual_Mar79.pdf#page=110).
All 16 segment IDs match their trailers. All 659 backwards references in the
[procedure dictionaries](https://markbessey.blog/2025/05/18/ucsd-pascal-in-depth-code-files/)
lead to matching procedure numbers. Run the inspector for the full offset table.
For example, `COMBAT` has 8 entries, `SWINGASW` has 22 and `CASTASPE` has 32.
These checks establish structure. The exact p-code dialect, any native routines
and the meaning of individual procedures remain open.

### Initial save comparison

| Pair | Bytes compared | Changed bytes | Changed blocks (inclusive) |
| --- | ---: | ---: | --- |
| Base vs. SAVE1 | 327,680 | 780 | 236–244, 251 |
| Base vs. dead | 327,680 | 735 | 236–244 |
| SAVE1 vs. dead | 655,360 | 275 | 236–238, 240, 244, 251 |

These are observations of one snapshot. See the [roster analysis](roster.md)
for character fields. The difference in block 251 falls outside the roster.

## First fix

1. **Capture the failure.** Record the emulator, display mode, starting state,
   inputs, expected rule and actual result. Verify the issue on an untouched
   working copy. Use separate directories for a fresh start and an existing save.
2. **Identify the active copy.** Trace loader reads and writes in both runs.
   Determine where code and scenario data come from and what gets copied on
   save creation. Keep a record of changed blocks after save, exit and reload.
3. **Recover one routine.** For code issues, test a UCSD p-code disassembler
   against a small procedure. Verify boundaries, branch targets and stack
   behavior against the interpreter. Trace callers from the symptom and annotate
   the relevant procedure with inferred names and types. Keep generated listings
   local. Original identifiers and comments may be unrecoverable.
4. **Build a minimal patch.** First require a byte-identical round trip without
   edits. Prefer a same-size change. Check the build and expected original bytes,
   reject unknown or already-patched inputs, and write a new output. For existing
   saves, validate the relevant code region separately from mutable player data.
5. **Test and package.** Reproduce the failure before the fix and verify the
   expected result after it. Check a neighboring unaffected case, both startup
   paths and save/reload. Verify every changed byte against the intended edits.
   Distribute a versioned patch or patcher with compatibility and rollback
   instructions. Keep disk images, player saves and extracted code local.

## Reconstruction milestones

The initial p-code round trip covers all 16 segments, 659 procedures, 42,828
decoded instructions (counting each case table as one) and 89,088 total bytes.
The [call graph](../tools/calls.mjs) resolves 3,617 direct calls. The decoder
uses [UCSD II opcode names](https://github.com/jdykstra/ucsd-psystem-vm/blob/master/lib/pcode.h)
and the IBM interpreter's actual operand widths and jump behavior.
Round-trip equality verifies byte preservation. It cannot prove every mnemonic
or reconstructed high-level meaning is correct.

Next, track each procedure by segment and number. Recover argument and local
types from the frame sizes and call sites, turn stack expressions into Pascal
and check behavior against the p-code. Start with CASTLE 31 and 37–39, then
follow shared character routines. Keep the native loader and interpreter as
separate reconstruction targets.
