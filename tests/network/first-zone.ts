/**
 * Optional long test, after a build: node --import tsx tests/network/first-zone.ts
 * Two independent Socket.IO clients, normal wall clock, empty temporary directory.
 * No fixtures, no reads/writes of save files, no calls to the economy engine.
 */
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { io, type Socket } from 'socket.io-client'
import { GEAR, ZONES, objectPreview, preview, teamPower } from '../../shared/rpg'
import type { ClientEvents, ServerEvents, RoomState, Handshake, GameAction, Command } from '../../shared/types'

type Client=Socket<ServerEvents,ClientEvents>
type XY=[number,number]
type Path=[XY,XY]
const start=Date.now(), elapsed=()=>Math.round((Date.now()-start)/100)/10
const log=(msg:string)=>console.log(elapsed()+'s',msg)
const saveDir=mkdtempSync(join(tmpdir(),'gym-first-zone-'))
const child=spawn(process.execPath,['dist-server/index.js'],{
  env:{...process.env,HOST:'127.0.0.1',PORT:'0',SAVE_DIR:saveDir,NODE_ENV:'production'},stdio:['ignore','pipe','inherit']
})
const sockets:Client[]=[]
let origin=''
async function client(enter:Handshake) {
  const socket:Client=io(origin,{forceNew:true,reconnection:false,transports:['websocket']})
  sockets.push(socket)
  await new Promise<void>((resolve,reject)=>{
    socket.once('connect',resolve)
    socket.once('connect_error',reject)
  })
  const info=await socket.timeout(3000).emitWithAck('enter',enter)
  if (!info.ok) throw new Error(info.message)
  let room:RoomState=info.room, seq:number=info.ticket.seq
  socket.on('snapshot',r=>{room=r})
  socket.on('roundTrip',reply=>reply())
  socket.on('patch',patch=>{
    if (patch.started!==undefined) room.started=patch.started
    if (patch.coop!==undefined) room.coop=patch.coop
    if (patch.world) Object.assign(room.world,patch.world)
    for (const delta of patch.players??[]) Object.assign(room.players.find(p=>p.id===delta.id)!,delta)
    room.tick=patch.tick;room.now=patch.now
  })
  async function send(cmd:Command) {
    if (Date.now()-start>19*60*1000) throw new Error('First zone did not complete in 19 real minutes')
    assert.ok(socket.connected,'Socket disconnected')
    const ack=await socket.timeout(3500).emitWithAck('command',{seq:++seq,cmd})
    if (!ack.ok) throw new Error((cmd.op==='action'?cmd.action.type:cmd.op)+': '+ack.message)
  }
  return {socket,room:():RoomState=>room, me:()=>room.players.find(p=>p.id===info.ticket.id)!,
    send, act:(action:GameAction)=>send({op:'action',action})}
}
async function run(){
  const output=await new Promise<string>((resolve,reject)=>{
    const timer=setTimeout(()=>reject(new Error('Server did not start')),8000)
    child.stdout.on('data',data=>{
      const match=String(data).match(/http:\/\/127\.0\.0\.1:\d+/)
      if (match) {clearTimeout(timer);resolve(match[0])}
    })
  })
  origin=output
  const a=await client({op:'create',name:'Влад'})
  const b=await client({op:'join',name:'Юля',code:a.room().code})
  const team=[a,b]
  // Scripted clients use real elapsed time and the same public press contract
  // as a player. A click-series station is never completed by a single command.
  async function perform(p:Awaited<ReturnType<typeof client>>,action:Extract<GameAction,{type:'train'|'lift'}>,rule:{target:number;minGapMs:number}|null,cooldown:number){
    const last=p.me().lastRep
    if(last)await sleep(Math.max(0,last+cooldown+40-Date.now()))
    if(!rule){await p.act(action);return}
    for(let i=0;i<rule.target;i++){
      if(i)await sleep(Math.max(165,rule.minGapMs+45))
      await p.act({...action,active:true})
    }
  }
  assert.ok(team.every(p=>p.me().level===1 && p.me().money===0 && p.me().totals.reps===0))
  await Promise.all(team.map(p=>p.send({op:'ready',value:true})))
  let location:Path=[[-1,4],[1,4]]
  async function walk(to:Path) {
    const from=location
    const steps=Math.max(1,Math.ceil(Math.max(...to.map(([x,z],i)=>Math.hypot(x-from[i][0],z-from[i][1])))/.3))
    for (let k=1;k<=steps;k++) {
      await sleep(80) // 3.75 m/s
      team.forEach(({socket},i)=>{
        const dx=to[i][0]-from[i][0],dz=to[i][1]-from[i][1]
        socket.emit('move',{zone:1,pos:{x:from[i][0]+dx*k/steps,y:0,z:from[i][1]+dz*k/steps},
          yaw:Math.atan2(dx,dz),anim:k===steps?'idle':'walk'})
      })
    }
    await Promise.all(team.map(p=>p.socket.timeout(2000).emitWithAck('pingTime')))
    location=to
  }
  const station:Path=[[-2,3],[-2,5]]
  const turn:Path=[[-3.6,2.4],[-3.6,5.6]]
  const row:Path=[[-7.2,2.9],[-7.2,4.7]]
  const bench:Path=[[-7.2,-.8],[-7.2,.8]]
  const shop:Path=[[2.4,3.2],[2.4,4.8]]
  const stage:Path=[[-1.2,-2],[1.2,-2]]
  const power=()=>teamPower(a.room())
  const report=()=>log('confirmed '+team.map(p=>{
    const v=p.me()
    return [v.totals.reps+' reps','L'+v.level,'money '+v.money,'power '+v.power.toFixed(2),'purchases '+v.totals.purchases].join(' ')
  }).join(' / ')+'; clock '+Math.round(a.room().world.playTime/1000)+'s, friendship '+a.room().world.friendship)
  const enough=()=>power()>=ZONES[0].required && team.every(p=>p.me().totals.purchases>0)
  let restVisits=0
  async function refuel(requireEnergy:number[]){
    if(team.every((p,i)=>p.me().energy>=requireEnergy[i]))return
    const back=location
    await walk([[-3.1,-.35],[-3.1,.35]])
    const resting=team.filter(p=>p.me().energy<p.me().maxEnergy-1)
    await Promise.all(resting.map(p=>p.act({type:'rest'})))
    const end=Date.now()+10_000
    while(resting.some(p=>p.me().resting)&&Date.now()<end)await sleep(100)
    assert.ok(resting.every(p=>!p.me().resting&&p.me().energy>=p.me().maxEnergy-.1))
    restVisits++;log('explicit rest visit '+restVisits)
    await walk(back)
  }
  async function series(exerciseId:number,n:number) {
    for(let i=0;i<n&&!enough();i++){
      await refuel(team.map(p=>preview(p.me(),exerciseId,1,p.room().world).energy))
      const left=i%2, right=1-left
      const first=team[left],second=team[right]
      const pace=1620+((i*97)%310)
      const delay=i%6===5?710:180+((i*73)%220)
      const setStarted=Date.now()
      const run=(p:typeof first,active:boolean)=>{
        const info=preview(p.me(),exerciseId,1,p.room().world)
        return perform(p,{type:'train',exerciseId,load:1,active},info.pressRule,info.cooldown)
      }
      const firstSet=run(first,i%3===0)
      await sleep(delay)
      await Promise.all([firstSet,run(second,i%4===0)])
      await sleep(Math.max(0,pace-(Date.now()-setStarted)))
    }
    report()
  }
  const affordable=()=>team.every(p=>p.me().totals.purchases>0||GEAR.some(item=>
    item.zone===1 && item.level<=p.me().level && !p.me().inventory.includes(item.id) && item.price<=p.me().money))
  async function buy() {
    await walk(shop)
    for (const p of team) {
      const me=p.me()
      if (me.totals.purchases) continue
      const item=GEAR.find(x=>x.zone===1 && x.level<=me.level && !me.inventory.includes(x.id) && x.price<=me.money)
      if (!item) continue
      await p.act({type:'buy',itemId:item.id})
      assert.ok(p.me().inventory.includes(item.id))
      log('bought '+item.name)
    }
    await walk(station)
  }
  async function coop(objectId:number) {
    await refuel([25,25])
    await a.act({type:'invite',objectId})
    await b.act({type:'accept'})
    const countdown=b.room().coop!
    assert.equal(countdown.phase,'countdown')
    location=stage
    await sleep(Math.max(0,countdown.startsAt-Date.now())+350)
    if (countdown.kind==='carry') await walk([[-1.2,4],[1.2,4]])
    const rule=(countdown as typeof countdown & {tapRule?:{target:number;minGapMs:number}}).tapRule
    assert.ok(rule,'server declared separate clicks')
    for (let n=0;n<countdown.target && b.room().coop?.phase!=='won';n++){
      if(n)await sleep(710)
      for(let i=0;i<rule.target&&b.room().coop?.phase!=='won';i++){
        await Promise.all(team.map(p=>p.act({type:'rep',startsAt:countdown.startsAt} as GameAction)))
        if(i<rule.target-1)await sleep(Math.max(160,rule.minGapMs+45))
      }
    }
    assert.ok(team.every(p=>p.room().coop?.phase==='won'))
    log('team lift '+objectId+', both clients got rewards')
    await sleep(Math.max(0,b.room().coop!.expiresAt-Date.now())+550)
  }
  await walk(station)
  await series(1,30)
  await walk([[3.9,2.2],[3.9,5.8]])
  await walk([[6.35,2.75],[6.35,4.5]])
  await refuel(team.map(p=>objectPreview(p.me(),1,p.room().world).energy))
  await Promise.all(team.map(p=>{
    const info=objectPreview(p.me(),1,p.room().world)
    return perform(p,{type:'lift',objectId:1,active:true},info.pressRule,info.cooldown)
  }))
  await coop(1)
  await walk(station)
  while (!enough()) {
    await series(1,30)
    await walk(turn);await walk(row);await series(2,30)
    await walk(bench);await series(4,30)
    await walk(row);await walk(turn);await walk(station)
    if (affordable() && team.some(p=>!p.me().totals.purchases)) await buy()
  }
  await walk(stage)
  await coop(ZONES[0].challenge)
  assert.ok(team.every(p=>p.room().world.unlocked===2))
  await Promise.all(team.map(p=>p.act({type:'travel',zone:2})))
  assert.ok(team.every(p=>p.me().zone===2))
  report()
  log('PASS real-time campaign start: two fresh identities, training, purchases, solo and team lift, sofa carry, yard')
}
try {await run()} finally {
  sockets.forEach(s=>s.disconnect())
  if (child.exitCode===null && !child.signalCode) {
    const exited=once(child,'exit')
    child.kill('SIGTERM')
    await exited
  }
  rmSync(saveDir,{recursive:true,force:true})
}
