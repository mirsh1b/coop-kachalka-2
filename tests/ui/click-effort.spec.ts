import {test,expect,type Page,type BrowserContext,type Locator} from '@playwright/test'
import {spawn,type ChildProcess} from 'node:child_process'
import {once} from 'node:events'
import {RoomStore} from '../../server/persistence'
import {createFixture,seedBrowser} from '../network/fixture'
import {stage} from '../../shared/world/layout'
import type {CoopActionState} from '../../shared/types'

type OptionalSpot=CoopActionState&{spottedBy?:Record<string,true>}

test.use({trace:'off',screenshot:'off',video:'off'})
test('two real profiles: hold and slow presses fail, reconnect clears, manual mouse/touch awards once',async({browser})=>{
  test.setTimeout(90_000)
  const f=createFixture(1)
  const store=new RoomStore(f.saveDir)
  const cold=store.load(f.code)!
  cold.room.players.forEach((p,i)=>{p.pos={x:stage.x+(i?.72:-.72),y:0,z:stage.z+.18}})
  store.commit(cold)
  const contexts:BrowserContext[]=[]
  const registry:Page[]=[]
  let server:ChildProcess|undefined
  const errors:string[]=[]
  const supportFrames:OptionalSpot[]=[]
  const snapshot=()=>store.load(f.code)!.room
  const both=(fn:(p:Page)=>Promise<unknown>)=>Promise.all(registry.map(fn))
  const tapButton=(p:Page)=>p.locator('.gu-work.paired [data-do="repeat"]')
  const meter=(p:Page)=>p.locator('.gu-work.paired [data-press-target][data-press-count]').first()
  const wait=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms))
  async function bounds(locator:Locator,timeout=3000){
    const stop=Date.now()+timeout
    while(Date.now()<stop){
      const b=await locator.boundingBox()
      if(b)return {x:b.x+b.width/2,y:b.y+b.height/2}
      await wait(28)
    }
    throw new Error('Physical press button is not visible')
  }
  async function physicalTouch(p:Page,control:Locator,timeout=7500){
    await control.waitFor({state:'visible',timeout})
    const {x,y}=await bounds(control)
    await p.touchscreen.tap(x,y)
  }

  try {
    const child=spawn(process.execPath,['dist-server/index.js'],{
      cwd:process.env.GYM_CLICK_BUILD||process.cwd(),
      env:{...process.env,HOST:'127.0.0.1',PORT:'0',SAVE_DIR:f.saveDir,NODE_ENV:'production'},
      stdio:['ignore','pipe','inherit']
    })
    server=child
    const port=await new Promise<number>((resolve,reject)=>{
      const timeout=setTimeout(()=>reject(new Error('Compiled game did not start')),12000)
      child.once('error',error=>{clearTimeout(timeout);reject(error)})
      child.once('exit',code=>{clearTimeout(timeout);reject(new Error('Isolated backend exit '+code))})
      let output=''
      child.stdout.on('data',buf=>{
        output+=String(buf)
        const bind=output.match(/http:\/\/127\.0\.0\.1:(\d+)/)
        if(bind){clearTimeout(timeout);resolve(Number(bind[1]))}
      })
    })
    for (let n=0;n<2;n++){
      const ctx=await browser.newContext({
        viewport:{width:n===0?1120:900,height:660},
        deviceScaleFactor:process.env.CHROMIUM_PATH?.62:1,
        hasTouch:n===1,reducedMotion:'reduce'
      })
      contexts.push(ctx)
      await ctx.addInitScript(seedBrowser,f.tickets[n])
      await ctx.addInitScript(()=>localStorage.setItem('gog.ui.settings',JSON.stringify({quality:'low'})))
      const p=await ctx.newPage()
      registry.push(p)
      p.on('pageerror',e=>errors.push(e.message))
      p.on('crash',()=>errors.push('tab crashed'))
      if(n===0)p.on('websocket',ws=>ws.on('framereceived',({payload})=>{
        if(typeof payload!=='string'||!payload.startsWith('42'))return
        try{
          const [kind,data]=JSON.parse(payload.slice(payload.indexOf('[')))
          const c=data?.coop as OptionalSpot|null|undefined
          if((kind==='patch'||kind==='snapshot')&&c?.spottedBy?.[f.tickets[0].id]&&c.taps?.[f.tickets[1].id])supportFrames.push(c)
        }catch{/* Capture only observed public co-op state, not credentials. */}
      }))
      await p.goto('http://127.0.0.1:'+port)
      const resume=p.locator('[data-do="resume"]')
      if(n===0)await resume.click({timeout:15000})
      else await physicalTouch(p,resume,15000)
      await p.locator('.gu-profile').waitFor()
    }
    const [a]=registry
    let b=registry[1]
    async function invite(){
      await a.locator('[data-do="team"]').first().waitFor()
      await a.keyboard.press('KeyQ')
      await physicalTouch(b,b.locator('[data-do="do:accept"]'))
      await both(p=>tapButton(p).waitFor({timeout:10_000}))
      const id=snapshot().coop?.startsAt
      expect(id).toBeGreaterThan(0)
      return id!
    }
    async function pressBoth(){
      const [x,y]=await Promise.all([bounds(tapButton(a)),bounds(tapButton(b))])
      await Promise.all([a.mouse.click(x.x,x.y),b.touchscreen.tap(y.x,y.y)])
    }
    async function noCompleted(){
      const state=snapshot()
      expect(state.world.coopLifts).toBe(0)
      expect(state.world.unlocked).toBe(1)
      expect(Object.values(state.coop?.reps??{}).every(n=>n===0)).toBe(true)
      expect(state.players.every(p=>p.totals.coopLifts===0)).toBe(true)
    }
    const initial=await invite()
    const before=snapshot().players.map(p=>({money:p.money,energy:p.energy}))
    const {x,y}=await bounds(tapButton(a))
    const maxGap=Number(await meter(a).getAttribute('data-press-max-gap'))
    expect(maxGap).toBeGreaterThan(450)
    await a.mouse.move(x,y); await a.mouse.down()
    await physicalTouch(b,tapButton(b))
    // No key/mouse-repeat callback should arrive even after an old repeat interval.
    await wait(maxGap*2+220)
    await a.mouse.up()
    await noCompleted()
    await expect(meter(a)).toHaveAttribute('data-press-count','0')
    for(let i=0;i<3;i++){await pressBoth();await wait(maxGap+260)}
    await noCompleted()
    expect(snapshot().players.map(p=>({money:p.money,energy:p.energy}))).toEqual(before)
    console.log('PASS sustained mouse-down, isolated touch, and slow paired presses produced no complete repetition')

    // Close the old tab before starting a new navigation on the same profile.
    // A new tab uses the ordinary Continue button instead of the F5-only path.
    await pressBoth()
    await b.close()
    await expect.poll(()=>snapshot().coop,{timeout:9000}).toBeNull()
    b=await contexts[1].newPage()
    registry[1]=b
    b.on('pageerror',e=>errors.push(e.message))
    b.on('crash',()=>errors.push('tab crashed on resumed profile'))
    await b.goto('http://127.0.0.1:'+port)
    await physicalTouch(b,b.locator('[data-do="resume"]'),15000)
    await b.locator('.gu-profile').waitFor({timeout:12000})
    await expect.poll(()=>snapshot().players.every(p=>p.online),{timeout:9000}).toBeTruthy()
    expect(snapshot().players.map(p=>p.id)).toEqual(f.tickets.map(t=>t.id))
    expect(snapshot().world.completed).toEqual([])
    console.log('PASS actual tab loss discarded the in-progress attempt and Continue resumed the same identity')
    const fresh=await invite()
    expect(fresh).not.toBe(initial)

    if(process.env.GYM_EXPECT_SPOT==='1'){
      const actor=f.tickets[0].id,friend=f.tickets[1].id
      const current=snapshot().coop!
      const rule=current.tapRule!
      for(let i=0;i<rule.target;i++){
        if(i)await wait(Math.max(155,rule.minGapMs+42))
        const button=await bounds(tapButton(a))
        await a.mouse.click(button.x,button.y)
      }
      await expect.poll(()=>snapshot().coop?.reps[actor],{timeout:2000}).toBe(1)
      const energy=snapshot().players[0].energy
      for(let i=0;i<2;i++){
        if(i)await wait(Math.max(155,rule.minGapMs+42))
        const button=await bounds(tapButton(b))
        await b.touchscreen.tap(button.x,button.y)
      }
      await expect(meter(b)).toHaveAttribute('data-press-count','2',{timeout:900})
      const lateClock=b.locator('.gu-work.paired .risk-gap[data-risk-clock]')
      const originalGap=Number(await lateClock.getAttribute('data-risk-clock'))
      const originalWhole=Number(await b.locator('.gu-work.paired .risk-clock:not(.risk-gap)').getAttribute('data-risk-clock'))
      const spot=a.locator('[data-do="spot"][data-spot-state="ready"]')
      await spot.waitFor({state:'visible',timeout:1400})
      const spotPoint=await bounds(spot)
      await a.mouse.click(spotPoint.x,spotPoint.y)
      await expect.poll(()=>(snapshot().coop as OptionalSpot|null)?.spottedBy?.[actor],{timeout:2500}).toBe(true)
      const after=snapshot()
      expect(after.players[0].energy).toBe(energy-4)
      expect(after.coop?.reps[friend]).toBe(0)
      // Current taps are intentionally excluded from persistence. Compare the
      // first published live patch immediately after the accepted Spot instead.
      const live=()=>supportFrames.find(frame=>frame.startsAt===fresh)
      await expect.poll(()=>live()?.taps?.[friend]?.count,{timeout:2500}).toBe(2)
      expect(live()?.taps?.[friend]?.mustTapBy).toBeGreaterThan(originalGap)
      expect(live()?.taps?.[friend]?.mustTapBy).toBeLessThanOrEqual(originalGap+250)
      expect(live()?.taps?.[friend]?.expiresAt).toBe(originalWhole)
      expect(live()?.expiresAt).toBe(current.expiresAt)
      console.log('PASS visible one-shot Spot cost 4 own energy, extended only next pause and granted no extra tap')
    }

    // Only walking is held. The two hands for the shared load are actual separate mouse/touch presses.
    await both(p=>p.keyboard.down('KeyW'))
    let mouse=0,touch=0
    const finish=Date.now()+21000
    try {
      while(snapshot().world.unlocked<2&&Date.now()<finish){
        if(await tapButton(a).isVisible()&&await tapButton(b).isVisible()){
          try {
            await pressBoth()
            mouse++;touch++
          } catch(error){
            if(snapshot().world.unlocked<2)throw error
          }
        }
        await wait(170)
      }
    } finally {await both(p=>p.keyboard.up('KeyW'))}
    await expect.poll(()=>snapshot().world.unlocked,{timeout:8000}).toBe(2)
    await expect(tapButton(a)).toHaveCount(0)
    const done=snapshot()
    expect(done.world.coopLifts).toBe(1)
    expect(done.world.completed.filter(id=>id===1)).toEqual([1])
    expect(done.players.every(p=>p.totals.coopLifts===1&&p.totals.objects[16]===1)).toBe(true)
    expect(done.players.every((p,i)=>p.money>before[i].money&&p.energy<before[i].energy)).toBe(true)
    expect(mouse).toBeGreaterThan(8)
    expect(touch).toBe(mouse)
    await wait(3600)
    expect(snapshot().world.coopLifts).toBe(1)
    expect(errors).toEqual([])
    console.log(`PASS mouse hold, slow presses, reconnect identity, fresh session, W on both sides, ${mouse} mouse / ${touch} touch actions, one durable reward each`)
  } finally {
    await Promise.all(contexts.map(c=>c.close().catch(()=>undefined)))
    try{
      if(server&&server.exitCode===null&&!server.signalCode){
        const stopped=once(server,'exit')
        server.kill('SIGTERM')
        await stopped
      }
    }finally{f.cleanup()}
  }
})
