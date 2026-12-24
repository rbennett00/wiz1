# Level-up stat loss fix v0.2

In the [age 18 experiment](../../docs/level-up.md), all six attributes
started at 10. Their individual loss rates fell from 34.08–37.08% to
10.42–11.87%. Age-related losses remain possible. Earlier losses are unchanged.

## Apply or undo

These Windows instructions are for the IBM PC version of Wizardry I. Install [Node.js](https://nodejs.org/) 22 or later. Close the game and DOSBox before applying or undoing the fix.

### Keep using your usual launcher (recommended for eXoDOS)

1. Find the folder containing `WIZ1.COM`, `WIZ1.DSK` and the `SAVE1.DSK` you want to keep. In eXoDOS this is usually `eXo\eXoDOS\wizar1`. The separate `!dos\wizar1` folder holds the launcher.
2. Open [patch-level-up.mjs](https://github.com/rbennett00/wiz1/blob/main/patches/level-up/patch-level-up.mjs) on GitHub. Click **Download raw file** and put the file in the same folder as `WIZ1.COM`.
3. In File Explorer, open that game folder. Click the address bar, type `powershell` and press Enter.
4. Paste this command into PowerShell and press Enter. Include the final dot. It means “this folder.”

   ```powershell
   node .\patch-level-up.mjs --in-place .
   ```

5. Wait for **Patched and verified in place**. Start the game the way you always have. Your launcher and DOSBox settings stay unchanged.

**To undo and keep your progress**, close the game and DOSBox. Open PowerShell in the same game folder and run the following command. Wait for **Restored and verified in place** before playing.

```powershell
node .\patch-level-up.mjs --undo --in-place .
```

**Backups.** Each command saves and verifies both disks in a new folder beside the game folder, such as `wizar1-backup-…`. PowerShell prints the exact location. Keep that folder. Undo changes the rule for future level-ups and keeps your current characters. Restoring an old backup would also roll back your progress.

If you played in a separate patched folder, its save is independent. The patcher uses only the save in the folder you choose. It cannot merge saves.

<details>
<summary>Alternative — create a separate playable copy</summary>

Use this option if you can start the game directly from a different folder. A launcher configured to open the original folder will still open it.

1. Close the game and DOSBox. Create a folder called `Wizardry Patch` on your desktop. Put `patch-level-up.mjs` there and copy your game folder beside it. Rename the copied game folder `Wiz1-1`.
2. Open PowerShell in **Wizardry Patch**. Leave `WizFixed` and `WizRestored` for the patcher to create.
3. Run the following command, then start the game from **WizFixed**.

   ```powershell
   node .\patch-level-up.mjs .\Wiz1-1 .\WizFixed
   ```

4. To undo, close the game and DOSBox. From **Wizardry Patch**, run the following command, then play from **WizRestored**.

   ```powershell
   node .\patch-level-up.mjs --undo .\WizFixed .\WizRestored
   ```

Both commands copy every regular file and subfolder, including DOSBox settings, launchers and backup saves. The destination must be new and outside the source. Copying stops if the game folder contains a symbolic link, junction or special file.

</details>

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

The patcher edits the primary SYSTEM.PASCAL on both disk images.
In-place mode requires two regular, unlinked disk files. It opens both
for writing, verifies fresh backups and rechecks the inputs before writing
one byte per disk. It attempts to reverse a failed update. A power loss
can interrupt the two writes. In that case, close DOSBox and restore
both files from the verified backup made immediately before that run.

The save's other data, including a second occurrence of this
procedure in the ZOT region, stays byte-identical. It checks the loader
and base disk by SHA-256 and compares the save's code and interpreter with
the base. The patched base SHA-256 is
`f619620ee0c0b1430b0ebfc7b97c38536a8a16fe8ef2233d5379257a6a73bd76`.
See the [player instructions](level-up-readme.txt) for rollback.

## Validation

Run `node --test` for the [regression tests](../../tests/patch-level-up.test.mjs)
and `node tools/level-up.mjs` to reproduce the loss rates with your local disk.
Package the two player files in PowerShell with
`./tools/package-patch.ps1 level-up 0.2`. Keep the playable folder private.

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
