// Read-only metadata checks for the specific IBM PC release documented here.
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { segments } from '../src/pcode.mjs'

const root = process.argv[2] ?? 'Game Executables'
const block = 512

function baseline(name, expected) {
  const bytes = readFileSync(join(root, name))
  const hash = createHash('sha256').update(bytes).digest('hex')
  console.log(`${name}  ${bytes.length} bytes  SHA-256 ${hash}`)
  if (hash !== expected) throw Error(`Unrecognized ${name}. Skipping build-specific analysis.`)
  return bytes
}

function directory(disk) {
  const header = 2 * block
  const count = disk.readUInt16LE(header + 16)
  const blocks = disk.readUInt16LE(header + 14)
  console.log(`Volume declares ${blocks} blocks. The image contains ${disk.length / block}.`)
  const files = []
  for (let i = 1; i <= count; i++) {
    const entry = header + 26 * i
    const name = disk.toString('ascii', entry + 7, entry + 7 + disk[entry + 6])
    const start = disk.readUInt16LE(entry)
    const end = disk.readUInt16LE(entry + 2)
    files.push({ name, start, end, inImage: end * block <= disk.length })
  }
  console.table(files)
  return files
}

function showSegments(disk) {
  const rows = segments(disk).map(({ id, name, start, end, procedures }) => ({
    id, name, diskOffset: '0x' + start.toString(16), bytes: end - start, procedures: procedures.length
  }))
  const total = rows.reduce((sum, row) => sum + row.procedures, 0)
  console.table(rows)
  console.log(`Checked ${total} procedure entries in SYSTEM.PASCAL.`)
}

function compare(a, b, label, scenario) {
  const length = Math.min(a.length, b.length)
  let changed = 0
  const blocks = new Set()
  for (let i = 0; i < length; i++) {
    if (a[i] === b[i]) continue
    changed++
    blocks.add(Math.floor(i / block))
  }
  const outside = [...blocks].some(n => n < scenario.start || n >= scenario.end)
  console.log(`${label} (first ${length} bytes): ${changed} changed bytes, blocks [${[...blocks].join(', ')}].`)
  if (outside) console.warn('Differences outside SCENARIO.DATA. Check the build and save layout.')
}

function inspect() {
  baseline('WIZ1.COM', '2310c2779bca46b5c2476a8d21fb8e40fa951957fbd3915efe7bcf313e4e0f8c')
  const disk = baseline('WIZ1.DSK', 'daac18b01ef2eb3af5433a22c751cbf4eab615436236f3953cefeb8dfdc1b74a')
  const files = directory(disk)
  const scenario = files.find(f => f.name === 'SCENARIO.DATA')
  showSegments(disk)

  const images = new Map([['WIZ1.DSK', disk]])
  for (const name of ['SAVE1.DSK', 'dead.DSK']) {
    const path = join(root, name)
    if (!existsSync(path)) continue
    const save = readFileSync(path)
    if (save.length !== 1280 * block) {
      console.warn(`Skipping ${name} with unexpected size ${save.length}.`)
      continue
    }
    for (const [other, bytes] of images) compare(bytes, save, `${other} vs ${name}`, scenario)
    images.set(name, save)
  }
}

try {
  inspect()
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
