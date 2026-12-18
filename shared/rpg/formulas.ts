import type {PlayerState,RoomState} from '../types'
import type {Bonus,InventoryItem,Muscle,PetConfig,QuestConfig,RpgPlayer,RpgWorld,Stats} from './types'
import {EXERCISES,LIFTABLES,MUSCLES,ZONES,zoneById} from './catalog'
import {BONUSES,PETS,TALENTS,gearById,petLevel} from './content'
import {clamp,fmt,powerGateReason} from './state'
import {trainingEffort,objectEffort} from './endurance'
import {cardioSavings} from './cardio'
import {soloTapRule,workDose} from './hardcore-tuning'
import {stationLoad,weightOptions as stationOptions} from './loadout'
export const weightOptions=(p:PlayerState,id:number,w:RpgWorld,anchorKg?:number)=>stationOptions(p,id,w,modifiers(p,w),anchorKg)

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
export const teamPower=(room:RoomState)=>(room.world.pairProgress?.combinedPower!==undefined
  ?room.world.pairProgress.combinedPower*room.players.filter(p=>p.online).length/2
  :room.players.reduce((n,p)=>n+(p.online?p.power:0),0))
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
  if(z.id===1&&w.teamReps<3)return 'Начните у бутылок: E → лёгкая разминка'
  const power=teamPower(room)
  if(z.id===1&&!w.coopLifts&&w.teamReps>=110&&power<z.required*.75)return 'Q у гантели: попробуйте парный подъём'
  if(power<z.required)return powerGateReason(power,z.required)
  const trailing=room.players.find(v=>v.power<z.required*.15)
  if(trailing)return trailing.name+' нужно ещё '+fmt(z.required*.15-trailing.power)+' мощи'
  if(z.id===5&&!w.championship)return 'Выиграйте «Чемпионат» на вкладке соревнований'
  if(z.id===12&&!w.mars)return 'Поднимите Марс в Зале богов'
  return z.goal
}
export function specCost(p:RpgPlayer,w:RpgWorld,target?:NonNullable<RpgPlayer['spec']>){
  const known=w.pairProgress?.specializations
  if(known&&(!known.length||(target&&known.includes(target))))return 0
  return known||p.spec?Math.round(600*ZONES[w.unlocked-1].income):0
}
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
/** Train the execution, not the weight gate. At saturation the server still
 * caps all ordinary tempo sources at a combined +18%. */
