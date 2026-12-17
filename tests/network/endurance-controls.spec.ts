import {test,expect,type Browser} from '@playwright/test'
import {makeServer} from '../../server/http'
import {RoomStore} from '../../server/persistence'
import {createPlayerProgress,createRoomProgress,MUSCLES,updatePower} from '../../shared/rpg'
import {layout} from '../../shared/world/layout'
import {createFixture,seedBrowser} from './fixture'
import {setTimeout as sleep} from 'node:timers/promises'

async function joined(browser:Browser,at:{x:number;z:number},force=1,energy?:number){
  const fixture=createFixture(1),store=new RoomStore(fixture.saveDir),save=store.load(fixture.code)!
  Object.assign(save.room.world,createRoomProgress())
  for(const p of save.room.players)Object.assign(p,createPlayerProgress())
  const me=save.room.players[0]
  me.pos={...at,y:0}
  for(const key of MUSCLES)me.stats[key]*=force
  updatePower(me,save.room.world);me.energy=energy??me.maxEnergy;store.commit(save)
  const server=await makeServer({saveDir:fixture.saveDir,dist:process.env.ENDURANCE_DIST||'dist'})
  const url='http://127.0.0.1:'+await server.listen(0,'127.0.0.1')
  const browserContext=await browser.newContext({viewport:{width:1024,height:690},deviceScaleFactor:process.env.CHROMIUM_PATH?.length?.valueOf()? .65:1,reducedMotion:'reduce'})
  await browserContext.addInitScript(seedBrowser,fixture.tickets[0])
  await browserContext.addInitScript(()=>localStorage.setItem('gog.ui.settings',JSON.stringify({quality:'low'})))
  const page=await browserContext.newPage(),errors:string[]=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto(url)
  const go=page.locator('[data-do="resume"]'),hud=page.locator('.gu-profile')
  await expect(go.or(hud)).toBeVisible({timeout:15000})
  if(await go.isVisible())await go.click({timeout:1700}).catch(()=>{})
  await expect(hud).toBeVisible({timeout:15000})
  return {page,errors,state:()=>store.load(fixture.code)!.room,close:async()=>{await browserContext.close();await server.close();fixture.cleanup()}}
}

test('Browser compares energy at a fixed input rhythm on light and identical heavy loads',async({browser})=>{
  async function run(exerciseId:number,force:number){
    const a=layout(1).find(x=>x.kind==='exercise'&&x.id===String(exerciseId))!
    const ctx=await joined(browser,{x:a.x+1.5,z:a.z},force),page=ctx.page
    try{
      await expect(page.locator('.gu-active').getByRole('button',{name:new RegExp(a.label)})).toBeVisible({timeout:9000})
      await page.keyboard.press('KeyE')
      await expect(page.locator('.gu-work')).toContainText('повт.')
      const t=Date.now()
      for(let i=0;i<10;i++){
        await sleep(Math.max(0,t+i*1030-Date.now()))
        await page.mouse.click(512,311)
      }
      await sleep(250)
      const [p,other]=ctx.state().players
      expect(other.totals.reps).toBe(0);expect(ctx.errors).toEqual([])
      return {reps:p.totals.reps,energy:p.energy}
    }finally{await ctx.close()}
  }
  const novice=await run(6,1),adapted=await run(6,2),light=await run(1,1)
  expect(novice.reps).toBeGreaterThanOrEqual(5);expect(novice.reps).toBeLessThan(9)
  expect(adapted.reps).toBe(10);expect(light.reps).toBe(10)
  expect(light.energy).toBeGreaterThan(adapted.energy+12)
  console.log({novice,adapted,light})
})

