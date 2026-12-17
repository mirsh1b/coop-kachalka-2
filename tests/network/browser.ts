/**
 * Standalone QA for the actual browser adapter with independent storage and transport.
 * node --import tsx tests/network/browser.ts (CHROMIUM_PATH optional)
 * Gameplay UI walkthroughs are separate: here the controls are Network's public API.
 */
import { strict as assert } from 'node:assert'
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs'
import type { Socket as Transport } from 'node:net'
import { createServer, request } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { build } from 'esbuild'
import { chromium, type Browser, type Page } from '@playwright/test'
import { makeServer } from '../../server/http'
import type { Network } from '../../src/network'
import type { RoomState } from '../../shared/types'

interface Session {
  net:Network
  room?:RoomState
  self:string
  connected:boolean
  resets:number
  notices:string[]
}
declare global { interface Window { qa:Session } }
const directory=mkdtempSync(join(tmpdir(),'gym-transport-'))
const dist=join(directory,'static'),saveDir=join(directory,'saves')
let service:Awaited<ReturnType<typeof makeServer>>|undefined, browser:Browser|undefined

async function clients() {
  const script=await build({entryPoints:['src/network/index.ts'],bundle:true,format:'iife',globalName:'GymNet',write:false})
  mkdirSync(dist)
  writeFileSync(join(dist,'client.js'),script.outputFiles[0].contents)
  writeFileSync(join(dist,'index.html'),`<!doctype html><meta charset="utf-8"><title>Транспорт</title>
  <script src="/client.js"></script><script>
    const q=window.qa={connected:false,resets:0,notices:[],self:''}
    q.net=new GymNet.Network({
      status(on){q.connected=on}, notice(text){q.notices.push(text)}, events(){},
      state(room,id){q.room=room;q.self=id}, reset(){q.resets++},
      left(){q.room=null;q.self=''}
    })
  </script>`)
  service=await makeServer({dist,saveDir})
  const streams=new Set<Transport>()
  service.http.on('connection',socket=>{
    streams.add(socket)
    socket.once('close',()=>streams.delete(socket))
  })
  const port=await service.listen(0)
  const url='http://127.0.0.1:'+port
  browser=await chromium.launch({
    executablePath:process.env.CHROMIUM_PATH,ignoreDefaultArgs:['--disable-dev-shm-usage']
  })
  const errors:string[]=[]
  const page=async()=>{
    const p=await (await browser!.newContext()).newPage()
    p.setDefaultTimeout(7500)
    p.on('pageerror',err=>errors.push(err.message))
    return p
  }
  const [a,b,c]=await Promise.all([page(),page(),page()])
  const online=(p:Page)=>p.waitForFunction(()=>window.qa.room?.players.length===2 && window.qa.room.players.every(p=>p.online))
  await a.goto(url)
  await a.evaluate(()=>window.qa.net.create('Влад'))
  await a.waitForFunction(()=>!!window.qa.room)
  const info=await a.evaluate(()=>({url:window.qa.net.inviteURL,id:window.qa.self,code:window.qa.room!.code}))
  assert.equal(info.url,url+'/?room='+info.code)
  await Promise.all([b.goto(info.url),c.goto(info.url)])
  await b.evaluate(()=>window.qa.net.join(window.qa.net.inviteCode,'Юля'))
  await Promise.all([online(a),online(b)])
  await c.evaluate(()=>window.qa.net.join(window.qa.net.inviteCode,'Третий'))
  await c.waitForFunction(()=>window.qa.notices.some(n=>n.includes('заняты')))
  assert.equal(await c.evaluate(()=>window.qa.net.canResume),false)
  const second=await b.evaluate(()=>window.qa.self)
  assert.notEqual(info.id,second)
  await Promise.all([a,b].map(p=>p.evaluate(()=>window.qa.net.ready())))
  await Promise.all([a,b].map(p=>p.waitForFunction(()=>window.qa.room?.started)))
  await a.evaluate(()=>window.qa.net.move({x:-1.12,y:.12,z:4},.2,'jump'))
  await b.waitForFunction(()=>window.qa.room!.players[0].anim==='jump')
  await b.evaluate(()=>window.qa.net.action({type:'travel',zone:0}))
  await a.waitForFunction(()=>window.qa.room!.players[1].zone===0)
  await b.reload()
  await Promise.all([online(a),online(b)])
  assert.equal(await b.evaluate(()=>window.qa.self),second)
  const tab=await b.context().newPage()
  await tab.goto(info.url)
  await tab.waitForFunction(()=>window.qa.connected)
  assert.equal(await tab.evaluate(()=>!!window.qa.room),false)
  await tab.close()
  // Ordinary navigation in the same profile should open the menu instead.
  await b.goto(info.url+'&fresh=1')
  await a.waitForFunction(()=>!window.qa.room!.players[1].online)
  await b.waitForFunction(()=>window.qa.connected)
  assert.equal(await b.evaluate(()=>!!window.qa.room),false)
  assert.ok(await b.evaluate(()=>window.qa.net.canResume))
  await b.evaluate(()=>window.qa.net.resume())
  await Promise.all([online(a),online(b)])
  assert.equal(await b.evaluate(()=>window.qa.self),second)
  assert.equal(await b.evaluate(()=>window.qa.room!.players[1].zone),0)
  // No server disconnect event: sever the isolated loopback transports as in an unclean outage.
  const interrupted=await Promise.all([a,b].map(p=>p.evaluate(()=>window.qa.resets)))
  for (const stream of streams) stream.destroy()
  await Promise.all([a,b].map((p,i)=>p.waitForFunction(n=>window.qa.resets>n,interrupted[i])))
  await Promise.all([online(a),online(b)])
  assert.equal(await a.evaluate(()=>window.qa.self),info.id)
  assert.equal(await b.evaluate(()=>window.qa.self),second)
  const prev=await Promise.all([a,b].map(p=>p.evaluate(()=>window.qa.resets)))
  await service.close()
  service=await makeServer({dist,saveDir})
  await service.listen(port)
  await Promise.all([a,b].map((p,i)=>p.waitForFunction(n=>window.qa.resets>n,prev[i])))
  await Promise.all([online(a),online(b)])
  assert.deepEqual(await a.evaluate(()=>window.qa.room!.players.map(p=>p.id)),[info.id,second])
  assert.equal(await a.evaluate(()=>window.qa.room!.players[1].zone),0)
  await b.evaluate(()=>window.qa.net.leave())
  await a.waitForFunction(()=>!window.qa.room!.players[1].online)
  await b.reload()
  await b.waitForFunction(()=>window.qa.connected)
  assert.equal(await b.evaluate(()=>!!window.qa.room),false)
  await b.evaluate(()=>window.qa.net.resume())
  await Promise.all([online(a),online(b)])
  const back=await b.evaluate(()=>window.qa.self)
  assert.equal(back,second)
  // Reopening our own invitation must not reserve a third seat or replace the partner.
  await b.evaluate(()=>window.qa.net.leave())
  await a.waitForFunction(()=>!window.qa.room!.players[1].online)
  await b.evaluate(()=>window.qa.net.join(window.qa.net.inviteCode,'Другая вкладка'))
  await Promise.all([online(a),online(b)])
  assert.equal(await b.evaluate(()=>window.qa.self),second)
  assert.equal(await b.evaluate(()=>window.qa.room!.players[1].name),'Юля')
  // A same-origin reverse proxy that supports ordinary HTTP but refuses upgrades.
  // Neither browser should need manual transport selection to get the pair online.
  let blocked=0,polling=0
  const proxy=createServer((req,res)=>{
    if (req.url?.includes('transport=polling')) polling++
    const upstream=request({host:'127.0.0.1',port,path:req.url,method:req.method,headers:req.headers},reply=>{
      res.writeHead(reply.statusCode??502,reply.headers)
      reply.pipe(res)
    })
    upstream.on('error',()=>res.destroy())
    res.on('close',()=>upstream.destroy())
    req.pipe(upstream)
  })
  proxy.on('upgrade',(_req,stream)=>{
    blocked++
    stream.end('HTTP/1.1 426 Upgrade Required\\r\\nConnection: close\\r\\nContent-Length: 0\\r\\n\\r\\n')
  })
  try {
    await new Promise<void>((resolve,reject)=>{
      proxy.once('error',reject)
      proxy.listen(0,'127.0.0.1',()=>resolve())
    })
    const addr=proxy.address()
    assert.ok(addr && typeof addr==='object')
    await c.goto('http://127.0.0.1:'+addr.port)
    await c.evaluate(()=>window.qa.net.create('Лена'))
    await c.waitForFunction(()=>!!window.qa.room)
    await b.goto(await c.evaluate(()=>window.qa.net.inviteURL))
    await b.evaluate(()=>window.qa.net.join(window.qa.net.inviteCode,'Глеб'))
    await Promise.all([online(b),online(c)])
    await Promise.all([b,c].map(p=>p.evaluate(()=>window.qa.net.ready())))
    await Promise.all([b,c].map(p=>p.waitForFunction(()=>window.qa.room?.started)))
    await c.evaluate(()=>window.qa.net.action({type:'train',exerciseId:1}))
    await b.waitForFunction(()=>window.qa.room?.world.teamReps===1)
    assert.ok(blocked>=2 && polling>=2)
  } finally {
    proxy.close()
    proxy.closeAllConnections()
  }
  assert.deepEqual(errors,[])
  console.log('PASS: independent browser contexts, invite, rejection, readiness, pose, travel, F5 recovery, fresh tab/menu, transport loss, server restart, leave + resume, HTTP fallback on blocked WebSocket')
}
try { await clients() }
finally {
  await browser?.close()
  await service?.close()
  rmSync(directory,{recursive:true,force:true})
}
