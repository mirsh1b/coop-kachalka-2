import type {Bonus,ExerciseConfig,Muscle,RpgPlayer,ZoneConfig} from './types'
import {ZONES} from './catalog'
import {stationScale} from './loadout'
import {clamp} from './state'
import {relativeStationPressure} from './hardcore-tuning'

type Mods=(key:Bonus)=>number
const mean=(a:number[])=>a.reduce((x,y)=>x+y,0)/Math.max(1,a.length)
const reference=(zone:ZoneConfig)=>zone.id===1?1:ZONES[zone.id-2].required*.07

/** A relative load is dimensionless. Raw cinematic weight numbers scale differently
 * from progression, so do not equate 10 kg in the basement to 10 kg in every tier. */
export function trainingEffort(p:RpgPlayer,ex:ExerciseConfig,weight:number,weakest:number,amount:number,zone:ZoneConfig,b:Mods,limitKg=weight,freeEvent=false){
  const ref=reference(zone)
  const relative=Math.sqrt(weight/(stationScale(zone.id)*8.5))/Math.sqrt(Math.max(.35,weakest))
  const physical=clamp(relative,0,1.4)
  const pressure=relativeStationPressure(physical,weight,limitKg,amount)
  // A newly unlocked plate needs careful execution even on a light
  // implement. Charge part of that extra coordination, not the full cost of
  // pretending the lighter implement is physically as heavy as a deadlift.
  const priced=physical+.48*(pressure-physical)
  const late=clamp((zone.id-3)/9,0,1)
  const cost=priceEffort(p,ex.muscles,(ex.energy+amount*1.5)*(1+.14*late),priced,ref,b,freeEvent)
  return {...cost,intensity:pressure}
}

export function objectEffort(p:RpgPlayer,muscles:Muscle[],relative:number,zone:ZoneConfig,b:Mods,freeEvent=false){
  return priceEffort(p,muscles,4,relative,reference(zone),b,freeEvent)
}

function priceEffort(p:RpgPlayer,muscles:Muscle[],base:number,relative:number,ref:number,b:Mods,freeEvent:boolean){
  const intensity=clamp(relative,0,1.4)
  const over=Math.pow(clamp((intensity-.32)/1.08,0,1),2.1)
  // The fresh, nearly maximum weight taxes bracing sharply. A load the
  // athlete already controls has no surcharge, even at the same actual kg.
  const bracing=Math.pow(clamp((intensity-1.07)/.33,0,1),1.55)
  const fatigue=mean(muscles.map(k=>p.fatigue[k]??0))*(1-clamp(b('fatigue'),0,1))
  const stamina=p.stats.stamina*(1+b('stamina'))
  // The advertised timed world event is the only exception to paid effort. It
  // waives a set's cost, not the deliberate rest requirement or strength gate.
  const resistance=freeEvent?1:clamp(b('endurance')+.20*(stamina/(stamina+ref*6)-1/7),0,.70)
  const energy=Math.round(base*(.68+2.62*over+.76*bracing)*(1+.34*over*fatigue)*(1-resistance)*10)/10
  // Exertion delay is informational; only dedicated rest zones recover energy.
  const recoveryDelayMs=energy>0&&intensity>=.91?Math.round(550+650*(intensity-.91)/(1.4-.91)):0
  return {energy,intensity,recoveryDelayMs}
}
