import test from 'node:test'
import assert from 'node:assert/strict'
import fs, { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { roster, slotOffset } from '../src/roster.mjs'
import { decode, segments } from '../src/pcode.mjs'
import { levelStats, generator } from '../src/level-up.mjs'
import { copyGameFolder, main, patchPair } from '../patches/level-up/patch-level-up.mjs'

function testFolders(t) {
  const root = mkdtempSync(join(tmpdir(), 'wiz1-test-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const source = join(root, 'Game Files')
  mkdirSync(source)
  return { source, fixed: join(root, 'Fixed'), restored: join(root, 'Restored') }
}

test('apply and undo keep extra launchers, configs, backups and empty folders', t => {
  const { source, fixed, restored } = testFolders(t)
  mkdirSync(join(source, 'DOSBox', 'empty'), { recursive: true })
  const extras = new Map([
    ['Launch Wizardry.bat', Buffer.from('@echo off\r\n')],
    ['DOSBox/custom.conf', Buffer.from('[autoexec]\r\n')],
    ['DOSBox/SAVE1.DSK', Buffer.from([255, 1, 0])],
    ['.hidden', Buffer.alloc(0)],
    ['SAVE1 - Copy.DSK', Buffer.from([0, 1, 2])]
  ])
  for (const [file, data] of extras) writeFileSync(join(source, file), data)
  writeFileSync(join(source, 'SAVE1.DSK'), 'original')
  copyGameFolder(source, fixed, new Map([['SAVE1.DSK', Buffer.from('patched')]]))
  writeFileSync(join(fixed, 'new.bat'), 'added during play')
  copyGameFolder(fixed, restored, new Map([['SAVE1.DSK', Buffer.from('restored')]]))
  for (const [folder, state] of [[source, 'original'], [fixed, 'patched'], [restored, 'restored']]) {
    assert.equal(readFileSync(join(folder, 'SAVE1.DSK'), 'utf8'), state)
    assert.ok(existsSync(join(folder, 'DOSBox', 'empty')))
    for (const [file, data] of extras) assert.deepEqual(readFileSync(join(folder, file)), data)
  }
  assert.equal(readFileSync(join(restored, 'new.bat'), 'utf8'), 'added during play')
})

test('reject existing destinations and paths inside the source', t => {
  const { source, fixed } = testFolders(t)
  mkdirSync(fixed)
  writeFileSync(join(fixed, 'SAVE1.DSK'), 'newer save')
  assert.throws(() => copyGameFolder(source, fixed), { code: 'EEXIST' })
  assert.equal(readFileSync(join(fixed, 'SAVE1.DSK'), 'utf8'), 'newer save')
  assert.throws(() => copyGameFolder(source, join(source, 'new', 'game')), /outside/)
  assert.ok(!existsSync(join(source, 'new')))
})

test('refuse directory links before copying or following them', t => {
  const { source, fixed, restored } = testFolders(t)
  mkdirSync(restored)
  try {
    symlinkSync(restored, join(source, 'link'), 'junction')
  } catch (error) {
    if (error.code === 'EPERM') return t.skip('Creating links requires permission here')
    throw error
  }
  assert.throws(() => copyGameFolder(source, fixed), /link or special file/)
  assert.ok(!existsSync(fixed))
})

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

test('in-place mode requires one explicit folder and rejects ambiguous arguments', () => {
  for (const args of [[], ['game', 'other'], ['--in-place', 'game'], ['--unod', 'game']]) {
    assert.throws(() => main(['--in-place', ...args]), /Usage/)
  }
})

const noGame = noPair || !existsSync('Game Executables/WIZ1.COM')
function gameCopy(t) {
  const { source } = testFolders(t)
  for (const name of ['WIZ1.COM', 'WIZ1.DSK', 'SAVE1.DSK']) {
    fs.copyFileSync(join('Game Executables', name), join(source, name))
  }
  writeFileSync(join(source, 'run.bat'), 'wiz1')
  return source
}
const readPair = dir => ['WIZ1.DSK', 'SAVE1.DSK'].map(name => readFileSync(join(dir, name)))

test('in-place apply and undo back up both current disks and keep progress', { skip: noGame }, t => {
  const source = gameCopy(t)
  const original = readPair(source)
  const backup = main(['--in-place', source])
  assert.deepEqual(readPair(backup), original)
  const patched = readPair(source)
  assert.deepEqual(patched, patchPair(...original))
  assert.throws(() => main(['--in-place', source]), /Unexpected age roll/)
  patched[1][slotOffset(0) + 0x7c] ^= 1
  writeFileSync(join(source, 'SAVE1.DSK'), patched[1])
  const secondBackup = main(['--undo', '--in-place', source])
  assert.notEqual(backup, secondBackup)
  assert.deepEqual(readPair(backup), original)
  assert.deepEqual(readPair(secondBackup), patched)
  assert.deepEqual(readPair(source), patchPair(...patched, true))
  assert.equal(readFileSync(join(source, 'run.bat'), 'utf8'), 'wiz1')
})

test('backup failure prevents any in-place patch writes', { skip: noGame }, t => {
  const source = gameCopy(t)
  const original = readPair(source)
  t.mock.method(fs, 'writeFileSync', function (file, bytes, options) {
    if (file.endsWith('SAVE1.DSK')) throw Error('Simulated backup failure')
    return writeFileSync(file, bytes, options)
  })
  assert.throws(() => main(['--in-place', source]), /Simulated backup failure/)
  assert.deepEqual(readPair(source), original)
})

test('second disk write failure rolls back the first disk', { skip: noGame }, t => {
  const source = gameCopy(t)
  const original = readPair(source)
  const write = fs.writeSync
  let count = 0
  t.mock.method(fs, 'writeSync', function (fd, bytes, ...args) {
    if (args[1] === 1 && ++count === 2) throw Error('Simulated second disk failure')
    return write(fd, bytes, ...args)
  })
  assert.throws(() => main(['--in-place', source]), /Simulated second disk failure/)
  assert.equal(count, 3)
  assert.deepEqual(readPair(source), original)
})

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
