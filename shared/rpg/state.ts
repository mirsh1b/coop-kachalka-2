import type { GameAction,RpgPlayer,RpgWorld } from './types'

export const xpRequired = (level:number) => level>=100 ? 0 : level===1 ? 180 : level===2 ? 520 : level<15 ? 980 : 650+Math.round(4.5*level)
export const friendshipRequired = (level:number) => level>=30 ? 0 : 30+12*level
export function createPlayerProgress():RpgPlayer {
  return {
    stats:{arms:1,legs:1,chest:1,back:1,stamina:1,speed:1,mass:48,recovery:3.9,multiplier:1,luck:.01,critChance:.04,critMultiplier:1.55},
    level:1,xp:0,xpNext:xpRequired(1),money:0,energy:100,maxEnergy:100,power:6,
    talentPoints:0,talents:{},equipment:{},inventory:[],spec:null,pet:null,pets:{},quests:{completed:[]},achievements:[],title:'Две спички',
    record:0,combo:0,totals:{reps:0,workouts:0,lifted:0,earned:0,assists:0,sync:0,purchases:0,bestCombo:0,
      coopLifts:0,crits:0,perfect:0,records:0,contests:0,exercises:{},objects:{},personal:{}},
    fatigue:{},exertionUntil:0,resting:null,restAssistUntil:0,restAssistFrom:0,cardio:null,cardioMs:0,stationWeights:{},weightStation:0,weightLocked:false,lastWeight:0,pendingSync:null,lastRep:0,lastExercise:0,lastLoad:0,lastObject:0,lastActivity:0,
    abilityUntil:0,abilityReady:0,supportReady:0,boostedUntil:0,lastSync:0
  }
}
export function createRoomProgress(seed=0x48657261):RpgWorld {
  return {
    unlocked:1,completed:[],friendship:1,friendshipXp:0,teamRecords:{},gymLevel:1,fund:0,playTime:0,lastTick:0,
    won:false,wonAt:0,eventId:0,eventUntil:0,nextEvent:360000,teamReps:0,coopLifts:0,prestige:0,
    championship:false,mars:false,divineSync:false,unionUntil:0,unionReady:0,bestScores:{},prestigeVote:null,
    seed:(seed>>>0)||0x48657261
  }
}

/** Xorshift state is saved with the world; neither critical rolls nor drops are accepted from the client. */
export function roll(w:RpgWorld) {
  let x=w.seed|0
  x^=x<<13; x^=x>>>17; x^=x<<5
  w.seed=(x>>>0)||0x48657261
  return w.seed/4294967296
}

const noArgs = new Set(['cardioStart','cardioStep','cardioStop','accept','cancel','stop','assist','share','boost','ability','union','teleport','rest',
  'marathon','push','resetTalents','upgradeGym','prestige','cancelPrestige'])
const whole=(v:unknown,min:number,max:number):v is number => typeof v==='number' && Number.isSafeInteger(v) && v>=min && v<=max
const key=(v:unknown):v is string => typeof v==='string' && /^[a-z][A-Za-z0-9_-]{0,40}$/.test(v)
export function isGameAction(value:unknown):value is GameAction {
  if(!value||typeof value!=='object'||Array.isArray(value)) return false
  const a=value as Record<string,unknown>
  if(!Object.hasOwn(a,'type') || typeof a.type!=='string') return false
  const fields=Object.keys(a)
  const only=(...args:string[])=> fields.every(k=>k==='type'||args.includes(k))
  if(noArgs.has(a.type)) return fields.length===1
  switch(a.type){
    case 'rep': return only('startsAt') && (a.startsAt===undefined||whole(a.startsAt,1,Number.MAX_SAFE_INTEGER))
    case 'spotTap': return only('startsAt') && whole(a.startsAt,1,Number.MAX_SAFE_INTEGER)
    case 'train': return only('exerciseId','load','active') && whole(a.exerciseId,1,18)
      && (a.load===undefined||whole(a.load,1,3)) && (a.active===undefined||typeof a.active==='boolean')
    case 'lift': return only('objectId','active') && whole(a.objectId,1,60) && (a.active===undefined||typeof a.active==='boolean')
    case 'setWeight': return only('exerciseId','weight')&&whole(a.exerciseId,1,18)&&Object.hasOwn(a,'weight')
      &&(a.weight===null||typeof a.weight==='number'&&Number.isFinite(a.weight)&&a.weight>=.1)
    case 'strain': case 'invite': return only('objectId') && whole(a.objectId,1,60)
    case 'travel': return only('zone') && whole(a.zone,0,12)
    case 'buy': case 'equip': case 'unequip': case 'sell': return only('itemId') && key(a.itemId)
    case 'talent': return only('talentId') && key(a.talentId)
    case 'specialize': return only('spec') && key(a.spec) && ['builder','lifter','athlete','runner','lucky','coach'].includes(a.spec)
    case 'pet': return only('petId') && key(a.petId)
    case 'donate': return only('amount') && whole(a.amount,1,1e12)
    case 'contest': return only('contestId') && whole(a.contestId,1,6)
    default:return false
  }
}
export const clamp=(n:number,min:number,max:number)=>Number.isFinite(n)?Math.min(max,Math.max(min,n)):min
export const safeAmount=(n:number)=>Math.floor(clamp(n,0,Number.MAX_SAFE_INTEGER))
export const effort=(now:number)=>1-Math.abs(1-2*(now%2100)/2100)
const suffix=['','K','M','B','T','Qa','Qi','Sx','Sp','Oc','No','Dc']
export function fmt(n:number):string {
  if(!Number.isFinite(n)) return '0'
  const a=Math.abs(n)
  let i=Math.min(suffix.length-1,Math.floor(Math.log10(Math.max(a,1))/3))
  let v=a/1000**i
  const rounded=(x:number)=>Number(x.toFixed(x<10?2:x<100?1:0))
  if(rounded(v)>=1000 && i<suffix.length-1){v/=1000;i++}
  return (n<0?'−':'')+String(rounded(v)).replace('.',',')+suffix[i]
}

/** Compact numbers may coincide just below a real gate. State the actual shortfall then. */
export function powerGateReason(current:number,required:number):string {
  const have=fmt(current),limit=fmt(required)
  if(current<required&&have===limit){
    const missing=fmt(required-current)
    return 'Мощь команды • '+(missing==='0'?'чуть не хватает':'не хватает '+missing)+' до '+limit
  }
  return 'Мощь команды '+have+' / '+limit
}
