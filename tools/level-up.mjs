import { readFileSync } from 'node:fs'
import { strict as assert } from 'node:assert'
import { generator, levelStats } from '../src/level-up.mjs'

// Interpret only the straight-line 8086 handler from this build. The original
// buffer is never modified. Ignore flags and DX, which the handler never reads.
function handler(image, candidate) {
  const memory = Buffer.from(image)
  assert.equal(memory.readUInt16LE(0x134e + 2 * 10), 0x221e)
  assert.equal(memory.readUInt16LE(0x2293), 0xd833)
  if (candidate) memory[0x2294] = 0xc3
  const seeds = memory.subarray(0x1437, 0x143f)
  const initial = Buffer.from(seeds)
  function next() {
    let ax = 0, bx = 0, cx = 0
    let pc = 0x221e
    function word() {
      const x = memory.readUInt16LE(pc)
      pc += 2
      return x
    }
    while (pc < 0x229a) {
      const opcode = memory[pc++]
      switch (opcode) {
        case 0x2e: break // CS override. All reads here are in SYSTEM.INTERP.
        case 0xa1: ax = memory.readUInt16LE(word()); break
        case 0xa3: memory.writeUInt16LE(ax, word()); break
        case 0xbb: bx = word(); break
        case 0xb9: cx = word(); break
        case 0xb1: cx = (cx & 0xff00) | memory[pc++]; break
        case 0xf7:
          assert.equal(memory[pc++], 0xe3)
          ax = (ax * bx) & 65535
          break
        case 0x03:
          assert.equal(memory[pc++], 0x06)
          ax = (ax + memory.readUInt16LE(word())) & 65535
          break
        case 0x25: ax &= word(); break
        case 0x8b:
          assert.equal(memory[pc++], 0xd8)
          bx = ax
          break
        case 0xd3: {
          const shift = memory[pc++]
          if (shift === 0xe0) ax = (ax << cx) & 65535
          else if (shift === 0xe8) ax >>>= cx
          else if (shift === 0xc0) ax = ((ax << cx) | (ax >>> (16 - cx))) & 65535
          else throw Error('Unexpected shift')
          break
        }
        case 0x33: {
          const operands = memory[pc++]
          if (operands === 0xd8) bx ^= ax
          else if (operands === 0xc3) ax ^= bx
          else throw Error('Unexpected XOR')
          break
        }
        case 0x89:
          assert.equal(memory[pc++], 0x05) // MOV [DI], AX
          return ax
        default: throw Error('Unexpected instruction at ' + (pc - 1).toString(16))
      }
    }
    throw Error('Missing return value')
  }
  return { next, checkCycle: () => assert.deepEqual(seeds, initial) }
}

const disk = readFileSync('Game Executables/WIZ1.DSK')
const image = disk.subarray(396 * 512, 428 * 512)
const attributes = ['Strength', 'IQ', 'Piety', 'Vitality', 'Agility', 'Luck']
function measure(candidate, modulus = 130) {
  const machine = handler(image, candidate)
  const model = generator(candidate)
  const rolls = Array.from({ length: 65536 }, () => {
    const roll = machine.next()
    assert.equal(roll, model())
    return roll
  })
  machine.checkCycle()
  const initial = attributes.map(() => 10)
  const losses = attributes.map(() => 0)
  for (let start = 0; start < rolls.length; start++) {
    let phase = start
    const stats = levelStats(initial, 18 * 52, () => rolls[phase++ % rolls.length], modulus)
    stats.forEach((value, i) => {
      if (value < initial[i]) losses[i]++
    })
  }
  return {
    mode: candidate ? 'Global XOR experiment' : modulus === 255 ? 'Level-up only' : 'Original',
    distinct: new Set(rolls).size, residues: new Set(rolls.map(x => x % modulus)).size,
    ...Object.fromEntries(attributes.map((name, i) => [name, (losses[i] * 100 / rolls.length).toFixed(2) + '%']))
  }
}

console.log('Loss rates at age 18, all stats starting at 10, 65,536 starting phases, no intervening input.')
console.table([measure(false), measure(false, 255), measure(true)])
