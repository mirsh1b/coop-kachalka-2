import type {PlayerState,RoomState} from '../types'
import type {Bonus,InventoryItem,Muscle,PetConfig,QuestConfig,RpgPlayer,RpgWorld,Stats} from './types'
import {EXERCISES,LIFTABLES,MUSCLES,ZONES,zoneById} from './catalog'
import {BONUSES,PETS,TALENTS,gearById,petLevel} from './content'
import {clamp,fmt} from './state'

/** Screen-space growth is logarithmic so the late-game silhouette remains animatable. */
const size=(n:number)=>Math.pow(clamp(Math.log10(Math.max(1,n))/21,0,1),.59)
export const growth=(p:RpgPlayer)=>({
  arms:size(p.stats.arms),legs:size(p.stats.legs),chest:size(p.stats.chest),back:size(p.stats.back),
  mass:clamp((p.stats.mass-48)/169,0,1)
})
export function movement(p:RpgPlayer,w?:RpgWorld) {
  let speed=1+.22*size(p.stats.speed)+(p.spec==='athlete'?.09:0)
  let jump=1+.16*size(p.stats.legs)+(p.spec==='athlete'?.1:0)
  const shoes=gearById.get(p.equipment.shoes??'')
  if(shoes)speed+=shoes.value*.33
  speed+=(p.talents['t2-0']||0)*.02+(p.talents['t2-6']||0)*.03
  jump+=(p.talents['t2-2']||0)*.06
  return {speed:clamp(speed,1,1.5),jump:clamp(jump,1,1.5),sprint:(w?.friendship??1)>=7?1.08:1}
}
/** A bounded catch-up factor; a large gap never grants ownership of another player's strength. */
export function catchUp(p:RpgPlayer,partner?:RpgPlayer&{online:boolean}):number{
  if(!partner?.online||partner.power<=p.power*2)return 0
  return clamp(Math.log2(partner.power/Math.max(1,p.power))*.06,0,.25)
}
export const gymCost=(w:RpgWorld)=>w.gymLevel>=10 ? 0 : (1000+120*w.gymLevel)*ZONES[w.gymLevel-1].income
export const teamPower=(room:RoomState)=>room.players.reduce((n,p)=>n+(p.online?p.power:0),0)
  *(1+(room.world.friendship>=28?.1:0)+(room.world.unionUntil>room.now?.12:0))
export const requirement=(room:RoomState)=>ZONES[room.world.unlocked-1].required
/** Metres per second on the shared push rail (including tournament 5). A smooth, bounded
 * response keeps the six-metre course feasible for new pairs and stable in late-game halls. */
export function pushSpeed(room:RoomState) {
  const zone=room.coop?.zone||room.world.unlocked
  const required=ZONES[zone-1]?.required??requirement(room)
  const power=clamp(teamPower(room),0,1e34)
  return 3.4+2.4*(power/(power+required))
}
export const challengeHint=(room:RoomState)=>{
  const w=room.world
  if(w.won)return 'Земля поднята • свободная игра'
  const z=ZONES[w.unlocked-1]
  if(z.id===1&&w.teamReps<3)return 'Начните у бутылок: E → удерживайте ЛКМ'
  if(z.id===1&&!w.coopLifts&&w.teamReps>=110&&teamPower(room)<z.required*.75)return 'Q у гантели: попробуйте парный подъём'
  if(teamPower(room)<z.required)return 'Мощь команды '+fmt(teamPower(room))+' / '+fmt(z.required)
  const trailing=room.players.find(v=>v.power<z.required*.15)
  if(trailing)return trailing.name+' нужно ещё '+fmt(z.required*.15-trailing.power)+' мощи'
  if(z.id===5&&!w.championship)return 'Выиграйте «Чемпионат» на вкладке соревнований'
  if(z.id===12&&!w.mars)return 'Поднимите Марс в Зале богов'
  return z.goal
}
export const specCost=(p:RpgPlayer,w:RpgWorld)=>p.spec?Math.round(600*ZONES[w.unlocked-1].income):0
export const resetCost=(w:RpgWorld)=>Math.round(300*ZONES[w.unlocked-1].income)

type BonusMap=Partial<Record<Bonus,number>>
const add=(m:BonusMap,k:Bonus,v:number)=>{m[k]=(m[k]??0)+v}
const get=(m:BonusMap,k:Bonus)=>m[k]??0

/** Add armor/sets, talents, friend/gym bonuses and temporary effects. These are bounded,
 * non-recursive deltas; no item ever writes itself back into a base stat. */
