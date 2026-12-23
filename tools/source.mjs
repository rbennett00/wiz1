import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { assemble, base, decode, hex, limit, segments } from '../src/pcode.mjs'

const mode = process.argv[2] ?? 'check'
if (!['extract', 'check', 'build'].includes(mode)) throw Error('Use extract, check or build')
const disk = readFileSync('Game Executables/WIZ1.DSK')
const fingerprint = 'daac18b01ef2eb3af5433a22c751cbf4eab615436236f3953cefeb8dfdc1b74a'
if (createHash('sha256').update(disk).digest('hex') !== fingerprint) throw Error('Unknown WIZ1.DSK')

const tree = 'work/pcode'
const layout = segments(disk)
const parts = [{ name: '00-dictionary', start: base, procedures: [] },
  ...layout.map(s => ({ ...s, name: String(s.id).padStart(2, '0') + '-' + s.name }))]
const annotations = new Map([
  [0x147a, 'Random word via device 13, operation 10'],
  [0xdf22, 'Apply level-up attribute changes'],
  [0xdf4e, 'Age roll modulus'],
  [0xdf5c, 'Weeks per year'],
  [0xdfc0, 'Advance character level']
])

function listing(part, end) {
  const lines = ['; Disk address (hex), mnemonic, encoded operands (hex), decoded comment']
  const raw = (a, b) => Array.from(disk.subarray(a, b), n => n.toString(16).padStart(2, '0')).join(' ')
  function data(start, stop) {
    for (let p = start; p < stop; p += 16) {
      lines.push(`${hex(p)} .data ${raw(p, Math.min(p + 16, stop))}`)
    }
  }
  let p = part.start
  for (const proc of part.procedures) {
    const { begin, n, level, params, locals } = proc
    lines.push('', `; ${part.name} #${n}   lexical level ${level}   params ${params} bytes   locals ${locals} bytes`)
    for (const line of decode(disk, proc)) {
      const { start, op, note, end } = line
      if (annotations.has(start)) lines.push('; ' + annotations.get(start))
      const instruction = `${hex(start)} ${op} ${raw(start + 1, end)}`.trimEnd()
      lines.push(instruction + (note === '' ? '' : '  ; ' + note))
      p = end
    }
    lines.push('; Alignment, branch table and procedure attributes')
    data(p, proc.attr + 2)
    p = proc.attr + 2
  }
  lines.push(part.id ? '; Procedure dictionary and padding' : '; Segment dictionary')
  data(p, end)
  return lines.join('\n') + '\n'
}

if (mode === 'extract') {
  mkdirSync('work', { recursive: true })
  mkdirSync(tree) // Never overwrite a source tree with edits.
}
const output = []
for (const [i, part] of parts.entries()) {
  const path = join(tree, part.name + '.pasm')
  const end = parts[i + 1]?.start ?? limit
  if (mode === 'extract') writeFileSync(path, listing(part, end), { flag: 'wx' })
  const bytes = assemble(readFileSync(path, 'utf8'), part.start)
  if (bytes.length !== end - part.start) throw Error('Length changed in ' + path)
  output.push(bytes)
}
const code = Buffer.concat(output)
const rebuilt = Buffer.from(disk)
code.copy(rebuilt, base)
let instructions = 0
for (const segment of segments(rebuilt)) {
  for (const proc of segment.procedures) instructions += decode(rebuilt, proc).length
}
const exact = code.equals(disk.subarray(base, limit))
console.log(`${instructions} decoded instructions. ${code.length} bytes. Exact match: ${exact}.`)
if (!exact && mode !== 'build') throw Error('Rebuilt SYSTEM.PASCAL differs from the baseline')
if (mode === 'build') {
  mkdirSync('build', { recursive: true })
  writeFileSync('build/SYSTEM.PASCAL', code, { flag: 'wx' })
}
