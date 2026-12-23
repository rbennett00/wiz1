// Standalone Wizardry I IBM PC patcher. No dependencies beyond Node.js.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const sha = data => createHash('sha256').update(data).digest('hex')
const baseHash = 'daac18b01ef2eb3af5433a22c751cbf4eab615436236f3953cefeb8dfdc1b74a'
const loaderHash = '2310c2779bca46b5c2476a8d21fb8e40fa951957fbd3915efe7bcf313e4e0f8c'
const offset = 0xdf4f // CASTLE 37, low byte of the age roll's LDCI operand

export function patchPair(base, save, undo = false) {
  const from = undo ? 255 : 130
  const to = undo ? 130 : 255
  const game = Buffer.from(base)
  const player = Buffer.from(save)
  if (game.length !== 327680 || player.length !== 655360) {
    throw Error('Expected a 320 KiB WIZ1.DSK and a 640 KiB SAVE1.DSK.')
  }
  for (const image of [game, player]) {
    if (image.readUInt16LE(offset) !== from) {
      throw Error('Unexpected age roll. Check the patch state of both disks.')
    }
    image[offset] = 130
  }
  if (sha(game) !== baseHash) throw Error('Unsupported WIZ1.DSK build.')
  // Check the code and native interpreter independently of mutable save data.
  for (const [first, end] of [[6, 180], [396, 428]]) {
    const region = image => image.subarray(first * 512, end * 512)
    if (!region(game).equals(region(player))) throw Error('SAVE1.DSK code does not match WIZ1.DSK.')
  }
  game[offset] = player[offset] = to
  return [game, player]
}

function main(args) {
  const undo = args[0] === '--undo'
  if (undo) args.shift()
  if (args.length > 2 || args.some(arg => arg.startsWith('-'))) {
    throw Error('Usage: node patch-level-up.mjs [--undo] [source folder] [new folder]')
  }
  const [source = undo ? 'build/level-up' : 'Game Executables',
    dest = undo ? 'build/restored' : 'build/level-up'] = args
  const read = name => readFileSync(join(source, name))
  const loader = read('WIZ1.COM')
  if (sha(loader) !== loaderHash) throw Error('Unsupported WIZ1.COM build.')
  const [game, save] = patchPair(read('WIZ1.DSK'), read('SAVE1.DSK'), undo)
  const output = new Map([['WIZ1.COM', loader], ['WIZ1.DSK', game], ['SAVE1.DSK', save]])
  for (const name of ['run.bat', 'SCANCODE.COM']) {
    if (existsSync(join(source, name))) output.set(name, read(name))
  }
  const folder = resolve(dest)
  mkdirSync(dirname(folder), { recursive: true })
  mkdirSync(folder) // An existing destination may contain a newer save.
  for (const [name, bytes] of output) {
    const path = join(folder, name)
    writeFileSync(path, bytes, { flag: 'wx' })
    if (!readFileSync(path).equals(bytes)) throw Error('Verification failed for ' + path)
  }
  console.log(`${undo ? 'Restored' : 'Patched'} and verified copies in ${folder}`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main(process.argv.slice(2))
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
