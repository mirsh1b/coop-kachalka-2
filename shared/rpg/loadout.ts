import type {Bonus,ExerciseConfig,Muscle,RpgWorld} from './types'
import type {PlayerState,RoomState} from '../types'
import {EXERCISES,MUSCLES,zoneById,ZONES} from './catalog'
import {clamp,fmt} from './state'

import {trainedLegacy} from './pair-body'

type Mods=(key:Bonus)=>number
type PairStrength={base:Record<Muscle,number>;legacy?:Record<Muscle,number>[];power?:number}
const strengthOnly=(key:Muscle)=>key==='arms'||key==='legs'||key==='chest'||key==='back'
const kgRound=(n:number)=>Math.round(n*10)/10
export const stationScale=(zone:number)=>Math.max(1,Math.pow(zoneById(zone).multiplier,.54))
const factors={1:1,2:1.5,3:2} as const
const labels:Record<Muscle,string>={arms:'руки',legs:'ноги',chest:'грудь',back:'спина',stamina:'выносливость',speed:'скорость'}

export function stationReason(p:PlayerState,id:number,w:RpgWorld){
  const config=zoneById(p.zone)
  const stations=config?.exercises??[]
  if(!EXERCISES[id-1]||!stations.includes(id))return 'Этот тренажёр находится в другом зале'
  return p.zone===0&&!stations.slice(0,Math.min(8,3+Math.floor(w.gymLevel*.6))).includes(id)
    ?'Улучшите собственную качалку':''
}
const effectiveZone=(p:PlayerState,w:RpgWorld)=>p.zone||w.unlocked
const baseline=(ex:ExerciseConfig,zone:number)=>kgRound(ex.weight*stationScale(zone))
const legacyKg=(ex:ExerciseConfig,zone:number,load:1|2|3)=>kgRound(ex.weight*stationScale(zone)*factors[load])
function stepKg(base:number){
  const target=base/2,place=10**Math.floor(Math.log10(target))
  const snap=[1,2,2.5,5,10].map(v=>v*place).reduce((a,b)=>Math.abs(a-target)<=Math.abs(b-target)?a:b)
  return Math.max(.1,kgRound(snap))
}

/** Compare whole earned profiles. Taking a chest maximum from one profile and
 * a back maximum from another would admit a weight neither athlete earned. */
function capacity(p:PlayerState,ex:ExerciseConfig,w:RpgWorld,b?:Mods){
  const zone=effectiveZone(p,w), ref=zone>1?ZONES[zone-2].required*.07:1
  const required=ex.muscles.filter(strengthOnly)
  const groups=required.length?required:(['legs'] as Muscle[])
  const pair=(w as RpgWorld&{pairProgress?:PairStrength|null}).pairProgress
  const profiles=pair?[pair.base,...trainedLegacy(pair.base,(pair.legacy??[]).slice(0,2))]:[p.stats]
  const plainSum=pair?MUSCLES.reduce((sum,k)=>sum+pair.base[k],0):0
  // A shared bench/strength bonus applies to both. Personal running speed or
  // stamina are never inputs to the working-weight ceiling.
  const teamGear=pair?clamp((pair.power??plainSum)/Math.max(1,plainSum),1,3):1
  const projected=profiles.map(profile=>{
    let weakest=Infinity,limitingMuscle=groups[0]!
    for(const key of groups){
      const value=clamp(profile[key]*(pair?teamGear:1+(b?.(key)??0))/ref,0,4e30)
      if(value<weakest){weakest=value;limitingMuscle=key}
    }
    return {weakest,limitingMuscle}
  }).reduce((a,v)=>a.weakest>=v.weakest?a:v)
  const base=baseline(ex,zone)
  const maxKg=Math.max(base,kgRound(base*(.85+.48*Math.sqrt(projected.weakest))))
  return {...projected,base,maxKg}
}
function explanation(muscle:Muscle,max:number){return 'Слабое звено: '+labels[muscle]+' • предел '+fmt(max)+' кг'}

