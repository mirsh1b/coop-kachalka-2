import type { RoomState,PlayerState } from '../types'
import type { ActionResult,GameAction,GameEvent } from './types'
import { MUSCLES,zoneById } from './catalog'
import { EVENTS } from './content'
import { train } from './training'
import { tapLift, missedLift } from './strain'
import {chooseWeight,leaveWeightStation} from './loadout'
import { advanceCoop,cooperate,coopRep } from './coop'
import { purchase } from './shop'
import { support } from './support'
import { income } from './reward'
import { modifiers,restRecoveryPerSecond,REST_ASSIST_MULTIPLIER,updatePower } from './formulas'
import { clamp,isGameAction,roll } from './state'
import {leftRest,nearRest} from '../world/rest'
import {startCardio,stepCardio,advanceCardio} from './cardio'
import {clearPersonalTaps,missedPersonalTaps,PAIR_TRAIN_READY_MS} from './minigames'

function fail(message:string):ActionResult { return {ok:false,message,events:[]} }
function ok(...events:GameEvent[]):ActionResult {return {ok:true,events}}
function stand(p:PlayerState){
  if(p.resting)p.resting=null
  if(p.restAssistUntil)p.restAssistUntil=0
  if(p.restAssistFrom)p.restAssistFrom=0
}

/** Mutations only at these two server entry points; no client-supplied rewards or elapsed time. */
export function applyAction(room:RoomState,playerId:string,action:GameAction,now:number):ActionResult {
  const p=room.players.find(v=>v.id===playerId)
  if(!room.started || !p?.online) return fail('Дождитесь начала совместной игры')
  if(!isGameAction(action) || !Number.isSafeInteger(now) || now<0) return fail('Недопустимое действие')
  const w=room.world
  if(action.type!=='rest'&&p.resting&&['train','lift','strain','teleport','travel','stop'].includes(action.type))stand(p)
  switch(action.type){
    case 'cardioStart':{
      const result=startCardio(room,p,now)
      if(result.ok){
        stand(p);p.liftAttempt=null;p.pendingSync=null
        clearPersonalTaps(p);p.manualStreak=0
        leaveWeightStation(p);p.lastExercise=0;p.lastObject=0;p.combo=0
      }
      return result
    }
    case 'cardioStep':return stepCardio(room,p,now)
    case 'cardioStop':p.cardio=null;return ok()
    case 'setWeight':{
      const reason=chooseWeight(room,p,action.exerciseId,action.weight,modifiers(p,w,now))
      if(!reason&&p.cardio)p.cardio=null
      return reason?fail(reason):ok()
    }
    case 'train':case 'lift':case 'strain':{
      if(action.type==='strain'&&p.pressSet)return fail('Завершите серию или отойдите от снаряда')
      const result=action.type==='strain'?tapLift(room,p,action.objectId,now):
        train(room,p,action,now,undefined,undefined,undefined,true)
      if(result.ok&&p.cardio)p.cardio=null
      if(result.ok && room.coop?.kind==='marathon'){
        // A paired station sends one training event per confirmed participant.
        for(const e of result.events.filter(evt=>evt.type==='train'||evt.type==='lift')){
          const who=room.players.find(v=>v.id===e.playerId)
          if(who)result.events.push(...coopRep(room,who,now,true).events)
        }
      }
      return result
    }
    case 'invite':case 'accept':case 'cancel':case 'rep':case 'spotTap':case 'marathon':case 'push':case 'contest':
      {
        const result=cooperate(room,p,action,now)
        if(result.ok&&room.coop&&room.coop.phase!=='invite')for(const v of room.players)if(v.cardio)v.cardio=null
        if(result.ok && room.coop && room.coop.kind!=='marathon')for(const v of room.players){
          if(v.liftAttempt)v.liftAttempt=null
          clearPersonalTaps(v);v.manualStreak=0
          leaveWeightStation(v)
          if(v.resting&&room.coop.phase!=='invite')stand(v)
        }
        return result
      }
    case 'buy':case 'equip':case 'sell':case 'unequip':case 'pet':case 'specialize':
    case 'talent':case 'resetTalents':case 'donate':case 'upgradeGym':return purchase(room,p,action,now)
    case 'assist':case 'boost':case 'share':case 'teleport':case 'ability':case 'union':
    case 'prestige':case 'cancelPrestige':{
      const result=support(room,p,action,now)
      if(result.ok&&action.type==='teleport'){
        clearPersonalTaps(p);p.manualStreak=0
        leaveWeightStation(p);if(p.cardio)p.cardio=null
      }
      return result
    }
    case 'travel': {
      if(room.coop) return fail('Завершите командное действие')
      if(action.zone>w.unlocked) return fail('Завершите испытание предыдущего зала')
      if(action.zone===p.zone) return fail('Вы уже здесь')
      if(p.cardio)p.cardio=null
      if(p.liftAttempt)p.liftAttempt=null
      clearPersonalTaps(p);p.manualStreak=0
      leaveWeightStation(p);p.pendingSync=null; p.zone=action.zone; p.lastExercise=0; p.lastObject=0; p.combo=0
      return ok({type:'travel',playerId,zone:p.zone,message:zoneById(p.zone).name})
    }
    case 'stop':
      if(p.cardio)p.cardio=null
      if(p.liftAttempt)p.liftAttempt=null
      clearPersonalTaps(p);p.manualStreak=0
      leaveWeightStation(p);p.pendingSync=null; p.lastExercise=0; p.lastObject=0; p.combo=0
      return ok()
    case 'rest':
      if(p.resting){stand(p);return ok()}
      if(room.coop&&room.coop.phase!=='invite')return fail('Завершите испытание')
      if(!nearRest(p.pos)||p.pos.y>.25)return fail('Подойдите к зоне отдыха')
      if(p.energy>=p.maxEnergy&&!Object.values(p.fatigue).some(v=>v>.03))return fail('Силы восстановлены')
      if(p.liftAttempt)p.liftAttempt=null
      clearPersonalTaps(p);p.manualStreak=0
      leaveWeightStation(p)
      if(p.cardio)p.cardio=null
      stand(p);p.resting={startedAt:now,x:p.pos.x,z:p.pos.z}
      p.pendingSync=null;p.lastExercise=0;p.lastObject=0;p.combo=0
      return ok()
    default:return fail('Действие сейчас недоступно')
  }
}

