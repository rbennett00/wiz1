import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { assemble, decode, segments } from '../src/pcode.mjs'
import { roster } from '../src/roster.mjs'

test('assemble mnemonics and reject address drift', () => {
  assert.deepEqual(assemble('00000 SLDC_1\n00001 RNP 00 ; return', 0), Buffer.from([1, 173, 0]))
  assert.throws(() => assemble('00001 SLDC_1', 0))
})

const path = 'Game Executables/WIZ1.DSK'
test('local reference disk code and roster', { skip: !existsSync(path) }, () => {
  const disk = readFileSync(path)
  const layout = segments(disk)
  assert.equal(layout.length, 16)
  const procedures = layout.flatMap(s => s.procedures)
  assert.equal(procedures.length, 659)
  assert.equal(procedures.reduce((n, proc) => n + decode(disk, proc).length, 0), 42828)
  assert.equal(roster(disk).length, 12)
})
