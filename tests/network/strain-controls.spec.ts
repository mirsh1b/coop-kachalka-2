import {test,expect} from '@playwright/test'
import {makeServer} from '../../server/http'
import {RoomStore} from '../../server/persistence'
import {createPlayerProgress,createRoomProgress} from '../../shared/rpg'
import {layout} from '../../shared/world/layout'
import {createFixture,seedBrowser} from './fixture'
import {setTimeout as sleep} from 'node:timers/promises'

test.use({viewport:{width:1024,height:690},hasTouch:true,deviceScaleFactor:process.env.CHROMIUM_PATH?.length ? .65:1,reducedMotion:'reduce'})
test('Real controls: keyboard repeat does not cheat; cancel then touch a fixed spot and persist exactly once',async({page,context},info)=>{
  const fixture=createFixture(1),store=new RoomStore(fixture.saveDir),save=store.load(fixture.code)!
  const rack=layout(1).find(x=>x.kind==='lift'&&x.id==='2')!
  Object.assign(save.room.world,createRoomProgress())
  for(const p of save.room.players)Object.assign(p,createPlayerProgress())
  const me=save.room.players[0]
  me.pos={x:rack.x,y:0,z:rack.z+1.55}
  // Near the threshold, rather than the hardest new-player version in the desktop mouse test.
  for(const key of ['arms','legs','stamina','chest','back','speed'] as const)me.stats[key]=1.57
  me.power=6*1.57
  store.commit(save)
  const server=await makeServer({saveDir:fixture.saveDir,dist:process.env.STRAIN_DIST||'dist'})
  const port=await server.listen(0,'127.0.0.1')
  const errors:string[]=[]
  try{
    await context.addInitScript(seedBrowser,fixture.tickets[0])
    await context.addInitScript(()=>localStorage.setItem('gog.ui.settings',JSON.stringify({quality:'low'})))
    page.on('pageerror',e=>errors.push(e.message))
    await page.goto('http://127.0.0.1:'+port)
    await page.locator('[data-do="resume"]').click()
    await expect(page.locator('.gu-active').getByRole('button',{name:/Бутылка воды 1,5 л/})).toBeVisible({timeout:15000})
    await page.keyboard.press('KeyE')
    const panel=page.locator('.gu-work.risky'), count=panel.locator('.risk-count-row b'), btn=panel.locator('[data-risk-tap]')
    await expect(count).toHaveText(/0\s*\/ 14 нажатий/)
    await btn.focus()
    await page.keyboard.down('Enter')
    await expect(count).toHaveText(/1\s*\/ 14/)
    for(let i=0;i<5;i++){await sleep(100);await page.keyboard.down('Enter')}
    await page.keyboard.up('Enter')
    await expect(count).toHaveText(/^1\s*\/ 14/)
    if(process.env.STRAIN_SHOT)await page.screenshot({path:info.outputPath('Реальный-подход.png')})
    await expect(btn).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(count).toHaveText(/^2\s*\/ 14/)
    await page.keyboard.press('KeyE')
    await expect(panel).not.toBeVisible()
    await page.keyboard.press('KeyE')
    await expect(count).toHaveText(/^0\s*\/ 14/)
    const anchor=await btn.boundingBox()
    expect(anchor).not.toBeNull()
    const x=anchor!.x+anchor!.width*.5,y=anchor!.y+anchor!.height*.5
    await page.touchscreen.tap(x,y)
    await expect(count).toHaveText(/^1\s*\/ 14/)
    const inside=await btn.evaluate((el,{x,y})=>el.contains(document.elementFromPoint(x,y)),{x,y})
    expect(inside,'A stationary finger should stay over the tap button as the timer appears').toBe(true)
    const start=Date.now()
    for(let i=1;i<14;i++){await sleep(Math.max(0,start+i*120-Date.now()));await page.touchscreen.tap(x,y)}
    console.log('13 follow-up touch taps in',Date.now()-start,'ms')
    await expect.poll(()=>store.load(fixture.code)?.room.players[0].totals.objects[2]||0).toBe(1)
    expect(store.load(fixture.code)?.room.players[1].totals.objects[2]||0).toBe(0)
    await page.reload()
    // This profile reconnects automatically; a transient Continue button can disappear.
    await expect(page.locator('.gu-profile')).toBeVisible({timeout:15000})
    expect(store.load(fixture.code)?.room.players[0].totals.objects[2]).toBe(1)
    expect(errors).toEqual([])
  }finally{await page.close().catch(()=>{});await server.close();fixture.cleanup()}
})
