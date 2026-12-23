// Optional DOSBox integration check. Each boot uses a new in-memory DOS drive.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { patchPair } from '../patches/level-up/patch-level-up.mjs'
import { roster, slotOffset } from '../src/roster.mjs'

const require = createRequire(import.meta.url)
const backend = require.resolve('emulators', { paths: [resolve('work/emutest')] })
require(backend)
const dos = globalThis.emulators
dos.pathPrefix = dirname(backend) + '/'

const read = name => readFileSync('Game Executables/' + name)
const loader = read('WIZ1.COM')
const base = read('WIZ1.DSK')
const [patched] = patchPair(base, read('SAVE1.DSK'))
assert.equal(base[0xdf4f], 130)
assert.equal(patched[0xdf4f], 255)
const config = '[dosbox]\nmachine=svga_s3\n[cpu]\ncycles=12000\n[autoexec]\nmount c .\nc:\nwiz1\n'
const enter = 257

async function boot(game, save, sequence) {
  const files = { 'WIZ1.COM': loader, 'WIZ1.DSK': game, 'SAVE1.DSK': save }
  const session = await dos.dosboxNode([config, ...Object.entries(files).map(([path, bytes]) =>
    ({ path, contents: new Uint8Array(bytes) }))])
  try {
    await wait(1500)
    assert.equal(session.width(), 320, 'Expected the game title screen')
    for (const action of sequence) {
      if (typeof action === 'number' && action > 1000) {
        await wait(action)
        continue
      }
      const key = typeof action === 'number' ? action : action.charCodeAt(0)
      session.sendKeyEvent(key, true)
      await wait(60)
      session.sendKeyEvent(key, false)
      await wait(220)
    }
    const quit = sequence.at(-1) === 'L'
    assert.equal(session.width(), quit ? 640 : 320, quit ? 'Expected DOS after quitting' : 'Expected game display')
    return Buffer.from(await session.fsReadFile('SAVE1.DSK'))
  } finally {
    await session.exit()
  }
}

// Only confirm erasure on a zero-filled buffer. Start the game to finish disk I/O.
const make = game => boot(game, Buffer.alloc(655360), ['M', 'Y', 2500, enter, 'S'])
const stock = await make(base)
const fresh = await make(patched)
assert.deepEqual(roster(stock), roster(base))
assert.deepEqual(roster(fresh), roster(stock))
const [, applied] = patchPair(base, stock)
assert.deepEqual(patchPair(patched, applied, true)[1], stock)
// Make Scenario Disk also duplicates the operand in ZOT. patchPair only edits live code.
assert.equal(applied[0x98f4f], 130)
const expected = Buffer.from(applied)
expected[0x98f4f] = 255
assert.deepEqual(fresh, expected)
console.log('Fresh stock and patched scenarios match except for the two age operands.')

// Give the first starter fighter enough EP for level 2 in the test copy only.
const ready = Buffer.from(fresh)
ready.writeUInt16LE(1100, slotOffset(0) + 0x7c)
ready.writeUInt16LE(18 * 52, slotOffset(0) + 0x26)
const recruit = ['S', 'G', 'A', 'A', enter]
const rest = ['L', 'A', '1', 'A', 3200, enter, enter, enter, 'G']
const dismissAndQuit = ['R', '1', 'L', 'E', 'L']
const played = await boot(patched, ready, [...recruit, ...rest, ...dismissAndQuit])
const fighter = roster(played)[0]
assert.equal(fighter.level, 2)
assert.equal(fighter.xp, 1100)
assert.ok(fighter.maxHp > roster(ready)[0].maxHp)
assert.equal(played[0xdf4f], 255)
const reload = [...recruit, ...dismissAndQuit]
const resumed = await boot(patched, played, reload)
assert.deepEqual(roster(resumed)[0], fighter)
const [original, restored] = patchPair(patched, resumed, true)
assert.deepEqual(original, base)
assert.equal(restored[0xdf4f], 130)
assert.equal(restored[0x98f4f], 255)
assert.deepEqual(roster(restored), roster(resumed))
const afterUndo = await boot(original, restored, reload)
assert.deepEqual(roster(afterUndo)[0], fighter)
console.log('Level 2, EP, HP and attributes survived restart and rollback.')
