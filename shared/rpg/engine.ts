import type { RoomState,PlayerState } from '../types'
import type { ActionResult,GameAction,GameEvent } from './types'
import { MUSCLES,zoneById } from './catalog'
import { EVENTS } from './content'
import { train } from './training'
import { advanceCoop,cooperate,coopRep } from './coop'
import { purchase } from './shop'
import { support } from './support'
import { income } from './reward'
import { modifiers,recoveryPerSecond,updatePower } from './formulas'
import { clamp,isGameAction,roll } from './state'

function fail(message:string):ActionResult { return {ok:false,message,events:[]} }
function ok(...events:GameEvent[]):ActionResult {return {ok:true,events}}

/** Mutations only at these two server entry points; no client-supplied rewards or elapsed time. */
export function applyAction(room:RoomState,playerId:string,action:GameAction,now:number):ActionResult {
  const p=room.players.find(v=>v.id===playerId)
  if(!room.started || !p?.online) return fail('Дождитесь начала совместной игры')
  if(!isGameAction(action) || !Number.isSafeInteger(now) || now<0) return fail('Недопустимое действие')
  const w=room.world
  switch(action.type){
    case 'train':case 'lift':{
      const result=train(room,p,action,now)
      if(result.ok && room.coop?.kind==='marathon'){
        // A paired station sends one training event per confirmed participant.
        for(const e of result.events.filter(evt=>evt.type==='train'||evt.type==='lift')){
          const who=room.players.find(v=>v.id===e.playerId)
          if(who)result.events.push(...coopRep(room,who,now,true).events)
        }
      }
      return result
    }
    case 'invite':case 'accept':case 'cancel':case 'rep':case 'marathon':case 'push':case 'contest':
      return cooperate(room,p,action,now)
    case 'buy':case 'equip':case 'sell':case 'unequip':case 'pet':case 'specialize':
    case 'talent':case 'resetTalents':case 'donate':case 'upgradeGym':return purchase(room,p,action,now)
    case 'assist':case 'boost':case 'share':case 'teleport':case 'ability':case 'union':
    case 'prestige':case 'cancelPrestige':return support(room,p,action,now)
    case 'travel': {
      if(room.coop) return fail('Завершите командное действие')
      if(action.zone>w.unlocked) return fail('Завершите испытание предыдущего зала')
      if(action.zone===p.zone) return fail('Вы уже здесь')
      p.pendingSync=null; p.zone=action.zone; p.lastExercise=0; p.lastObject=0; p.combo=0
      return ok({type:'travel',playerId,zone:p.zone,message:zoneById(p.zone).name})
    }
    case 'stop':
      p.pendingSync=null; p.lastExercise=0; p.lastObject=0; p.combo=0
      return ok()
    case 'rest':
      if(room.coop) return fail('Завершите испытание')
      if(p.energy>=p.maxEnergy) return fail('Энергия на максимуме')
      p.pendingSync=null; p.energy=p.maxEnergy; p.fatigue={}; p.lastExercise=0; p.lastObject=0; p.combo=0
      return ok({type:'reward',playerId,message:'Силы восстановлены'})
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
    if(p.energy<p.maxEnergy){
      p.energy=Math.min(p.maxEnergy,p.energy+dt*recoveryPerSecond(p,modifiers(p,w,now),w.eventId))
    }
    // Also refresh on the second boundary: after reconnect an offline ability can already have expired.
    if(previousEvent!==w.eventId||(p.abilityUntil>now-ms&&p.abilityUntil<=now)
        || Math.floor((now-ms)/1000)!==Math.floor(now/1000))updatePower(p,w,now)
    for(const key of MUSCLES){
      const f=p.fatigue[key]
      if(f) p.fatigue[key]=Math.max(0,f-dt*.012)
    }
    if(p.pendingSync&&now-p.pendingSync.at>1400)p.pendingSync=null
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
