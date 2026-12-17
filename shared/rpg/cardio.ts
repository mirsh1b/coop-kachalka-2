import type {PlayerState,RoomState} from '../types'
import type {CardioSession,GameEvent,RpgPlayer} from './types'
import {leftCardio,nearCardio} from '../world/cardio'

export const CARDIO_CYCLE_MS=30_000
export const CARDIO_MILESTONE_MS=24*60_000
export const CARDIO_GAP_MS=1650
export const CARDIO_MIN_STEP_MS=350
export const CARDIO_MIN_STEPS=20
export const CARDIO_READY_MS=8000
export const CARDIO_MIN_ENERGY=17
const ENERGY_PER_MS=.55/1000
const committedTime=(p:RpgPlayer)=>Number.isSafeInteger(p.cardioMs)&&(p.cardioMs??0)>0?p.cardioMs!:0

/** Slow personal efficiency, separate from base stats, lift gates and co-op ledgers.
 * 24 minutes = 1%; later improvements get smaller, approaching 18%. */
export function cardioSavings(p:RpgPlayer){
  const t=committedTime(p)
  return .18*t/(t+17*CARDIO_MILESTONE_MS)
}

const ready=(p:PlayerState,now:number):CardioSession=>({startedAt:0,expiresAt:0,activeUntil:now+CARDIO_READY_MS,
  lastTapAt:0,taps:0,x:p.pos.x,z:p.pos.z})
const success=(...events:GameEvent[])=>({ok:true,events})
const denied=(message:string)=>({ok:false,message,events:[] as GameEvent[]})
const event=(p:PlayerState,message:string,amount?:number):GameEvent=>({type:'cardio',playerId:p.id,message,...(amount===undefined?{}:{amount})})

export function startCardio(room:RoomState,p:PlayerState,now:number){
  if(room.coop&&room.coop.phase!=='invite')return denied('Сначала завершите совместное испытание')
  if(!nearCardio(p))return denied('Подойдите к зоне кардио')
  if(p.cardio)return denied('Подход уже открыт • нажмите шаг или завершите')
  if(p.energy<CARDIO_MIN_ENERGY)return denied('Нужно хотя бы '+CARDIO_MIN_ENERGY+' энергии • передохните')
  p.cardio=ready(p,now)
  return success()
}

export function advanceCardio(room:RoomState,p:PlayerState,now:number):GameEvent|undefined{
  const c=p.cardio
  if(!c)return
  if(c.interrupted||leftCardio(p,c)||room.coop&&room.coop.phase!=='invite'){
    p.cardio=null
    return event(p,'Кардио прервано • этот интервал не засчитан')
  }
  if(now<c.activeUntil&&(!c.startedAt||now<c.expiresAt))return
  // Only award the full server-clock interval. A missed deadline that occurred
  // before the finish never becomes a success just because a tick arrived late.
  if(c.startedAt&&now>=c.expiresAt&&c.activeUntil>=c.expiresAt&&c.taps>=CARDIO_MIN_STEPS){
    const spent=(c.expiresAt-c.lastTapAt)*ENERGY_PER_MS
    if(p.energy<spent){p.cardio=null;return event(p,'Энергия закончилась • этот интервал не засчитан')}
    p.cardioMs=Math.min(Number.MAX_SAFE_INTEGER,committedTime(p)+CARDIO_CYCLE_MS)
    p.energy-=spent
    p.cardio=p.energy>=CARDIO_MIN_ENERGY?ready(p,now):null
    return event(p,'Кардио завершено · +30 с личной выносливости',CARDIO_CYCLE_MS)
  }
  p.cardio=null
  return c.startedAt?event(p,'Темп сбит • этот интервал не засчитан'):undefined
}

export function stepCardio(room:RoomState,p:PlayerState,now:number){
  if(!p.cardio)return denied('Сначала откройте кардио')
  const outcome=advanceCardio(room,p,now)
  // A step arriving exactly as a window completes resolves it once. It does
  // not silently start another paid interval on the same input.
  if(outcome)return success(outcome)
  const c=p.cardio
  if(!c)return success()
  if(!c.startedAt){
    if(p.energy<CARDIO_MIN_ENERGY)return denied('Не хватает энергии • передохните')
    c.startedAt=now;c.expiresAt=now+CARDIO_CYCLE_MS;c.taps=1
  }else{
    const gap=now-c.lastTapAt
    if(gap<CARDIO_MIN_STEP_MS)return success()
    const cost=gap*ENERGY_PER_MS
    if(p.energy<cost){
      p.cardio=null
      return success(event(p,'Энергия закончилась • этот интервал не засчитан'))
    }
    p.energy-=cost;c.taps++
  }
  c.lastTapAt=now;c.activeUntil=now+CARDIO_GAP_MS
  return success()
}

/** Cardio neither adds energy nor sets lastActivity (which would pay idle wages).
 * Only the clock slice while actually pedalling suppresses passive recovery. */
export function cardioRecoveryOverlap(p:PlayerState,from:number,now:number){
  const c=p.cardio
  return c?.startedAt?Math.max(0,Math.min(now,c.expiresAt,c.activeUntil)-Math.max(from,c.startedAt)):0
}
