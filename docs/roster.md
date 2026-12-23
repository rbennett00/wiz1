# IBM PC character records

Run `node tools/roster.mjs` for the current save. Pass a disk path and
`--json` for per-slot details. The tool skips empty names, retains named
LOST records, and omits the private field at +0x10. Keep output local.

## Finding a slot

The directory places `SCENARIO.DATA` at block 234, byte `0x1D400`. Its
header words at +0x34, +0x44, +0x54 and +0x64 read 4, 20, 208 and 2.
These match the observed records per group, capacity, record size and
relative starting block. Slot numbers start at zero.

```text
offset = 0x1D800 + floor(slot / 4) * 1024 + (slot mod 4) * 208
```

Each group ends with 192 bytes outside the four records. Preserve them.
Slot 3 starts at 0x1DA70 and slot 4 at 0x1DC00. Both save snapshots have
18 named records. The base disk has 12. A nonempty name alone doesn't mean a
character is playable. Some LOST records still contain positive hit points.

## Field map

Offsets are hexadecimal. Words are little-endian. The reader takes race,
class, status and alignment labels from the scenario header. The
[historical character format](https://www.zimlab.com/wizardry/recovered/wizardrygame/pages/w1/cheat.htm)
helped identify likely fields. Disk addresses here come from the IBM files.

| Offset | Encoding | Meaning |
| --- | --- | --- |
| 00 | Length byte and up to 15 bytes | Name. Ignore stale bytes after the length. |
| 22, 24 | One word each | Race, class |
| 26, 28, 2A | One word each | Age in weeks, status, alignment |
| 2C | Three 5-bit fields, low first | Strength, IQ, piety |
| 2E | Three 5-bit fields, low first | Vitality, agility, luck |
| 34, 7C | Three words each, low first | Gold, XP. Combine as low + 10,000 × middle + 100,000,000 × high. |
| 3A, 3C | Count, then eight 8-byte slots | Inventory. Read only the counted slots. |
| 84, 86, 88 | One word each | Level, signed current HP, max HP |
| 8A | Eight raw bytes | Spell flags |
| 92, A0 | Seven words each | Mage and priest spell counts by tier |
| B0 | Signed word | Armor class |

CASTLE 37 indexes characters in 104-word steps, reads age at word 19 and
indexes packed attributes from word 22 with three 5-bit values per word.
This independently confirms those offsets and widths. For each packed
word, shift right by 0, 5 or 10 bits and mask with 31. Preserve bit 15.
CASTLE 39 sets status 7 and HP 0 when vitality falls to 2.

Inventory flag meanings, spell counts, high currency and XP words, and
other unlisted fields still need controlled before/after checks. The JSON
labels for these are provisional. Use a disposable save, change one thing
in game, then compare the same record. Never infer a sequence of events
from two snapshots with different names in the same slot.
