Wizardry I for IBM PC
Level-up stat loss fix v0.1

This patch reduces excessive stat loss on level-up. Characters can still
lose stats as they age. It does not restore points lost on earlier levels.
It changes one byte in the game code on each of two disk copies. The
shared random-number generator and saved character records are untouched.

Compatibility

Use Node.js 22 or later and your own matching IBM PC files. Tested with
Node.js 22.12.0. No npm install is needed. The source folder must have
WIZ1.COM (1,808 bytes), WIZ1.DSK (320 KiB) and SAVE1.DSK (640 KiB).
The patcher verifies this build and rejects mismatched or patched code.
It also copies run.bat and SCANCODE.COM when present.

Original WIZ1.DSK SHA-256
daac18b01ef2eb3af5433a22c751cbf4eab615436236f3953cefeb8dfdc1b74a

Apply

1. Close the game. Back up your save. Extract the patch ZIP and open a
   terminal in the folder containing patch-level-up.mjs.
2. Replace the example paths below with your game folder and a NEW
   destination folder. The destination must not already exist.

   node patch-level-up.mjs "C:\Games\Wiz1" "C:\Games\WizFixed"

3. Run WIZ1.COM from WizFixed in your usual DOS emulator. Keep both disk
   images together. Future progress is saved in WizFixed, independently
   of the original folder.

Undo while keeping progress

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
