import {test,expect} from '@playwright/test';
import {mkdirSync} from 'node:fs';
import {makeServer} from '../../server/http';
import {RoomStore} from '../../server/persistence';
import {createPlayerProgress,MUSCLES,updatePower} from '../../shared/rpg';
import {layout} from '../../shared/world/layout';
import {createFixture,seedBrowser} from '../network/fixture';

test.use({trace:'off',video:'off',screenshot:'off',reducedMotion:'reduce',
  deviceScaleFactor:process.env.CHROMIUM_PATH ? .5 : 1});
const baseline=process.env.GYM_UI6_DOCK_BASELINE==='1';
const widths=baseline?[960]:[960,1024];
for(const width of widths)test('Короткое окно '+width+' сохраняет центр сцены и рабочие кнопки',async({context,page})=>{
  await page.setViewportSize({width,height:width===960?550:600});
  const fixture=createFixture(1);
  let server:Awaited<ReturnType<typeof makeServer>>|undefined;
  try{
    const store=new RoomStore(fixture.saveDir),data=store.load(fixture.code)!;
    const [p]=data.room.players;
    for(const v of data.room.players){
      Object.assign(v,createPlayerProgress());
      for(const key of MUSCLES)v.stats[key]=16;
      updatePower(v,data.room.world);v.energy=v.maxEnergy;
    }
    const anchor=layout(1).find(a=>a.kind==='exercise'&&a.id==='4')!;
    p.pos={x:anchor.x,y:0,z:anchor.z+1.5};
    store.commit(data);
    await context.addInitScript(seedBrowser,fixture.tickets[0]);
    await context.addInitScript(()=>localStorage.setItem('gog.ui.settings',JSON.stringify({quality:'low',shake:false,effects:false})));
    server=await makeServer({saveDir:fixture.saveDir});
    let train=0;
    const errors:string[]=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('websocket',socket=>socket.on('framesent',({payload})=>{
      if(typeof payload==='string'&&payload.includes('"type":"train"'))train++;
    }));
    await page.goto('http://127.0.0.1:'+await server.listen(0,'127.0.0.1'));
    await page.locator('[data-do="resume"]').click();
    await page.locator('.gu-active [data-do="interact"]').click();
    const panel=page.locator('.gu-work[data-work-key="exercise:4"]');
    const coach=panel.getByRole('complementary',{name:'Тренер по весу'});
    await expect(coach).toBeVisible();
    const choose=coach.getByRole('button',{name:/На пределе/});
    await choose.click();
    await expect(panel.locator('[data-press-target]')).toBeVisible();
    const initial=await panel.boundingBox(),quick=await page.locator('.gu-quick').boundingBox(),rail=await page.locator('.gu-rail').boundingBox();
    if(!initial||!quick||!rail)throw Error('Не видна измеряемая часть HUD');
    const repeat=panel.locator('[data-do="repeat"]');
    await expect(repeat).toBeEnabled();
    if(process.env.GYM_UI6_CAPTURE==='1'){
      mkdirSync('.scratch/ui6-after',{recursive:true});
      await page.screenshot({path:'.scratch/ui6-after/short-'+width+(baseline?'-before':'-after')+'.png',scale:'css'});
      console.log('SHORT_HUD '+JSON.stringify({width,initial,quick,rail}));
    }
    if(!baseline){
      expect(initial.x).toBeGreaterThanOrEqual(width*.60);
      expect(initial.y+initial.height).toBeLessThanOrEqual(quick.y-3);
      expect(initial.y).toBeGreaterThanOrEqual(rail.y+rail.height-2);
      // Return the scrolling panel to the top: the primary action must still
      // be a real hit target, not a selector that scrollIntoView can rescue.
      await panel.locator('.work-body').evaluate(el=>el.scrollTop=0);
    }
    const b=await repeat.boundingBox();
    if(!b)throw Error('Не доступно нажатие');
    const center={x:b.x+b.width/2,y:b.y+b.height/2};
    expect(await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.closest('[data-do]')?.getAttribute('data-do'),center)).toBe('repeat');
    await page.mouse.move(center.x,center.y);await page.mouse.down();
    try{await page.waitForTimeout(360)}finally{await page.mouse.up()}
    await expect.poll(()=>train).toBe(1);
    await expect(panel.locator('[data-press-count]')).toHaveAttribute('data-press-count','1');
    if(!baseline){
      const gap=await panel.locator('.press-clocks .risk-gap').boundingBox();
      const still=await repeat.boundingBox();
      const middle=await panel.locator('.work-body').boundingBox();
      expect(gap&&still&&middle&&gap.y>=middle.y&&gap.y+gap.height<=Math.min(still.y,middle.y+middle.height+1)).toBeTruthy();
      await panel.locator('[data-do="stop"]').click();
      await expect(page.locator('.gu-goal')).toBeVisible();
    }
    expect(errors).toEqual([]);
  }finally{
    await page.close().catch(()=>{});
    try{await server?.close()}finally{fixture.cleanup()}
  }
});
