// SYSTEM.PASCAL in the fingerprinted IBM PC image. All addresses are disk offsets.
export const base = 6 * 512
export const limit = 180 * 512
export const hex = n => n.toString(16).padStart(5, '0')

export function segments(disk) {
  const word = p => disk.readUInt16LE(p)
  const result = []
  for (let i = 0; i < 16; i++) {
    const pos = base + 4 * i
    const start = base + 512 * word(pos)
    const end = start + word(pos + 2)
    const id = disk[base + 256 + 2 * i]
    const name = disk.toString('ascii', base + 64 + 8 * i, base + 72 + 8 * i).trimEnd()
    if (end > limit || disk[end - 2] !== id) throw Error(`Bad segment ${name}`)
    const count = disk[end - 1]
    const procedures = []
    for (let n = 1; n <= count; n++) {
      const entry = end - 2 - n * 2
      const attr = entry - word(entry)
      if (attr < start + 8 || attr >= end - 2 - 2 * count || disk[attr] !== n) {
        throw Error(`Bad procedure entry ${name} #${n}`)
      }
      procedures.push({
        n, attr, level: disk[attr + 1], params: word(attr - 6), locals: word(attr - 8),
        begin: attr - 2 - word(attr - 2), exit: attr - 4 - word(attr - 4)
      })
    }
    procedures.sort((a, b) => a.begin - b.begin)
    let next = start
    for (const proc of procedures) {
      if (next !== proc.begin || proc.exit < next || proc.exit >= proc.attr - 8 ||
          ![0xad, 0xc1, 0xd6].includes(disk[proc.exit])) throw Error(`Bad extent ${name} #${proc.n}`)
      next = proc.attr + 2
    }
    if (next !== end - 2 - 2 * count) throw Error(`Bad dictionary ${name}`)
    result.push({ id, name, start, end, procedures })
  }
  return result
}

// UCSD II family. Operands are retained in their on-disk encoding for assembly.
const names = [
  ...Array.from({ length: 128 }, (_, i) => 'SLDC_' + i),
  ...`ABI ABR ADI ADR LAND DIF DVI DVR CHK FLO FLT INN INT LOR MODI MPI
     MPR NGI NGR LNOT SRS SBI SBR SGS SQI SQR STO IXS UNI LDE CSP LDCN
     ADJ FJP INC IND IXA LAO LSA LAE MOV LDO SAS SRO XJP RNP CIP EQU
     GEQ GRT LDA LDC LEQ LES LOD NEQ STR UJP LDP STP LDM STM LDB STB
     IXP RBP CBP EQUI GEQI GRTI LLA LDCI LEQI LESI LDL NEQI STL CXP CLP CGP
     LPA STE OP_D2 OP_D3 OP_D4 BPT XIT NOP`.split(/\s+/),
  ...Array.from({ length: 16 }, (_, i) => 'SLDL_' + (i + 1)),
  ...Array.from({ length: 16 }, (_, i) => 'SLDO_' + (i + 1)),
  ...Array.from({ length: 8 }, (_, i) => 'SIND_' + i)
]

export function decode(disk, proc) {
  const lines = []
  const targets = []
  const defaults = []
  let p = proc.begin
  function big() {
    const value = disk[p++]
    return value < 128 ? value : ((value & 127) << 8) | disk[p++]
  }
  function jump() {
    const delta = disk.readInt8(p++)
    const ref = proc.attr + delta
    const target = delta >= 0 ? p + delta : ref - disk.readUInt16LE(ref)
    targets.push(target)
    return '-> ' + hex(target)
  }
  while (p <= proc.exit) {
    const start = p
    const op = names[disk[p++]]
    let note = ''
    switch (op) {
      case 'FJP': case 'UJP': note = jump(); break
      case 'LDL': case 'STL': case 'LLA': case 'LAO': case 'LDO': case 'SRO':
      case 'INC': case 'IND': case 'IXA': case 'MOV': case 'BPT':
        note = big(); break
      case 'LDA': case 'LOD': case 'STR': case 'LAE': case 'LDE': case 'STE':
        note = [disk[p++], big()].join(', '); break
      case 'CXP': case 'IXP': note = [disk[p++], disk[p++]].join(', '); break
      case 'CSP': case 'ADJ': case 'SAS': case 'RNP': case 'CIP': case 'LDM':
      case 'STM': case 'RBP': case 'CBP': case 'CLP': case 'CGP':
        note = disk[p++]; break
      case 'EQU': case 'GEQ': case 'GRT': case 'LEQ': case 'LES': case 'NEQ':
        note = disk[p++]
        if (note === 10 || note === 12) note += ', ' + big()
        break
      case 'LSA': case 'LPA': p += disk[p] + 1; break
      case 'LDCI': note = disk.readInt16LE(p); p += 2; break
      case 'LDC': {
        const count = disk[p++]
        p = ((p + 1) & ~1) + count * 2
        break
      }
      case 'XJP': {
        p = (p + 1) & ~1
        const low = disk.readInt16LE(p)
        const high = disk.readInt16LE(p + 2)
        if (high < low || disk[p + 4] !== 0xb9) throw Error('Bad case at ' + hex(start))
        defaults.push(p + 4) // Sparse cases may dispatch to the embedded UJP.
        p += 5
        note = `${low}..${high}, default ${jump()}`
        for (let i = low; i <= high; i++, p += 2) targets.push(p - disk.readUInt16LE(p))
        break
      }
      case 'OP_D2': case 'OP_D3': case 'OP_D4': throw Error('Unknown opcode at ' + hex(start))
    }
    lines.push({ start, op, note, end: p })
  }
  const boundaries = new Set(lines.map(line => line.start))
  for (const address of defaults) boundaries.add(address)
  if (!boundaries.has(proc.exit)) throw Error('Missed return at ' + hex(proc.exit))
  for (const target of targets) {
    if (!boundaries.has(target)) throw Error(`Bad branch in ${hex(proc.begin)} to ${hex(target)}`)
  }
  return lines
}

export function assemble(text, start) {
  const bytes = []
  for (const line of text.split(/\r?\n/)) {
    const source = line.split(';')[0].trim()
    if (!source) continue
    const [address, mnemonic, ...args] = source.split(/\s+/)
    if (address !== hex(start + bytes.length)) throw Error('Address mismatch on ' + line)
    if (mnemonic !== '.data') {
      const op = names.indexOf(mnemonic)
      if (op < 0) throw Error('Unknown mnemonic on ' + line)
      bytes.push(op)
    }
    for (const arg of args) {
      if (!/^[0-9a-f]{2}$/i.test(arg)) throw Error('Invalid byte on ' + line)
      bytes.push(parseInt(arg, 16))
    }
  }
  return Buffer.from(bytes)
}
