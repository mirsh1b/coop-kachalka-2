import type { Appearance, GameAction, GameEvent, RoomState, PlayerState } from '../types'

/** Only this envelope is persisted. Hashes, sequence numbers and tokens never enter RoomState. */
export interface SaveData {
  version: 1
  room: RoomState
  /** Original pre-pair progress of an upgraded save, stored locally, never sent to clients. */
  pairLegacy?:Record<string,Pick<PlayerState,'level'|'xp'|'xpNext'|'talents'|'talentPoints'|'title'>>
  slots: Record<string, { digest: string; lastSeq: number }>
}

export type Motion = Pick<PlayerState, 'pos'|'yaw'|'anim'>
export type Pose = Motion & { id: string; zone: number }
export type Handshake =
  | { op: 'create'; name: string; look?: Appearance; proof?: string }
  | { op: 'join'; code: string; name: string; look?: Appearance; proof?: string }
  | { op: 'resume'; code: string; token: string }
export type Command =
  | { op: 'ready'; value: boolean }
  | { op: 'look'; look: Appearance }
  | { op: 'action'; action: GameAction }
export type Ticket = { id: string; code: string; token: string; seq: number }
export type Response = { ok: false; message: string } | { ok: true; message?: string }
export type Welcome = (Response & { ok: false }) | { ok: true; ticket: Ticket; room: RoomState }
export type RoomPatch = {
  tick: number
  now: number
  started?: boolean
  players?: Array<Partial<PlayerState> & { id: string }>
  world?: Partial<RoomState['world']>
  coop?: RoomState['coop']
}
export interface ClientEvents {
  enter: (request: Handshake, done: (reply: Welcome) => void) => void
  command: (request: { seq: number; cmd: Command }, done: (reply: Response) => void) => void
  move: (input: Motion & {zone: number}) => void
  pingTime: (done: () => void) => void
  leave: (done: () => void) => void
}
export interface ServerEvents {
  snapshot: (room: RoomState) => void
  patch: (patch: RoomPatch) => void
  pose: (pose: Pose) => void
  events: (events: GameEvent[]) => void
  roundTrip: (done: () => void) => void
  replaced: () => void
  notice: (message: string) => void
}
export type NetworkEvents = { client: ClientEvents; server: ServerEvents }
