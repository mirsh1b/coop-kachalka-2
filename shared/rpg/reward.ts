import type {PlayerState,RoomState} from '../types'
import type {GameEvent,Muscle,RpgPlayer,RpgWorld} from './types'
import {ZONES} from './catalog'
import {GEAR,PETS} from './content'
import {ACHIEVEMENTS,QUESTS,rank} from './quests'
import {clamp,friendshipRequired,roll,safeAmount,xpRequired} from './state'
import {modifiers,questReward,updatePower} from './formulas'
import {questProgress} from './quests'

export function income(p:RpgPlayer,n:number) {
  const grant=safeAmount(n)
  p.money=safeAmount(p.money+grant)
  p.totals.earned=safeAmount(p.totals.earned+grant)
}

export function award(p:PlayerState,w:RpgWorld,money:number,xp:number,events:GameEvent[]) {
  income(p,money)
  const before=p.level
  if(p.level<100)p.xp=safeAmount(p.xp+safeAmount(xp))
  while(p.level<100&&p.xp>=p.xpNext){
    p.xp-=p.xpNext; p.level++
    p.xpNext=xpRequired(p.level)
    if(p.level>=10)p.talentPoints++
  }
  if(p.level>=100)p.xp=0
  if(before!==p.level){
    p.title=rank(p.level)
    events.push({type:'level',playerId:p.id,amount:p.level,message:'Уровень '+p.level+' • '+p.title})
  }
}

export function friend(w:RpgWorld,n:number,events:GameEvent[]) {
  const before=w.friendship
  if(before>=30)return
  w.friendshipXp+=Math.max(0,Math.round(n*(w.eventId===8?1.5:1)))
  while(w.friendship<30&&w.friendshipXp>=friendshipRequired(w.friendship)){
    w.friendshipXp-=friendshipRequired(w.friendship)
    w.friendship++
  }
  if(w.friendship===30)w.friendshipXp=0
  if(before!==w.friendship)events.push({type:'coop',message:'Дружба • уровень '+w.friendship})
}

export function checkQuests(p:PlayerState,w:RpgWorld,events:GameEvent[]) {
  let bonus:number|undefined
  for(const list of [QUESTS,ACHIEVEMENTS]){
    const target=list===QUESTS?p.quests.completed:p.achievements
    for(const q of list){
      if(q.zone>w.unlocked||target.includes(q.id)||questProgress(q,p,w)<q.goal)continue
      target.push(q.id)
      bonus??=1+modifiers(p,w)('quest')
      const money=questReward(q,p,w,bonus)
      income(p,money)
      events.push({type:q.kind==='achievement'?'achievement':'quest',playerId:p.id,money,message:q.name})
      if(q.kind==='story')friend(w,2,events)
    }
  }
  if(w.unlocked>=3&&!Object.hasOwn(p.pets,'pet1')&&p.level>=15){
    p.pets.pet1=0
    p.pet??='pet1'
    events.push({type:'reward',playerId:p.id,message:'Новый друг: '+PETS[0].name})
    updatePower(p,w)
  }
}

export function equipmentDrop(p:PlayerState,w:RpgWorld,events:GameEvent[]) {
  const b=modifiers(p,w)
  if(roll(w)>.0014*(1+4*b('luck')+b('rarity')))return
  const items=GEAR.filter(g=>g.zone===w.unlocked&&g.level<=p.level&&!p.inventory.includes(g.id))
  if(!items.length)return
  const item=items[Math.floor(roll(w)*items.length)]
  p.inventory.push(item.id)
  events.push({type:'reward',playerId:p.id,message:'Находка • '+item.name,itemId:item.id})
}

export const near=(a:PlayerState,b:PlayerState|undefined)=>!!b?.online&&b.zone===a.zone&&Math.hypot(a.pos.x-b.pos.x,a.pos.z-b.pos.z)<5.5
export const syncWindow=(a:PlayerState,b:PlayerState,w:RpgWorld)=>
  (w.friendship>=22?770:615)+clamp(Math.max(a.pingMs??0,b.pingMs??0)/2,0,200)

/** Dose per player and tier. Throttling lives at the action boundary, never at the campaign gate. */
export const DOSES=[605,730,995,1070,1140,1260,1310,1320,1400,1490,1925,2260]
export function grow(p:PlayerState,w:RpgWorld,zone:number,muscles:Muscle[],factor:number,now:number,work=1) {
  const z=ZONES[zone-1]
  // A short beginner ramp and a taller endgame curve. Each confirmed
  // challenge spends its own work factor without altering force gates.
  const workUnits=clamp(Number.isFinite(work)?work:1,1,2.42)
  const dose=z.required*.5/DOSES[zone-1]*(zone===1?1.20:1.55)*clamp(factor,.4,4.2)*workUnits
  const secondary=.5/Math.max(1,muscles.length-1)
  muscles.forEach((key,i)=>{
    const share=muscles.length===1?1:i===0?.5:secondary
    p.stats[key]=clamp(p.stats[key]+dose*share,1,1e30)
    p.fatigue[key]=clamp((p.fatigue[key]||0)+.036*share*(1+.38*(workUnits-1)),0,1)
  })
  updatePower(p,w,now)
  const mass=48+Math.pow(clamp((Math.log10(p.power)-Math.log10(6))/21,0,1),.68)*(p.spec==='builder'?184:169)
  p.stats.mass=Math.max(p.stats.mass,Math.round(mass*10)/10)
}
export function other(room:RoomState,p:PlayerState){return room.players.find(v=>v.id!==p.id)}
export function notAllowed(message:string){return {ok:false,message,events:[] as GameEvent[]}}
export function accepted(...events:GameEvent[]){return {ok:true,events}}
