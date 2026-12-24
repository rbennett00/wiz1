// Standalone Wizardry I IBM PC patcher. No dependencies beyond Node.js.
import { createHash } from 'node:crypto'
import fs, {
  constants, copyFileSync, existsSync, mkdirSync, mkdtempSync,
  readdirSync, readFileSync, realpathSync, writeFileSync
} from 'node:fs'
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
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

// List parents before children and reject links before descending into them.
function listGameFiles(dir, entries = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (!entry.isFile() && !entry.isDirectory()) {
      throw Error('Cannot safely copy a link or special file: ' + path)
    }
    entries.push(entry)
    if (entry.isDirectory()) listGameFiles(path, entries)
  }
  return entries
}

export function copyGameFolder(source, destination, replacements = new Map()) {
  const root = realpathSync.native(source)
  const folder = resolve(destination)
  // Check the existing ancestor so a junction can't lead back into the game.
  let parent = dirname(folder)
  while (!existsSync(parent) && dirname(parent) !== parent) parent = dirname(parent)
  const fromRoot = relative(root, realpathSync.native(parent))
  if (!isAbsolute(fromRoot) && fromRoot !== '..' && !fromRoot.startsWith('..' + sep)) {
    throw Error('Choose a destination outside the source folder.')
  }

  const entries = listGameFiles(root)
  // Keep the actual spelling of disk names on case-insensitive filesystems.
  const files = new Map()
  for (const [name, bytes] of replacements) {
    files.set(basename(realpathSync.native(join(root, name))), bytes)
  }
  mkdirSync(dirname(folder), { recursive: true })
  mkdirSync(folder) // Never merge into an existing folder with a possibly newer save.
  for (const entry of entries) {
    const input = join(entry.parentPath, entry.name)
    const name = relative(root, input)
    const output = join(folder, name)
    if (entry.isDirectory()) {
      mkdirSync(output)
    } else if (files.has(name)) {
      const bytes = files.get(name)
      writeFileSync(output, bytes, { flag: 'wx' })
      if (!readFileSync(output).equals(bytes)) throw Error('Verification failed for ' + output)
      files.delete(name)
    } else {
      copyFileSync(input, output, constants.COPYFILE_EXCL)
    }
  }
  if (files.size) throw Error('Missing output files: ' + [...files.keys()].join(', '))
}

function writeOperand(disk, image) {
  if (fs.writeSync(disk.fd, image, offset, 1, offset) !== 1) {
    throw Error('Short write to ' + disk.name)
  }
  fs.fsyncSync(disk.fd)
  if (!readFileSync(disk.path).equals(image)) throw Error('Verification failed for ' + disk.name)
}

// Open both images without truncating either. Keep each backup, including on undo.
function updateInPlace(source, disks) {
  const root = realpathSync.native(source)
  const attempted = []
  try {
    for (const disk of disks) {
      disk.path = join(root, disk.name)
      const info = fs.lstatSync(disk.path)
      if (!info.isFile() || info.nlink !== 1) throw Error('Refusing to patch linked file: ' + disk.name)
      disk.fd = fs.openSync(disk.path, 'r+')
    }
    const time = new Date().toISOString().replace(/[:.]/g, '-')
    const backup = mkdtempSync(root + '-backup-' + time + '-')
    for (const disk of disks) {
      const path = join(backup, disk.name)
      fs.writeFileSync(path, disk.before, { flag: 'wx', flush: true })
      if (!readFileSync(path).equals(disk.before)) throw Error('Backup verification failed for ' + path)
    }
    console.log('Verified backup: ' + backup)
    for (const disk of disks) {
      if (!readFileSync(disk.path).equals(disk.before)) throw Error(disk.name + ' changed during backup. Close the game and retry.')
    }
    try {
      for (const disk of disks) {
        attempted.push(disk)
        writeOperand(disk, disk.after)
      }
    } catch (error) {
      // Never replace a whole save during recovery or erase concurrent changes.
      const failed = []
      for (const disk of attempted.reverse()) {
        try {
          const current = readFileSync(disk.path)
          if (current.equals(disk.before)) continue
          if (!current.equals(disk.after)) throw Error('Disk changed')
          writeOperand(disk, disk.before)
        } catch {
          failed.push(disk.name)
        }
      }
      if (failed.length) throw Error(error.message + '. Check ' + failed.join(', ') + ' before playing. Backup: ' + backup)
      throw Error(error.message + '. Both original disks are unchanged.')
    }
    return backup
  } finally {
    for (const disk of disks) if (disk.fd !== undefined) fs.closeSync(disk.fd)
  }
}

export function main(args) {
  const undo = args.includes('--undo')
  const inPlace = args.includes('--in-place')
  const paths = args.filter(arg => arg !== '--undo' && arg !== '--in-place')
  if (paths.length + Number(undo) + Number(inPlace) !== args.length ||
      paths.some(arg => !arg.trim() || arg.startsWith('-')) || (inPlace ? paths.length !== 1 : paths.length > 2)) {
    throw Error('Usage: node patch-level-up.mjs [--undo] [--in-place <game folder> | [source folder] [new folder]]')
  }
  const [source = undo ? 'build/level-up' : 'Game Executables',
    dest = undo ? 'build/restored' : 'build/level-up'] = paths
  const read = name => readFileSync(join(source, name))
  const loader = read('WIZ1.COM')
  if (sha(loader) !== loaderHash) throw Error('Unsupported WIZ1.COM build.')
  const base = read('WIZ1.DSK')
  const player = read('SAVE1.DSK')
  const [game, save] = patchPair(base, player, undo)
  if (inPlace) {
    const backup = updateInPlace(source, [
      { name: 'WIZ1.DSK', before: base, after: game },
      { name: 'SAVE1.DSK', before: player, after: save }
    ])
    console.log(`${undo ? 'Restored' : 'Patched'} and verified in place: ${resolve(source)}`)
    return backup
  }
  copyGameFolder(source, dest, new Map([['WIZ1.COM', loader], ['WIZ1.DSK', game], ['SAVE1.DSK', save]]))
  console.log(`${undo ? 'Restored' : 'Patched'} and verified copies in ${resolve(dest)}`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main(process.argv.slice(2))
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
