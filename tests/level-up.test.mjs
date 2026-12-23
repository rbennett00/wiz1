import test from 'node:test'
import assert from 'node:assert/strict'
import { levelStats, generator } from '../src/level-up.mjs'

test('age boundary, 18 protection, draw order and critical vitality', () => {
  const values = [10, 10, 18, 10, 18, 18]
  const rolls = [0, 1, 17, 5, 1, 17, 4, 1, 18, 1, 17, 3, 1, 18]
  assert.deepEqual(levelStats(values, 18 * 52 + 51, () => rolls.shift()), [10, 9, 17, 11, 18, 18])
  assert.equal(rolls.length, 0)
  const lethal = [0, 0, 0, 1, 2, 4]
  assert.equal(levelStats([10, 10, 10, 3, 10, 10], 780, () => lethal.shift()), null)
})

test('stock and proposed generator coverage', () => {
  for (const [candidate, expected] of [[false, 44], [true, 130]]) {
    const next = generator(candidate)
    const rolls = Array.from({ length: 65536 }, () => next() % 130)
    assert.equal(new Set(rolls).size, expected)
  }
})
