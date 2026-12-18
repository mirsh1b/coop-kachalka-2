/** Wall-clock browser QA only. Creates two new players with public UI and
 * reads their public room updates. Never imports a save or sends a game action directly. */
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {mkdtempSync,writeFileSync} from 'node:fs'
import {once} from 'node:events'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {setTimeout as sleep} from 'node:timers/promises'
import {chromium,type Browser,type Page} from '@playwright/test'
import type {RoomState,RoomPatch,PlayerState,GameEvent} from '../../shared/types'

const build=process.env.GYM_BUILD
if(!build)throw Error('Supply GYM_BUILD: an independent reviewed dev snapshot')
const duration=Number(process.env.WALL_MINUTES??12)*60000
const mode=process.env.GYM_MODE??'base'
const channel=mkdtempSync(join(tmpdir(),'gym-rpg5-real-'))
const reportDir=process.env.GYM_REPORT??channel
const prefix=mode
const startProc=Date.now()
const server=spawn(process.execPath,['dist-server/index.js'],{cwd:build,env:{...process.env,SAVE_DIR:join(channel,'saves'),HOST:'127.0.0.1',PORT:'0',NODE_ENV:'production'},stdio:['ignore','pipe','inherit']})
let stamp=startProc
const sec=()=>((Date.now()-stamp)/1000).toFixed(1)
const log=(...x:unknown[])=>console.log(sec()+'s',...x)
const browsers:Browser[]=[]
const errors:string[]=[]
const action=(p:Page,cmd:string)=>p.locator('[data-do="'+cmd+'"]').first()
const until=async(test:()=>boolean,label:string,ms=15_000)=>{
  const expiry=Date.now()+ms
  while(!test()){
    if(Date.now()>=expiry)throw Error('Wait failed: '+label)
    if(errors.length)throw Error(errors.join('; '))
    await sleep(60)
  }
}
type Datum={room?:RoomState;id?:string;pos?:{x:number;y:number;z:number};events:GameEvent[]}
function frame(payload:string|Buffer):unknown[]{
  const raw=String(payload),i=raw.indexOf('[')
  if(i<0)return []
  try{const decoded:unknown=JSON.parse(raw.slice(i));return Array.isArray(decoded)?decoded:[]}catch{return []}
}
function track(p:Page,d:Datum){
  p.on('crash',()=>errors.push('Chromium page crash'))
  p.on('pageerror',e=>errors.push(e.message))
  p.on('websocket',w=>{
    w.on('framesent',e=>{
      const [key,value]=frame(e.payload) as [string,{pos?:Datum['pos']}?]
      if(key==='move'&&value?.pos)d.pos=value.pos
    })
    w.on('framereceived',e=>{
      const [key,value]=frame(e.payload) as [(string|{room?:RoomState;ticket?:{id:string}})?,unknown?]
      if(key&&typeof key==='object'&&key.room&&key.ticket){d.room=key.room;d.id=key.ticket.id;d.pos=key.room.players.find(p=>p.id===d.id)?.pos}
      if(key==='snapshot')d.room=value as RoomState
      if(key==='patch'&&d.room){
        const n=value as RoomPatch,r=d.room
        if(n.started!==undefined)r.started=n.started
        if(n.coop!==undefined)r.coop=n.coop
        if(n.world)Object.assign(r.world,n.world)
        for(const p of n.players??[]){
          const existing=r.players.find(q=>q.id===p.id)
          if(existing)Object.assign(existing,p)
        }
        r.now=n.now;r.tick=n.tick
      }
      if(key==='events')d.events.push(...(value as GameEvent[]))
    })
  })
}
const read=(d:Datum)=>d.room?.players.find(x=>x.id===d.id)
const players: {page:Page,d:Datum;rests:number;manual:number;heldMs:number}[]=[]
type User=typeof players[number]
const me=(p:User):PlayerState=>{const v=read(p.d);assert(v);return v}
async function axis(p:User,k:'x'|'z',t:number,max=5_000){
  const x=()=>p.d.pos?.[k]??me(p).pos[k]
  if(Math.abs(x()-t)<.36)return
  const positive=x()<t
  const key=k==='x'?(positive?'d':'a'):(positive?'s':'w')
  let arrived=false
  for(let attempt=0;attempt<3&&!arrived;attempt++){
    await p.page.bringToFront()
    await p.page.keyboard.down(key)
    try {await until(()=>positive?x()>=t-.20:x()<=t+.20,'walk '+k+' → '+t+' at '+x(),max);arrived=true}
    catch(e){if(attempt===2||errors.length)throw e;await sleep(140)}
    finally {await p.page.keyboard.up(key)}
  }
  await sleep(140)
}
async function work(p:User){
  const pos=p.d.pos??me(p).pos
  const x=-1.95,z=p===players[0]?3.52:4.56
  if(Math.abs(pos.x-x)>.5||Math.abs(pos.z-z)>.65){
    await axis(p,'x',x)
    await axis(p,'z',z)
  }
  if(!await p.page.locator('.gu-work').count()){
    await action(p.page,'interact').waitFor({state:'visible',timeout:9000})
    await p.page.keyboard.press('KeyE')
    await p.page.locator('.gu-work').waitFor({state:'visible',timeout:9000})
  }
}
async function rest(p:User){
  await p.page.mouse.up().catch(()=>{})
  if(await p.page.locator('.gu-work').count())await p.page.keyboard.press('KeyE')
  await axis(p,'z',p===players[0]?-.36:.34)
  await axis(p,'x',-2.78)
  await action(p.page,'interact').waitFor({state:'visible',timeout:9000})
  if(!(await action(p.page,'interact').innerText()).includes('Отдохнуть')){
    await axis(p,'x',-3.35)
  }
  assert.match(await action(p.page,'interact').innerText(),/Отдохнуть/)
  const prior=me(p).energy
  await p.page.keyboard.press('KeyE')
  await until(()=>me(p).energy>=me(p).maxEnergy-.1,'real rest recovery',14_000)
  assert(me(p).energy>prior)
  p.rests++
  if(await p.page.locator('.gu-rest').count())await p.page.keyboard.press('KeyE')
}
async function last(p:User){
  const x=me(p)
  return {name:x.name,zone:x.zone,level:x.level,reps:x.totals.reps,power:x.power,energy:x.energy,
    restVisits:p.rests,manual:p.manual,holdSeconds:Math.round(p.heldMs/100)/10,
    exercised:x.totals.exercises,workouts:x.totals.workouts}
}
async function benchProof(p:User){
  // Unboosted novice: travel by keyboard around the starter station to the
  // real bench, then exercise through ordinary pointer events.
  await axis(p,'z',2.55)
  await axis(p,'x',-7.10)
  await axis(p,'z',.24)
  await action(p.page,'interact').waitFor({state:'visible',timeout:9000})
  assert.match(await action(p.page,'interact').innerText(),/Жим штанги/)
  await p.page.keyboard.press('KeyE')
  const series=p.page.locator('.gu-work [data-press-target]')
  await series.waitFor({state:'visible',timeout:10000})
  const target=Number(await series.getAttribute('data-press-target'))
  assert(target>=3)
  const before=me(p).totals.reps, money=me(p).money, energy=me(p).energy
  await p.page.mouse.move(430,235)
  await p.page.mouse.down()
  try{await sleep(1900)}finally{await p.page.mouse.up()}
  assert.equal(me(p).totals.reps,before)
  assert.equal(me(p).money,money)
  assert.equal(me(p).energy,energy)
  for(let i=0;i<target;i++){
    await p.page.mouse.click(430,235);p.manual++
    if(i<target-1){
      await until(()=>Number(me(p).pressSet?.count??0)>=i+1,'fresh paid-input count '+(i+1),650)
      assert.equal(me(p).totals.reps,before)
      assert.equal(me(p).money,money)
    }
    await sleep(190)
  }
  await until(()=>me(p).totals.reps===before+1,'one confirmed bench press',4500)
  await sleep(1600)
  assert.equal(me(p).totals.reps,before+1)
  assert.equal(me(p).totals.exercises[4],1)
  assert(me(p).money>money&&me(p).energy<energy)
  return {target,holdingPaid:false,rewardedReps:me(p).totals.reps-before,energySpent:energy-me(p).energy,
    failureEvents:p.d.events.filter(e=>e.type==='error'&&e.exerciseId===4).map(e=>e.message)}
}
async function play(p:User,stopAt:number){
  await work(p)
  let start=Date.now(), nextWeight=stamp+120000
  while(Date.now()<stopAt){
    if(me(p).energy<13||await p.page.locator('.gu-work.is-tired').count()){
      if(stopAt-Date.now()<1200)break
      await rest(p);if(Date.now()>=stopAt)break;await work(p)
    }
    if(Date.now()>=nextWeight){
      const up=action(p.page,'weight:up')
      const old=await p.page.locator('.gu-work .weight-value').getAttribute('data-kg',{timeout:2500}).catch(()=>null)
      const box=await up.count()&&await up.isEnabled()?await up.boundingBox():null
      if(box){
        await p.page.mouse.click(box.x+box.width/2,box.y+box.height/2)
        await sleep(300)
        const current=await p.page.locator('.gu-work .weight-value').getAttribute('data-kg',{timeout:2500}).catch(()=>null)
        if(current&&current!==old){nextWeight=Date.now()+120000;log(me(p).name,'exact UI step',old,'→',current)}
        else nextWeight=Date.now()+3500
      }else nextWeight=Date.now()+3000
    }
    const active=await action(p.page,'repeat').count()>0
    const enabled=active&&await action(p.page,'repeat').isEnabled()
    if(!enabled){await sleep(200);continue}
    const repeatStyle=await p.page.locator('.gu-work').evaluate(el=>
      !!el.querySelector('[data-risk-tap],[data-press-target],[data-press-count]')||/нажатий за|ручн|сила серии/i.test(el.textContent??''))
    if(mode==='base'||!repeatStyle){
      await p.page.mouse.move(430,235)
      await p.page.mouse.down()
      start=Date.now()
      try{
        const finish=Math.min(Date.now()+7600,stopAt)
        while(Date.now()<finish&&me(p).energy>13)await sleep(150)
      }finally{await p.page.mouse.up()}
      p.heldMs+=Date.now()-start
    }else{
      const finish=Math.min(Date.now()+5700,stopAt)
      while(Date.now()<finish&&me(p).energy>13){
        const step=Date.now()
        await p.page.mouse.click(430,235);p.manual++
        await sleep(Math.max(40,288-(Date.now()-step)))
      }
    }
    // Short gaps between sets, no sped-up game time or private edits.
    await sleep(550+(p===players[0]?0:120))
  }
}
try{
  const url=await new Promise<string>((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error('Local server did not listen')),11_000)
    server.once('exit',code=>{clearTimeout(timer);reject(Error('Local server exit '+code))})
    server.stdout.on('data',s=>{const url=String(s).match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];if(url){clearTimeout(timer);resolve(url)}})
  })
  for(let i=0;i<2;i++){
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH??'/usr/bin/chromium',
      args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-accelerated-2d-canvas',
        '--disable-gpu-rasterization','--disable-background-timer-throttling','--disable-renderer-backgrounding']})
    browsers.push(browser)
    const ctx=await browser.newContext({viewport:{width:1176,height:676},deviceScaleFactor:.55,reducedMotion:'reduce'})
    await ctx.addInitScript(()=>localStorage.setItem('gog.ui.settings',JSON.stringify({quality:'low',shake:false})))
    const page=await ctx.newPage(),d:Datum={events:[]}
    players.push({page,d,rests:0,manual:0,heldMs:0});track(page,d)
    const code=players[0]?.d.room?.code
    await page.goto(i&&code?url+'/?room='+code:url)
    await page.getByLabel('Никнейм').fill(i?'Юля QA':'Влад QA')
    await action(page,i?'join':'create').click()
    await until(()=>!!d.id&&!!d.room,'fresh UI created room')
  }
  for(const p of players)await action(p.page,'ready').click()
  await until(()=>players.every(p=>p.d.room?.started&&!!read(p.d)),'both ready')
  assert(players.every(p=>me(p).totals.reps===0&&me(p).money===0))
  const pagesVisible=await Promise.all(players.map(p=>p.page.evaluate(()=>!document.hidden)))
  assert(pagesVisible.every(Boolean),'A Chromium player has a background document')
  stamp=Date.now()
  log('Two isolated visible Chromium processes, no saved state, normal clock',mode)
  const snapshots:unknown[]=[]
  const ticker=setInterval(()=>{
    const row=players.map(p=>({reps:me(p).totals.reps,energy:Math.round(me(p).energy),power:Math.round(me(p).power*100)/100,
      zone:me(p).zone,rests:p.rests}))
    snapshots.push({minute:Math.round((Date.now()-stamp)/600)/100,row});log(JSON.stringify(row))
  },30_000)
  let heavyProof:Awaited<ReturnType<typeof benchProof>>|null=null
  try{
    if(mode==='bench')heavyProof=await benchProof(players[0])
    else await Promise.all(players.map(p=>play(p,stamp+duration)))
  }finally{clearInterval(ticker)}
  const results=await Promise.all(players.map(last))
  assert.deepEqual(errors,[])
  assert(mode==='bench'?results[0].reps>0:results.every(x=>x.reps>0))
  assert(Math.abs(results[0].power-results[1].power)<.1)
  if(duration>=240000&&mode!=='bench')assert(results.every(x=>x.restVisits>0))
  const report={wallSeconds:Number(sec()),serverPlaySeconds:Math.round(players[0].d.room!.world.playTime/1000),mode,results,snapshots,heavyProof}
  log('PASS',JSON.stringify(report))
  writeFileSync(join(reportDir,prefix+'-wall.json'),JSON.stringify(report,null,2))
  await players[0].page.screenshot({path:join(reportDir,prefix+'-wall.png')}).catch(()=>{})
}finally{
  await Promise.allSettled(browsers.map(browser=>browser.close()))
  if(server.exitCode===null){const exited=once(server,'exit');server.kill('SIGTERM');await exited}
}
