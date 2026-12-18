/**
 * Run after npm run build. A real Chromium user and a Socket.IO partner on a
 * disposable, progression-ready room. Only public commands and controls after
 * loading the offline fixture. No debug routes or real saves.
 */
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { chromium, type Browser, type Page } from '@playwright/test'
import { io, type Socket } from 'socket.io-client'
import type { ClientEvents, ServerEvents, Pose, GameAction, RoomPatch } from '../shared/types'
import { createFixture, seedBrowser } from './network/fixture'

const f=createFixture(1)
const app=spawn(process.execPath,['dist-server/index.js'],{
  env:{...process.env,PORT:'0',HOST:'127.0.0.1',SAVE_DIR:f.saveDir,NODE_ENV:'production'},
  stdio:['ignore','pipe','inherit']
})
const endpoint=new Promise<string>((resolve,reject)=>{
  const timer=setTimeout(()=>reject(new Error('Build first: npm run build')),8000)
  app.once('exit',()=>{ clearTimeout(timer); reject(new Error('Server exited before listen')) })
  app.stdout.on('data',data=>{
    const url=String(data).match(/http:\/\/127\.0\.0\.1:\d+/)?.[0]
    if(url){clearTimeout(timer);resolve(url)}
  })
})

async function until(check:()=>boolean,label:string,ms=12000){
  const limit=Date.now()+ms
  while(!check()){
    assert.deepEqual(errors,[])
    assert.ok(Date.now()<limit,'Timeout: '+label)
    await sleep(45)
  }
}
async function capture(page:Page,name:string){
  const path=process.env.PLAYER_CAPTURES
  if(!path)return
  mkdirSync(path,{recursive:true})
  await page.screenshot({path:join(path,name+'.png')})
}

