/**
 * Run after npm run build: node --import tsx tests/network/production.ts
 * Add --extended for timed co-op modes. Add --all-zones to cover every campaign gate on accelerated saves.
 * Only disposable rooms on a random loopback port. No production save directory, seeds or debug routes.
 */
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { setTimeout as sleep } from 'node:timers/promises'
import { io, type Socket } from 'socket.io-client'
import { RoomStore } from '../../server/persistence'
import type { ClientEvents, ServerEvents, GameAction, Handshake, Ticket } from '../../shared/types'
import { ZONES } from '../../shared/rpg'
import { createFixture } from './fixture'

type Client=Socket<ServerEvents,ClientEvents>
type Peer={socket:Client;ticket:Ticket}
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
  return {socket,ticket:response.ticket}
}
const resume=(t:Ticket)=>enter({op:'resume',code:t.code,token:t.token})
const command=(p:Peer,action:GameAction)=>p.socket.timeout(2500).emitWithAck('command',
  {seq:++p.ticket.seq,cmd:{op:'action',action}})
async function act(p:Peer,action:GameAction) {
  const response=await command(p,action)
  if (!response.ok) throw new Error(action.type+' • '+response.message)
}
const inspect=(p:Peer)=>store.load(p.ticket.code)!.room

async function walk(peers:Peer[],zone:number,from:[number,number][],to:[number,number][]) {
  const length=Math.max(...to.map(([x,z],i)=>Math.hypot(x-from[i][0],z-from[i][1])))
  const steps=Math.ceil(length/.55)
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
async function pairs(pair:Peer[],max:number) {
  for (let n=0;n<max;n++) {
    if (n) await sleep(720)
    await act(pair[0],{type:'rep'})
    if (inspect(pair[0]).coop?.phase==='won') break
    await act(pair[1],{type:'rep'})
    if (inspect(pair[0]).coop?.phase==='won') break
  }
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
async function teamTrial(mode:'support'|'contest'|'marathon'|'push') {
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
    await act(a,{type:'share'})
    const shared=inspect(a)
    assert.ok(shared.players[0].energy<assisted.players[0].energy)
    assert.ok(shared.players[1].energy>assisted.players[1].energy)
    assert.equal((await command(a,{type:'share'})).ok,false)
    await act(b,{type:'union'})
    assert.ok(inspect(a).world.unionUntil>shared.now)
    await act(a,{type:'teleport'})
    assert.ok(Math.abs(inspect(a).players[0].pos.x-inspect(a).players[1].pos.x)<=1.01)
    console.log('PASS extra: spotting, energy transfer + cooldown, divine union, teleport')
    return pair
  }
  await act(a,mode==='contest'?{type:mode,contestId:6}:{type:mode})
  await act(b,{type:'accept'})
  await sleep(3400)
  if (mode==='push') {
    await walk(pair,2,[[-1.2,-2],[1.2,-2]],[[-1.2,4],[1.2,4]])
    await pairs(pair,7)
    console.log('PASS extra: platform push with two clients and distance gate')
  } else if (mode==='marathon') {
    for(let i=0;i<32 && inspect(a).coop?.phase!=='won';i++){
      if (i) await sleep(1025)
      await Promise.all(pair.map((p,index)=>act(p,{type:'train',exerciseId:index+1})))
    }
    const result=inspect(a)
    assert.equal(result.coop?.phase,'won')
    assert.ok(result.players.every((p,i)=>p.totals.exercises[i+1]>0))
    console.log('PASS extra: two different exercises add to a shared team marathon')
  } else {
    for (let i=0;i<16;i++) {
      if (i) await sleep(730)
      await Promise.all(pair.map(p=>act(p,{type:'rep'})))
    }
    const running=inspect(a)
    assert.equal(running.coop!.scores.length,4)
    await sleep(Math.max(0,running.coop!.expiresAt-Date.now())+500)
    const result=inspect(a)
    assert.equal(result.world.championship,true)
    assert.ok(result.players.every(p=>p.totals.contests>0))
    console.log('PASS extra: timed team championship, three opponents, final score + rewards')
  }
  return pair
}
async function main() {
  await boot()
  const jobs=[freshPair(),challenge(couch,1,16),challenge(earth,12,60)]
  if (process.argv.includes('--all-zones')) {
    for (const zone of ZONES.slice(1,11)) {
      const fixture=createFixture(zone.id)
      try {store.commit(new RoomStore(fixture.saveDir).load(fixture.code)!)}
      finally {fixture.cleanup()}
      jobs.push(challenge(fixture,zone.id,zone.challenge))
    }
  }
  if (process.argv.includes('--extended'))
    jobs.push(teamTrial('support'),teamTrial('contest'),teamTrial('marathon'),teamTrial('push'))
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
