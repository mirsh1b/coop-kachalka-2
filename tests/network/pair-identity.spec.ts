import {test,expect} from '@playwright/test'
import {makeServer} from '../../server/http'
import {RoomStore} from '../../server/persistence'
import {createPlayerProgress,createRoomProgress,LIFTABLES,liftPower,TALENTS} from '../../shared/rpg'
import {createFixture,seedBrowser} from './fixture'
test.use({viewport:{width:1366,height:768},reducedMotion:'reduce',deviceScaleFactor:process.env.CHROMIUM_PATH? .65:1})
test('два старых профиля: один подход на двоих, свой кошелёк и один общий выбор таланта',async({browser,page,context})=>{
 const f=createFixture(1),store=new RoomStore(f.saveDir),save=store.load(f.code)!
 for(const actor of save.room.players)Object.assign(actor,createPlayerProgress())
 save.room.world=createRoomProgress()
 const [a,b]=save.room.players
 a.stats.arms=19;a.level=12;a.xp=12;a.talentPoints=3
 b.stats.legs=13;b.stats.speed=4;b.level=14;b.xp=16;b.money=435
 a.pos={x:-2,y:0,z:3};b.pos={x:-2,y:0,z:5}
 store.commit(save);const peer=await browser.newContext({viewport:{width:1366,height:768},deviceScaleFactor:.65,reducedMotion:'reduce'})
 const other=await peer.newPage(),errors:string[]=[]
 let server=await makeServer({saveDir:f.saveDir,dist:process.env.GYM_PAIR_DIST||'dist'})
 const port=await server.listen(0,'127.0.0.1'),url='http://127.0.0.1:'+port
 try{
  for(const [index,c] of [context,peer].entries()){
   await c.addInitScript(seedBrowser,f.tickets[index]);await c.addInitScript(()=>{if(location.protocol==='http:'||location.protocol==='https:')localStorage.setItem('gog.ui.settings',JSON.stringify({quality:'low'}))})
  }
  for(const panel of [page,other])panel.on('pageerror',e=>errors.push(e.message))
  await Promise.all([page,other].map(async p=>{await p.goto(url);await p.locator('[data-do="resume"]').click();await expect(p.locator('.gu-profile .level-chip')).toContainText('14')}))
  const baseline=store.load(f.code)!.room, [pa,pb]=baseline.players
  expect(pa.xp).toBe(16);expect(pb.xp).toBe(16);expect(pa.power).toBe(pb.power)
  for(const obj of LIFTABLES)expect(liftPower(pa,obj.id,baseline.world)).toBe(liftPower(pb,obj.id,baseline.world))
  await page.keyboard.press('KeyE');await expect(page.locator('.gu-work')).toBeVisible()
  await page.mouse.click(685,330)
  await expect(page.locator('.gu-work')).toContainText('1 повт.')
  const read=()=>store.load(f.code)!.room
  await expect.poll(()=>read().players[0].totals.reps).toBe(1)
  const trained=read();expect(trained.players[1].totals.reps).toBe(0)
  expect(trained.players[0].power).toBeGreaterThan(pa.power)
  expect(trained.players[1].power).toBe(trained.players[0].power)
  expect(trained.players[0].xp).toBe(trained.players[1].xp);expect(trained.players[0].xp).toBeGreaterThan(pa.xp)
  expect(trained.players[1].money).toBe(pb.money);expect(trained.players[1].stats.arms).toBe(pb.stats.arms)
  await expect(page.locator('.gu-profile .xp-note')).toContainText(trained.players[0].xp+' / '+trained.players[0].xpNext)
  await expect(other.locator('.gu-profile .xp-note')).toContainText(trained.players[0].xp+' / '+trained.players[0].xpNext)
  await other.keyboard.press('KeyK');const talent=TALENTS.find(t=>!t.requires)!
  await other.locator('[data-do="do:talent:'+talent.id+'"]').click({timeout:5000})
  await expect.poll(()=>read().players[0].talents[talent.id]).toBe(1)
  const after=read();expect(after.players[0].talentPoints).toBe(3-talent.cost);expect(after.players[1].talentPoints).toBe(3-talent.cost)
  const funds=after.players.map(p=>p.money),xp=after.players[0].xp
  await Promise.all([page,other].map(p=>p.goto('about:blank')));await server.close();server=await makeServer({saveDir:f.saveDir,dist:process.env.GYM_PAIR_DIST||'dist'});await server.listen(port,'127.0.0.1')
  await Promise.all([page,other].map(async p=>{await p.goto(url);await p.locator('[data-do="resume"]').click({timeout:8000});await expect(p.locator('.gu-profile')).toBeVisible({timeout:18000})}))
  const restored=read();expect(restored.players.map(p=>p.money)).toEqual(funds);expect(restored.players.map(p=>p.xp)).toEqual([xp,xp])
  expect(restored.players.map(p=>p.totals.reps)).toEqual([1,0]);expect(restored.players.map(p=>p.talentPoints)).toEqual([3-talent.cost,3-talent.cost]);expect(errors).toEqual([])
 }finally{await peer.close();await server.close();f.cleanup()}
})
