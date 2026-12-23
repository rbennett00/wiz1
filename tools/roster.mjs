import { readFileSync } from 'node:fs'
import { roster } from '../src/roster.mjs'

const args = process.argv.slice(2)
const path = args.find(arg => arg !== '--json') ?? 'Game Executables/SAVE1.DSK'
try {
  const rows = roster(readFileSync(path))
  if (args.includes('--json')) {
    console.log(JSON.stringify(rows, null, 2))
  } else {
    console.table(rows.map(({ slot, name, class: role, status, ageWeeks, level, xp, hp, maxHp,
      str, iq, pie, vit, agi, luck }) => ({
      slot, name, role, status, age: Math.floor(ageWeeks / 52), level, EP: xp,
      hp: `${hp}/${maxHp}`, str, iq, pie, vit, agi, luck
    })))
  }
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
