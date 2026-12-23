import { readFileSync } from 'node:fs'
import { decode, hex, segments } from '../src/pcode.mjs'

const disk = readFileSync('Game Executables/WIZ1.DSK')
const layout = segments(disk)
const target = process.argv[2]?.toUpperCase()
const graph = new Map()
for (const segment of layout) {
  for (const proc of segment.procedures) {
    graph.set(`${segment.name}.${proc.n}`, { segment, proc, callers: [], calls: [] })
  }
}
for (const [from, { segment, proc, calls }] of graph) {
  for (const { op, start } of decode(disk, proc)) {
    if (!['CLP', 'CIP', 'CGP', 'CXP'].includes(op)) continue
    const callee = op === 'CXP' ? layout.find(s => s.id === disk[start + 1]) : segment
    const to = `${callee?.name}.${disk[start + (op === 'CXP' ? 2 : 1)]}`
    if (!graph.has(to)) throw Error('Unknown call at ' + hex(start))
    calls.push(`${to}@${hex(start)}`)
    graph.get(to).callers.push(`${from}@${hex(start)}`)
  }
}
if (target && !graph.has(target)) throw Error('Use a procedure like CASTLE.37')
for (const [name, { proc, callers, calls }] of graph) {
  if (target && target !== name) continue
  console.log(`${name}  ${hex(proc.begin)}  (${callers.length} incoming, ${calls.length} outgoing)`)
  console.log('  from', callers.join(' '))
  console.log('  to  ', calls.join(' '))
}
