/**
 * Run after npm run build: node --import tsx tests/network/production.ts
 * Add --extended for timed co-op modes, --all-zones for every campaign gate on accelerated saves,
 * and --all-contests for all six tournament formats (~65 s including the one-minute round).
 * Only disposable rooms on a random loopback port. No production save directory, seeds or debug routes.
 */
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { setTimeout as sleep } from 'node:timers/promises'
import { io, type Socket } from 'socket.io-client'
import { RoomStore } from '../../server/persistence'
import type { ClientEvents, ServerEvents, GameAction, Handshake, Ticket, RoomState, PlayerState } from '../../shared/types'
import { ZONES, PETS, gymCost } from '../../shared/rpg'
import { layout } from '../../shared/world/layout'
import { createFixture } from './fixture'

type Client=Socket<ServerEvents,ClientEvents>
type Peer={socket:Client;ticket:Ticket;room:RoomState}
const clients:Client[]=[]
const couch=createFixture(1),earth=createFixture(12)
const store=new RoomStore(couch.saveDir)
store.commit(new RoomStore(earth.saveDir).load(earth.code)!)
let child:ReturnType<typeof spawn>|undefined
let url=''
async function boot(extra:string[] = []) {
  const proc=spawn(process.execPath,['dist-server/index.js',...extra],{
    env:{...process.env,PORT:'0',HOST:'127.0.0.1',SAVE_DIR:couch.saveDir,NODE_ENV:'production'},
    stdio:['ignore','pipe','inherit']
  })
  child=proc
  url=await new Promise<string>((resolve,reject)=>{
    const timer=setTimeout(()=>reject(new Error('Server did not start')),7000)
    proc.once('exit',()=>{clearTimeout(timer);reject(new Error('Server stopped before listening'))})
    proc.stdout.on('data',data=>{
      const match=String(data).match(/http:\/\/127\.0\.0\.1:\d+/)
      if (match) {clearTimeout(timer);resolve(match[0])}
    })
  })
  assert.equal((await fetch(url+'/healthz')).status,200)
  const html=await (await fetch(url)).text()
  assert.match(html,/id="game"/)
  const entry=html.match(/src="(\/assets\/[^"]+\.js)"/)?.[1]
  assert.ok(entry)
  assert.equal((await fetch(url+entry)).status,200)
  for (const path of ['/saves/'+couch.code+'.ggsave','/@vite/client','/src/main.ts','/tests/game/fixture.ts']) {
    assert.equal((await fetch(url+path)).status,404,path+' must not be served by production')
  }
}
async function stop() {
  for (const socket of clients.splice(0)) socket.disconnect()
  if (child && child.exitCode===null && !child.signalCode) {
    const exited=once(child,'exit')
    child.kill('SIGTERM')
    await exited
  }
  child=undefined
}
async function open() {
  const socket:Client=io(url,{forceNew:true,reconnection:false,transports:['websocket']})
  clients.push(socket)
  await new Promise<void>((resolve,reject)=>{
    socket.once('connect',resolve)
    socket.once('connect_error',reject)
  })
  return socket
}
async function enter(req:Handshake) {
  const socket=await open()
  const response=await socket.timeout(2500).emitWithAck('enter',req)
  if (!response.ok) throw new Error(response.message)
  const peer:Peer={socket,ticket:response.ticket,room:response.room}
  socket.on('snapshot',r=>{peer.room=r})
  socket.on('patch',patch=>{
    if(patch.coop!==undefined)peer.room.coop=patch.coop
    for(const delta of patch.players??[])Object.assign(peer.room.players.find(p=>p.id===delta.id)!,delta)
    peer.room.now=patch.now
  })
  return peer
}
const resume=(t:Ticket)=>enter({op:'resume',code:t.code,token:t.token})
const command=(p:Peer,action:GameAction)=>p.socket.timeout(2500).emitWithAck('command',
  {seq:++p.ticket.seq,cmd:{op:'action',action}})
async function act(p:Peer,action:GameAction) {
  const response=await command(p,action)
  if (!response.ok) throw new Error(action.type+' • '+response.message)
}
const inspect=(p:Peer)=>store.load(p.ticket.code)!.room

