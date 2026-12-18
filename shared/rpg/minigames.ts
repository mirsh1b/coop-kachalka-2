import type {PlayerState} from '../types'
import type {GameEvent, TapFailure, TapProgress, TapRule} from './types'

export type {TapRule,TapProgress} from './types'
export const PAIR_TRAIN_READY_MS=3200

const integer=(v:number, fallback:number)=>Number.isFinite(v)?Math.round(v):fallback
const between=(v:number,min:number,max:number)=>Math.max(min,Math.min(max,v))

/** All traffic shares one press budget. A maximum of two receipts may bunch after
 * ordinary network jitter; a stale or expired set cannot borrow that credit. */
export function playableTapRule(raw:TapRule):TapRule {
  const target=between(integer(raw.target,3),2,16)
  const minGapMs=between(integer(raw.minGapMs,130),75,360)
  const maxGapMs=between(integer(raw.maxGapMs,760),minGapMs*2,1800)
  const windowMs=between(integer(raw.windowMs,1850),(target-1)*minGapMs+Math.max(240,minGapMs),12000)
  return {target,minGapMs,maxGapMs,windowMs}
}

export function expiredTap(set:TapProgress,now:number):'tapGap'|'tapWindow'|null {
  if(set.mustTapBy<set.expiresAt&&now>=set.mustTapBy)return 'tapGap'
  return now>=set.expiresAt?'tapWindow':null
}

type TapResult=
  | {state:'partial';progress:TapProgress}
  | {state:'fast'}
  | {state:'failed';reason:'tapGap'|'tapWindow'}
  | {state:'complete';quality:number}

export function addTap(set:TapProgress|undefined,rule:TapRule,now:number):TapResult {
  if(!set)return {state:'partial',progress:{count:1,startedAt:now,expiresAt:now+rule.windowMs,
    lastTapAt:now,creditAt:now,mustTapBy:now+rule.maxGapMs}}
  const expired=expiredTap(set,now)
  if(expired)return {state:'failed',reason:expired}
  if(now-set.creditAt<rule.minGapMs)return {state:'fast'}
  const count=set.count+1
  if(count>=rule.target){
    // Faster sets can earn a small bonus across the entire interval.
    // Nothing scores for a fixed phase of the wall clock.
    const best=(rule.target-1)*rule.minGapMs
    const quality=between((rule.windowMs-(now-set.startedAt))/Math.max(1,rule.windowMs-best),0,1)
    return {state:'complete',quality}
  }
  return {state:'partial',progress:{...set,count,lastTapAt:now,
    creditAt:Math.max(now-rule.minGapMs,set.creditAt+rule.minGapMs),mustTapBy:now+rule.maxGapMs}}
}

export function clearPersonalTaps(p:PlayerState,unlock=true) {
  const a=p.pressSet
  if(unlock&&a?.lockOwned&&p.weightStation===a.id&&p.lastExercise!==a.id&&!p.pendingSync){
    p.weightStation=0
    p.weightLocked=false
  }
  if(a)p.pressSet=null
}

export function tapFeedback(reason:TapFailure,playerId:string,ids:{exerciseId?:number;objectId?:number}={}):GameEvent {
  return {type:'error',reason,playerId,...ids,message:reason==='tapEnergy'?'Не хватило энергии на повтор':
    reason==='tapGap'?'Длинная пауза • начните новую серию':'Время серии вышло • начните снова'}
}

export function cancelPersonalTaps(p:PlayerState,reason:TapFailure):GameEvent|undefined {
  const a=p.pressSet
  if(!a)return
  clearPersonalTaps(p)
  return tapFeedback(reason,p.id,a.kind==='train'?{exerciseId:a.id}:{objectId:a.id})
}

export function missedPersonalTaps(p:PlayerState,now:number):GameEvent|undefined {
  if(!p.pressSet)return
  const reason=expiredTap(p.pressSet,now)
  if(reason)return cancelPersonalTaps(p,reason)
}