function personalTempo(p:RpgPlayer,b:Bonuses){
  return clamp(b('tempo')+.10*p.totals.reps/(320+p.totals.reps),0,.18)
}
export function recoveryPerSecond(p:RpgPlayer,b:Bonuses,eventId:number){
  return p.stats.recovery*(1+b('recovery'))*(eventId===12?2:1)
}
export const REST_ASSIST_MS=4000
export const REST_ASSIST_MULTIPLIER=1.25
export const REST_MULTIPLIER=7.5
function restorativeStamina(p:RpgPlayer,b:Bonuses){
  const practice=Math.log10(Math.max(1,p.stats.stamina*(1+b('stamina'))))
  return 1+.45*practice/(practice+3)
}
/** Base speed of a deliberate, active rest (never an idle rate). */
export function restRecoveryPerSecond(p:RpgPlayer,w:RpgWorld,now=w.lastTick,includeAid=true){
  const b=modifiers(p,w,now)
  return REST_MULTIPLIER*recoveryPerSecond(p,b,w.eventId)*restorativeStamina(p,b)
    *(includeAid&&p.resting&&(p.restAssistUntil??0)>now?REST_ASSIST_MULTIPLIER:1)
}
export function personalTrainingProgress(p:RpgPlayer,w:RpgWorld,now=w.lastTick){
  const b=modifiers(p,w,now),m=movement(p,w)
  const approachMs=Math.round(950/(1+personalTempo(p,b)))
  const attainable=Math.round(950/(1+clamp(b('tempo')+.1,0,.18)))
  const required=950/(approachMs-.5)-1-b('tempo')
  let nextApproachAtReps:number|undefined
  if(approachMs>attainable&&required>=0&&required<.1){
    const first=Math.max(p.totals.reps+1,Math.floor(320*required/(.1-required))+1)
    if(Number.isSafeInteger(first))nextApproachAtReps=first
  }
  const speedAtPlus10PctMps=4.2*movement({...p,stats:{...p.stats,speed:p.stats.speed*1.1}},w).speed
  const restAtPlus10PctPerSecond=restRecoveryPerSecond({...p,stats:{...p.stats,stamina:p.stats.stamina*1.1}},w,now,false)
  return {runMps:4.2*m.speed,sprintMps:6.8*m.speed*m.sprint,
    approachMs,nextApproachAtReps,recoveryPerSecond:restRecoveryPerSecond(p,w,now),
    restBasePerSecond:restRecoveryPerSecond(p,w,now,false),speedAtPlus10PctMps,restAtPlus10PctPerSecond,
    speedStat:p.stats.speed,staminaStat:p.stats.stamina,reps:p.totals.reps}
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
    case 'recovery':return recoveryPerSecond(p,b,eventId)*restorativeStamina(p,b)
    case 'energy':return capacity(p,b)
    case 'discount':return clamp(b(k),0,.55)
    case 'endurance':return clamp(b(k)+.07*size(p.stats.stamina),0,1)
    case 'fatigue':return clamp(b(k),0,1)
    case 'tempo':return 1+personalTempo(p,b)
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
    const pairedPower=k==='power'?w.pairProgress:undefined
    const [base,a,b,c,total]=steps.map((bonus,i)=>{
      // Explain the same boundary as the shared projection: a running or
      // endurance bonus belongs to its own row, not a phantom gear/pair offset.
      const relevant:Bonuses=pairedPower?key=>key==='speed'||key==='stamina'?0:bonus(key):bonus
      return metric(k,p,relevant,i===4?w.eventId:0)*(percent?100:1)
    })
    if(pairedPower)return {key:k,name:BONUSES[k],base,equipment:a-base,talents:b-a,team:c-b+pairedPower.power-total,temp:total-c,total:pairedPower.power}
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
  p.power=w.pairProgress?.power??powerValue(p,b)
  p.maxEnergy=capacity(p,b)
  p.energy=clamp(p.energy,0,p.maxEnergy)
}
export function liftPower(p:RpgPlayer,id:number,w:RpgWorld) {
  const item=LIFTABLES[id-1]
  if(!item)return 0
  const team=w.pairProgress, raw=team?.liftScores[item.muscles.join(',')]
  if(team&&raw!==undefined)return raw*(w.eventId===9?1.22:1)
  const share=item.muscles.reduce((n,k)=>n+p.stats[k],0)/MUSCLES.reduce((n,k)=>n+p.stats[k],0)
  return p.power*(.78+.49*share)*(w.eventId===9?1.22:1)
}
/** Base payout per participant; the one-time bonus depends on personal collection, not the team. */
export function teamPrize(w:RpgWorld,zone:number,reason:'gate'|'contest'|'marathon'|'lift'){
  const rate={gate:400,contest:180,marathon:240,lift:74}[reason]
  return Math.round(ZONES[(zone||w.unlocked)-1].income*rate*(w.friendship>=15?1.25:1))
}
export const contestPrize=(w:RpgWorld,zone:number)=>teamPrize(w,zone,'contest')
export const STRAIN_TAP_MS=75
export type LiftRisk={target:number;windowMs:number;minGapMs:number;maxGapMs?:number}
export function objectPreview(p:RpgPlayer,id:number,w:RpgWorld,b=modifiers(p,w)){
  const obj=LIFTABLES[id-1]
  const teamReward=obj?teamPrize(w,obj.zone,obj.teamOnly&&!w.completed.includes(obj.zone)?'gate':'lift'):0
  const effective=obj&&!obj.teamOnly?liftPower(p,id,w):0
  const effort=obj&&!obj.teamOnly
    ? objectEffort(p,obj.muscles,obj.required/Math.max(1,effective),zoneById(obj.zone),b,w.eventId===6)
    : {energy:Math.max(0,2*(1-b('endurance'))),intensity:0,recoveryDelayMs:0}
  const reward=obj?.teamOnly?teamReward:(obj?.reward??0)*(1+b('economy'))*(w.eventId===1?2:1)
  const firstBonus=p.totals.objects[id]?0:obj?.firstBonus??0
  const ratio=obj&&!obj.teamOnly?effective/obj.required:0
  // Strength still sets the normal threshold. A short physical burst bridges only the last 45%.
  // Up to 23 manual presses in 3.2 seconds; closer to full strength, 12 presses suffice.
  const deficit=(1-ratio)/.45
  const risk:LiftRisk|null=ratio>=.55&&ratio<1
    ? obj.giant
      ? {target:Math.round(44+deficit*16),windowMs:8600,minGapMs:STRAIN_TAP_MS,maxGapMs:1200}
      : {target:Math.round(12+deficit*11),windowMs:3200,minGapMs:STRAIN_TAP_MS}
    : null
  const pressRule=obj&&!obj.teamOnly&&!risk?soloTapRule('lift',effort.intensity,obj.zone):null
  const paidWork=workDose('lift',effort.intensity,obj?.zone??1,!!pressRule||!!risk)
  return {...effort,risk,pressRule,workDose:paidWork,reward,teamReward,firstBonus,weight:obj?.weight??0,cooldown:obj?.teamOnly?650:Math.round(950/(1+personalTempo(p,b)))}
}
export function unlockedExercises(zone:number,w:RpgWorld) {
  return zone===0?zoneById(0).exercises.slice(0,Math.min(8,3+Math.floor(w.gymLevel*.6))):zoneById(zone).exercises
}
export function preview(p:PlayerState,exerciseId:number,load:1|2|3,w:RpgWorld,allowCardio=true){
  const ex=EXERCISES[exerciseId-1], z=zoneById(p.zone||w.unlocked), b=modifiers(p,w)
  const cooldown=Math.round(950/(1+personalTempo(p,b)))
  if(!ex)return {available:false,reason:'Этот тренажёр находится в другом зале',intensity:0,recoveryDelayMs:0,energy:0,weight:0,reward:0,cooldown,loadAmount:0,pressRule:null,workDose:1,savedWeightIssue:undefined}
  const terms=stationLoad(p,ex,load,w,b)
  const effort=trainingEffort(p,ex,terms.weight,terms.weakest,terms.amount,z,b,terms.maxKg,w.eventId===6)
  if(allowCardio&&ex.mechanic!=='sync')effort.energy=Math.round(effort.energy*(1-cardioSavings(p))*100)/100
  const reward=Math.round(ex.reward*z.income*(1+.14*terms.amount)*(1+b('economy'))*(w.eventId===1?2:1))
  const pressRule=terms.reason?null:soloTapRule('train',effort.intensity,z.id,ex.mechanic==='sync')
  return {...effort,...terms,available:!terms.reason,reward,cooldown,loadAmount:terms.amount,pressRule,
    workDose:workDose('train',effort.intensity,z.id,!!pressRule)}
}