test('Browser starts and stops gradual recovery with E; restarting cannot fill the bar',async({browser})=>{
  const a=layout(1).find(x=>x.kind==='rest')!
  const ctx=await joined(browser,{x:a.x+1.5,z:a.z},1,5),page=ctx.page
  try{
    await expect(page.locator('.gu-active').getByRole('button',{name:/Отдохнуть/})).toBeVisible({timeout:9000})
    await page.keyboard.press('KeyE')
    await expect.poll(()=>ctx.state().players[0].resting?.startedAt??0).toBeGreaterThan(0)
    const begin=ctx.state().players[0].energy
    expect(begin).toBeLessThan(20)
    await sleep(1050)
    await page.keyboard.press('KeyE')
    await expect.poll(()=>ctx.state().players[0].resting).toBeNull()
    const paid=ctx.state().players[0].energy
    expect(paid-begin).toBeGreaterThan(19);expect(paid-begin).toBeLessThan(39)
    await sleep(450)
    await page.reload()
    await expect(page.locator('.gu-profile')).toBeVisible({timeout:15000})
    const after=ctx.state().players[0]
    expect(after.resting??null).toBeNull()
    expect(after.energy).toBe(paid)
    expect(ctx.state().players[1].energy).toBe(100);expect(ctx.errors).toEqual([])
    console.log({begin,paid,reconnect:after.energy})
  }finally{await ctx.close()}
})


test('At zero energy, real WASD still reaches rest; only E starts the refill',async({browser})=>{
  const ctx=await joined(browser,{x:-1,z:0},1,0),page=ctx.page
  try{
    await sleep(1250)
    expect(ctx.state().players[0].energy).toBe(0)
    const rest=page.locator('.gu-active').getByRole('button',{name:/Отдохнуть/})
    await expect(rest).not.toBeVisible()
    await page.keyboard.down('KeyA')
    try{await expect(rest).toBeVisible({timeout:5000})}finally{await page.keyboard.up('KeyA')}
    expect(ctx.state().players[0].energy).toBe(0)
    await page.keyboard.press('KeyE')
    await expect.poll(()=>ctx.state().players[0].resting?.startedAt??0).toBeGreaterThan(0)
    const press=ctx.state().players[0].energy
    expect(press).toBe(0)
    await sleep(650)
    await page.keyboard.press('KeyE')
    await expect.poll(()=>ctx.state().players[0].resting).toBeNull()
    const paid=ctx.state().players[0].energy
    expect(paid).toBeGreaterThan(10);expect(paid).toBeLessThan(35)
    expect(ctx.errors).toEqual([])
    console.log({idleEnergy:0,walkEnergy:0,press,paid})
  }finally{await ctx.close()}
})

test('A developed athlete does a 15–30 rep heavy set on one charge in the browser',async({browser})=>{
  const a=layout(1).find(x=>x.kind==='exercise'&&x.id==='6')!
  const ctx=await joined(browser,{x:a.x+1.5,z:a.z},3),page=ctx.page
  try {
    await expect(page.locator('.gu-active').getByRole('button',{name:new RegExp(a.label)})).toBeVisible()
    await page.keyboard.press('KeyE')
    await expect(page.locator('.gu-work')).toContainText('повт.')
    await expect(page.locator('.weight-pending')).not.toBeVisible()
    const first=ctx.state().players[0].energy
    let reps=0,last=first,misses=0
    const t=Date.now()
    for(let i=0;i<32&&misses<2;i++){
      await sleep(Math.max(0,t+i*1050-Date.now()))
      await page.mouse.click(512,311)
      await sleep(220)
      const p=ctx.state().players[0]
      expect(p.energy).toBeLessThanOrEqual(last);expect(p.resting).toBeNull()
      misses=p.totals.reps===reps?misses+1:0
      reps=p.totals.reps;last=p.energy
    }
    expect(reps).toBeGreaterThanOrEqual(15);expect(reps).toBeLessThanOrEqual(30)
    expect(last).toBeLessThan(first*.12)
    expect(ctx.errors).toEqual([])
    console.log({oneChargeHeavyReps:reps,first,last})
  }finally{await ctx.close()}
})
