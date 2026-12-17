import { isDeepStrictEqual } from 'node:util'
import type { RoomState, RoomPatch } from '../shared/types'

function changes<T extends object>(before: T, after: T) {
  const delta:Partial<T> = {}
  for(const key of Object.keys(after) as (keyof T)[]) {
    if (!isDeepStrictEqual(before[key],after[key])) delta[key]=after[key]
  }
  return delta
}

// One patch per accepted action, plus periodic RPG ticks. Pose packets have a separate cheap path.
export function diffRoom(before:RoomState,after:RoomState):RoomPatch {
  const patch:RoomPatch={now:after.now,tick:after.tick}
  if (before.started!==after.started) patch.started=after.started
  if (!isDeepStrictEqual(before.coop,after.coop)) patch.coop=after.coop
  const world = changes(before.world,after.world)
  if (Object.keys(world).length) patch.world=world
  // Movement packets are volatile and go only to the partner. When local prediction
  // is locked/released, both clients need the actual stage position, even if a
  // command happened to leave the last sampled coordinate unchanged.
  const from=before.coop, to=after.coop
  const onStage=from && from.kind!=='contest' && from.kind!=='marathon'
  const align=onStage && from.phase!==to?.phase &&
    (to?.phase==='countdown' || to?.phase==='won' || (!to && from.phase!=='invite'))
  after.players.forEach((p,index)=>{
    const diff=changes(before.players[index],p)
    if (align) {diff.pos=p.pos;diff.yaw=p.yaw;diff.anim=p.anim}
    if (Object.keys(diff).length) (patch.players??=[]).push({...diff,id:p.id})
  })
  return patch
}