async function walk(peers:Peer[],zone:number,from:[number,number][],to:[number,number][],step=.55) {
  const length=Math.max(...to.map(([x,z],i)=>Math.hypot(x-from[i][0],z-from[i][1])))
  const steps=Math.ceil(length/step)
  for (let k=1;k<=steps;k++) {
    await sleep(100)
    for (const [i,p] of peers.entries()) {
      const x=from[i][0]+(to[i][0]-from[i][0])*k/steps
      const z=from[i][1]+(to[i][1]-from[i][1])*k/steps
      p.socket.emit('move',{zone,pos:{x,y:0,z},yaw:0,anim:'run'})
    }
  }
  await Promise.all(peers.map(p=>p.socket.timeout(2000).emitWithAck('pingTime')))
}
async function freshPair() {
  const a=await enter({op:'create',name:'Матвей'})
  const b=await enter({op:'join',code:a.ticket.code,name:'Вика'})
  const guest=await open()
  const third=await guest.timeout(2000).emitWithAck('enter',{op:'join',code:a.ticket.code,name:'Лишний'})
  assert.equal(third.ok,false)
  const pair=[a,b]
  for (const p of pair) {
    const r=await p.socket.timeout(2000).emitWithAck('command',{seq:++p.ticket.seq,cmd:{op:'ready',value:true}})
    assert.ok(r.ok)
  }
  await walk(pair,1,[[-1,4],[1,4]],[[-2,3],[-2,5]])
  await Promise.all(pair.map(p=>act(p,{type:'train',exerciseId:1})))
  const trained=inspect(a)
  assert.ok(trained.players.every(p=>p.totals.sync>0 && p.stats.arms>1 && p.money>0))
  await walk(pair,1,[[-2,3],[-2,5]],[[1,2],[1,5.7]])
  await walk(pair,1,[[1,2],[1,5.7]],[[6.6,2.4],[6.5,4.6]])
  await act(a,{type:'lift',objectId:1})
  assert.equal(inspect(a).players[0].totals.objects[1],1)
  await act(a,{type:'invite',objectId:1})
  assert.equal((await command(a,{type:'accept'})).ok,false)
  await act(b,{type:'accept'})
  assert.equal((await command(a,{type:'rep'})).ok,false)
  assert.ok(inspect(a).coop?.phase==='countdown')
  await sleep(3300)
  await pairs(pair,4)
  assert.equal(inspect(a).world.coopLifts,1)
  console.log('PASS production: HTTP assets, host + guest, 3rd denied, synchronized train, solo lift, team lift')
  return pair
}
/** Socket-level test inputs are individual receipts at human rates. No time/score/count supplied. */
const current=(p:Peer)=>p.room.players.find(v=>v.id===p.ticket.id)!
const setOf=(p:PlayerState)=>(p as PlayerState & {pressSet?:{count:number;target:number;minGapMs:number}}).pressSet
async function trainingRep(p:Peer,id:number) {
  const action:GameAction={type:'train',exerciseId:id,active:true}
  await act(p,action)
  const initial=setOf(current(p))
  if(!initial)return
  for(let i=1;i<initial.target;i++){
    await sleep(Math.max(160,initial.minGapMs+40))
    await act(p,action)
  }
  assert.equal(setOf(current(p))?.count??0,0,'a complete physical station series must close')
}
async function teamSet(pair:Peer[],relay=false) {
  const room=pair[0].room.coop??inspect(pair[0]).coop
  assert.ok(room?.startsAt,'a live attempt key comes from the server')
  const rule=(room as typeof room & {tapRule?:{target:number;minGapMs:number}}).tapRule
  assert.ok(rule,'active game supplies its tap policy')
  const burst=async(peers:Peer[])=>{
    const latest=pair[0].room.coop??room
    const allowed=Math.max(...peers.map(p=>(latest.lastRep[p.ticket.id]||0)+690))
    await sleep(Math.max(0,allowed-Date.now()))
    for(let tap=0;tap<rule.target;tap++){
      if(pair[0].room.coop?.phase==='won')break
      await Promise.all(peers.map(p=>act(p,{type:'rep',startsAt:room.startsAt} as GameAction)))
      if(tap<rule.target-1)await sleep(Math.max(150,rule.minGapMs+40))
    }
  }
  if (relay) {for(const p of pair)await burst([p])}
  else await burst(pair)
}
async function pairs(pair:Peer[],max:number) {
  for (let n=0;n<max && pair[0].room.coop?.phase!=='won';n++)await teamSet(pair)
  assert.equal(inspect(pair[0]).coop?.phase,'won')
}
async function challenge(fixture:ReturnType<typeof createFixture>,zone:number,objectId:number) {
  const pair=await Promise.all(fixture.tickets.map(resume))
  const [a,b]=pair
  const won=new Set<string>()
  const opened=new Set<string>()
  const arrived=new Set<string>()
  const carry=[1,2,6].includes(zone)
  if (carry) for (const p of pair) p.socket.on('patch',patch=>{
    if (patch.coop?.phase==='won' && patch.players?.filter(player=>player.pos && player.pos.z>=3.7).length===2)
      arrived.add(p.ticket.id)
  })
  for (const p of pair) p.socket.on('events',events=>{
    if (events.some(e=>e.type==='victory')) won.add(p.ticket.id)
    if (events.some(e=>e.type==='unlock')) opened.add(p.ticket.id)
  })
  const start:[number,number][]=[[-1.2,-2],[1.2,-2]]
  await walk(pair,zone,[[-1,4],[1,4]],start)
  await act(a,{type:'invite',objectId})
  await act(b,{type:'accept'})
  assert.equal(inspect(a).coop?.phase,'countdown')
  await sleep(3350)
  if (carry) await walk(pair,zone,start,[[-1.2,4],[1.2,4]])
  await pairs(pair,inspect(a).coop!.target)
  await sleep(80)
  const room=inspect(a)
  assert.equal(room.world.coopLifts,1)
  assert.equal(room.world.completed.includes(zone),true)
  if (zone<12) {
    assert.equal(room.world.unlocked,zone+1)
    assert.equal(opened.size,2)
    if (carry) assert.equal(arrived.size,2,'both clients need the final carry position')
    await sleep(Math.max(0,room.coop!.expiresAt-Date.now())+350)
    await Promise.all(pair.map(p=>act(p,{type:'travel',zone:zone+1})))
    assert.ok(inspect(a).players.every(p=>p.zone===zone+1))
    console.log('PASS accelerated fixture: challenge '+objectId+' → zone '+(zone+1)+', both clients travel')
  } else {
    assert.equal(won.size,2)
    assert.equal(room.world.won,true)
    assert.equal(room.world.divineSync,true)
    assert.ok(room.players.every(p=>p.record>=5.97e24 && p.totals.coopLifts===1))
    console.log('PASS accelerated fixture: Earth → divine sync, victory + rewards on both clients')
  }
  return pair
}
async function clubTrial() {
  const fixture=createFixture(3)
  const seed=new RoomStore(fixture.saveDir).load(fixture.code)!
  fixture.cleanup()
  const {world}=seed.room
  world.fund=0
  world.nextEvent=world.playTime+2500
  store.commit(seed)
  const pair=await Promise.all(fixture.tickets.map(resume))
  const [a,b]=pair
  const cost=gymCost(world)
  const observed=pair.map(p=>{
    const seen={event:0,notices:0,gym:0,pet:''}
    p.socket.on('patch',patch=>{
      if (patch.world?.eventId) seen.event=patch.world.eventId
      if (patch.world?.gymLevel) seen.gym=patch.world.gymLevel
      const newPet=patch.players?.find(player=>player.id===b.ticket.id)?.pet
      if (newPet) seen.pet=newPet
    })
    p.socket.on('events',events=>{seen.notices+=events.filter(e=>e.type==='event').length})
    return seen
  })
  await act(a,{type:'donate',amount:cost})
  const attempts=await Promise.all(pair.map(p=>command(p,{type:'upgradeGym'})))
  assert.equal(attempts.filter(r=>r.ok).length,1)
  await act(b,{type:'pet',petId:PETS[1].id})
  const until=Date.now()+7000
  while(observed.some(s=>!s.notices) && Date.now()<until) await sleep(50)
  const result=inspect(a)
  assert.equal(result.world.fund,0)
  assert.equal(result.world.gymLevel,world.gymLevel+1)
  assert.ok(result.world.eventId>0)
  assert.equal(result.players[0].pet,seed.room.players[0].pet)
  assert.equal(result.players[1].pet,PETS[1].id)
  for(const s of observed)
    assert.deepEqual(s,{event:result.world.eventId,notices:1,gym:result.world.gymLevel,pet:PETS[1].id})
  console.log('PASS gym: one shared upgrade under contention, personal pet, same server event once per client')
  return pair
}
async function syncStation(zone:3|12,exerciseId:17|18) {
  const fixture=createFixture(zone)
  const seed=new RoomStore(fixture.saveDir).load(fixture.code)!
  fixture.cleanup()
  const anchor=layout(zone).find(a=>a.kind==='exercise' && a.id===String(exerciseId))!
  seed.room.players.forEach((p,i)=>{p.pos={x:anchor.x+(i?1.42:-1.42),y:0,z:anchor.z}})
  store.commit(seed)
  const pair=await Promise.all(fixture.tickets.map(resume))
  const order=exerciseId===17?pair:[...pair].reverse()
  await trainingRep(order[0],exerciseId)
  const waiting=inspect(order[0])
  assert.equal(waiting.world.teamReps,0)
  assert.ok(waiting.players.some(p=>p.pendingSync?.exerciseId===exerciseId))
  await sleep(120)
  await trainingRep(order[1],exerciseId)
  const result=inspect(order[1])
  assert.equal(result.world.teamReps,2)
  assert.ok(result.players.every(p=>!p.pendingSync && p.totals.sync===1 && p.totals.perfect===1))
  console.log('PASS paired exercise '+exerciseId+': both get the timing bonus, no solo payout')
  return pair
}
async function teamTrial(mode:'support'|'contest'|'marathon'|'push', contestId:1|2|3|4|5|6=6) {
  const fixture=createFixture({support:12,contest:5,marathon:1,push:2}[mode])
  const seed=new RoomStore(fixture.saveDir).load(fixture.code)!
  fixture.cleanup()
  if (mode==='contest') seed.room.world.championship=false
  if (mode==='support') seed.room.players.forEach(p=>{p.energy=60})
  if (mode==='marathon') {
    seed.room.players[0].pos={x:-2,y:0,z:4}
    seed.room.players[1].pos={x:-7,y:0,z:4}
  }
  store.commit(seed)
  const pair=await Promise.all(fixture.tickets.map(resume))
  const [a,b]=pair
  if (mode==='support') {
    await act(a,{type:'train',exerciseId:4})
    await act(b,{type:'assist'})
    const assisted=inspect(a)
    assert.equal(assisted.players[1].totals.assists,1)
    assert.ok(assisted.players[0].boostedUntil>assisted.now)
    assert.equal((await command(a,{type:'share'})).ok,false)
    const from=assisted.players.map(p=>[p.pos.x,p.pos.z] as [number,number])
    await walk(pair,12,from,[[-3.1,.35],[-3.1,-.35]])
    await act(b,{type:'rest'})
    await act(a,{type:'share'})
    const shared=inspect(a)
    assert.ok(shared.players[0].energy<assisted.players[0].energy)
    assert.ok((shared.players[1].restAssistUntil??0)>shared.now)
    assert.equal((await command(a,{type:'share'})).ok,false)
    await sleep(500);await act(b,{type:'rest'})
    assert.ok(inspect(a).players[1].energy>assisted.players[1].energy)
    assert.equal(inspect(a).players[1].restAssistUntil,0)
    await act(b,{type:'union'})
    assert.ok(inspect(a).world.unionUntil>shared.now)
    await act(a,{type:'teleport'})
    assert.ok(Math.abs(inspect(a).players[0].pos.x-inspect(a).players[1].pos.x)<=1.01)
    console.log('PASS extra: spotting, deliberate assisted recovery + cooldown, divine union, teleport')
    return pair
  }
  await act(a,mode==='contest'?{type:mode,contestId}:{type:mode})
  await act(b,{type:'accept'})
  const physical=mode==='contest' && (contestId===4 || contestId===5)
  if (mode==='push' || physical) {
    const room=inspect(a)
    assert.equal(room.coop?.kind,contestId===4?'carry':'push')
    assert.deepEqual(room.players.map(p=>[p.pos.x,p.pos.z]),[[-1.2,-2],[1.2,-2]])
  }
  await sleep(3400)
  if (mode==='push' || physical)
    await walk(pair,mode==='push'?2:5,[[-1.2,-2],[1.2,-2]],[[-1.2,4],[1.2,4]],
      inspect(a).coop?.kind==='push'?.3:.55)
  if (mode==='push') {
    await pairs(pair,7)
    console.log('PASS extra: platform push with two clients and distance gate')
  } else if (mode==='marathon') {
    for(let i=0;i<32 && inspect(a).coop?.phase!=='won';i++){
      if (i) await sleep(1025)
      await Promise.all(pair.map((p,index)=>trainingRep(p,index+1)))
    }
    const result=inspect(a)
    assert.equal(result.coop?.phase,'won')
    assert.ok(result.players.every((p,i)=>p.totals.exercises[i+1]>0))
    console.log('PASS extra: two different exercises add to a shared team marathon')
  } else {
    const outcomes:string[]=[]
    a.socket.on('events',events=>outcomes.push(...events.map(e=>e.message)))
    const reps=contestId===2?35:contestId===6?16:13
    for (let i=0;i<reps;i++) await teamSet(pair,contestId===3)
    const running=inspect(a)
    assert.equal(running.coop!.scores.length,4)
    if (contestId===1) {
      const weights=running.coop!.bestAttempts!
      assert.equal(weights.length,3)
      assert.ok(weights[0]>=weights[1] && weights[1]>=weights[2] && weights[2]>0)
    }
    if (contestId===2) assert.equal(running.coop!.scores[0],3500)
    if (contestId===3) assert.equal(running.coop!.handoffs,25)
    // The server resolves on its RPG tick. Under a fully concurrent matrix, a
    // fixed sleep after wall time can read the previous durable active state.
    // Wait for the real outcome; never extend the in-game input deadline.
    const deadline=running.coop!.expiresAt+6500
    while(a.room.coop?.phase==='active'&&Date.now()<deadline)await sleep(100)
    const result=inspect(a)
    assert.equal(result.world.championship,contestId===6)
    assert.ok(result.world.bestScores[contestId]>0,JSON.stringify({contestId,phase:a.room.coop?.phase,score:running.coop!.scores,deadline:running.coop!.expiresAt,now:Date.now(),outcomes:outcomes.slice(-5)}))
    assert.ok(result.players.every(p=>p.totals.contests>0))
    if (physical) assert.ok(result.players.every(p=>p.pos.z>=3.7))
    console.log('PASS extra: timed team contest '+contestId+', three opponents, final score + rewards')
  }
  return pair
}
async function main() {
  await boot()
  const selected=Number(process.argv.find(a=>a.startsWith('--contest='))?.split('=')[1])
  if(selected){
    assert.ok(Number.isInteger(selected)&&selected>=1&&selected<=6)
    await teamTrial('contest',selected as 1|2|3|4|5|6)
    return
  }
  const jobs=[freshPair(),challenge(couch,1,16),challenge(earth,12,60)]
  if (process.argv.includes('--all-zones')) {
    for (const zone of ZONES.slice(1,11)) {
      const fixture=createFixture(zone.id)
      try {store.commit(new RoomStore(fixture.saveDir).load(fixture.code)!)}
      finally {fixture.cleanup()}
      jobs.push(challenge(fixture,zone.id,zone.challenge))
    }
  }
  const extended=process.argv.includes('--extended'), allContests=process.argv.includes('--all-contests')
  if (extended) jobs.push(teamTrial('support'),teamTrial('marathon'),teamTrial('push'),
    syncStation(3,17),syncStation(12,18),clubTrial())
  if (extended || allContests) jobs.push(teamTrial('contest',4),teamTrial('contest',5),teamTrial('contest',6))
  if (allContests) jobs.push(teamTrial('contest',1),teamTrial('contest',2),teamTrial('contest',3))
  const trials=await Promise.allSettled(jobs)
  const failed=trials.filter(t=>t.status==='rejected')
  if (failed.length) throw new AggregateError(failed.map(t=>t.reason),'Production trials failed')
  const before=store.load(earth.code)!.room
  await stop()
  await boot(['--dev']) // compiled production remains static regardless of the accidental flag
  const [a,b]=await Promise.all(earth.tickets.map(resume))
  for (const p of [a,b]) {
    const r=await p.socket.timeout(2000).emitWithAck('command',{seq:p.ticket.seq,cmd:{op:'action',action:{type:'rep'}}})
    assert.ok(r.ok)
  }
  const after=inspect(a)
  assert.deepEqual(after.players.map(p=>p.money),before.players.map(p=>p.money))
  assert.equal(after.world.coopLifts,1)
  assert.equal(after.world.won,true)
  await act(a,{type:'travel',zone:0})
  assert.equal(inspect(a).players[0].zone,0)
  console.log('PASS production restart: progress restored, replay cannot duplicate payout, postgame travel')
  await act(a,{type:'prestige'})
  await act(a,{type:'prestige'})
  assert.equal(inspect(a).world.prestige,0)
  assert.equal(inspect(a).world.won,true)
  await act(b,{type:'cancelPrestige'})
  await act(b,{type:'prestige'})
  assert.equal(inspect(a).world.prestige,0)
  await act(a,{type:'prestige'})
  const cycle=inspect(a)
  assert.equal(cycle.world.prestige,1)
  assert.equal(cycle.world.unlocked,1)
  assert.ok(cycle.players.every(p=>p.zone===1 && p.level===1))
  assert.deepEqual(cycle.players.map(p=>p.achievements),before.players.map(p=>p.achievements))
  console.log('PASS disposable room: prestige requires explicit approval from both distinct identities')
}
try {await main()} finally {await stop(); couch.cleanup(); earth.cleanup()}