let browser:Browser|undefined, page:Page|undefined
let partner:Socket<ServerEvents,ClientEvents>|undefined
const errors:string[]=[], poses:Pose[]=[], patches:RoomPatch[]=[]
try{
  const url=await endpoint
  const executablePath=process.env.CHROMIUM_PATH
  browser=await chromium.launch({
    executablePath,ignoreDefaultArgs:executablePath?['--disable-dev-shm-usage']:undefined,
    args:executablePath?['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader',
      '--disable-accelerated-2d-canvas','--disable-gpu-rasterization']:undefined
  })
  const context=await browser.newContext({
    viewport:{width:1176,height:676},
    // Keep the software renderer's GPU process under its container memory budget.
    deviceScaleFactor:executablePath?.65:1,
  })
  await context.addInitScript(seedBrowser,f.tickets[0])
  await context.addInitScript(()=>{
    if(location.protocol==='http:')localStorage.setItem('gog.ui.settings',JSON.stringify({quality:'low'}))
  })
  page=await context.newPage()
  page.setDefaultTimeout(14000)
  page.on('crash',()=>errors.push('Chromium terminated the game tab'))
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text())})
  await page.goto(url)
  await page.click('[data-do="resume"]')
  await page.waitForSelector('[data-do="interact"]')
  const s:Socket<ServerEvents,ClientEvents>=io(url,{transports:['websocket'],reconnection:false})
  partner=s
  s.on('pose',ev=>poses.push(ev))
  s.on('patch',patch=>patches.push(patch))
  s.on('roundTrip',reply=>reply())
  const ticket=f.tickets[1]
  const reply=await s.timeout(5000).emitWithAck('enter',{op:'resume',code:ticket.code,token:ticket.token})
  assert.ok(reply.ok,'Second player did not connect')
  let seq=reply.ticket.seq
  const act=(action:GameAction)=>s.timeout(3000).emitWithAck('command',{seq:++seq,cmd:{op:'action',action}})
  const movePartner=(z:number)=>s.emit('move',{pos:{x:1.2,y:0,z},zone:1,yaw:-Math.PI/2,anim:'walk'})
  await until(()=>poses.length>0,'pose after resume')
  const k=page.keyboard
  await k.down('Shift')
  await k.down('a')
  await until(()=>poses.some(p=>p.pos.x<-2.18&&p.anim==='sprint'),'sprint')
  await k.up('a')
  await k.up('Shift')
  await until(()=>poses.at(-1)?.anim==='idle','stop')
  assert.ok(poses.at(-1)!.pos.x>=-2.412,'Crossed the bottle stand')
  await k.press('Space')
  await until(()=>poses.some(p=>p.anim==='jump'&&p.pos.y>.4),'jump')
  await until(()=>poses.at(-1)?.anim==='idle','jump stop')
  await k.press('f')
  await until(()=>poses.at(-1)?.anim==='flex','flex')
  await k.press('g')
  await until(()=>poses.at(-1)?.anim==='dance','dance')
  await k.press('g')
  await until(()=>poses.at(-1)?.anim==='joy','joy')
  await k.press('g')
  await until(()=>poses.at(-1)?.anim==='victory','victory')
  console.log('PASS peer saw',Array.from(new Set(poses.map(p=>p.anim))).join(', '),'max Y',Math.max(...poses.map(p=>p.pos.y)).toFixed(2))
  await k.press('e')
  await page.waitForSelector('[data-do="repeat"]')
  await page.mouse.move(428,230)
  await page.mouse.down()
  const reps=()=>patches.some(d=>d.players?.some(p=>p.id===f.tickets[0].id&&p.lastExercise===1))
  await until(reps,'training')
  await sleep(315)
  await capture(page,'bottles')
  await until(()=>patches.some(d=>d.players?.some(p=>(p.totals?.reps??0)>=2)),'auto repeat')
  await page.mouse.up()
  await k.press('e')
  await page.waitForSelector('[data-do="interact"]')
  console.log('PASS E, hold, repeated water curls, release')
  // Reposition on the lane freely before requesting a two-person carry.
  await k.down('w')
  // At z=-.96 and x≈-2.41 the rest bench still wins the nearest-anchor
  // election. Walk past it by geometry instead of relying on render overshoot.
  await until(()=>poses.at(-1)!.pos.z< -1.65,'walk past the bench to the stage')
  await k.up('w')
  await until(()=>poses.at(-1)?.anim==='idle','stop at stage')
  if (!await page.locator('[data-do="team"]').count()) {
    await k.down('d')
    try{await until(()=>poses.at(-1)!.pos.x> -1.30,'enter the actual cooperative approach')}
    finally{await k.up('d')}
  }
  for(let j=0;j<12;j++){movePartner(4-(j+1)*.47);await sleep(88)}
  await page.waitForSelector('[data-do="team"]')
  await k.press('q')
  const phase=(name:string)=>patches.some(p=>p.coop?.phase===name)
  await until(()=>phase('invite'),'invite')
  const accept=await act({type:'accept'})
  assert.ok(accept.ok,'Partner could not accept carry')
  await until(()=>phase('active'),'countdown')
  await page.waitForSelector('[data-do="repeat"]')
  const firstCarry=poses.length
  const stage=patches.slice().reverse().find(p=>p.coop?.phase==='active')!.coop!
  assert.ok(stage.startsAt>0,'a real active attempt is identified by its server clock')
  // W is movement. Clicks are individual and can be made while carrying.
  await k.down('w')
  try{
    for(let j=0;j<100&&!phase('won');j++){
      movePartner(Math.min(4,-2+j*.51))
      await page.mouse.click(428,230)
      if(!phase('won'))await act({type:'rep',startsAt:stage.startsAt} as GameAction)
      if(j===14)await capture(page,'carry')
      await sleep(165)
    }
  }finally{await k.up('w')}
  assert.ok(phase('won'),'Carrying the couch did not reach zone 2')
  await until(()=>patches.some(p=>p.world?.unlocked===2),'unlock zone 2')
  await until(()=>patches.some(p=>p.coop===null&&p.tick>patches.find(s=>s.coop?.phase==='won')!.tick),'end of win')
  assert.ok(poses.slice(firstCarry).some(p=>p.pos.z>3.64),'Player never reached the finish')
  await k.press('f')
  await until(()=>poses.at(-1)?.anim==='flex','flex after carry')
  assert.ok(poses.at(-1)!.pos.z>3.64,'Snapped back after carry')
  await capture(page,'finished')
  console.log('PASS Q, W + individual clicks, carrying, zone 2, no snap-back')
  await page.mouse.move(480,224)
  await page.mouse.down({button:'right'})
  await page.mouse.move(766,246,{steps:6})
  await page.mouse.up({button:'right'})
  await page.mouse.wheel(0,-100)
  const before=poses.length
  await k.down('w')
  await until(()=>poses.slice(before).some(p=>p.anim==='run'&&p.pos.x>-.83),'turned run')
  await k.up('w')
  await until(()=>poses.at(-1)?.anim==='idle','stop after drag')
  await k.press('Tab')
  await sleep(575)
  const last=poses.at(-1)!.pos
  await k.down('w')
  await sleep(500)
  await k.up('w')
  assert.deepEqual(poses.at(-1)!.pos,last)
  await page.click('[data-do="panel:look"]')
  const field=page.locator('input[data-color="shirt"]')
  const original=await field.inputValue()
  const changed=original==='#f12968'?'#9bff16':'#f12968'
  const acknowledged=()=>patches.some(d=>d.players?.some(p=>p.id===f.tickets[0].id&&p.look?.shirt===changed))
  await field.fill(changed)
  await sleep(545)
  await capture(page,'editor-in-game')
  assert.ok(!acknowledged(),'Local appearance draft leaked to the server')
  assert.deepEqual(poses.at(-1)!.pos,last)
  await k.press('Escape')
  await page.click('[data-do="panel:look"]')
  assert.equal(await field.inputValue(),original,'Cancel must restore the original shirt')
  await field.fill(changed)
  await page.click('[data-do="saveLook"]')
  await until(acknowledged,'appearance confirmation')
  assert.deepEqual(poses.at(-1)!.pos,last)
  console.log('PASS editor draft, cancel, save, peer confirmation, no movement')
  assert.deepEqual(errors,[])
  console.log('PASS right-drag, zoom input, camera-relative motion, modal lock, no console errors')
}catch(error){
  if(page)await capture(page,'controls-failure').catch(()=>undefined)
  console.error('Last positions:',poses.slice(-3).map(p=>[p.pos,p.anim]),errors)
  throw error
}finally{
  partner?.disconnect()
  await browser?.close()
  if(app.exitCode===null&&!app.signalCode){
    const stopped=once(app,'exit')
    app.kill('SIGTERM')
    await stopped
  }
  f.cleanup()
}