export function tick(room:RoomState,now:number):GameEvent[] {
  const w=room.world, events:GameEvent[]=[]
  if(!Number.isSafeInteger(now)||now<0||now<w.lastTick) return events
  const ms=w.lastTick?clamp(now-w.lastTick,0,5000):0
  w.lastTick=now
  if(!room.started||!room.players.some(p=>p.online)) return events
  const previousEvent=w.eventId
  w.playTime+=ms
  if(w.eventId && w.playTime>=w.eventUntil) w.eventId=0
  if(w.playTime>=w.nextEvent){
    const online=room.players.filter(p=>p.online)
    // A pet festival cannot help a brand-new duo; team events make no sense while reconnecting.
    const eligible=EVENTS.filter(e=>(e.id!==13||online.some(v=>!!v.pet))
      &&(![8,14].includes(e.id)||online.length===2))
    const event=eligible[Math.floor(roll(w)*eligible.length)]
    w.eventId=event.id; w.eventUntil=w.playTime+60000; w.nextEvent=w.playTime+300000+Math.round(roll(w)*300000)
    events.push({type:'event',message:event.name+' • '+event.description})
  }
  for(const p of room.players){
    if(!p.online)continue
    const dt=ms/1000
    if(p.resting&&(p.resting.interrupted||leftRest(p.pos,p.resting)||room.coop&&room.coop.phase!=='invite'))stand(p)
    const seatedFrom=p.resting?Math.max(now-ms,p.resting.startedAt):now
    const seated=clamp(now-seatedFrom,0,ms)/1000
    if(p.resting&&seated>0&&p.energy<p.maxEnergy){
      const base=restRecoveryPerSecond(p,w,now,false)
      const aided=clamp(Math.min(now,p.restAssistUntil??0)-Math.max(seatedFrom,p.restAssistFrom??0),0,seated*1000)/1000
      p.energy=Math.min(p.maxEnergy,p.energy+base*(seated+aided*(REST_ASSIST_MULTIPLIER-1)))
    }
    if(p.cardio){const outcome=advanceCardio(room,p,now);if(outcome)events.push(outcome)}
    // Also refresh on the second boundary: after reconnect an offline ability can already have expired.
    if(previousEvent!==w.eventId||(p.abilityUntil>now-ms&&p.abilityUntil<=now)
        || Math.floor((now-ms)/1000)!==Math.floor(now/1000))updatePower(p,w,now)
    for(const key of MUSCLES){
      const f=p.fatigue[key]
      if(f) p.fatigue[key]=Math.max(0,f-dt*.012-seated*.23)
    }
    if(p.resting&&p.energy>=p.maxEnergy&&!Object.values(p.fatigue).some(v=>v>.03)){
      stand(p)
      events.push({type:'rest',playerId:p.id,message:'Силы восстановлены'})
    }
    if(p.liftAttempt){const missed=missedLift(p,now);if(missed)events.push(missed)}
    if(p.pressSet){const missed=missedPersonalTaps(p,now);if(missed)events.push(missed)}
    if(p.pendingSync&&now-p.pendingSync.at>PAIR_TRAIN_READY_MS){
      const id=p.pendingSync.exerciseId;p.pendingSync=null
      if(p.lastExercise!==id)leaveWeightStation(p)
    }
    if(now-p.lastRep>4200)p.combo=0
    if(w.gymLevel>1&&now-p.lastActivity<60000&&Math.floor(w.playTime/30000)!==Math.floor((w.playTime-ms)/30000)){
      const salary=Math.round(w.gymLevel*zoneById(w.unlocked).income*(1+modifiers(p,w,now)('gym')))
      income(p,salary)
      events.push({type:'reward',playerId:p.id,money:salary,message:'Доход вашей качалки'})
    }
  }
  if(room.coop)advanceCoop(room,now,events)
  return events
}
