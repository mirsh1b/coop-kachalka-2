import {test,expect,type Browser} from '@playwright/test'
import {makeServer} from '../../server/http'
import {RoomStore} from '../../server/persistence'
import {createPlayerProgress,createRoomProgress,MUSCLES,preview,updatePower} from '../../shared/rpg'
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

test('Browser compares real click series on light and identical heavy loads',async({browser})=>{
  async function run(exerciseId:number,force:number){
    const a=layout(1).find(x=>x.kind==='exercise'&&x.id===String(exerciseId))!
    const ctx=await joined(browser,{x:a.x+1.5,z:a.z},force,100),page=ctx.page
    try{
      await expect(page.locator('.gu-active').getByRole('button',{name:new RegExp(a.label)})).toBeVisible({timeout:9000})
      await page.keyboard.press('KeyE')
      const work=page.locator('.gu-work'),repeat=work.locator('[data-do="repeat"]')
      const series=work.locator('[data-press-target]')
      await expect(work).toContainText('повт.')
      await expect(work.locator('.weight-pending')).not.toBeVisible()
      const charge=ctx.state().players[0].energy,mateEnergy=ctx.state().players[1].energy
      expect(charge).toBe(100)
      const kg=Number(await work.locator('.weight-value').getAttribute('data-kg'))
      expect(kg).toBeGreaterThan(0)
      const batches:number[]=[],costs:number[]=[],rejected:number[]=[]
      for(let i=0;i<10;i++){
        const before=ctx.state(),p=before.players[0],plan=preview(p,exerciseId,1,before.world)
        expect(plan.weight).toBe(kg)
        const canRepeat=p.energy>=plan.energy
        if(canRepeat)await expect(repeat).toBeEnabled()
        else await expect(repeat).toBeDisabled()
        await sleep(Math.max(0,p.lastRep+plan.cooldown+80-Date.now()))
        // Consume the actual current input rule, not one click per cooldown.
        const rule=await series.count()?await series.evaluate(el=>({
          target:Number(el.getAttribute('data-press-target')),
          minGap:Number(el.getAttribute('data-press-min-gap')),
        })):null
        expect(rule?.target??1).toBe(plan.pressRule?.target??1)
        const target=rule?.target??1
        const gap=rule?Math.max(175,rule.minGap+65):0
        if(rule)expect(rule.minGap).toBe(plan.pressRule?.minGapMs)
        batches.push(target)
        for(let j=0;j<target;j++){
          const box=await repeat.boundingBox({timeout:1000})
          expect(box).not.toBeNull()
          await page.mouse.click(box!.x+box!.width/2,box!.y+box!.height/2)
          if(j<target-1){
            if(canRepeat){
              await expect(series).toHaveAttribute('data-press-count',String(j+1),{timeout:650})
              const partial=ctx.state().players[0]
              expect(partial.totals.reps).toBe(p.totals.reps)
              expect(partial.energy).toBe(p.energy)
            }
            await sleep(gap)
          }
        }
        if(!canRepeat){rejected.push(i+1);await sleep(100)}
        await expect.poll(()=>ctx.state().players[0].totals.reps,{intervals:[40,80,120],timeout:900})
          .toBe(p.totals.reps+Number(canRepeat))
        const [after,other]=ctx.state().players
        expect(after.resting).toBeNull()
        if(canRepeat)expect(after.energy).toBeLessThan(p.energy)
        else expect(after.energy).toBe(p.energy)
        expect(other.totals.reps).toBe(0)
        expect(other.energy).toBe(mateEnergy)
        costs.push(Math.round((p.energy-after.energy)*10)/10)
      }
      const [p,other]=ctx.state().players
      expect(p.lastWeight).toBe(kg)
      expect(ctx.errors).toEqual([])
      return {kg,batches,costs,rejected,reps:p.totals.reps,energy:p.energy,mateEnergy:other.energy}
    }finally{await ctx.close()}
  }
  const novice=await run(6,1),adapted=await run(6,2),light=await run(1,1)
  expect(novice.kg).toBe(adapted.kg)
  expect(novice.batches[0]).toBeGreaterThan(adapted.batches[0])
  expect(adapted.batches[0]).toBeGreaterThan(light.batches[0])
  expect(novice.costs[0]).toBeGreaterThan(1.5*adapted.costs[0])
  expect(adapted.costs[0]).toBeGreaterThan(light.costs[0])
  expect(novice.reps).toBeGreaterThanOrEqual(5);expect(novice.reps).toBeLessThan(9)
  expect(novice.rejected).toHaveLength(10-novice.reps)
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
