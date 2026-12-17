import {describe,it,expect} from 'vitest'
import {io,type Socket} from 'socket.io-client'
import {makeServer} from '../../server/http'
import {RoomStore} from '../../server/persistence'
import {createFixture} from './fixture'
import {movePlayer} from '../../server/input'
import {arenaWalkRadius,layout} from '../../shared/world/layout'
import {weightOptions,updatePower,MUSCLES} from '../../shared/rpg'
import type {ClientEvents,ServerEvents,GameAction,RoomPatch,PlayerState} from '../../shared/types'

describe('accepted two-person working weights and authoritative late arena boundaries',()=>{
 it('candidate server rejects wrong range/distance, sends actual kg to the other player and does not pay replays on resume',async()=>{
   const f=createFixture(1),store=new RoomStore(f.saveDir),save=store.load(f.code)!
   const r=save.room,[p,q]=r.players
   const bench=layout(1).find(n=>n.kind==='exercise'&&n.id==='4')!
   p.pos={x:bench.x,y:0,z:bench.z+.5};q.pos={x:0,y:0,z:8}
   for(const k of MUSCLES){p.stats[k]=36;q.stats[k]=1}
   r.players.forEach(v=>updatePower(v,r.world));store.commit(save)
   let srv=await makeServer({saveDir:f.saveDir});const port=await srv.listen(0,'127.0.0.1')
   type Peer=Socket<ServerEvents,ClientEvents>;const clients:Peer[]=[]
   async function connect(i:number){
      const sk:Peer=io('http://127.0.0.1:'+port,{forceNew:true,reconnection:false,transports:['websocket']});clients.push(sk)
      const w=await sk.timeout(2500).emitWithAck('enter',{op:'resume',code:f.code,token:f.tickets[i].token})
      if(!w.ok)throw Error(w.message)
      return {sk,w}
   }
   const action=(sk:Peer,seq:number,a:GameAction)=>sk.timeout(2500).emitWithAck('command',{seq,cmd:{op:'action',action:a}})
   try{
      const {sk:a,w:wa}=await connect(0),{sk:b}=await connect(1)
      const [x,y]=wa.room.players
      expect(weightOptions(x,4,wa.room.world).options).toEqual(weightOptions(y,4,wa.room.world).options)
      const commands:RoomPatch[]=[];b.on('patch',p=>commands.push(p))
      expect((await action(b,1,{type:'setWeight',exerciseId:4,weight:25})).ok).toBe(false)
      expect((await action(a,1,{type:'setWeight',exerciseId:4,weight:16.5})).ok).toBe(false)
      expect((await action(a,1,{type:'setWeight',exerciseId:4,weight:25})).ok).toBe(true)
      await expect.poll(()=>commands.some(d=>d.players?.some(v=>v.id===x.id&&v.stationWeights?.[4]===25))).toBe(true)
      expect((await action(a,2,{type:'train',exerciseId:4,load:1})).ok).toBe(true)
      const after=store.load(f.code)!.room
      expect(after.players[0].lastWeight).toBe(25);expect(after.players[0].weightLocked).toBe(true)
      expect(after.players[1].totals.reps).toBe(0)
      expect((await action(a,3,{type:'setWeight',exerciseId:4,weight:20})).ok).toBe(false)
      expect((await action(a,2,{type:'train',exerciseId:4,load:3})).ok).toBe(true)
      expect(store.load(f.code)!.room.players[0].money).toBe(after.players[0].money)
      const vals=after.players.map(p=>[p.money,p.xp,p.power,p.totals.reps])
      await srv.close();srv=await makeServer({saveDir:f.saveDir});await srv.listen(port,'127.0.0.1')
      const resumed=await connect(0)
      expect(resumed.w.room.players[0].stationWeights?.[4]).toBe(25)
      expect(resumed.w.room.players[0].weightLocked??false).toBe(false)
      expect(resumed.w.room.players.map((v:PlayerState)=>[v.money,v.xp,v.power,v.totals.reps])).toEqual(vals)
   }finally{clients.forEach(s=>s.disconnect());await srv.close();f.cleanup()}
 })
 it('keeps new outer corridors reachable without permitting diagonal escape or moving old walls',()=>{
   const f=createFixture(11),save=new RoomStore(f.saveDir).load(f.code)!;f.cleanup()
   const r=save.room,p=r.players[0]
   for(const zone of [1,11,12]){
     const radial=arenaWalkRadius(zone)
     p.zone=zone;p.pos={x:0,y:0,z:0}
     for(let i=0;i<30;i++)movePlayer(r,p,{zone,pos:{x:40,y:0,z:0},anim:'walk',yaw:0},350)
     expect(p.pos.x).toBeCloseTo(radial||11,6)
     p.pos={x:0,y:0,z:0}
     for(let i=0;i<32;i++)movePlayer(r,p,{zone,pos:{x:28,y:0,z:28},anim:'walk',yaw:0},350)
     if(radial)expect(Math.hypot(p.pos.x,p.pos.z)).toBeCloseTo(radial,5)
     else expect(p.pos).toEqual({x:11,y:0,z:11})
   }
 })
})
