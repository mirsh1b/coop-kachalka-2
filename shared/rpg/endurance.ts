import type {Bonus,ExerciseConfig,Muscle,RpgPlayer,ZoneConfig} from './types'
import {ZONES} from './catalog'
import {stationScale} from './loadout'
import {clamp} from './state'

type Mods=(key:Bonus)=>number
const mean=(a:number[])=>a.reduce((x,y)=>x+y,0)/Math.max(1,a.length)
const reference=(zone:ZoneConfig)=>zone.id===1?1:ZONES[zone.id-2].required*.07

/** A relative load is dimensionless. Raw cinematic weight numbers scale differently
 * from progression, so do not equate 10 kg in the basement to 10 kg in every tier. */
export function trainingEffort(p:RpgPlayer,ex:ExerciseConfig,weight:number,weakest:number,amount:number,zone:ZoneConfig,b:Mods){
  const ref=reference(zone)
  const relative=Math.sqrt(weight/(stationScale(zone.id)*8.5))/Math.sqrt(Math.max(.35,weakest))
  return priceEffort(p,ex.muscles,ex.energy+amount*1.5,relative,ref,b)
}

export function objectEffort(p:RpgPlayer,muscles:Muscle[],relative:number,zone:ZoneConfig,b:Mods){
  return priceEffort(p,muscles,4,relative,reference(zone),b)
}

function priceEffort(p:RpgPlayer,muscles:Muscle[],base:number,relative:number,ref:number,b:Mods){
  const intensity=clamp(relative,0,1.4)
  const over=Math.pow(clamp((intensity-.32)/1.08,0,1),2.1)
  const fatigue=mean(muscles.map(k=>p.fatigue[k]??0))*(1-clamp(b('fatigue'),0,1))
  const stamina=p.stats.stamina*(1+b('stamina'))
  const resistance=clamp(b('endurance')+.2*(stamina/(stamina+ref*6)-1/7),0,1)
  const energy=Math.round(base*(.68+2.62*over)*(1+.34*over*fatigue)*(1-resistance)*10)/10
  // Briefly defer passive regeneration after strenuous work; switching exercises
  // or closing/reopening a panel does not clear an already-earned recovery deadline.
  const recoveryDelayMs=energy>0&&intensity>=.91?Math.round(550+650*(intensity-.91)/(1.4-.91)):0
  return {energy,intensity,recoveryDelayMs}
}