function sources(p:RpgPlayer,w:RpgWorld,now:number) {
  const equipment:BonusMap={},talents:BonusMap={},team:BonusMap={},temp:BonusMap={}
  const sets:Record<string,number>={}
  for(const id of Object.values(p.equipment)){
    const item=id&&gearById.get(id)
    if(!item)continue
    add(equipment,item.bonus,item.value)
    sets[item.set]=(sets[item.set]||0)+1
  }
  for(const count of Object.values(sets)){
    if(count>=3)add(equipment,'xp',.06)
    if(count>=6)add(equipment,'training',.05)
    if(count>=9)add(equipment,'power',.05)
  }
  const pet=PETS.find(v=>v.id===p.pet)
  if(pet)add(equipment,pet.bonus,petBonus(pet,p.pets[pet.id]??0))
  for(const t of TALENTS){
    if(p.talents[t.id])add(talents,t.bonus,t.value*clamp(p.talents[t.id],0,t.max))
  }
  switch(p.spec){
    case 'builder':add(talents,'strength',.12);break
    case 'lifter':add(talents,'power',.1);add(talents,'critDamage',.3);break
    case 'athlete':add(talents,'legs',.1);add(talents,'stamina',.16);add(talents,'speed',.12);break
    case 'runner':add(talents,'recovery',.18);add(talents,'endurance',.12);add(talents,'streak',.18);break
    case 'lucky':add(talents,'economy',.16);add(talents,'luck',.04);add(talents,'rarity',.2);break
    case 'coach':add(talents,'coop',.2);add(talents,'xp',.12);break
  }
  const gym=w.gymLevel-1
  add(team,'recovery',.014*gym); add(team,'xp',.012*gym); add(team,'training',.008*gym+.05*Math.min(w.prestige,8))
  if(w.friendship>=10)add(team,'recovery',.05)
  if(w.friendship>=20)add(team,'training',.04)
  if(p.boostedUntil>now) add(temp,'training',.22)
  if(p.abilityUntil>now){
    switch(p.spec){
      case 'builder':add(temp,'strength',.35);break
      case 'lifter':add(temp,'power',.25);break
      case 'athlete':add(temp,'tempo',.16);break
      case 'runner':add(temp,'endurance',1);break
      case 'lucky':add(temp,'economy',.75);break
      case 'coach':add(temp,'coop',.3);break
    }
  }
  if(w.eventId===3)add(temp,'training',.3)
  if(w.eventId===4)add(temp,'legs',.5)
  if(w.eventId===5)add(temp,'arms',.5)
  if(w.eventId===6)add(temp,'endurance',1)
  if(w.eventId===7)add(temp,'critical',.15)
  if(w.eventId===11)add(temp,'discount',.25)
  if(w.eventId===15)add(temp,'power',.15)
  return {equipment,talents,team,temp}
}
export function modifiers(p:RpgPlayer,w:RpgWorld,now=w.lastTick) {
  const b=sources(p,w,now)
  return (key:Bonus)=>clamp(get(b.equipment,key)+get(b.talents,key)+get(b.team,key)+get(b.temp,key),0,3)
}
type Bonuses=ReturnType<typeof modifiers>
export function critChance(p:RpgPlayer,b:Bonuses) {
  return clamp(p.stats.critChance+b('critical')+.25*(p.stats.luck+b('luck')),0,.5)
}
export function recoveryPerSecond(p:RpgPlayer,b:Bonuses,eventId:number){
  return p.stats.recovery*(1+b('recovery'))*(eventId===12?2:1)
}
function powerValue(p:RpgPlayer,b:Bonuses) {
  const base=MUSCLES.reduce((sum,k)=>sum+p.stats[k]*(1+b(k)),0)
  return clamp(base*(1+b('power')),1,1e32)
}
function capacity(p:RpgPlayer,b:Bonuses){
  return 100+Math.round(30*size(p.stats.stamina)+100*b('energy'))
}
function metric(k:Bonus,p:RpgPlayer,b:Bonuses,eventId:number):number{
  switch(k){
    case 'power':return powerValue(p,b)
    case 'critical':return critChance(p,b)
    case 'critDamage':return p.stats.critMultiplier+b(k)
    case 'luck':return p.stats.luck+b(k)
    case 'training':return p.stats.multiplier+b(k)
    case 'recovery':return recoveryPerSecond(p,b,eventId)
    case 'energy':return capacity(p,b)
    case 'discount':return clamp(b(k),0,.55)
    case 'endurance':return clamp(b(k)+.07*size(p.stats.stamina),0,1)
    case 'fatigue':return clamp(b(k),0,1)
    case 'tempo':return 1+clamp(b(k),0,.18)
    case 'economy':return (1+b(k))*(eventId===1?2:1)
    case 'xp':return (1+b(k))*(eventId===2?2:1)
    case 'records':return (1+b(k))*(eventId===10?3:1)
    default:return (MUSCLES.includes(k as Muscle)?p.stats[k as Muscle]:1)*(1+b(k))
  }
}
export function effectiveStats(p:RpgPlayer,w:RpgWorld):Stats {
  const b=modifiers(p,w)
  const value=(k:Bonus)=>metric(k,p,b,w.eventId)
  return {
    arms:value('arms'),legs:value('legs'),chest:value('chest'),back:value('back'),speed:value('speed'),
    stamina:value('stamina'),mass:p.stats.mass,recovery:value('recovery'),multiplier:value('training'),
    luck:value('luck'),critChance:value('critical'),critMultiplier:value('critDamage')
  }
}
/** Marginal contributions in a fixed order also explain caps and multiplicative event bonuses. */
export function breakdown(p:RpgPlayer,w:RpgWorld) {
  const {equipment,talents,team,temp}=sources(p,w,w.lastTick)
  const layers=[equipment,talents,team,temp]
  const steps=[0,1,2,3,4].map(end=>(key:Bonus)=>{
    let n=0
    for(let i=0;i<end;i++)n+=get(layers[i],key)
    return clamp(n,0,3)
  })
  return (Object.keys(BONUSES) as Bonus[]).map(k=>{
    const percent=['discount','endurance','fatigue','luck','critical'].includes(k)
    const [base,a,b,c,total]=steps.map((bonus,i)=>metric(k,p,bonus,i===4?w.eventId:0)*(percent?100:1))
    return {key:k,name:BONUSES[k]+(percent?' (%)':''),base,equipment:a-base,talents:b-a,team:c-b,temp:total-c,total}
  })
}
export const petBonus=(pet:PetConfig,xp:number)=>pet.value*(1+(petLevel(xp)-1)*.06)
export const salePrice=(item:InventoryItem)=>Math.floor(item.price*.35)
export const questReward=(q:QuestConfig,p:RpgPlayer,w:RpgWorld,bonus?:number)=>
  Math.round(q.reward*(bonus??1+modifiers(p,w)('quest')))
