/** Server-only coordinator. Paired rooms have one training ledger and two personal diaries.
 * Neither reconnects nor snapshots issue rewards. Single-player RPG functions are unchanged. */
import type {GameAction,Muscle,PlayerState,RoomState,SaveData} from '../types'
import {LIFTABLES,MUSCLES} from './catalog'
import {TALENTS} from './content'
import {modifiers} from './formulas'
import {clamp,xpRequired} from './state'
import {rank} from './quests'

import {trainedLegacy} from './pair-body'

type Body=Record<Muscle,number>
const readBody=(p:PlayerState):Body=>Object.fromEntries(MUSCLES.map(k=>[k,p.stats[k]])) as Body
const sum=(body:Body)=>MUSCLES.reduce((a,k)=>a+body[k],0)
const physical=(['arms','legs','chest','back'] as const)
const spent=(talents:Record<string,number>)=>TALENTS.reduce((n,t)=>n+t.cost*clamp(talents[t.id]||0,0,t.max),0)
const credits=(level:number)=>Math.max(0,Math.min(100,level)-9)
const higher=(a:PlayerState,b:PlayerState)=>a.level>b.level||a.level===b.level&&a.xp>=b.xp?a:b
const groups=[...new Map(LIFTABLES.map(o=>[o.muscles.join(','),o.muscles])).entries()]
const levels=(p:PlayerState)=>({xp:p.xp,level:p.level,xpNext:p.xpNext,talents:{...p.talents},talentPoints:p.talentPoints,title:p.title})
function startup(data:SaveData){
  const room=data.room,w=room.world, players=room.players
  const body=players.map(readBody), strongest=sum(body[0])>=sum(body[1])?0:1, best=higher(players[0],players[1])
  const talents:Record<string,number>={}
  for(const t of TALENTS){
    const value=Math.max(...players.map(p=>clamp(p.talents[t.id]||0,0,t.max)))
    if(value)talents[t.id]=value
  }
  // Old purchases are not added into a spendable wallet: unlock union, budget of one real profile.
  const budget=Math.max(...players.map(p=>p.talentPoints+spent(p.talents)))
  if(!data.pairLegacy && (players.some(p=>p.level>1||p.xp>0||p.talentPoints||spent(p.talents)||p.totals.reps)))
    data.pairLegacy=Object.fromEntries(players.map(p=>[p.id,levels(p)]))
  w.pairProgress={version:1,base:{...body[strongest]},legacy:body,power:best.power,liftScores:{},specializations:[...new Set(players.flatMap(p=>p.spec?[p.spec]:[]))],budget,level:best.level,xp:best.xp,talents}
}
/** Called once on entry/accepted action/tick, before the existing atomic commit and acknowledgement. */
export function settlePair(data:SaveData,before?:RoomState,action?:GameAction,actorId?:string){
  const room=data.room, w=room.world, players=room.players
  if(!room.started||players.length!==2)return
  const reset=!!before&&before.world.prestige!==w.prestige
  if(reset||!w.pairProgress) startup(data)
  const g=w.pairProgress!
  const old=before?.world.pairProgress
  // The network clock ticks four times a second. No new loadout, expiry, work or milestone
  // means no need to evaluate the pair's full skill tree or all object profiles.
  if(old&&!reset&&g.combinedPower!==undefined&&g.combinedLiftScores&&(!action||action.type==='strain')&&w.eventId===before!.world.eventId&&w.gymLevel===before!.world.gymLevel
    &&w.friendship===before!.world.friendship&&players.every((p,i)=>{
      const v=before!.players[i]
      return v&&p.id===v.id&&p.level===v.level&&p.xp===v.xp&&p.lastRep===v.lastRep
        &&p.totals.reps===v.totals.reps&&physical.every(k=>p.stats[k]===v.stats[k])
        &&(p.abilityUntil>room.now)===(v.abilityUntil>before!.now)
    }))return
  if(old&&!reset){
    // Share newly earned physical work, not the two profiles' pre-update totals, and not
    // individual stamina/speed. Averaging the physical gain preserves two-person gate pacing.
    for(const k of physical){
      let gain=0
      for(const p of players){
        const prev=before!.players.find(v=>v.id===p.id)
        if(prev)gain+=Math.max(0,p.stats[k]-prev.stats[k])
      }
      g.base[k]=clamp(g.base[k]+gain/2,1,1e30)
    }
    const best=higher(players[0],players[1])
    g.budget+=Math.max(0,credits(best.level)-credits(g.level))
    g.level=best.level;g.xp=best.xp
    if(action?.type==='talent'||action?.type==='resetTalents'){
      const actor=players.find(p=>p.id===actorId)
      if(actor)g.talents={...actor.talents}
    }
  }
  for(const p of players){
    if(p.level!==g.level)p.title=rank(g.level)
    p.level=g.level;p.xp=g.xp;p.xpNext=xpRequired(g.level)
    p.talents={...g.talents};p.talentPoints=Math.max(0,g.budget-spent(g.talents))
  }
  // Evaluate real owned loadouts separately; a pair cannot stack both players' item sets.
  // Test each whole legacy body without summing or rewriting old careers.
  const opts:{power:number;body:Body;sum:number}[]=[]
  const earnedLegacy=trainedLegacy(g.base,g.legacy)
  const actual:typeof opts=[]
  players.forEach((p,i)=>{
    const b=modifiers(p,w,room.now)
    for(const body of [g.base,earnedLegacy[i]]){
      // Keep the full frozen raw body. Only real muscle equipment and explicit
      // power bonuses may increase the two players' strength projection.
      const raw=sum(body)
      const force=MUSCLES.reduce((n,k)=>n+body[k]*(1+(k==='speed'||k==='stamina'?0:b(k))),0)
      const power=clamp(force*(1+b('power')),1,1e32)
      const value={power,body,sum:raw};opts.push(value)
      if(body===earnedLegacy[i])actual.push(value)
    }
  })
  g.power=Math.max(...opts.map(o=>o.power));g.liftScores={}
  // A shared solo gate is a projection; counting that projection twice would mint
  // team strength when an old room contains one veteran and one newcomer.
  g.combinedPower=actual.reduce((n,v)=>n+v.power,0);g.combinedLiftScores={}
  for(const [key,muscles] of groups){
    const score=(o:typeof opts[number])=>o.power*(.78+.49*muscles.reduce((n,k)=>n+o.body[k],0)/o.sum)
    g.liftScores[key]=Math.max(...opts.map(score));g.combinedLiftScores[key]=actual.reduce((n,o)=>n+score(o),0)
  }
  for(const p of players)p.power=g.power
}
