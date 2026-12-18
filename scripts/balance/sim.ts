/**
 * Synthetic pair using the real reducer and simulated server clock, not a measured playthrough.
 * Walking, shopping and reading time are estimates. All unlocks come from actions, never clocks.
 * Each manual tap is scheduled separately and validated by the production action reducer.
 * Pickup and training choices recover honestly from temporary changes in working capacity.
 */
import type {GameAction,GameEvent,PlayerState,RoomState,SaveData,Specialization} from '../../shared/types'
import {layout,stage} from '../../shared/world/layout'
import {settlePair} from '../../shared/rpg/pair'
import {coopTapRule, type TapRuleConfig} from '../../shared/rpg/hardcore-tuning'
import {validateDistance,takeSides,movePlayer} from '../../server/input'
import {applyAction,createPlayerProgress,createRoomProgress,tick,preview,teamPower,price,updatePower,
  EXERCISES,GEAR,TALENTS,ZONES,LIFTABLES,QUESTS,ACHIEVEMENTS,gymCost,liftPower,catchUp,objectPreview,restRecoveryPerSecond,movement,specCost} from '../../shared/rpg'

export const profiles={
  beginner:{cadence:1030,active:.12,load:2,rest:7300,set:24,menu:12000,gap:585,gear:1,travel:19500},
  regular:{cadence:1090,active:.38,load:2,rest:6500,set:28,menu:9500,gap:310,gear:2,travel:14500},
  optimizer:{cadence:1005,active:.82,load:3,rest:4700,set:34,menu:8100,gap:140,gear:3,travel:11000}
} as const
export type Profile=keyof typeof profiles
const classes: Record<Profile,[Specialization,Specialization]>={
  beginner:['athlete','lucky'], regular:['builder','coach'], optimizer:['lifter','runner']
}
export function makePair():RoomState{
  return {code:'SIM123',now:1_000_000,tick:0,started:true,world:createRoomProgress(),coop:null,
    players:['Толя','Оля'].map((name,i)=>({
      ...createPlayerProgress(),name,id:'p'+i,online:true,ready:true,zone:1,anim:'idle',yaw:0,
      pos:{x:i?1:-1,y:0,z:4},look:{shirt:'',skin:'',hair:'',shoes:'',style:0,face:0,accessory:0}
    }))}
}
export interface SimulationOptions {
  specs?:readonly [Specialization,Specialization]
  partnerSkipsEvery?:number
  separateEverySet?:number
  collectAll?:boolean
  noUpgrades?:boolean
  sharedProgress?:boolean
  tapRates?:readonly [number,number]
  /** Optional, simulation-only JSON observation: never expose a mutable game state to a probe. */
  checkpoint?:(stage:'beforeGate'|'afterGate'|'postgame',zone:number,state:string)=>void
}
export function simulate(mode:Profile,seed=2761,options:SimulationOptions={}) {
  const room=makePair(),w=room.world, [a,b]=room.players, tuning=profiles[mode]
  const shared=options.sharedProgress!==false
  const data:SaveData={version:1,room,slots:{}}
  const before=()=>shared?({...room,world:{...w},players:room.players.map(p=>({...p,stats:{...p.stats},totals:{...p.totals}}))}):undefined
  if(shared)settlePair(data)

  const minutes=()=>Math.round(w.playTime/600)/100
  const byZone:number[]=[], features:Record<string,number>={}
  let energyWait=0,restStops=0, actions=0, perfect=0, active=0, loadTotal=0
  let skipped=0,catchUpReps=0,maxCatchUp=0,splitReps=0
  let taps=0,plannedTaps=0,hardSets=0,teamSets=0,hardActiveMs=0,replans=0
  const rates=options.tapRates??([mode==='beginner'?2.5:mode==='regular'?3.5:5,mode==='beginner'?2.5:mode==='regular'?3.5:5] as const)
  const plan=(rule:TapRuleConfig|null,index:number)=>{
    if(!rule)return [0]
    const rate=rates[index]
    const delay=Math.max(rule.minGapMs+1,Math.round(1000/rate))
    const series=Array.from({length:rule.target},(_,i)=>i*delay)
    if(delay>rule.maxGapMs||series.at(-1)!>=rule.windowMs)
      throw Error('Input pace cannot fit '+rate+' cps in '+JSON.stringify(rule))
    return series
  }
  const counts=(steps:number[],team=false)=>{
    plannedTaps+=steps.length
    if(steps.length>1){if(team)teamSets++;else hardSets++;hardActiveMs+=steps.at(-1)!}
  }
  let lastReward=0,longestGap=0
  const friendshipAt:Record<number,number>={1:0}
  const markReward=()=>{
    longestGap=Math.max(longestGap,w.playTime-lastReward)
    lastReward=w.playTime
  }
  const routes=ZONES.map(z=>layout(z.id))
  function approach(p:PlayerState,kind:'exercise'|'object',id:number){
    const target=routes[p.zone-1].find(v=>v.id===String(id)&&(kind==='exercise'?v.kind==='exercise':v.kind==='coop'||v.kind==='lift'))
    if(!target)throw Error('Missing anchor '+p.zone+'/'+kind+'/'+id)
    const offset=target.x<0?1.2:-1.2
    p.pos={x:target.x+offset,y:0,z:target.z+(p===a?.46:-.46)}
  }
  const track=(events:GameEvent[])=>{
    if(events.some(e=>(!e.playerId||e.playerId===a.id)&&['level','reward','record','achievement','quest','buy','event','unlock','victory'].includes(e.type)))markReward()
  }
  let rng=seed
  w.seed=seed
  const random=()=>{rng=(Math.imul(rng,1664525)+1013904223)>>>0;return rng/4294967296}
  const milestone=(key:string)=>{features[key]??=minutes()}
  const advance=(ms:number)=>{
    for(let rest=Math.ceil(ms);rest>0;){
      const step=Math.min(2500,rest); rest-=step
      const previous=before()
      room.now+=step
      track(tick(room,room.now))
      if(shared)settlePair(data,previous)
    }
  }
  function restTrip(group:readonly PlayerState[],allowance=0){
    const travelers=group.flatMap(p=>{
      if(p.energy>=p.maxEnergy)return []
      const a=routes[p.zone-1]?.find(anchor=>anchor.kind==='rest')??layout(p.zone).find(anchor=>anchor.kind==='rest')
      if(!a)return []
      const distance=Math.max(0,Math.hypot(a.x-p.pos.x,a.z-p.pos.z)-1.5)
      const outward=Math.ceil(distance*1.12/(4.2*movement(p,w).speed)*1000)+350
      return [{p,pos:{...p.pos},a,outward}]
    })
    if(!travelers.length){if(allowance)advance(allowance);return}
    const route=Math.max(...travelers.map(t=>t.outward))
    if(allowance>0&&allowance<=route*2+250){advance(allowance);return}
    advance(route)
    for(const {p,a} of travelers){
      p.pos={x:a.x+1.5,y:0,z:a.z}
      if(p.energy<p.maxEnergy)go(p,{type:'rest'})
    }
    const wait=allowance?allowance-2*route:
      Math.max(100,...travelers.map(({p})=>Math.ceil((p.maxEnergy-p.energy)/restRecoveryPerSecond(p,w,room.now)*1000)+80))
    advance(wait)
    for(const {p,pos} of travelers){if(p.resting)go(p,{type:'rest'});p.pos=pos}
    advance(route);restStops+=travelers.length
    if(!allowance)energyWait+=route*2+wait
  }
  function recoverTo(p:PlayerState,cost:()=>number){
    if(p.energy>=cost())return
    const buddy=p===a?b:a
    restTrip(buddy.zone===p.zone&&buddy.energy<buddy.maxEnergy*.67?[p,buddy]:[p])
    if(p.energy<cost())restTrip([p])
  }
  const go=(p:PlayerState,action:GameAction,tolerant=false)=>{
    const distanceError=validateDistance(room,p,action)
    if(distanceError)throw Error('Geometry rejected '+JSON.stringify(action)+': '+distanceError)
    if(action.type==='lift')recoverTo(p,()=>objectPreview(p,action.objectId,w).energy)
    if(action.type==='train')recoverTo(p,()=>preview(p,action.exerciseId,action.load??1,w).energy)
    // Match rooms.ts: both have approached the anchor; accept places them on the shared stage.
    if(action.type==='accept'&&room.coop&&(room.coop.objectId||room.coop.kind==='push'||room.coop.kind==='carry'))takeSides(room)
    const previous=before()
    if(action.type==='train'||action.type==='lift'||action.type==='rep'||action.type==='strain')taps++
    const out=applyAction(room,p.id,action,room.now)
    if(!out.ok){
      if(tolerant)return out
      throw Error(mode+' / zone '+p.zone+' / '+JSON.stringify(action)+' @ '+minutes()+': '+out.message)
    }
    if(shared)settlePair(data,previous,action,p.id)
    actions++
    friendshipAt[w.friendship]??=minutes()
    track(out.events)
    if(out.events.some(e=>e.perfect))perfect++
    return out
  }
  function soloObject(id:number){
    for(const p of room.players){
      if(liftPower(p,id,w)<LIFTABLES[id-1].required)return false
      recoverTo(p,()=>objectPreview(p,id,w).energy)
      const before=p.totals.objects[id]??0
      let first=0
      if(p.lastRep||p.totals.reps)advance(Math.max(0,p.lastRep+objectPreview(p,id,w).cooldown-room.now))
      if(liftPower(p,id,w)<LIFTABLES[id-1].required)return false
      const steps=plan(objectPreview(p,id,w).pressRule,p===a?0:1)
      counts(steps)
      {
        for(const t of steps){
          advance(t-first);first=t
          if(liftPower(p,id,w)<LIFTABLES[id-1].required){go(p,{type:'stop'});replans++;return false}
          const x=go(p,{type:'lift',objectId:id,active:true},true)
          if(!x.ok){replans++;return false}
          if((p.totals.objects[id]??0)>before)break
        }
      }
      if((p.totals.objects[id]??0)<=before)return false
    }
    return true
  }
  function scheduledRest(ms:number){
    const tired=room.players.filter(p=>p.maxEnergy-p.energy>=24)
    restTrip(tired,ms)
  }
  function pair(action:GameAction){
    advance(3000)
    const tired=room.players.filter(p=>p.energy<Math.min(p.maxEnergy*.72,83))
    if(tired.length)restTrip(tired)
    if(action.type==='invite')for(const p of room.players)approach(p,'object',action.objectId)
    go(a,action);advance(1750);go(b,{type:'accept'});advance(3150)
    const c=room.coop!
    const gate=c.objectId?LIFTABLES[c.objectId-1].required:ZONES[(c.zone||w.unlocked)-1].required
    const rule=c.tapRule??coopTapRule(c.kind,c.contestId,c.zone,teamPower(room)/gate,c.objectId||undefined)
    for(let i=0;i<80&&room.coop&&c.phase!=='won';i++){
      if(c.kind==='carry'||c.kind==='push')for(const p of room.players){
        const z=Math.min(stage.endZ,p.pos.z+1.5)
        if(!movePlayer(room,p,{zone:p.zone,pos:{...p.pos,z},anim:'walk',yaw:p.yaw},300))throw Error('Movement rejected')
      }
      const aa=plan(rule,0),bb=plan(rule,1)
      // A relay uses one baton: the other athlete starts the next full series.
      const stagger=c.contestId===3?aa.at(-1)!+125:mode==='beginner'?280:mode==='regular'?165:105
      counts(aa,true);counts(bb,true)
      const packets=[
        ...aa.map(t=>({t,p:a})),
        ...bb.map(t=>({t:t+stagger,p:b})),
      ].sort((x,y)=>x.t-y.t)
      let at=0
      for(const packet of packets){
        advance(packet.t-at);at=packet.t
        if(!room.coop||c.phase as string==='won')break
        const rep={type:'rep',startsAt:c.startsAt} as const
        go(packet.p,rep)
      }
      // Full successes (not micros) start a small individual recovery interval.
      advance(675 + Math.max(0,stagger+bb.at(-1)!-at))
      if(c.contestId===3)advance(100)
    }
    if(!room.coop||c.phase!=='won')throw Error('Incomplete co-op '+JSON.stringify({zone:c.zone,kind:c.kind,contest:c.contestId,target:c.target,progress:c.progress,reps:c.reps,started:c.startsAt,now:room.now,energy:room.players.map(p=>p.energy),rates}))
    advance(c.kind==='earth'?8200:3400)
  }
  function upgrade(p:PlayerState,index:number){
    if(options.noUpgrades)return
    const choices=GEAR.filter(g=>g.zone===p.zone && g.level<=p.level && !p.inventory.includes(g.id))
    const have=p.inventory.filter(id=>GEAR.find(g=>g.id===id)?.zone===p.zone).length
    const item=choices[0]
    if(have<tuning.gear&&item&&price(p,item,w)<=p.money){
      go(p,{type:'buy',itemId:item.id})
      if(p.equipment[item.slot]!==item.id)go(p,{type:'equip',itemId:item.id})
      milestone('purchase')
    }
    const ids=mode==='optimizer'?[0,1,2,4,3]:[1,0,2,3,4]
    for(const i of ids){
      const t=TALENTS.find(v=>v.id.startsWith('t'+i+'-')&&!p.talents[v.id]&&p.talentPoints>=v.cost&&(!v.requires||p.talents[v.requires]))
      if(t){go(p,{type:'talent',talentId:t.id});milestone('talent');break}
    }
    const wanted=(options.specs??classes[mode])[index]
    if(w.unlocked>=3&&p.level>=15&&!p.spec&&p.money>=specCost(p,w,wanted)){
      go(p,{type:'specialize',spec:wanted});milestone('spec')
    }
    if(p.pet)milestone('pet')
    if(p.spec&&p.abilityReady<=room.now&&mode!=='beginner')go(p,{type:'ability'})
    if(p===a&&gymCost(w)>0&&w.fund>=gymCost(w))go(p,{type:'upgradeGym'})
  }
  tick(room,room.now)
  advance(15000)
  for(const z of ZONES){
    if(w.unlocked!==z.id)throw Error('Missed gate '+z.id)
    if(z.id>1){
      for(const p of room.players)go(p,{type:'travel',zone:z.id})
      advance(tuning.travel)
    }
    let rounds=0,sets=0
    const items=new Set(z.objects.slice(0,-1))
    // Do not assume the temporary event/powerlifter boost will last through travel + confirmation.
    const permanent=()=>{
      const world={...w,eventId:0,unionUntil:0,pairProgress:w.pairProgress&&structuredClone(w.pairProgress)}
      const players=room.players.map(v=>{
        const copy={...v,abilityUntil:0}
        updatePower(copy,world)
        return copy
      })
      const copy={...room,world,players}
      if(shared)settlePair({version:1,room:copy,slots:{}})
      return teamPower(copy)
    }
    while(permanent()<z.required*1.03||Math.min(a.power,b.power)<z.required*.19){
      if(rounds>3500)throw Error('No progress '+z.id)
      if(rounds&&rounds%tuning.set===0){
        sets++
        scheduledRest(tuning.rest)
        const item=[...items].find(id=>room.players.every(p=>liftPower(p,id,w)>=LIFTABLES[id-1].required))
        if(item){
          for(const p of room.players)approach(p,'object',item)
          if(!soloObject(item))pair({type:'invite',objectId:item})
          items.delete(item)
          advance(tuning.menu)
        }
        if(z.id===1&&sets===3){pair({type:'invite',objectId:1});milestone('coop')}
        room.players.forEach(upgrade)
      }
      const chosen=z.exercises[sets%z.exercises.length]
      const sync=EXERCISES[chosen-1].mechanic==='sync'
      const split=!sync&&options.separateEverySet&&sets%options.separateEverySet===0
      const skip=!sync&&options.partnerSkipsEvery&&(rounds+1)%options.partnerSkipsEvery===0
      if(split)splitReps++
      const input=room.players.map(p=>{
        const exerciseId=split&&p===b ? z.exercises.filter(x=>EXERCISES[x-1].mechanic!=='sync'&&x!==chosen).at(-1)! : chosen
        const ex=EXERCISES[exerciseId-1]
        approach(p,'exercise',exerciseId)
        p.anim=ex.mechanic==='move'?'walk':'idle'
        let load:1|2|3=mode==='beginner'&&z.id<3?1:tuning.load
        while(load>1&&(!preview(p,exerciseId,load,w).available||p.energy<20))load=load===3?2:1
        const manual=random()<tuning.active;if(manual)active++
        return {action:{type:'train' as const,exerciseId,load,active:manual}}
      })
      const needs=input.some(({action},i)=>room.players[i].energy<preview(room.players[i],action.exerciseId,action.load,w).energy)
      if(needs)restTrip(room.players.filter(p=>p.energy<p.maxEnergy*.8))
      const start=room.now
      const clients=room.players.flatMap((p,i)=>{
        if(i===1&&skip){skipped++;return []}
        const action=input[i].action
        return [{p,i,action,at:start+(i===0?0:tuning.gap),count:0,done:false,replans:0,wasTap:false,
          scheduled:0,baseline:p.totals.exercises[action.exerciseId]??0}]
      })
      for(let attempts=0;clients.some(c=>!c.done);attempts++){
        if(attempts>45)throw Error('Working set retry loop '+JSON.stringify(clients.map(c=>({id:c.action.exerciseId,done:c.done,at:c.at,count:c.count,last:c.p.lastRep,r:c.p.pressSet,e:c.p.energy}))))
        const c=clients.filter(x=>!x.done).sort((a,b)=>a.at-b.at)[0]!
        const {p,action}=c
        advance(Math.max(0,c.at-room.now))
        const basis=()=>preview(p,action.exerciseId,action.load,w)
        if(!basis().available){
          // A temporary ability can expire between opening the panel and
          // clicking; release the old window and take an attainable plate.
          if(p.pressSet)go(p,{type:'stop'},true)
          do{if(action.load>1)action.load=action.load===3?2:1;else break}while(!basis().available)
          replans++;c.replans++;c.count=0
          if(!basis().available)throw Error('No base plate after loss of buff, exercise '+action.exerciseId)
        }
        if(c.count===0&&!p.pendingSync){
          if(p.lastRep||p.totals.reps){
            const ready=p.lastRep+basis().cooldown
            if(room.now<ready){c.at=ready;continue}
          }
          const info=basis()
          if(p.energy<info.energy){
            recoverTo(p,()=>basis().energy)
          }
          if(p.energy<info.energy)throw Error('Rest failed for working weight '+info.weight)
          const path=plan(info.pressRule,c.i)
          counts(path)
          c.scheduled=path.at(-1)!
          c.wasTap=path.length>1
          loadTotal+=action.load
          if(p===b&&catchUp(b,a)>0){catchUpReps++;maxCatchUp=Math.max(maxCatchUp,catchUp(b,a))}
        }
        if(p.pendingSync?.exerciseId===action.exerciseId){c.done=true;continue}
        const x=go(p,{...action,active:c.wasTap||action.active},true)
        if(!x.ok){
          if(++c.replans>4)throw Error(x.message)
          replans++;c.at=room.now+375;c.count=0
          continue
        }
        c.count++
        if((p.totals.exercises[action.exerciseId]??0)>c.baseline||p.pendingSync?.exerciseId===action.exerciseId){
          c.done=true;continue
        }
        // A fumbled burst gives no progress and starts a new public request
        // next time. Input timing is based on raw physical taps, not a credit grant.
        if(!p.pressSet){replans++;c.count=0}
        const debounce=p.pressSet?.minGapMs??basis().pressRule?.minGapMs??105
        c.at=room.now+Math.max(debounce+1,Math.round(1000/rates[c.i]))
      }
      if(!rounds&&!sets&&z.id===1)milestone('firstRep')
      const longest=Math.max(0,...clients.map(v=>v.scheduled))
      advance(Math.max(0,Math.ceil(start+tuning.cadence+longest-room.now)))
      rounds++
    }
    advance(tuning.travel)
    if(options.collectAll){
      for(const id of items){
        if(!room.players.every(p=>liftPower(p,id,w)>=LIFTABLES[id-1].required)){
          pair({type:'invite',objectId:id})
        }else{
          for(const p of room.players)approach(p,'object',id)
          if(!soloObject(id))pair({type:'invite',objectId:id})
          advance(tuning.menu)
        }
      }
    }
    if(z.id===5){pair({type:'contest',contestId:6});milestone('champion')}
    if(z.id===12&&!w.mars){pair({type:'invite',objectId:59});milestone('mars')}
    options.checkpoint?.('beforeGate',z.id,JSON.stringify(room))
    pair({type:'invite',objectId:z.challenge})
    byZone.push(minutes())
    options.checkpoint?.('afterGate',z.id,JSON.stringify(room))
  }
  const campaignMinutes=minutes()
  if(options.collectAll){
    // Isolate optional postgame time. No gifts, fixture money or state writes: make up missing
    // side objectives using earned currency, real gym actions and unlocked stations.
    const buy=(p:PlayerState,itemId:string)=>{
      if(!p.inventory.includes(itemId))go(p,{type:'buy',itemId})
    }
    for(const p of room.players){
      for(const z of ZONES){
        let count=p.inventory.filter(id=>GEAR.some(g=>g.id===id&&g.zone===z.id)).length
        for(const gear of GEAR.filter(g=>g.zone===z.id&&!p.inventory.includes(g.id))){
          if(count>=3)break
          buy(p,gear.id);count++
        }
      }
      for(const g of GEAR.filter(g=>g.zone===1)){
        if(!p.equipment[g.slot]){
          buy(p,g.id)
          if(p.equipment[g.slot]!==g.id)go(p,{type:'equip',itemId:g.id})
        }
      }
    }
    while(w.gymLevel<10){
      const amount=gymCost(w)-w.fund
      if(amount>0)go(a,{type:'donate',amount})
      go(a,{type:'upgradeGym'})
    }
    for(const p of room.players)approach(p,'exercise',4)
    for(let i=0;i<60;i++){
      advance(1500)
      for(const p of room.players){
        const t=plan(preview(p,4,1,w).pressRule,p===a?0:1)
        counts(t)
        let at=0
        for(const dt of t){advance(dt-at);at=dt;go(p,{type:'train',exerciseId:4,load:1,active:true})}
      }
      if(i%20===0)for(const p of room.players)go(p,{type:'assist'})
    }
    for(const p of room.players) {
      if(p.achievements.length<60||p.quests.completed.length<80){
        const missing=(awaiting:readonly {id:string}[],done:string[])=>awaiting.filter(t=>!done.includes(t.id)).map(t=>t.id)
        throw Error('Collection gaps: '+JSON.stringify({quests:missing(QUESTS,p.quests.completed),achievements:missing(ACHIEVEMENTS,p.achievements)}))
      }
    }
  }
  const reps=room.players.reduce((n,p)=>n+p.totals.reps,0)
  if(!w.won||w.completed.length!==12||!w.divineSync)throw Error('No victory')
  options.checkpoint?.('postgame',12,JSON.stringify(room))
  return {profile:mode,seed,rates,live:true,taps,plannedTaps,hardSets,teamSets,replans,hardActiveSec:Math.round(hardActiveMs/1000),restStops,minutes:campaignMinutes,byZone,features,actions,reps,energyWaitSec:Math.round(energyWait/1000),
    skipped,catchUpReps,maxCatchUp,splitReps,
    extraMinutes:Math.round((minutes()-campaignMinutes)*100)/100,
    peakGapSec:Math.round(longestGap/1000),friendshipAt,
    active,perfect,averageLoad:Math.round(loadTotal/reps*100)/100,friendship:w.friendship,gym:w.gymLevel,
    players:room.players.map(p=>({level:p.level,power:p.power,money:p.money,earned:p.totals.earned,purchases:p.totals.purchases,
      gear:p.inventory.length,sync:p.totals.sync,spec:p.spec,objects:Object.keys(p.totals.objects).length,stations:Object.keys(p.totals.exercises).length,talents:Object.keys(p.talents).length,achievements:p.achievements.length,quests:p.quests.completed.length}))}
}
