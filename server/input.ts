import {constrainArenaXZ} from '../shared/world/bounds'
import {leftRest} from '../shared/world/rest'
import {leftCardio,nearCardio} from '../shared/world/cardio'
import type { Appearance, Motion, PlayerState, RoomState, GameAction } from '../shared/types'
import { movement, pushSpeed } from '../shared/rpg'
import { layout, stage } from '../shared/world/layout'

export const position = (index: number) => ({x:index ? 1 : -1,y:0,z:4})
export const defaultLook = (index: number): Appearance => ({
  skin: '#d99b72', hair: index ? '#6d341e' : '#36231c', shirt: index ? '#df6634' : '#3978de',
  shoes: '#eef4ff', style:index, face:0, accessory:0
})

export function validName(value: unknown) {
  if (typeof value !== 'string') return ''
  const name = value.trim().normalize('NFC')
  return [...name].length <= 18 && /^[\p{L}\p{M}\p{N} _.\-]+$/u.test(name) ? name : ''
}

export function validLook(data: unknown): data is Appearance {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return false
  const {skin,hair,shirt,shoes,style,face,accessory} = data as Appearance
  const choice = (n:number, end:number) => Number.isInteger(n) && n>=0 && n<=end
  return Object.keys(data).length===7 && [skin,hair,shirt,shoes].every(c => typeof c === 'string' && /^#[a-f0-9]{6}$/i.test(c)) &&
    choice(style,4) && choice(face,2) && choice(accessory,3)
}

export function validateDistance(room:RoomState, player:PlayerState, action:GameAction): string | undefined {
  if(action.type==='cardioStart'||action.type==='cardioStep'){
    return nearCardio(player) ? undefined : 'Подойди к дорожке кардио'
  }
  const anchors = layout(player.zone)
  const coop = room.coop
  const other = room.players.find(p=>p.id!==player.id)
  if (action.type === 'rest' && !anchors.some(a=>a.kind==='rest' && Math.hypot(a.x-player.pos.x,a.z-player.pos.z)<=a.radius+2.2)) {
    return 'Подойди к зоне отдыха'
  }
  const isAccept = action.type === 'accept' && !!coop && coop.hostId !== player.id
  if (isAccept && (!other?.online || other.zone !== player.zone || coop.zone !== player.zone))
    return 'Сначала встретьтесь в одном зале'
  // Support actions share the RPG's near() threshold, including zone and online checks.
  const training = action.type === 'train' || action.type === 'setWeight'
  const object = action.type==='lift' || action.type==='strain' || action.type==='invite' ? action.objectId : isAccept ? coop.objectId : 0
  if (!training && !object) return
  const point = training ?
    anchors.find(a=>a.kind==='exercise' && a.id===String(action.exerciseId)) :
    anchors.find(a=>(a.kind==='lift'||a.kind==='coop') && a.id===String(object))
  if (!point) return 'Здесь нет такого снаряда'
  const near = (p:PlayerState) => Math.hypot(point.x-p.pos.x,point.z-p.pos.z) <= point.radius+2.2
  if (!near(player)) return 'Подойди к снаряду поближе'
  if (isAccept && (!other || !near(other))) return 'Друг отошёл от снаряда'
}

export function takeSides(room:RoomState) {
  room.players.forEach((p,i)=>{
    const side = i ? 1 : -1
    p.pos={x:stage.x+side*1.2,y:0,z:stage.z}
    p.yaw=-side*Math.PI/2
    p.anim='idle'
  })
}

const animations = new Set(['idle','walk','run','sprint','jump','land','flex','dance','joy','tired','victory'])
export function movePlayer(room:RoomState, player:PlayerState, input:Motion & {zone:number}, elapsedMs:number): boolean {
  if (!input || input.zone!==player.zone || !input.pos ||
      !animations.has(input.anim) || !Number.isFinite(input.yaw)) return false
  const {x,y,z}=input.pos
  if (![x,y,z].every(Number.isFinite) || Math.abs(x)>100 || Math.abs(z)>100 || Math.abs(y)>10) return false
  const coop=room.coop
  if (coop && coop.phase!=='invite' && coop.phase!=='won' && coop.kind!=='marathon' && coop.kind!=='contest' &&
      (coop.phase==='countdown' || (coop.kind!=='push' && coop.kind!=='carry'))) return false
  const clamp = (n:number,min:number,max:number) => Math.min(max,Math.max(min,n))
  const pushing=coop?.phase==='active' && coop.kind==='push'
  const dx=pushing?0:x-player.pos.x, dz=z-player.pos.z
  const stats=movement(player,room.world)
  const together=room.players.some(p=>p.id!==player.id && p.online && p.zone===player.zone)
  // Both sides of a platform share one speed. Neither personal sprint nor
  // a faster stream of movement packets can accelerate the team's push.
  const speed=pushing?pushSpeed(room):7.25*stats.speed*(together?stats.sprint:1)
  const maxStep=Math.min(elapsedMs,420)*speed/1000
  const factor=Math.min(1,maxStep/(Math.hypot(dx,dz)||1))
  const next=constrainArenaXZ({x:player.pos.x+dx*factor,z:player.pos.z+dz*factor},player.zone)
  player.pos={
    x:next.x,
    y:clamp(y,0,1.16*stats.jump**2),
    z:next.z
  }
  if (coop && coop.phase==='active' && (coop.kind==='push'||coop.kind==='carry')) {
    player.pos={x:stage.x+(room.players[0].id===player.id?-1.2:1.2), y:0, z:clamp(player.pos.z,stage.z,stage.endZ)}
  }
  if(player.resting&&leftRest(player.pos,player.resting))player.resting.interrupted=true
  if(player.cardio&&leftCardio(player,player.cardio))player.cardio.interrupted=true
  player.yaw=input.yaw%(2*Math.PI)
  player.anim=input.anim
  return true
}
