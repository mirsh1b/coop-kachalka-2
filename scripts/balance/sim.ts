/**
 * Synthetic pair using the real reducer and simulated server clock, not a measured playthrough.
 * Walking, shopping and reading time are estimates. All unlocks come from actions, never clocks.
 */
import type {GameAction,GameEvent,PlayerState,RoomState,SaveData,Specialization} from '../../shared/types'
import {layout,stage} from '../../shared/world/layout'
import {settlePair} from '../../shared/rpg/pair'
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
  const go=(p:PlayerState,action:GameAction)=>{
    const distanceError=validateDistance(room,p,action)
    if(distanceError)throw Error('Geometry rejected '+JSON.stringify(action)+': '+distanceError)
    if(action.type==='lift')recoverTo(p,()=>objectPreview(p,action.objectId,w).energy)
    if(action.type==='train')recoverTo(p,()=>preview(p,action.exerciseId,action.load??1,w).energy)
    // Match rooms.ts: both have approached the anchor; accept places them on the shared stage.
    if(action.type==='accept'&&room.coop&&(room.coop.objectId||room.coop.kind==='push'||room.coop.kind==='carry'))takeSides(room)
    const previous=before()
    const out=applyAction(room,p.id,action,room.now)
    if(!out.ok)throw Error(mode+' / zone '+p.zone+' / '+JSON.stringify(action)+' @ '+minutes()+': '+out.message)
    if(shared)settlePair(data,previous,action,p.id)
    actions++
    friendshipAt[w.friendship]??=minutes()
    track(out.events)
    if(out.events.some(e=>e.perfect))perfect++
  }
  function scheduledRest(ms:number){
    const tired=room.players.filter(p=>p.maxEnergy-p.energy>=24)
    restTrip(tired,ms)
  }
  function pair(action:GameAction){
    advance(3000)
    const tired=room.players.filter(p=>p.energy<55)
    if(tired.length)restTrip(tired)
    if(action.type==='invite')for(const p of room.players)approach(p,'object',action.objectId)
    go(a,action);advance(1750);go(b,{type:'accept'});advance(3150)
    const c=room.coop!
    for(let i=0;i<80&&room.coop&&c.phase!=='won';i++){
      if(c.kind==='carry'||c.kind==='push')for(const p of room.players){
        const z=Math.min(stage.endZ,p.pos.z+1.5)
        if(!movePlayer(room,p,{zone:p.zone,pos:{...p.pos,z},anim:'walk',yaw:p.yaw},300))throw Error('Movement rejected')
      }
      go(a,{type:'rep'})
      if(!room.coop||c.phase as string==='won')break
      advance(120)
      if(!room.coop||c.phase as string==='won')break
      go(b,{type:'rep'})
      advance(830)
    }
    if(!room.coop||c.phase!=='won')throw Error('Incomplete co-op '+JSON.stringify(c))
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
          for(const p of room.players)go(p,{type:'lift',objectId:item,active:true})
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
      const gap=tuning.gap
      function trainWhenReady(p:PlayerState,i:number) {
        const action=input[i].action,exerciseId=action.exerciseId
        // Between the two clients' actions an event or temporary ability may expire.
        while(action.load>1&&!preview(p,exerciseId,action.load,w).available) action.load=action.load===3?2:1
        loadTotal+=action.load
        if(p===b&&catchUp(b,a)>0){catchUpReps++;maxCatchUp=Math.max(maxCatchUp,catchUp(b,a))}
        go(p,action)
      }
      trainWhenReady(a,0)
      advance(gap)
      if(skip)skipped++
      else trainWhenReady(b,1)
      if(!rounds&&!sets&&z.id===1)milestone('firstRep')
      advance(tuning.cadence-gap)
      rounds++
    }
    advance(tuning.travel)
    if(options.collectAll){
      for(const id of items){
        if(!room.players.every(p=>liftPower(p,id,w)>=LIFTABLES[id-1].required)){
          pair({type:'invite',objectId:id})
        }else{
          for(const p of room.players)approach(p,'object',id)
          for(const p of room.players)go(p,{type:'lift',objectId:id,active:true})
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
      for(const p of room.players)go(p,{type:'train',exerciseId:4,load:1,active:true})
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
  return {profile:mode,seed,restStops,minutes:campaignMinutes,byZone,features,actions,reps,energyWaitSec:Math.round(energyWait/1000),
    skipped,catchUpReps,maxCatchUp,splitReps,
    extraMinutes:Math.round((minutes()-campaignMinutes)*100)/100,
    peakGapSec:Math.round(longestGap/1000),friendshipAt,
    active,perfect,averageLoad:Math.round(loadTotal/reps*100)/100,friendship:w.friendship,gym:w.gymLevel,
    players:room.players.map(p=>({level:p.level,power:p.power,money:p.money,earned:p.totals.earned,purchases:p.totals.purchases,
      gear:p.inventory.length,sync:p.totals.sync,spec:p.spec,objects:Object.keys(p.totals.objects).length,stations:Object.keys(p.totals.exercises).length,talents:Object.keys(p.talents).length,achievements:p.achievements.length,quests:p.quests.completed.length}))}
}
