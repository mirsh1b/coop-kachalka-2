/** Reconnect a real browser over loopback while a stand-in slow server delays only
 * its room-resume acknowledgement. Transport pings alone must not enable play. */
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'
import {once} from 'node:events'
import {build} from 'esbuild'
import {chromium,type Browser} from '@playwright/test'
import {Server} from 'socket.io'
import {bindRooms} from '../../server/rooms'
import {RoomStore} from '../../server/persistence'
import type {ClientEvents,ServerEvents,RoomState} from '../../shared/types'
import type {Network} from '../../src/network'

interface Scenario {
  net:Network
  room?:RoomState
  id:string
  connected:boolean
  resets:number
  statuses:{on:boolean,resets:number}[]
}
declare global { interface Window {gateQa:Scenario} }

const result=await build({entryPoints:[process.env.NET_SOURCE??'src/network/index.ts'],
  bundle:true,format:'iife',globalName:'GymNet',write:false})
const markup=`<!doctype html><meta charset="utf-8"><script src="/qa.js"></script><script>
  const q=window.gateQa={id:'',resets:0,connected:false,statuses:[]};
  q.net=new GymNet.Network({
    state(room,id){q.room=room;q.id=id}, status(on){q.connected=on;q.statuses.push({on,resets:q.resets})},
    reset(){q.resets++}, left(){q.room=null}, events(){}, notice(){},
  });
</script>`
const saves=mkdtempSync(join(tmpdir(),'gym-resume-gate-'))
const http=createServer((req,res)=>{
  res.setHeader('content-type',req.url==='/qa.js'?'text/javascript':'text/html')
  res.end(req.url==='/qa.js'?result.outputFiles[0].contents:markup)
})
const io=new Server<ClientEvents,ServerEvents>(http,{serveClient:false})
let dropped='',hold=false,delayedAck:(()=>void)|undefined,pings=0
io.on('connection',socket=>{
  socket.use((packet,next)=>{
    if(hold && socket.id!==dropped && packet[0]==='pingTime')pings++
    if(hold && socket.id!==dropped && packet[0]==='enter' && packet[1]?.op==='resume' && !delayedAck){
      delayedAck=next
      return
    }
    next()
  })
})
const rooms=bindRooms(io,new RoomStore(saves))
let browser:Browser|undefined
async function eventually(check:()=>boolean,label:string){
  const limit=Date.now()+6500
  while(!check()&&Date.now()<limit)await delay(35)
  assert.ok(check(),label)
}
try{
  http.listen(0,'127.0.0.1')
  await once(http,'listening')
  const addr=http.address()
  assert.ok(addr&&typeof addr!=='string')
  const url='http://127.0.0.1:'+addr.port
  const path=process.env.CHROMIUM_PATH
  browser=await chromium.launch({executablePath:path,ignoreDefaultArgs:path?['--disable-dev-shm-usage']:undefined})
  const host=await (await browser.newContext()).newPage()
  const guest=await (await browser.newContext()).newPage()
  const errors:string[]=[]
  host.on('pageerror',e=>errors.push(e.message));guest.on('pageerror',e=>errors.push(e.message))
  await host.goto(url)
  await host.evaluate(()=>window.gateQa.net.create('Влад'))
  await host.waitForFunction(()=>window.gateQa.connected&&!!window.gateQa.room,{},{timeout:6500})
  const first=await host.evaluate(()=>({id:window.gateQa.id,code:window.gateQa.room!.code}))
  const existing=[...io.sockets.sockets.values()][0]
  assert.ok(existing)
  await guest.goto(url+'/?room='+first.code)
  await guest.evaluate(code=>window.gateQa.net.join(code,'Юля'),first.code)
  await guest.waitForFunction(()=>window.gateQa.connected&&window.gateQa.room?.players.length===2,{},{timeout:6500})
  const second=await guest.evaluate(()=>window.gateQa.id)
  const before=await host.evaluate(()=>({n:window.gateQa.statuses.length,resets:window.gateQa.resets}))
  hold=true
  dropped=existing.id
  existing.conn.close()
  await eventually(()=>!!delayedAck && pings>0,'Reconnected transport and its ping arrived while room binding was delayed')
  await delay(240)
  const whileWaiting=await host.evaluate(n=>window.gateQa.statuses.slice(n).map(s=>s.on),before.n)
  assert.ok(whileWaiting.length>0&&whileWaiting.every(on=>!on),
    'Loopback transport responded, but controls must stay offline until the room is restored: '+JSON.stringify(whileWaiting))
  assert.equal(await host.evaluate(()=>window.gateQa.connected),false)
  hold=false
  delayedAck!()
  await host.waitForFunction(n=>window.gateQa.connected&&window.gateQa.resets>n,before.resets,{timeout:6500})
  await guest.waitForFunction(()=>window.gateQa.room?.players.every(p=>p.online),{},{timeout:6500})
  assert.deepEqual(await host.evaluate(()=>window.gateQa.room!.players.map(p=>p.id)),[first.id,second])
  assert.equal(await host.evaluate(n=>window.gateQa.statuses.slice(n).find(s=>s.on)!.resets,before.n),before.resets+1)
  assert.deepEqual(errors,[])
  console.log('PASS: while delayed room resume is pending, pings do not enable play; existing pair reenabled after snapshot reset.')
}finally{
  await browser?.close()
  rooms.stop()
  await io.close()
  rmSync(saves,{recursive:true,force:true})
}