const kgAt=(base:number,step:number,index:number)=>kgRound(base+step*index)
function indexOfKg(kg:number|undefined,base:number,step:number){
  if(kg===undefined||!Number.isFinite(kg)||kg<base)return -1
  const i=Math.round((kg-base)/step)
  return Number.isSafeInteger(i)&&i>=0&&kgAt(base,step,i)===kg?i:-1
}
function lastIndex(base:number,step:number,limit:number){
  let i=Math.max(0,Math.floor((limit-base)/step))
  // Defend the final exact step against binary floating-point rounding.
  if(i>0&&kgAt(base,step,i)>limit)i--
  else if(Number.isSafeInteger(i+1)&&kgAt(base,step,i+1)<=limit)i++
  return i
}

export function weightOptions(p:PlayerState,id:number,w:RpgWorld,b?:Mods,anchorKg?:number){
  const ex=EXERCISES[id-1],blocked=stationReason(p,id,w)
  if(blocked)return {selected:undefined,minKg:0,maxKg:0,maxSelectableKg:0,nextLockedKg:undefined,limitingMuscle:undefined,
    options:[] as {kg:number;available:boolean;reason:string}[],step:0}
  const {base,maxKg,limitingMuscle}=capacity(p,ex,w,b)
  const step=stepKg(base), maxIndex=lastIndex(base,step,maxKg)
  const held=p.stationWeights?.[id],selectedIndex=indexOfKg(held,base,step)
  const requestedIndex=anchorKg===undefined||!Number.isFinite(anchorKg)?selectedIndex:
    clamp(Math.round((anchorKg-base)/step),0,maxIndex+1)
  const focus=Math.max(0,requestedIndex)
  const start=Math.max(0,focus-3)
  // Preview a few nearby plates, not an array whose size grows with the player.
  const indexes=new Set<number>()
  for(let offset=0;offset<8;offset++){const i=start+offset;if(Number.isSafeInteger(i))indexes.add(i)}
  // If a former selection is now too heavy, keep the best valid fallback adjacent
  // in the result. The UI can step down to it after the active approach ends.
  if(selectedIndex>maxIndex+1&&start>maxIndex)indexes.add(maxIndex)
  const options=[...indexes].sort((a,b)=>a-b).map(i=>{
    const kg=kgAt(base,step,i),available=i<=maxIndex
    return {kg,available,reason:available?'':explanation(limitingMuscle,maxKg)}
  })
  return {selected:selectedIndex>=0?held:undefined,minKg:base,maxKg,maxSelectableKg:kgAt(base,step,maxIndex),
    nextLockedKg:kgAt(base,step,maxIndex+1),limitingMuscle,options,step}
}

export function stationLoad(p:PlayerState,ex:ExerciseConfig,load:1|2|3,w:RpgWorld,b:Mods){
  const zone=effectiveZone(p,w), profile=capacity(p,ex,w,b),step=stepKg(profile.base)
  const held=p.stationWeights?.[ex.id]
  const custom=indexOfKg(held,profile.base,step)>=0
  const weight=custom?held!:legacyKg(ex,zone,load)
  const reason=stationReason(p,ex.id,w)||(weight>profile.maxKg?explanation(profile.limitingMuscle,profile.maxKg):'')
  return {weight,reason,custom,weakest:profile.weakest,maxKg:profile.maxKg,limitingMuscle:profile.limitingMuscle,
    amount:clamp((weight/Math.max(.1,profile.base)-1)*2,0,3)}
}

export function chooseWeight(room:RoomState,p:PlayerState,id:number,weight:number|null,b:Mods){
  const failure=stationReason(p,id,room.world)||
    (room.coop&&room.coop.kind!=='marathon'?'Закончите совместное действие':'')||
    (p.weightStation===id&&p.weightLocked||p.pendingSync?.exerciseId===id?'Сначала завершите этот подход':'')
  if(failure)return failure
  if(weight!==null){
    const c=capacity(p,EXERCISES[id-1],room.world,b),i=indexOfKg(weight,c.base,stepKg(c.base))
    if(i<0)return 'Выберите вес с доступным шагом тренажёра'
    if(weight>c.maxKg)return explanation(c.limitingMuscle,c.maxKg)
    ;(p.stationWeights??={})[id]=weight
  }else if(p.stationWeights)delete p.stationWeights[id]
  p.weightStation=id;p.weightLocked=false
  return ''
}

export function leaveWeightStation(p:PlayerState){
  if(p.weightStation)p.weightStation=0
  if(p.weightLocked)p.weightLocked=false
}
