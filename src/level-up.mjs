// CASTLE #37. A return of null means #39 exits before the packed stat is stored.
export function levelStats(stats, ageWeeks, random, ageModulus = 130) {
  const result = stats.slice()
  for (let i = 0; i < 6; i++) {
    if (random() % 4 === 0) continue
    if (random() % ageModulus < Math.trunc(ageWeeks / 52)) {
      // The p-machine evaluates both operands of LAND, even below 18.
      const protectionRoll = random() % 6
      if (result[i] === 18 && protectionRoll !== 4) continue
      result[i]--
      if (i === 3 && result[i] === 2) return null
    } else if (result[i] !== 18) {
      result[i]++
    }
  }
  return result
}

// SYSTEM.INTERP device 13, read operation 10. Assumes no input/timer
// activity between calls. The candidate returns the four-way XOR.
export function generator(candidate = false) {
  let a = 0x5bab, b = 0xd02b, c = 0x7e15, d = 0x7351
  return () => {
    a = (a * 0x6a2d + 0x3619) & 0xffff
    b = (b * 0xfff1 + 0xff8b) & 0xffff
    c = (c * 0xffaf + 0x0183) & 0xffff
    d = (d * 0xffd9 + 0x7fc9) & 0xffff
    const bx = ((a << 4) & 0xff00) ^ ((c >>> 4) & 0xff) ^ (b & 0xff0)
    const ax = ((d << 8) | (d >>> 8)) & 0xf00f
    return (candidate ? (bx ^ ax) : ax) & 0x7fff
  }
}
