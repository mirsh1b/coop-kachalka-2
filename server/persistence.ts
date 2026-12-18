import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto'
import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import type { SaveData } from '../shared/contracts/network'

const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export const roomCode = (code: unknown): code is string =>
  typeof code === 'string' && /^[A-Z0-9]{6}$/.test(code)
export const issueToken = () => randomBytes(32).toString('base64url')
export const digest = (token: string) => createHash('sha256').update(token).digest('hex')

export const validToken = (token:unknown): token is string =>
  typeof token==='string' && /^[a-zA-Z0-9_-]{43}$/.test(token)

export function recover(data: SaveData, token: unknown) {
  if (!validToken(token)) return
  const hash = Buffer.from(digest(token), 'hex')
  return data.room.players.find(p => timingSafeEqual(hash, Buffer.from(data.slots[p.id].digest, 'hex')))
}

/** Single-writer room files. The old revision stays intact until a complete new one is on disk. */
export class RoomStore {
  readonly directory: string
  constructor(directory: string) {
    this.directory = resolve(directory)
    mkdirSync(this.directory, { recursive: true, mode: 0o700 })
  }
  private path(code: string) {
    if (!roomCode(code)) throw new Error('Недопустимый код комнаты')
    return join(this.directory, code + '.ggsave')
  }
  allocate() {
    for (let i = 0; i < 32; i++) {
      const code = Array.from({ length: 6 }, () => alphabet[randomInt(alphabet.length)]).join('')
      if (!existsSync(this.path(code))) return code
    }
    throw new Error('Не удалось создать код')
  }
  load(code: string): SaveData | undefined {
    const file = this.path(code)
    if (!existsSync(file)) return
    const saved = readFileSync(file, 'utf8')
    const body = saved.slice(65)
    const broken = () => new Error('Нарушена целостность сохранения')
    if (saved[64] !== '\n' || digest(body) !== saved.slice(0, 64)) throw broken()
    const data: SaveData = JSON.parse(body)
    if (data.version !== 1 || data.room.code !== code || !data.room.world ||
      !Array.isArray(data.room.players) || ![1, 2].includes(data.room.players.length) ||
      new Set(data.room.players.map(p => p.id)).size !== data.room.players.length ||
      data.room.players.some(p => !/^[a-f0-9]{64}$/.test(data.slots[p.id]?.digest) ||
        !Number.isSafeInteger(data.slots[p.id].lastSeq))) throw broken()
    return data
  }
  commit(data: SaveData) {
    const target = this.path(data.room.code)
    const temp = target + '.' + randomBytes(8).toString('hex') + '.tmp'
    // A scheduled save or another player's confirmed change must not turn an
    // unfinished press series into on-disk progress. Keep the live copy intact.
    const {room}=data
    const body = JSON.stringify({...data,room:{...room,
      players:room.players.map(p=>p.pressSet!==undefined||p.manualStreak!==undefined
        ? {...p,pressSet:undefined,manualStreak:undefined}:p),
      coop:room.coop?.taps===undefined?room.coop:{...room.coop,taps:undefined}
    }})
    const fd = openSync(temp, 'wx', 0o600)
    try {
      try {
        writeFileSync(fd, digest(body) + '\n' + body)
        fsyncSync(fd)
      } finally { closeSync(fd) }
      renameSync(temp, target)
    } catch (error) {
      try { unlinkSync(temp) } catch { /* The uncommitted file is never loaded. */ }
      throw error
    }
    // Directory fsync is unavailable on Windows; the file itself is already synced above.
    if (process.platform !== 'win32') {
      try {
        const dir = openSync(this.directory, 'r')
        try { fsyncSync(dir) } finally { closeSync(dir) }
      } catch { /* Rename has committed; do not report a false rollback. */ }
    }
  }
}