export function price(p:RpgPlayer,item:InventoryItem,w:RpgWorld) {
  return Math.max(1,Math.round(item.price*(1-clamp(modifiers(p,w)('discount'),0,.55))))
}
export function updatePower(p:RpgPlayer,w:RpgWorld,now=w.lastTick) {
  const b=modifiers(p,w,now)
  p.power=powerValue(p,b)
  p.maxEnergy=capacity(p,b)
  p.energy=clamp(p.energy,0,p.maxEnergy)
}
export function liftPower(p:RpgPlayer,id:number,w:RpgWorld) {
  const item=LIFTABLES[id-1]
  if(!item)return 0
  const share=item.muscles.reduce((n,k)=>n+p.stats[k],0)/MUSCLES.reduce((n,k)=>n+p.stats[k],0)
  return p.power*(.78+.49*share)*(w.eventId===9?1.22:1)
}
/** Base payout per participant; the one-time bonus depends on personal collection, not the team. */
export function teamPrize(w:RpgWorld,zone:number,reason:'gate'|'contest'|'marathon'|'lift'){
  const rate={gate:400,contest:180,marathon:240,lift:74}[reason]
  return Math.round(ZONES[(zone||w.unlocked)-1].income*rate*(w.friendship>=15?1.25:1))
}
export const contestPrize=(w:RpgWorld,zone:number)=>teamPrize(w,zone,'contest')
export function objectPreview(p:RpgPlayer,id:number,w:RpgWorld,b=modifiers(p,w)){
  const obj=LIFTABLES[id-1]
  const teamReward=obj?teamPrize(w,obj.zone,obj.teamOnly&&!w.completed.includes(obj.zone)?'gate':'lift'):0
  const energy=Math.max(0,(obj?.teamOnly?2:4)*(1-b('endurance')))
  const reward=obj?.teamOnly?teamReward:(obj?.reward??0)*(1+b('economy'))*(w.eventId===1?2:1)
  const firstBonus=p.totals.objects[id]?0:obj?.firstBonus??0
  return {energy,reward,teamReward,firstBonus,weight:obj?.weight??0,cooldown:obj?.teamOnly?650:950}
}
export function unlockedExercises(zone:number,w:RpgWorld) {
  return zone===0?zoneById(0).exercises.slice(0,Math.min(8,3+Math.floor(w.gymLevel*.6))):zoneById(zone).exercises
}
export function preview(p:PlayerState,exerciseId:number,load:1|2|3,w:RpgWorld){
  const ex=EXERCISES[exerciseId-1], home=p.zone===0
  const z=zoneById(home?w.unlocked:p.zone), b=modifiers(p,w)
  const powerRequired=load===1?0:Math.ceil(z.required*(load===2?.1:.275))
  const reason=!ex || !zoneById(p.zone).exercises.includes(exerciseId)?'Этот тренажёр находится в другом зале':
    !unlockedExercises(p.zone,w).includes(exerciseId)?'Улучшите собственную качалку':
    p.power<powerRequired?'Нужна мощь '+fmt(powerRequired):''
  const available=!reason
  const energy=clamp(Math.round(((ex?.energy??0)+(load-1)*1.5)*(1-clamp(b('endurance')+.07*size(p.stats.stamina),0,1))*10)/10,0,20)
  const cooldown=Math.round(950/(1+clamp(b('tempo'),0,.18)))
  const reward=Math.round((ex?.reward??0)*z.income*(1+.14*(load-1))*(1+b('economy'))*(w.eventId===1?2:1))
  const weight=Math.round((ex?.weight??0)*Math.max(1,Math.pow(z.multiplier,.54))*(load===1?1:load===2?1.5:2)*10)/10
  return {available,reason,weight,reward,energy,cooldown,powerRequired}
}
