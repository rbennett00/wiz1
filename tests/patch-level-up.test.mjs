import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { roster, slotOffset } from '../src/roster.mjs'
import { decode, segments } from '../src/pcode.mjs'
import { levelStats, generator } from '../src/level-up.mjs'
import { patchPair } from '../patches/level-up/patch-level-up.mjs'

test('matching the age operand alone cannot authorize an unknown disk', () => {
  const base = Buffer.alloc(327680)
  const save = Buffer.alloc(655360)
  for (const image of [base, save]) image.writeUInt16LE(130, 0xdf4f)
  assert.throws(() => patchPair(base, save), /Unsupported WIZ1.DSK/)
  assert.throws(() => patchPair(base, save.subarray(0, 512)), /640 KiB/)
  assert.equal(base.readUInt16LE(0xdf4f), 130)
  assert.equal(save.readUInt16LE(0xdf4f), 130)
})

test('narrow age roll spreads all 128 possible words', () => {
  for (let hi = 0; hi < 8; hi++) {
    for (let lo = 0; lo < 16; lo++) {
      assert.equal((4096 * hi + lo) % 255, 16 * hi + lo)
    }
  }
})

// CASTLE 37 consumes one continuous stream across all six attributes.
// Count each position separately in strength, IQ, piety, vitality, agility, luck order.
const rolls = Array.from({ length: 65536 }, generator())
function outcomes(value, modulus) {
  const initial = Array(6).fill(value)
  const lost = Array(6).fill(0)
  const gained = Array(6).fill(0)
  for (let start = 0; start < rolls.length; start++) {
    let phase = start
    const stats = levelStats(initial, 18 * 52, () => rolls[phase++ % rolls.length], modulus)
    for (let i = 0; i < 6; i++) {
      if (stats[i] === value - 1) lost[i]++
      else if (stats[i] === value + 1) gained[i]++
      else assert.equal(stats[i], value)
    }
  }
  return { lost, gained }
}

test('all six attributes gain, lose or stay unchanged at age 18', () => {
  assert.deepEqual(outcomes(10, 130), {
    lost: [22336, 23248, 24240, 24304, 24192, 23872],
    gained: [26816, 26000, 25232, 25136, 25728, 26272]
  })
  assert.deepEqual(outcomes(10, 255), {
    lost: [6960, 6832, 7776, 7424, 7200, 7344],
    gained: [42192, 42528, 42640, 42800, 42432, 42944]
  })
})

test('all six capped attributes retain protection and never exceed 18', () => {
  const gained = Array(6).fill(0)
  assert.deepEqual(outcomes(18, 130), { lost: [3888, 3904, 4112, 4032, 4160, 3744], gained })
  assert.deepEqual(outcomes(18, 255), { lost: [1232, 1136, 1344, 1328, 1296, 1296], gained })
})

const path = 'Game Executables/WIZ1.DSK'
const savePath = 'Game Executables/SAVE1.DSK'
const noPair = !existsSync(path) || !existsSync(savePath)
test('patch is confined to CASTLE 37 and can be undone after play', { skip: noPair }, () => {
  const disk = readFileSync(path)
  const save = readFileSync(savePath)
  const [game, player] = patchPair(disk, save)
  for (const [before, after] of [[disk, game], [save, player]]) {
    const expected = Buffer.from(before)
    assert.equal(expected.readUInt16LE(0xdf4f), 130)
    expected.writeUInt16LE(255, 0xdf4f)
    assert.deepEqual(after, expected)
    assert.deepEqual(roster(after), roster(before))
    const proc = segments(after).find(s => s.id === 16).procedures.find(p => p.n === 37)
    const operand = decode(after, proc).find(line => line.start === 0xdf4e)
    assert.equal(operand.op, 'LDCI')
    assert.equal(operand.note, 255)
  }
  assert.deepEqual(patchPair(game, player, true), [disk, save])
  const xp = slotOffset(0) + 0x7c
  player[xp] ^= 1
  assert.equal(patchPair(game, player, true)[1][xp], player[xp])
})

test('reject altered code, mixed states and repeated patches', { skip: noPair }, () => {
  const disk = readFileSync(path)
  const save = readFileSync(savePath)
  const [game, player] = patchPair(disk, save)
  assert.throws(() => patchPair(game, player))
  assert.throws(() => patchPair(disk, player))
  assert.throws(() => patchPair(disk, save, true))
  const other = Buffer.from(disk)
  other[100] ^= 1
  assert.throws(() => patchPair(other, save))
  save[0x33a94] ^= 1
  assert.throws(() => patchPair(disk, save))
})
