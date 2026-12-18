import {expect,it} from 'vitest'
import {setTimeout as sleep} from 'node:timers/promises'
import {io,type Socket} from 'socket.io-client'
import {RoomStore} from '../../server/persistence'
import {makeServer} from '../../server/http'
import {stage} from '../../shared/world/layout'
import type {ClientEvents,ServerEvents,GameAction,Ticket,RoomState,RoomPatch} from '../../shared/types'
import {createFixture} from './fixture'

type Client=Socket<ServerEvents,ClientEvents>
type Session={client:Client; seq:number; state:RoomState}
const wait=async(label:string,fn:()=>boolean,timeout=5200)=>{
  const until=Date.now()+timeout
  while(!fn()){
    if(Date.now()>=until)throw new Error(label)
    await sleep(28)
  }
}

it('a normal retried input is idempotent; partial progress is not written or resumed',async()=>{
  const f=createFixture(1)
  const store=new RoomStore(f.saveDir),saved=store.load(f.code)!
  saved.room.players.forEach((p,i)=>{p.pos={x:stage.x+(i?.62:-.62),y:0,z:stage.z}})
  store.commit(saved)
  const service=await makeServer({saveDir:f.saveDir})
  const clients:Client[]=[]
  try {
    const port=await service.listen(0,'127.0.0.1')
    async function connect(ticket:Ticket):Promise<Session>{
      const client:Client=io('http://127.0.0.1:'+port,{transports:['websocket'],forceNew:true,reconnection:false})
      clients.push(client)
      await new Promise<void>((resolve,reject)=>{client.once('connect',resolve);client.once('connect_error',reject)})
      client.on('roundTrip',ack=>ack())
      const login=await client.timeout(2800).emitWithAck('enter',{op:'resume',code:ticket.code,token:ticket.token})
      if(!login.ok)throw new Error(login.message)
      const local:Session={client,seq:login.ticket.seq,state:login.room}
      client.on('snapshot',state=>{local.state=state})
      client.on('patch',(p:RoomPatch)=>{
        local.state={...local.state,...p,
          world:{...local.state.world,...p.world},
          players:local.state.players.map(own=>({...own,...p.players?.find(v=>v.id===own.id)}))}
      })
      return local
    }
    const [a,b]=await Promise.all(f.tickets.map(connect))
    const action=(s:Session,cmd:GameAction,seq=++s.seq)=>
      s.client.timeout(2400).emitWithAck('command',{seq,cmd:{op:'action',action:cmd}})
    async function challenge(peer:Session){
      expect((await action(a,{type:'invite',objectId:16})).ok).toBe(true)
      expect((await action(peer,{type:'accept'})).ok).toBe(true)
      await wait('shared countdown never ended',()=>a.state.coop?.phase==='active'&&peer.state.coop?.phase==='active')
      return a.state.coop!.startsAt
    }
    const aId=f.tickets[0].id,bId=f.tickets[1].id
    await wait('both existing profiles online',()=>a.state.players.every(v=>v.online)&&b.state.players.every(v=>v.online))
    const tag=await challenge(b)
    const request={type:'rep',startsAt:tag} as const,seq=++a.seq
    expect((await action(a,request,seq)).ok).toBe(true)
    await wait('partner did not receive first count',()=>b.state.coop?.taps?.[aId]?.count===1)
    expect((await action(a,request,seq)).ok).toBe(true)
    expect(a.state.coop?.taps?.[aId]?.count).toBe(1)
    expect(b.state.coop?.reps[aId]).toBe(0)
    // A normal appearance save can happen during either athlete's press series.
    const confirmedLook=b.state.players.find(p=>p.id===bId)!.look
    expect((await b.client.timeout(2400).emitWithAck('command',{
      seq:++b.seq,cmd:{op:'look',look:confirmedLook}})).ok).toBe(true)
    const onDisk=store.load(f.code)!
    expect(onDisk.slots[bId].lastSeq).toBe(b.seq)
    expect(onDisk.room.coop?.taps?.[aId]).toBeUndefined()
    expect(a.state.coop?.taps?.[aId]?.count).toBe(1)
    expect(a.state.world.coopLifts).toBe(0)

    b.client.disconnect()
    await wait('disconnect did not discard the uncompleted attempt',()=>a.state.coop===null&&a.state.players.find(p=>p.id===bId)?.online===false)
    expect(store.load(f.code)!.room.coop).toBeNull()
    const resumed=await connect(f.tickets[1])
    const fresh=await challenge(resumed)
    expect(fresh).not.toBe(tag)
    expect((await action(a,request)).ok).toBe(false)
    expect(a.state.coop?.taps).toEqual({})
    expect((await action(a,{type:'rep',startsAt:fresh})).ok).toBe(true)
    await wait('new attempt did not accept a fresh tap',()=>a.state.coop?.taps?.[aId]?.count===1)
    expect(a.state.coop?.reps[aId]).toBe(0)
    expect(a.state.world.coopLifts).toBe(0)
    expect(a.state.players.every(p=>p.totals.coopLifts===0)).toBe(true)
  }finally{
    for(const c of clients)c.disconnect()
    try{await service.close()}finally{f.cleanup()}
  }
},22000)
