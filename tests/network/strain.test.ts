import {it,expect} from 'vitest'
import {io,type Socket} from 'socket.io-client'
import {createFixture} from './fixture'
import {createPlayerProgress} from '../../shared/rpg'
import {RoomStore} from '../../server/persistence'
import {makeServer} from '../../server/http'
import type {ClientEvents,ServerEvents,GameEvent,Ticket,RoomPatch} from '../../shared/types'

const pause=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms))
type Peer=Socket<ServerEvents,ClientEvents>
it('stores reward before ACK, keeps taps in memory, drops stale effort, accepts old saves and survives restart/replay',async()=>{
  const f=createFixture(1),store=new RoomStore(f.saveDir)
  const data=store.load(f.code)!
  for(const actor of data.room.players)Object.assign(actor,createPlayerProgress())
  data.room.players[0].pos={x:7.5,y:0,z:0}
  expect('liftAttempt' in data.room.players[0]).toBe(false)
  store.commit(data)
  let server=await makeServer({saveDir:f.saveDir})
  let url='http://127.0.0.1:'+await server.listen(0)
  const clients:Peer[]=[]
  async function connect(ticket:Ticket){
    const sock:Peer=io(url,{reconnection:false,transports:['websocket']})
    clients.push(sock)
    const result=await sock.timeout(2000).emitWithAck('enter',{op:'resume',code:ticket.code,token:ticket.token})
    if(!result.ok)throw Error(result.message)
    return {sock,result}
  }
  const attempt=(s:Peer,seq:number)=>s.timeout(2000).emitWithAck('command',{seq,cmd:{op:'action',action:{type:'strain',objectId:2}}})
  try{
    let {sock:a,result}=await connect(f.tickets[0]),seq=result.ticket.seq
    const {sock:b}=await connect(f.tickets[1])
    const events:GameEvent[]=[],patches:RoomPatch[]=[]
    b.on('events',e=>events.push(...e));b.on('patch',e=>patches.push(e))
    expect((await attempt(a,++seq)).ok).toBe(true)
    // Tapping does not force any per-click disk write.
    expect(store.load(f.code)!.slots[f.tickets[0].id].lastSeq).toBeLessThan(seq)
    expect(store.load(f.code)!.room.players[0].liftAttempt).toBeUndefined()
    const oldSeq=seq
    // An unrelated durable operation may serialize this transient field. Even so, never resume it.
    expect((await b.timeout(2000).emitWithAck('command',{seq:1,cmd:{op:'look',look:data.room.players[1].look}})).ok).toBe(true)
    expect(store.load(f.code)!.room.players[0].liftAttempt?.taps).toBe(1)
    // A replacement session cancels the last unconfirmed attempt without paying it.
    ;({sock:a,result}=await connect(f.tickets[0]))
    expect(result.room.players[0].liftAttempt).toBeNull();expect(result.room.players[0].totals.reps).toBe(0)
    seq=result.ticket.seq;expect(seq).toBe(oldSeq)
    for(let i=0;i<22;i++){
      if(i)await pause(115)
      const ack=await attempt(a,++seq);expect(ack.ok).toBe(true)
    }
    const earned=store.load(f.code)!.room.players[0]
    expect(earned.totals.reps).toBe(1);expect(earned.totals.objects[2]).toBe(1);expect(earned.money).toBeGreaterThan(0)
    expect(store.load(f.code)!.slots[f.tickets[0].id].lastSeq).toBe(seq)
    await pause(40)
    expect(events.filter(e=>e.type==='lift')).toHaveLength(1)
    expect(patches.some(p=>p.players?.some(v=>v.liftAttempt?.taps===21))).toBe(true)
    expect((await attempt(a,seq)).ok).toBe(true)
    expect(store.load(f.code)!.room.players[0].money).toBe(earned.money)
    await server.close()
    server=await makeServer({saveDir:f.saveDir})
    url='http://127.0.0.1:'+await server.listen(0)
    const recovered=await connect(f.tickets[0])
    expect(recovered.result.room.players[0].totals.objects[2]).toBe(1)
    expect(recovered.result.room.players[1].totals.reps).toBe(0)
    expect(recovered.result.room.players[0].liftAttempt).toBeNull()
    expect((await attempt(recovered.sock,seq)).ok).toBe(true)
    expect(store.load(f.code)!.room.players[0].money).toBe(earned.money)
  }finally{
    clients.forEach(s=>s.disconnect());await server.close();f.cleanup()
  }
},16000)
