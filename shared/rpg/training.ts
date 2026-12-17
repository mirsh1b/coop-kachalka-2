import type {RoomState,PlayerState} from '../types'
import type {GameAction,GameEvent,ActionResult} from './types'
import {EXERCISES,LIFTABLES,ZONES} from './catalog'
import {clamp,effort,roll,safeAmount} from './state'
import {leaveWeightStation} from './loadout'
import {catchUp,critChance,liftPower,modifiers,objectPreview,preview} from './formulas'
import {accepted,award,checkQuests,equipmentDrop,friend,grow,income,near,notAllowed,other,syncWindow} from './reward'

export function train(room:RoomState,p:PlayerState,action:Extract<GameAction,{type:'train'|'lift'}>,now:number,confirmedAt?:number,provedObjectId?:number):ActionResult{
  const paired=confirmedAt!==undefined
  const w=room.world, events:GameEvent[]=[], b=modifiers(p,w,now), partner=other(room,p)
  const ex=action.type==='train'?EXERCISES[action.exerciseId-1]:undefined
  const obj=action.type==='lift'?LIFTABLES[action.objectId-1]:undefined
  const load=action.type==='train'?action.load??1:1, z=ZONES[(p.zone||w.unlocked)-1]
  const nearby=near(p,partner)
  if(room.coop && room.coop.kind!=='marathon')return notAllowed('Закончите совместное действие')
  if(obj && obj.zone!==p.zone)return notAllowed('Этот предмет находится в другом зале')
  if(obj?.teamOnly)return notAllowed('Это командное испытание • нажмите Q')
  if(obj && obj.id!==provedObjectId && liftPower(p,obj.id,w)<obj.required)return notAllowed('Нужно больше силы • тренируйтесь или позовите друга')
  if(ex?.mechanic==='sync'&&!nearby)return notAllowed('Позовите друга к этому тренажёру')
  const info=ex?preview(p,ex.id,load,w,!room.coop):null
  if(info&&!info.available)return notAllowed(info.reason)
  const objectInfo=obj?objectPreview(p,obj.id,w,b):null
  const elapsed=now-p.lastRep, cooldown=info?.cooldown??objectInfo!.cooldown
  if((p.lastRep||p.totals.reps)&&elapsed<cooldown)return notAllowed('Дождитесь следующего повторения')
  const cost=info?.energy??objectInfo!.energy
  if(p.energy<cost)return notAllowed('Выдохлись • снизьте нагрузку, передохните или подойдите к зоне отдыха')
  if(ex?.mechanic==='sync'&&partner&&!paired){
    // A nearby idle character is not an exercise partner. First intent awards nothing.
    // Once matched, both loads and energy are rechecked on the authoritative state.
    const queued=partner.pendingSync
    const matched=queued&&queued.exerciseId===ex.id&&now>=queued.at&&now-queued.at<=1400
      &&Math.hypot(partner.pos.x-queued.x,partner.pos.z-queued.z)<1.8
    if(queued&&matched){
      const otherResult=train(room,partner,{type:'train',exerciseId:queued.exerciseId,load:queued.load,active:queued.active},queued.at,now)
      if(!otherResult.ok)return notAllowed('Напарнику нужно повторить попытку')
      events.push(...otherResult.events)
    }else{
      const notify=!p.pendingSync||p.pendingSync.exerciseId!==ex.id
      p.pendingSync={exerciseId:ex.id,load,active:!!action.active,at:now,x:p.pos.x,z:p.pos.z}
      p.weightStation=ex.id;p.weightLocked=true
      return notify?accepted({type:'coop',playerId:p.id,message:'Ждём повтор напарника на этом тренажёре'}):accepted()
    }
  }
  p.pendingSync=null
  if(p.liftAttempt)p.liftAttempt=null
  const muscles=ex?ex.muscles:obj!.muscles, weight=info?.weight??obj!.weight
  const t=p.totals, id=ex?.id??0, objectId=obj?.id??0
  const count=ex?t.exercises:t.objects, key=id||objectId
  const first=!count[key], prev=ex?t.personal[id]??0:p.record
  const record=weight>prev
  const same=p.lastExercise===id&&p.lastObject===objectId
  // A queued partner earns the same timing bonus as the confirming partner. Only the outer
  // call consumes their timestamps and grants the pair's shared friendship XP.
  const sync=!!(partner&&nearby&&(paired
    ? confirmedAt-now<=syncWindow(p,partner,w)
    : partner.lastRep&&partner.lastRep>p.lastSync&&partner.lastRep>partner.lastSync&&Math.abs(now-partner.lastRep)<=syncWindow(p,partner,w)))
  const aim=effort(now)
  const precise=ex?.mechanic==='rhythm' ? elapsed>=1050&&elapsed<=1450 :
    ex?.mechanic==='sync' ? sync : ex?.mechanic==='move' ? ['walk','run','sprint'].includes(p.anim) : aim>=.35&&aim<=.65
  const perfect=!!action.active&&precise
  const critical=roll(w)<critChance(p,b)
  const fatigue=muscles.reduce((n,k)=>n+(p.fatigue[k]??0),0)/muscles.length
  const recovery=1-clamp(.19*fatigue*(1-b('fatigue')),0,.19)
  const gap=catchUp(p,partner)
  const movement=ex?.mechanic==='move'&&precise?.07:0
  const bonus=(nearby?.25:0)+(nearby&&w.eventId===14?.2:0)+(nearby&&partner?.spec==='coach'?.08:0)
    +(sync?.12+.25*b('coop'):0)+gap+movement+(p.spec==='lifter'&&id===6?.18:0)
  const combo=elapsed<=4200&&p.lastRep?Math.min(99999,p.combo+1):1
  const streak=Math.min(combo/30,1)*(.08+.15*b('streak'))
  const extra=(perfect?.46:0)+(critical?p.stats.critMultiplier+b('critDamage')-1:0)+(first?.45:0)+(!same&&p.lastRep?.06:0)
  const factor=recovery*clamp(p.stats.multiplier+b('training')+(muscles.includes('arms')||muscles.includes('chest')?b('strength'):0)
    +bonus+streak+extra+.14*(info?.loadAmount??0)+(obj?.14:0),.5,4.2)

  p.energy=clamp(p.energy-cost,0,p.maxEnergy)
  if(first||!same||elapsed>4200)t.workouts++
  count[key]=(count[key]||0)+1
  if(ex)t.personal[id]=Math.max(prev,weight)
  p.combo=combo;p.lastRep=now;p.lastActivity=now;p.lastExercise=id;p.lastObject=objectId;p.lastLoad=load
  if(ex){p.weightStation=ex.id;p.weightLocked=true;p.lastWeight=weight}
  else leaveWeightStation(p)
  t.reps++; w.teamReps++; t.lifted=clamp(t.lifted+weight,0,1e36)
  p.record=Math.max(p.record,weight)
  t.bestCombo=Math.max(t.bestCombo,combo)
  if(record)t.records++
  if(critical)t.crits++
  if(perfect)t.perfect++
  if(p.pet)p.pets[p.pet]=safeAmount((p.pets[p.pet]||0)+(w.eventId===13?3:1))
  if(sync&&partner&&!paired){
    p.lastSync=now; partner.lastSync=partner.lastRep
    t.sync++; partner.totals.sync++
    const coached=p.spec==='coach'||partner.spec==='coach'
    friend(w,coached&&Math.min(t.sync,partner.totals.sync)%5===0?2:1,events)
  }
  if(obj?.id===59)w.mars=true
  grow(p,w,z.id,muscles,factor,now)
  const base=info?.reward??objectInfo!.reward
  const cash=Math.round(base*(1+(perfect?.35:0)+(critical?.35:0))+(first?(obj?.firstBonus??base*2):0)
    +(record?base*(1+b('records'))*(w.eventId===10?3:1):0))
  const xp=Math.round(10*(1+b('xp')+(nearby&&w.friendship>=3?.1:0)+(perfect?.25:0)+(first?.7:0)+(sync?.12:0))*(w.eventId===2?2:1))
  events.push({type:obj?'lift':'train',playerId:p.id,exerciseId:id,objectId,money:cash,xp,amount:weight,critical,perfect,
    message:critical?'Критическое повторение!':perfect?'Идеально!':sync?'Синхронно!':obj?.name??ex!.name})
  if(record)events.push({type:'record',playerId:p.id,amount:weight,message:'Новый рекорд'})
  award(p,w,cash,xp,events)
  // Frequent visible milestones even after the level cap, tied to completed reps instead of a clock.
  if(t.reps%32===0){
    const money=z.income*(t.reps%160===0?45:13)
    income(p,money)
    events.push({type:'reward',playerId:p.id,money,message:t.reps+' повторов • '+(t.reps%160?'Премия за подход':'Юбилей штанги!')})
  }
  equipmentDrop(p,w,events)
  checkQuests(p,w,events)
  return accepted(...events)
}
