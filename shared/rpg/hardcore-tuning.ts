/** Progression policy only. Each tap still needs a separate server-accepted input.
 * No client clock, reported tap count, animation timing, or force enters these rules. */
import type {CoopKind} from './types'

export type TapRuleConfig = {target:number;windowMs:number;minGapMs:number;maxGapMs:number}
const bound=(v:number,lo:number,hi:number)=>Math.min(hi,Math.max(lo,Number.isFinite(v)?v:lo))
const unit=(v:number)=>bound(v,0,1)
const ease=(v:number)=>{const x=unit(v);return x*x*(3-2*x)}
const late=(zone:number)=>ease((zone-1)/11)
const ms50=(v:number)=>Math.round(v/50)*50

/** Weight plates add near-limit pressure without making a compulsory minimum
 * setting harder just because it is the lowest weight the machine supports.
 * As the shared working-weight ceiling grows, the same plate gets easier. */
export function relativeStationPressure(physicalEffort:number,kg:number,limitKg:number,amount:number){
  const reserve=unit(kg/Math.max(.1,kg,limitKg))
  const plates=unit(amount/.80)
  const nearLimit=plates*(.50+.90*ease((reserve-.50)/.50))
  return bound(Math.max(physicalEffort,nearLimit),0,1.4)
}

export function soloTapRule(kind:'train'|'lift',intensity:number,zone:number,paired=false):TapRuleConfig|null{
  const pressure=bound(intensity,0,1.4)
  if(pressure<.90&&!paired)return null
  const effort=unit((pressure-.90)/.50)
  const end=late(zone)
  const target=3+Math.round(effort*(kind==='lift'?2.05:1.75)+.82*end)
  // Human 2.5 taps/s + 160 ms aggregate jitter is still inside the window.
  // A full long pause is not a reset of the total deadline.
  const windowMs=ms50(Math.max(1450, (target-1)*(405-15*end)+430))
  return {target,windowMs,minGapMs:100+Math.round(10*end),maxGapMs:810-Math.round(85*end)}
}

/** A result is never a single timing click. Modes with expensive events and
 * 60-second count challenges have different set sizes so their rules remain viable. */
export function coopTapRule(kind:CoopKind,contestId:number,zone:number,ratio:number,objectId?:number):TapRuleConfig{
  const end=late(zone)
  const working=1-ease((bound(ratio,.75,2)-1)/.58)
  let target=3
  if(contestId===1)target=6+Math.round(.70*working+.30*end)
  else if(contestId===2||contestId===3)target=3
  else if(contestId===6)target=4
  else if(kind==='earth')target=5+Math.round(1.25*working+.6*end)
  else if(kind==='push')target=4+Math.round(working*end)
  else if(kind==='carry')target=3+Math.round(.90*working*end)
  else if(kind==='lift')target=3+Math.round(1.2*working*end+(objectId===25?.55:0))
  const windowMs=ms50(Math.max(1550,(target-1)*(420-20*end)+430))
  return {target,windowMs,minGapMs:100+Math.round(10*end),maxGapMs:865-Math.round(110*end)}
}

/** Muscle work is a property of one paid, completed approach, not of the
 * number of packets or number displayed by the camera. Bounded even if a
 * temporary event unlocks a plate far above a normal recommendation. */
export function workDose(kind:'train'|'lift',intensity:number,zone:number,series:boolean){
  const early=1-late(zone), pressure=bound(intensity,0,1.4)
  if(!series)return 1.05+.10*early+.12*unit((pressure-.26)/.64)
  const hard=unit((pressure-.86)/.54)
  return bound((kind==='train'?1.52:1.43)+.59*hard+.12*(1-early),1,2.42)
}
