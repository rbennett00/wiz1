# Level-up stat loss fix v0.1

In the [age 18 experiment](../../docs/level-up.md), all six attributes
started at 10. Their individual loss rates fell from 34.08–37.08% to
10.42–11.87%. Age-related losses remain possible. Earlier losses are unchanged.

## Apply or undo

Close the game and back up your saves. From the repository root with
Node.js 22 and the original files in `Game Executables/`, run
`node patches/level-up/patch-level-up.mjs`. Play from `build/level-up/`.
To restore the original rule with your latest progress, run
`node patches/level-up/patch-level-up.mjs --undo` and play from
`build/restored/`. Both commands require a new destination. For custom
paths see the [player instructions](level-up-readme.txt).

## Implementation

The [patcher](patch-level-up.mjs) changes the low byte of the
constant at disk offset 0xDF4F from 0x82 to 0xFF. The instruction at
0xDF4E becomes `LDCI 255`. The following `MODI` uses this value only for the
age comparison. The skip check, age in weeks, cap protection, vitality rule
and native generator are unchanged.

Why 255 works here depends on this specific IBM PC generator. Each output
is `4096 * h + l`, with h in 0–7 and l in 0–15. Since 4096 modulo 255 is 16,
the new remainder is exactly `16 * h + l`. The 128 possible words map
one-to-one to 0–127. This approximates the intended 0–129 range. Starting
at age 128 every roll that passes the initial gate enters the loss branch.
The shared generator still has correlations. Changing which branches fire
can also change how many draws occur before the next game event.

The patcher edits the primary SYSTEM.PASCAL in **copies** of both disk
images. The save's other data, including a second occurrence of this
procedure in the ZOT region, stays byte-identical. It checks the loader
and base disk by SHA-256 and compares the save's code and interpreter with
the base. The patched base SHA-256 is
`f619620ee0c0b1430b0ebfc7b97c38536a8a16fe8ef2233d5379257a6a73bd76`.
See the [player instructions](level-up-readme.txt) for rollback.

## Validation

Run `node --test` for the [regression tests](../../tests/patch-level-up.test.mjs)
and `node tools/level-up.mjs` to reproduce the loss rates with your local disk.
Package the two player files in PowerShell with
`./tools/package-patch.ps1 level-up 0.1`. Keep the playable folder private.

`node tools/calls.mjs WIZARDRY.34` shows 134 direct call sites across
15 segments. The narrow patch leaves all these calls and the shared
generator unchanged. Do not combine it with the global experiment.

Tested in the DOSBox backend of emulators 8.5.3 using disposable copies.
In separate diagnostic runs, forcing the loss branch in the base disk
alone still allowed gains. Forcing it in the primary code of the existing
save produced only losses among the attributes that changed. This supports
patching the save's code as well as the base disk.

For the normal patch test, a level 1 fighter in the emulator's temporary
save received 1,100 EP and an age of 18. After a free stay at the inn,
the fighter reached level 2 with 9 HP. After returning the fighter to the
tavern, leaving the game and restarting, the displayed stats matched the
save. Undo retained the new level, EP and HP.

### Fresh scenario disks

Use the optional [DOSBox check](../../tools/check-fresh-scenario.mjs) from
the repository root with the original game files present. Its emulator is
installed under the ignored `work/` directory. Allow about 40 seconds.

```sh
npm install --prefix work/emutest --no-save --ignore-scripts emulators@8.5.3
node tools/check-fresh-scenario.mjs
```

The loader requires a writable `SAVE1.DSK` to reach the title screen. The
test mounts a blank 640 KiB buffer for each **Make Scenario Disk** run.
Never confirm this operation on a save you want to keep. The standalone
patcher still expects an initialized, matching save.

The stock and patched runs produced identical starter rosters. After the
same startup sequence, the only disk differences were the age operand in
the active code at `0xDF4F` and the game's additional copy at `0x98F4F`.
The check also applies and reverses the patch on a fresh stock scenario.

On a fresh patched scenario, the test gives the first starter fighter
1,100 EP and sets age to 18 in memory. It checks the level increase at
the inn, returns the fighter to the tavern, quits, restarts and checks
progress again after undo. Rollback restores the active code and leaves
the extra copy untouched. Separate diagnostic runs forced the loss branch
in each copy in turn. Only the primary copy controlled the level-up.
