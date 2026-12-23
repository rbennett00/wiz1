// IBM PC WIZBOOT roster. All field offsets are bytes, relative to one record.
const scenario = 234 * 512
const groupSize = 1024
const recordsPerGroup = 4
const recordSize = 208
const capacity = 20
const labels = (disk, offset, count) => Array.from({ length: count }, (_, index) => {
  const p = scenario + offset + index * 10
  if (disk[p] > 9) throw Error('Invalid scenario label')
  return disk.toString('ascii', p + 1, p + 1 + disk[p])
})

export function slotOffset(slot) {
  if (!Number.isInteger(slot) || slot < 0 || slot >= capacity) throw RangeError('Invalid roster slot')
  return scenario + 2 * 512 + Math.floor(slot / recordsPerGroup) * groupSize +
    (slot % recordsPerGroup) * recordSize
}

export function character(record) {
  if (record.length !== recordSize || record[0] > 15) throw Error('Invalid character record')
  if (!record[0]) return null
  const word = p => record.readUInt16LE(p)
  const large = p => word(p) + 10000 * word(p + 2) + 100000000 * word(p + 4)
  const triple = p => [0, 5, 10].map(shift => (word(p) >>> shift) & 31)
  const slots = p => Array.from({ length: 7 }, (_, i) => word(p + 2 * i))
  const [str, iq, pie] = triple(0x2c)
  const [vit, agi, luck] = triple(0x2e)
  if (word(0x3a) > 8) throw Error('Invalid inventory count')
  return {
    name: record.toString('ascii', 1, 1 + record[0]),
    race: word(0x22), class: word(0x24), ageWeeks: word(0x26),
    status: word(0x28), alignment: word(0x2a),
    str, iq, pie, vit, agi, luck,
    gold: large(0x34), xp: large(0x7c), level: word(0x84),
    hp: record.readInt16LE(0x86), maxHp: word(0x88), ac: record.readInt16LE(0xb0),
    items: Array.from({ length: word(0x3a) }, (_, i) => {
      const p = 0x3c + i * 8
      return { equipped: word(p), cursed: word(p + 2), identified: word(p + 4), id: word(p + 6) }
    }),
    spellBits: record.subarray(0x8a, 0x92).toString('hex'),
    mage: slots(0x92), priest: slots(0xa0)
  }
}

export function roster(disk) {
  if (![327680, 655360].includes(disk.length) ||
      disk.toString('ascii', 0x407, 0x40e) !== 'WIZBOOT' ||
      disk.toString('ascii', 0x455, 0x462) !== 'SCENARIO.DATA' ||
      disk.readUInt16LE(0x44e) * 512 !== scenario ||
      disk.readUInt16LE(scenario + 0x34) !== recordsPerGroup ||
      disk.readUInt16LE(scenario + 0x44) !== capacity ||
      disk.readUInt16LE(scenario + 0x54) !== recordSize ||
      disk.readUInt16LE(scenario + 0x64) !== 2) {
    throw Error('Unrecognized WIZBOOT roster layout')
  }
  const names = {
    race: labels(disk, 0x6a, 6), class: labels(disk, 0xa6, 8),
    status: labels(disk, 0xf6, 8), alignment: labels(disk, 0x146, 4)
  }
  const rows = []
  for (let slot = 0; slot < capacity; slot++) {
    const offset = slotOffset(slot)
    const row = character(disk.subarray(offset, offset + recordSize))
    if (!row) continue
    for (const [key, values] of Object.entries(names)) {
      if (row[key] >= values.length) throw Error(`Unexpected ${key} in slot ${slot}`)
      row[key] = values[row[key]]
    }
    rows.push({ slot, offset, ...row })
  }
  return rows
}
