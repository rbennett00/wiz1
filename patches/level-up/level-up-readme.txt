Wizardry I for IBM PC
Level-up stat loss fix v0.2

This patch reduces excessive stat loss on level-up. Characters can still
lose stats as they age. It does not restore points lost on earlier levels.
It changes one byte in the game code on each of two disk images. The
shared random-number generator and saved character records are untouched.

Compatibility

Use Node.js 22 or later and your own matching IBM PC files. Tested with
Node.js 22.12.0. No npm install is needed. The source folder must have
WIZ1.COM (1,808 bytes), WIZ1.DSK (320 KiB) and SAVE1.DSK (640 KiB).
The patcher verifies this build and rejects mismatched or patched code.

Original WIZ1.DSK SHA-256
daac18b01ef2eb3af5433a22c751cbf4eab615436236f3953cefeb8dfdc1b74a

Keep your usual launcher (recommended for eXoDOS)

1. Close Wizardry and DOSBox. Extract patch-level-up.mjs into the folder
   with WIZ1.COM, WIZ1.DSK and your current SAVE1.DSK. For eXoDOS, use
   eXo\eXoDOS\wizar1. The separate !dos\wizar1 holds the launcher.
2. In File Explorer, open the folder with WIZ1.COM. Click the address
   bar, type powershell and press Enter.
3. Run this command, including the final dot for the current folder.

   node .\patch-level-up.mjs --in-place .

4. Wait for "Patched and verified in place" and use your usual launcher.

To undo, close Wizardry and DOSBox. In the same folder, run

   node .\patch-level-up.mjs --undo --in-place .

Both commands back up and verify both disks before changing one byte
in each. Keep the new backup folder beside your game folder. PowerShell
prints its location. If power fails during the update, restore both disks
from the verified backup for that run before playing again.

Undo keeps your progress. Restoring an old backup rolls back progress.
Saves from separate game folders are independent and cannot be merged.

Alternative for players who launch from a separate copy

This mode copies all regular files and subfolders, including launchers,
DOSBox settings and backups. It stops on links, junctions or special files.
An external launcher may still start the original game.

1. Close the game. Back up your save. Extract the patch ZIP and open a
   terminal in the folder containing patch-level-up.mjs.
2. Replace the example paths below with your game folder and a NEW
   destination folder outside the source. Let the patcher create it.

   node patch-level-up.mjs "C:\Games\Wiz1" "C:\Games\WizFixed"

3. Use the launcher in WizFixed or run WIZ1.COM there in your usual DOS
   emulator. Keep both disk images together. Future progress is saved
   in WizFixed, independently of the original folder.

Undo for a separate copy

Close the game. Use the folder containing your latest patched save as
the source. Choose another new folder for the restored game.

   node patch-level-up.mjs --undo "C:\Games\WizFixed" "C:\Games\WizRestored"

Play from WizRestored. Undo restores the old rule for future level-ups.
It keeps the stats and progress already earned.

Scope

This version supports the original IBM PC generator only. Its age roll
has 128 possible outcomes instead of the theoretical 130. Do not combine
it with another random-number patch. Tested on an existing save in DOSBox.
Share only the patcher and this text file. Keep game and save files private.
