import test from 'node:test'
import assert from 'node:assert/strict'
import { character, roster, slotOffset } from '../src/roster.mjs'

test('records restart on the next 1 KiB group after four slots', () => {
  assert.equal(slotOffset(0), 0x1d800)
  assert.equal(slotOffset(3), 0x1d800 + 624)
  assert.equal(slotOffset(4), 0x1dc00)
  assert.throws(() => slotOffset(20))
  assert.throws(() => roster(Buffer.alloc(655360)))
})

test('packed attributes, signed HP, base-10000 XP and empty slots', () => {
  const data = Buffer.alloc(208)
  assert.equal(character(data), null)
  data[0] = 1
  data[1] = 65
  data.writeUInt16LE(18 | 13 << 5 | 7 << 10 | 0x8000, 44)
  data.writeUInt16LE(8 | 9 << 5 | 16 << 10, 46)
  data.writeUInt16LE(2345, 124)
  data.writeUInt16LE(67, 126)
  data.writeUInt16LE(1, 128)
  data.writeInt16LE(-1, 134)
  const c = character(data)
  assert.deepEqual([c.str, c.iq, c.pie, c.vit, c.agi, c.luck], [18, 13, 7, 8, 9, 16])
  assert.equal(c.xp, 100672345)
  assert.equal(c.hp, -1)
  data[0] = 16
  assert.throws(() => character(data))
})
