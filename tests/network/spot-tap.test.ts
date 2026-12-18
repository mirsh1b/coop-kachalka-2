import {expect,it} from 'vitest'
import {setTimeout as sleep} from 'node:timers/promises'
import {io,type Socket} from 'socket.io-client'
import {RoomStore} from '../../server/persistence'
import {makeServer} from '../../server/http'
import {stage} from '../../shared/world/layout'
import type {ClientEvents,ServerEvents,GameAction,Ticket,RoomState,RoomPatch} from '../../shared/types'
import {createFixture} from './fixture'

type Client=Socket<ServerEvents,ClientEvents>
type Connection={client:Client;seq:number;state:RoomState}
async function wait(pred:()=>boolean,label:string,timeout=5100){
  const stop=Date.now()+timeout
  while(!pred()){
    if(Date.now()>=stop)throw new Error(label)
    await sleep(16)
  }
}

it('live loopback: one spot covers the old cutoff without crediting a tap or a reward',async()=>{
  const f=createFixture(1)
  const store=new RoomStore(f.saveDir),seed=store.load(f.code)!
  seed.room.players.forEach((p,i)=>{p.pos={x:stage.x+(i?.75:-.75),y:0,z:stage.z}})
  store.commit(seed)
  const service=await makeServer({saveDir:f.saveDir})
  const clients:Client[]=[]
  try{
    const port=await service.listen(0,'127.0.0.1')
    async function open(t:Ticket):Promise<Connection>{
      const client:Client=io('http://127.0.0.1:'+port,{transports:['websocket'],reconnection:false,forceNew:true})
      clients.push(client)
      await new Promise<void>((resolve,reject)=>{client.once('connect',resolve);client.once('connect_error',reject)})
      client.on('roundTrip',ack=>ack())
      const start=await client.timeout(2500).emitWithAck('enter',{op:'resume',code:t.code,token:t.token})
      if(!start.ok)throw Error(start.message)
      const conn:Connection={client,seq:start.ticket.seq,state:start.room}
      client.on('snapshot',p=>{conn.state=p})
      client.on('patch',(p:RoomPatch)=>{
        conn.state={...conn.state,...p,world:{...conn.state.world,...p.world},
          players:conn.state.players.map(v=>({...v,...p.players?.find(n=>n.id===v.id)}))}
      })
      return conn
    }
    const [a,b]=await Promise.all(f.tickets.map(open)),[aid,bid]=f.tickets.map(t=>t.id)
    await wait(()=>a.state.players.every(p=>p.online)&&b.state.players.every(p=>p.online),'pair not online')
    const send=(p:Connection,action:GameAction,seq=++p.seq)=>
      p.client.timeout(2500).emitWithAck('command',{seq,cmd:{op:'action',action}})
    const act=async(p:Connection,action:GameAction)=>{
      const r=await send(p,action)
      expect(r.ok,r.ok?'':r.message).toBe(true)
    }
    await act(a,{type:'invite',objectId:16})
    await act(b,{type:'accept'})
    await wait(()=>a.state.coop?.phase==='active','countdown stuck')
    const c=a.state.coop!,tag=c.startsAt
    const tap={type:'rep',startsAt:tag} as const
    expect(c.tapRule?.target).toBe(3)
    for(let i=0;i<3;i++){if(i)await sleep(172);await act(a,tap)}
    await wait(()=>a.state.coop?.reps[aid]===1,'first full rep missing')
    const energyA=a.state.players.find(x=>x.id===aid)!.energy
    const energyB=a.state.players.find(x=>x.id===bid)!.energy
    for(let i=0;i<2;i++){if(i)await sleep(188);await act(b,tap)}
    await wait(()=>a.state.coop?.taps?.[bid]?.count===2,'partial series missing')
    const before={...a.state.coop!.taps![bid]}
    await sleep(245)
    const spot={type:'spotTap',startsAt:tag} as const,seq=++a.seq
    expect((await send(a,spot,seq)).ok).toBe(true)
    await wait(()=>a.state.coop?.spottedBy?.[aid]===true,'spot did not commit')
    expect((await send(a,spot,seq)).ok).toBe(true)
    expect((await send(a,spot)).ok).toBe(false)
    const credited=store.load(f.code)!.room
    expect(credited.players.find(x=>x.id===aid)?.energy).toBe(energyA-4)
    expect(credited.players.find(x=>x.id===bid)?.energy).toBe(energyB)
    expect(credited.coop?.reps[bid]).toBe(0)
    expect(credited.world.coopLifts).toBe(0)
    const after=a.state.coop!.taps![bid]
    expect(after.count).toBe(2)
    expect(after.expiresAt).toBe(before.expiresAt)
    expect(after.mustTapBy).toBe(Math.min(before.mustTapBy+250,before.expiresAt))
    expect(a.state.coop!.expiresAt).toBe(c.expiresAt)
    await sleep(Math.max(0,before.mustTapBy-Date.now()+30))
    const sentAt=Date.now()
    expect(sentAt).toBeGreaterThanOrEqual(before.mustTapBy)
    expect(sentAt).toBeLessThan(after.mustTapBy)
    await act(b,tap)
    await wait(()=>a.state.coop?.reps[bid]===1,'real extra-window press did not finish the rep')
    expect(a.state.world.coopLifts).toBe(0)
    console.log(`one spot extended the pause by ${after.mustTapBy-before.mustTapBy} ms; actual finishing tap at +${sentAt-before.mustTapBy} ms after the old cutoff`)
  } finally {
    for(const x of clients)x.disconnect()
    try {await service.close()} finally {f.cleanup()}
  }
},15000)
