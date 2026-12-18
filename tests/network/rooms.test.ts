import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { io, type Socket } from 'socket.io-client'
import { RoomStore, issueToken } from '../../server/persistence'
import { GEAR, price } from '../../shared/rpg'
import { layout } from '../../shared/world/layout'
import { createFixture } from './fixture'
import { makeServer } from '../../server/http'
import type { ServerEvents, ClientEvents, Command, Handshake, Ticket, Welcome } from '../../shared/types'

type Client=Socket<ServerEvents,ClientEvents>
type Good=Extract<Welcome,{ok:true}>
const accept=(reply:Welcome):Good=>{if (!reply.ok) throw new Error(reply.message);return reply}
const enter=(s:Client,input:Handshake)=>s.timeout(2000).emitWithAck('enter',input)
const command=(s:Client,seq:number,cmd:Command)=>s.timeout(2000).emitWithAck('command',{seq,cmd})
const resume=(s:Client,t:Ticket)=>enter(s,{op:'resume',code:t.code,token:t.token}).then(accept)
const pause=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms))

describe('real HTTP + Socket.IO over loopback, disposable saves',()=>{
  let server:Awaited<ReturnType<typeof makeServer>>,url:string,saveDir:string
  let clients:Client[]
  async function boot() {
    server=await makeServer({saveDir,idleMs:80})
    url='http://127.0.0.1:'+await server.listen(0)
  }
  async function client(transport='websocket') {
    const s:Client=io(url,{forceNew:true,reconnection:false,transports:[transport],timeout:1800})
    clients.push(s)
    await new Promise<void>((resolve,reject)=>{
      s.once('connect',resolve)
      s.once('connect_error',reject)
    })
    return s
  }
  beforeEach(async()=>{
    clients=[]
    saveDir=mkdtempSync(join(tmpdir(),'gym-network-'))
    await boot()
  })
  afterEach(async()=>{
    clients.forEach(s=>s.disconnect())
    await server.close()
    rmSync(saveDir,{recursive:true,force:true})
  })

  it('creates, rejects third player, separates character identities, shares readiness and pose',async()=>{
    expect(await (await fetch(url+'/healthz')).json()).toEqual({ok:true})
    const [a,b,c]=await Promise.all([client(),client(),client('polling')])
    expect((await enter(c,{op:'join',code:'../../',name:'Дима'})).ok).toBe(false)
    expect((await enter(c,{op:'create',name:'<b>чужой</b>'})).ok).toBe(false)
    const {ticket:ta,room}=accept(await enter(a,{op:'create',name:'Анна'}))
    expect(ta.code).toMatch(/^[A-Z0-9]{6}$/)
    expect(room.started).toBe(false)
    expect((await command(a,1,{op:'action',action:{type:'train',exerciseId:1}})).ok).toBe(false)
    const {ticket:tb,room:pair}=accept(await enter(b,{op:'join',code:ta.code,name:'Пётр'}))
    expect(tb.id).not.toEqual(ta.id)
    expect(tb.token).not.toEqual(ta.token)
    expect(pair.players.map(p=>p.name)).toEqual(['Анна','Пётр'])
    expect(JSON.stringify(pair)).not.toContain(ta.token)
    expect((await enter(c,{op:'join',code:ta.code,name:'Третий'})).ok).toBe(false)
    expect((await enter(c,{op:'resume',code:ta.code,token:'a'.repeat(43)})).ok).toBe(false)
    expect((await command(a,2,{op:'ready',value:true})).ok).toBe(true)
    const ready=new Promise<void>(resolve=>a.on('patch',p=>{if (p.started) resolve()}))
    expect((await command(b,1,{op:'ready',value:true})).ok).toBe(true)
    await ready
    const pose=new Promise<void>(resolve=>b.once('pose',p=>{
      expect(p.id).toBe(ta.id)
      expect(p.anim).toBe('jump')
      expect(p.pos.x).toBeGreaterThan(-1)
      resolve()
    }))
    a.emit('move',{pos:{x:-.85,y:.25,z:4},zone:1,yaw:.7,anim:'jump'})
    await pose
    expect((await command(b,2,{op:'action',action:{type:'travel',zone:12}})).ok).toBe(false)
    expect((await command(a,3,{op:'action',action:{type:'lift',objectId:1}})).ok).toBe(false)
    const content=readFileSync(join(saveDir,ta.code+'.ggsave'),'utf8')
    expect(content).not.toContain(ta.token)
    expect(content).not.toContain(tb.token)
    expect((await fetch(url+'/'+ta.code+'.ggsave')).status).toBe(404)
  })

  it('reserves the second seat exactly once under a simultaneous join and isolates the other room',async()=>{
    const [host,b,c]=await Promise.all([client(),client(),client()])
    const {ticket}=accept(await enter(host,{op:'create',name:'Хозяин'}))
    const rivals=[b,c]
    const results=await Promise.all(rivals.map(peer=>enter(peer,{op:'join',code:ticket.code,name:'Алекс'})))
    expect(results.filter(result=>result.ok)).toHaveLength(1)
    const winner=results.findIndex(result=>result.ok)
    const guest=accept(results[winner]).ticket
    const other=rivals[1-winner]
    const foreign=accept(await enter(other,{op:'create',name:'Алекс'}))
    expect(foreign.ticket.code).not.toBe(ticket.code)
    const leaked:string[]=[]
    other.onAny(event=>{if (['snapshot','patch','events','pose'].includes(event)) leaked.push(event)})
    await command(host,1,{op:'ready',value:true})
    await command(rivals[winner],1,{op:'ready',value:true})
    expect((await command(host,2,{op:'action',action:{type:'train',exerciseId:1}})).ok).toBe(true)
    const observed=new Promise<string>(resolve=>rivals[winner].once('pose',p=>resolve(p.anim)))
    host.emit('move',{pos:{x:-1,y:0,z:4},zone:1,yaw:0,anim:'joy'})
    expect(await observed).toBe('joy')
    await other.timeout(1000).emitWithAck('pingTime')
    expect(leaked).toEqual([])
    const store=new RoomStore(saveDir)
    const room=store.load(ticket.code)!.room
    expect(room.players.map(p=>p.id)).toEqual([ticket.id,guest.id])
    expect(room.world.teamReps).toBe(1)
    expect(store.load(foreign.ticket.code)!.room).toEqual(foreign.room)
    expect((await enter(await client(),{op:'resume',code:ticket.code,token:foreign.ticket.token})).ok).toBe(false)
  })

  it('validates reps and energy, synchronizes partners, persists rewards once even across restart',async()=>{
    const [a,b]=await Promise.all([client(),client()])
    const ta=accept(await enter(a,{op:'create',name:'Аня'})).ticket
    const tb=accept(await enter(b,{op:'join',code:ta.code,name:'Ваня'})).ticket
    await command(a,1,{op:'ready',value:true})
    await command(b,1,{op:'ready',value:true})
    const state=()=>new RoomStore(saveDir).load(ta.code)!.room
    const rep:Command={op:'action',action:{type:'train',exerciseId:1,load:1}}
    // Can't reach the first station from the second spawn.
    expect((await command(b,2,rep)).ok).toBe(false)
    expect((await command(a,2,{op:'action',action:{type:'train',exerciseId:1,money:999999} as never})).ok).toBe(false)
    expect((await command(a,3,{op:'action',action:{type:'buy', itemId:GEAR[0].id}})).ok).toBe(false)
    expect(state().world.teamReps).toEqual(0)
    await pause(360)
    b.emit('move',{zone:1,pos:{x:-1.22,y:0,z:4.7},yaw:0,anim:'walk'})
    await b.timeout(1000).emitWithAck('pingTime')
    expect((await command(a,4,rep)).ok).toBe(true)
    const first=state()
    expect(first.players[0].money).toBeGreaterThan(0)
    expect(first.players[0].energy).toBeLessThan(100)
    expect(first.players[0].stats.arms).toBeGreaterThan(1)
    expect(first.players[1].money).toBe(0)
    expect((await command(b,3,rep)).ok).toBe(true)
    const pair=state()
    expect(pair.world.teamReps).toBe(2)
    expect(pair.players.every(p=>p.totals.sync===1)).toBe(true)
    expect((await command(a,5,rep)).ok).toBe(false)
    expect((await command(a,6,{op:'action',action:{type:'rest'}})).ok).toBe(false)
    expect((await command(a,4,rep)).ok).toBe(true)
    expect(state().world.teamReps).toBe(2)
    await server.close()
    await pause(1050) // genuine training cooldown expires; old seq still must not pay
    await boot()
    const reloaded=await client()
    const ticket=(await resume(reloaded,ta)).ticket
    expect(ticket.seq).toBe(4)
    expect((await command(reloaded,4,rep)).ok).toBe(true)
    const joined=await resume(await client(),tb)
    expect(joined.room.world.teamReps).toBe(2)
    expect(joined.room.players.map(p=>p.money)).toEqual(pair.players.map(p=>p.money))
    expect(joined.room.players[1].stats.arms).toBe(pair.players[1].stats.arms)
  })

  it('prices, equips and persists inventory per player, handles a forced save failure atomically',async()=>{
    const fixture=createFixture(1)
    try {
      await server.close()
      server=await makeServer({saveDir:fixture.saveDir})
      url='http://127.0.0.1:'+await server.listen(0)
      const [a,b]=await Promise.all([client(),client()])
      await resume(a,fixture.tickets[0])
      const state=()=>new RoomStore(fixture.saveDir).load(fixture.code)!.room
      await resume(b,fixture.tickets[1])
      const initial=state(),p=initial.players[0]
      const item=GEAR.find(x=>x.zone===1 && x.level<=p.level)!
      const buy:Command={op:'action',action:{type:'buy',itemId:item.id}}
      const cost=price(p,item,initial.world)
      expect((await command(a,1,buy)).ok).toBe(true)
      const after=state()
      expect(after.players[0].equipment[item.slot]).toBe(item.id)
      expect(after.players[0].money-after.players[0].totals.earned).toBe(p.money-p.totals.earned-cost)
      expect(after.players[1].equipment).toEqual(initial.players[1].equipment)
      expect((await command(a,2,buy)).ok).toBe(false)
      expect(state().players[0].totals.purchases).toBe(1)
      const donate:Command={op:'action',action:{type:'donate',amount:12}}
      const { vi }=await import('vitest')
      const warn=vi.spyOn(console,'error').mockImplementation(()=>{})
      const write=vi.spyOn(RoomStore.prototype,'commit').mockImplementationOnce(()=>{throw new Error('IO failure')})
      try {
        expect((await command(a,3,donate)).ok).toBe(false)
        expect(state().world.fund).toBe(after.world.fund)
      } finally {write.mockRestore();warn.mockRestore()}
      expect((await command(a,3,donate)).ok).toBe(true)
      expect((await command(a,3,donate)).ok).toBe(true)
      expect(state().world.fund).toBe(after.world.fund+12)
    } finally {
      await server.close()
      fixture.cleanup()
      await boot()
    }
  })

  it('cancels a shared countdown on link loss and never pays for a stale attempt',async()=>{
    const fixture=createFixture(1)
    try {
      await server.close()
      const store=new RoomStore(fixture.saveDir)
      const seed=store.load(fixture.code)!
      seed.room.players.forEach((p,i)=>{p.pos={x:i?1.2:-1.2,y:0,z:-2}})
      store.commit(seed)
      server=await makeServer({saveDir:fixture.saveDir})
      url='http://127.0.0.1:'+await server.listen(0)
      const [a,b]=await Promise.all([client(),client()])
      await resume(a,fixture.tickets[0])
      await resume(b,fixture.tickets[1])
      const invite:Command={op:'action',action:{type:'invite',objectId:16}}
      const accept:Command={op:'action',action:{type:'accept'}}
      expect((await command(a,1,invite)).ok).toBe(true)
      expect((await command(a,2,accept)).ok).toBe(false)
      expect((await command(b,1,accept)).ok).toBe(true)
      const countdown=store.load(fixture.code)!.room
      expect(countdown.coop?.phase).toBe('countdown')
      const left=new Promise<void>(resolve=>a.once('snapshot',r=>{if (!r.players[1].online) resolve()}))
      b.disconnect()
      await left
      expect((await command(a,3,invite)).ok).toBe(false)
      const resumed=await resume(await client(),fixture.tickets[1])
      expect(resumed.room.coop).toBeNull()
      expect((await command(a,4,{op:'action',action:{type:'rep'}})).ok).toBe(false)
      expect(resumed.room.world.coopLifts).toBe(0)
      expect(resumed.room.world.unlocked).toBe(1)
      expect(resumed.room.players.map(p=>p.money)).toEqual(seed.room.players.map(p=>p.money))
      expect((await command(a,5,invite)).ok).toBe(true)
    } finally {await server.close();fixture.cleanup();await boot()}
  })

  it.each([[3,17],[12,18]])('zone %i: paired station %i settles both trainees only after both inputs',async(zone,exerciseId)=>{
    const fixture=createFixture(zone)
    try {
      await server.close()
      const store=new RoomStore(fixture.saveDir)
      const seed=store.load(fixture.code)!
      const point=layout(zone).find(a=>a.kind==='exercise' && a.id===String(exerciseId))!
      seed.room.players.forEach((p,i)=>{p.pos={x:point.x+(i?1.42:-1.42),y:0,z:point.z}})
      store.commit(seed)
      server=await makeServer({saveDir:fixture.saveDir})
      url='http://127.0.0.1:'+await server.listen(0)
      const [a,b]=await Promise.all([client(),client()])
      await resume(a,fixture.tickets[0])
      await resume(b,fixture.tickets[1])
      const rep:Command={op:'action',action:{type:'train',exerciseId,active:true}}
      type Wire={pressSet?:{count:number;target:number;minGapMs:number}}
      async function separateSeries(socket:Client,id:string,startSeq:number,verifyFirst:boolean){
        let progress:Wire['pressSet']
        const watch=(patch:import('../../shared/types').RoomPatch)=>{
          const delta=patch.players?.find(p=>p.id===id) as Wire|undefined
          if(delta&&'pressSet' in delta)progress=delta.pressSet
        }
        socket.on('patch',watch)
        try{
          let seq=startSeq
          expect((await command(socket,++seq,rep)).ok).toBe(true)
          expect(progress?.count).toBe(1)
          expect(progress?.target).toBeGreaterThan(1)
          if(verifyFirst){
            const first=store.load(fixture.code)!.room
            expect(first.world.teamReps).toBe(0)
            expect(first.players.every(p=>!p.pendingSync)).toBe(true)
            expect((await command(socket,seq,rep)).ok).toBe(true)
            expect(progress?.count).toBe(1)
          }
          const target=progress!.target,gap=progress!.minGapMs
          for(let i=1;i<target;i++){
            await pause(Math.max(160,gap+45));expect((await command(socket,++seq,rep)).ok).toBe(true)
          }
          expect(progress?.count??0).toBe(0)
          return seq
        }finally{socket.off('patch',watch)}
      }
      const firstId=fixture.tickets[0].id, secondId=fixture.tickets[1].id
      const seq=await separateSeries(a,firstId,0,true)
      const queued=store.load(fixture.code)!.room
      expect(queued.players[0].pendingSync?.exerciseId).toBe(exerciseId)
      expect(queued.world.teamReps).toBe(0)
      const left=new Promise<void>(resolve=>a.once('snapshot',r=>{if (!r.players[1].online) resolve()}))
      b.disconnect()
      await left
      const next=await client()
      const back=await resume(next,fixture.tickets[1])
      expect(back.room.players[0].pendingSync).toBeNull()
      await separateSeries(next,secondId,back.ticket.seq,false)
      expect(store.load(fixture.code)!.room.world.teamReps).toBe(0)
      await separateSeries(a,firstId,seq,false)
      const paired=store.load(fixture.code)!.room
      expect(paired.world.teamReps).toBe(2)
      expect(paired.players.every(p=>!p.pendingSync && p.totals.exercises[exerciseId]===1)).toBe(true)
    } finally {await server.close();fixture.cleanup();await boot()}
  })

  it('streams bounded partner poses and compact deltas, no periodic full-state frames',async()=>{
    const [a,b]=await Promise.all([client(),client()])
    const first=accept(await enter(a,{op:'create',name:'Дима'}))
    const both=accept(await enter(b,{op:'join',code:first.ticket.code,name:'Катя'}))
    await command(a,1,{op:'ready',value:true})
    await command(b,1,{op:'ready',value:true})
    const snapshots:string[]=[], poses:number[]=[], patches:number[]=[]
    const size=(x:unknown)=>Buffer.byteLength(JSON.stringify(x))
    const last=both.room.players[0].pos
    let x=last.x
    b.on('snapshot',r=>snapshots.push(r.code))
    b.on('pose',p=>{poses.push(size(p));x=p.pos.x})
    b.on('patch',p=>patches.push(size(p)))
    // Wrong zone and a forged far pose cannot grant access to the far lifting pedestal.
    a.emit('move',{pos:{x:10,y:0,z:4},zone:2,yaw:0,anim:'run'})
    a.emit('move',{pos:{x:10,y:0,z:4},zone:1,yaw:0,anim:'run'})
    await a.timeout(1000).emitWithAck('pingTime')
    expect((await command(a,2,{op:'action',action:{type:'lift',objectId:1}})).ok).toBe(false)
    for (let i=0;i<12;i++){
      await pause(52)
      a.emit('move',{pos:{x:-1+Math.sin(i*.18),y:0,z:4},zone:1,yaw:i*.02,anim:'walk'})
    }
    await pause(70)
    expect(snapshots).toHaveLength(0)
    expect(poses.length).toBeGreaterThanOrEqual(10)
    expect(x).toBeLessThan(1)
    expect(patches.length).toBeGreaterThanOrEqual(1)
    expect(Math.max(...poses)).toBeLessThan(240)
    expect(Math.max(...patches)).toBeLessThan(size(both.room)/2)
  })

  it('replays a lost first acknowledgement without allocating a new room or a second seat',async()=>{
    const create:Handshake={op:'create',name:'Олег',proof:issueToken()}
    const first=accept(await enter(await client(),create))
    const retry=accept(await enter(await client(),create))
    expect(retry.ticket).toEqual(first.ticket)
    expect(retry.room.players).toHaveLength(1)
    const join:Handshake={op:'join',code:first.ticket.code,name:'Алина',proof:issueToken()}
    const second=accept(await enter(await client(),join))
    await server.close()
    await boot()
    const joined=accept(await enter(await client(),join))
    expect(joined.ticket).toEqual(second.ticket)
    expect(joined.room.players).toHaveLength(2)
    expect((await enter(await client(),{...join,proof:issueToken()})).ok).toBe(false)
  })

  it('rejects slot theft after disconnect, resumes, safely replaces a stale tab, reloads after idle and restart',async()=>{
    const [a,b,c]=await Promise.all([client(),client(),client()])
    const ta=accept(await enter(a,{op:'create',name:'Хозяин'})).ticket
    const tb=accept(await enter(b,{op:'join',code:ta.code,name:'Напарник'})).ticket
    await command(a,1,{op:'ready',value:true})
    await command(b,1,{op:'ready',value:true})
    const offline=new Promise<void>(resolve=>a.once('snapshot',r=>{if (!r.players[1].online) resolve()}))
    b.disconnect()
    await offline
    expect((await enter(c,{op:'join',code:ta.code,name:'Третий'})).ok).toBe(false)
    expect((await resume(c,tb)).room.started).toBe(true)
    const tab=await client()
    const replaced=new Promise<void>(resolve=>c.once('replaced',resolve))
    expect((await resume(tab,tb)).ticket.id).toBe(tb.id)
    await replaced
    tab.disconnect()
    a.disconnect()
    await pause(450)
    expect(server.activeCount()).toBe(0)
    const fresh=await resume(await client(),ta)
    expect(fresh.room.players.map(p=>p.online)).toEqual([true,false])
    expect(fresh.ticket.seq).toBe(1)
    await server.close()
    await boot()
    const again=await resume(await client(),tb)
    expect(again.room.started).toBe(true)
    expect(again.room.players[1].id).toBe(tb.id)
    expect(again.room.players[0].online).toBe(false)
  })
})
