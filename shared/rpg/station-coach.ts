import type {PlayerState} from '../types'
import type {RpgWorld} from './types'
import {preview,weightOptions} from './formulas'

export type WeightAdvice={kg:number;energy:number;taps:number;estimatedSets:number|null}
export type StationAdvice={
  state:'ready'|'rest'|'locked'|'unavailable'
  control:WeightAdvice|null
  challenge:WeightAdvice|null
}
type Weights=ReturnType<typeof weightOptions>
const empty=(state:StationAdvice['state']):StationAdvice=>({state,control:null,challenge:null})
const kgRound=(n:number)=>Math.round(n*10)/10

/** Compare only real server weight steps, with the actor's own breath and
 * the shared weight ceiling. Estimates use the current price, not assumed
 * future fatigue, gains, regeneration or bonuses. No mutation or auto selection. */
export function stationAdvice(p:PlayerState,exerciseId:number,w:RpgWorld,known?:Weights):StationAdvice{
  if(p.weightStation===exerciseId&&p.weightLocked||p.pendingSync?.exerciseId===exerciseId)return empty('locked')
  const weights=known??weightOptions(p,exerciseId,w)
  if(!weights.step||!weights.maxSelectableKg||weights.maxSelectableKg<weights.minKg)return empty('unavailable')
  const {minKg,step,selected,maxSelectableKg}=weights
  const masses=new Set(weights.options.filter(x=>x.available).map(x=>x.kg))
  masses.add(minKg);masses.add(maxSelectableKg)
  if(selected&&selected>=minKg&&selected<=maxSelectableKg)masses.add(selected)
  // Huge late-game plates still use a bounded sample, never a loop over all
  // weights. The normal preview revalidates each proposed mass and step.
  const count=Math.round((maxSelectableKg-minKg)/step)
  if(Number.isSafeInteger(count)){
    for(const ratio of [.33,.60,.78,.91]){
      const i=Math.max(0,Math.min(count,Math.round(count*ratio)))
      masses.add(kgRound(minKg+i*step))
    }
  }
  const candidates:WeightAdvice[]=[]
  for(const kg of [...masses].sort((a,b)=>a-b)){
    const actor={...p,stationWeights:{...p.stationWeights,[exerciseId]:kg}}
    const v=preview(actor,exerciseId,1,w)
    if(!v.available||!('custom' in v)||!v.custom||v.weight!==kg||v.energy>p.energy+1e-9)continue
    candidates.push({kg,energy:v.energy,taps:v.pressRule?.target??1,
      estimatedSets:v.energy>0?Math.floor(p.energy/v.energy):null})
  }
  if(!candidates.length)return empty('rest')
  const safe=candidates.filter(x=>x.taps===1&&(x.estimatedSets===null||x.estimatedSets>=7))
  // Pick a useful warm-up, not an unnecessarily light indiscriminate default.
  const control=safe.at(-1)??[...candidates].sort((a,b)=>a.energy-b.energy||a.taps-b.taps||a.kg-b.kg)[0]!
  const challenge=candidates.filter(v=>v.taps>1&&v.kg>control.kg).at(-1)??null
  return {state:'ready',control,challenge}
}
