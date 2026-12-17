import type {PlayerState,RoomState} from '../types'
import type {ActionResult,GameEvent} from './types'
import {LIFTABLES} from './catalog'
import {liftPower,objectPreview,STRAIN_TAP_MS} from './formulas'
import {fmt} from './state'
import {accepted,notAllowed} from './reward'
import {train} from './training'

const retryMs=1800
export function abortLift(p:PlayerState,now:number,reason?:string):GameEvent{
  const a=p.liftAttempt!
  const message=reason??('Вес не пошёл: '+a.taps+' из '+a.target+' нажатий за '+fmt((a.expiresAt-a.startedAt)/1000)+' с')
  p.liftAttempt=null
  p.liftRetryAt=now+retryMs
  return {type:'error',playerId:p.id,objectId:a.objectId,message:message+' • передышка 1,8 с'}
}

/** Pick the first deadline when a laggy tick observes both expired. */
export function missedLift(p:PlayerState,now:number):GameEvent|undefined{
  const a=p.liftAttempt
  if(!a)return
  if(a.mustTapBy!==undefined&&a.mustTapBy<a.expiresAt&&now>=a.mustTapBy)
    return abortLift(p,now,'Темп сбит: пауза '+fmt(a.maxGapMs!/1000)+' с • '+a.taps+' из '+a.target+' нажатий')
  if(now>=a.expiresAt)return abortLift(p,now)
}

/** One discrete input, one server receipt. No elapsed time, power, count or completion flag from the client. */
export function tapLift(room:RoomState,p:PlayerState,id:number,now:number):ActionResult{
  const w=room.world,item=LIFTABLES[id-1]
  if(!item||item.teamOnly||item.zone!==p.zone)return notAllowed('Рискованный подход доступен только на одиночном снаряде в этом зале')
  if(room.coop && room.coop.kind!=='marathon')return notAllowed('Закончите совместное действие')
  const missed=missedLift(p,now)
  if(missed)return accepted(missed)
  const a=p.liftAttempt
  if(a && a.objectId!==id)return notAllowed('Сначала завершите текущую попытку')
  const info=objectPreview(p,id,w)
  if(!a){
    if(!info.risk)return notAllowed(liftPower(p,id,w)>=item.required?'Вес уже доступен • обычный подъём':'Пока слишком тяжело • потренируйтесь или позовите друга')
    if(now<(p.liftRetryAt??0))return notAllowed('После неудачи нужна короткая передышка')
    if((p.lastRep||p.totals.reps)&&now-p.lastRep<info.cooldown)return notAllowed('Дождитесь следующего повторения')
    if(p.energy<info.energy)return notAllowed('Не хватает энергии • отдохните')
    p.pendingSync=null
    const maxGapMs=info.risk.maxGapMs
    p.liftAttempt={objectId:id,startedAt:now,expiresAt:now+info.risk.windowMs,taps:1,target:info.risk.target,lastTapAt:now,
      ...(maxGapMs===undefined?{}:{maxGapMs,mustTapBy:now+maxGapMs})}
    return accepted()
  }
  // An unrelated boost/event may have changed strength during the attempt. A stronger
  // player still completes the committed challenge; a now-unreachable item cannot be bypassed.
  if(!info.risk && liftPower(p,id,w)<item.required)return accepted(abortLift(p,now,'Для этого веса сейчас не хватает силы'))
  // Server-time token bucket, capped at two presses. Preserve a little timing remainder:
  // a quick player at 74ms intervals must NOT become slower than a player at 76ms.
  // Two packets briefly bunched by the network can count; banking a long idle cannot win.
  const credit=a.creditAt??a.lastTapAt
  if(now-credit<STRAIN_TAP_MS)return accepted()
  a.creditAt=Math.max(now-STRAIN_TAP_MS,credit+STRAIN_TAP_MS)
  a.lastTapAt=now
  if(a.maxGapMs!==undefined)a.mustTapBy=now+a.maxGapMs
  if(++a.taps<a.target)return accepted()
  const result=train(room,p,{type:'lift',objectId:id,active:false},now,undefined,id)
  if(!result.ok)return accepted(abortLift(p,now,result.message??'Не хватило усилия'))
  p.liftAttempt=null
  const lift=result.events.find(e=>e.type==='lift'&&e.playerId===p.id)
  if(lift)lift.message='На пределе! '+item.name
  return result
}
