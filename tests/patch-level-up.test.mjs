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

test('narrow age roll spreads all 128 possible words and preserves the skip gate', () => {
  for (let hi = 0; hi < 8; hi++) {
    for (let lo = 0; lo < 16; lo++) {
      assert.equal((4096 * hi + lo) % 255, 16 * hi + lo)
    }
  }
  const rolls = Array.from({ length: 65536 }, generator())
  for (const [modulus, expectedLosses] of [[130, 22336], [255, 6960]]) {
    let lost = 0
    let skipped = 0
    for (let i = 0; i < rolls.length; i++) {
      let phase = i
      const next = () => rolls[phase++ % rolls.length]
      const stats = levelStats([10, 10, 10, 10, 10, 10], 18 * 52, next, modulus)
      if (stats[0] === 9) lost++
      if (stats[0] === 10) skipped++
    }
    assert.equal(lost, expectedLosses)
    assert.equal(skipped, 16384)
  }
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
