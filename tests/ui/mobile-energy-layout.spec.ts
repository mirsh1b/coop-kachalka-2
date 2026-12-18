import {test,expect} from '@playwright/test';
import {makeServer} from '../../server/http';
import {RoomStore} from '../../server/persistence';
import {createPlayerProgress,updatePower} from '../../shared/rpg';
import {layout} from '../../shared/world/layout';
import {createFixture,seedBrowser} from '../network/fixture';
import {mkdirSync} from 'node:fs';

test.use({isMobile:true,hasTouch:true,trace:'off',video:'off',screenshot:'off',reducedMotion:'reduce',
  deviceScaleFactor:process.env.CHROMIUM_PATH ? .5 : 1});
const baseline=process.env.GYM_ENERGY_BASELINE==='1';
for(const [width,height,energy] of [[390,844,70],[360,765,0]])test('Телефон '+width+': показания и действия при '+energy+' энергии',async({context,page})=>{
  await page.setViewportSize({width,height});
  const fixture=createFixture(1);
  let server:Awaited<ReturnType<typeof makeServer>>|undefined;
  try{
    const store=new RoomStore(fixture.saveDir),save=store.load(fixture.code)!;
    const p=save.room.players[0],anchor=layout(1).find(a=>a.kind==='exercise')!;
    for(const actor of save.room.players){Object.assign(actor,createPlayerProgress());updatePower(actor,save.room.world)}
    p.pos={x:anchor.x,y:0,z:anchor.z+1.5};p.energy=energy;
    if(energy===0){p.spec='builder';p.abilityUntil=Date.now()+(baseline?60_000:6500)}
    store.commit(save);
    await context.addInitScript(seedBrowser,fixture.tickets[0]);
    await context.addInitScript(()=>localStorage.setItem('gog.ui.settings',JSON.stringify({quality:'low',shake:false,effects:false})));
    server=await makeServer({saveDir:fixture.saveDir,dist:baseline?process.env.GYM_ENERGY_BASELINE_DIST:undefined});
    await page.goto('http://127.0.0.1:'+await server.listen(0,'127.0.0.1'));
    await page.locator('[data-do="resume"]').tap();
    const hud=page.locator('.gu-energy'),intro=hud.locator('.energy-action');
    await expect(intro).toBeVisible();
    await page.locator('.gu-active [data-do="interact"]').tap();
    const work=page.locator('.gu-work[data-work-key]');
    const repeat=work.locator('[data-do="repeat"]');
    if(energy===0){
      await expect(repeat).toBeDisabled();
      await expect(hud.locator('.energy-rest-guide')).toContainText('Идти можно и без энергии');
      await expect(work.locator('.work-status')).toContainText('Не хватает энергии');
    }else await expect(repeat).toBeEnabled();
    const box=await hud.boundingBox(),workBox=await work.boundingBox();
    if(!box||!workBox)throw Error('Не найдены измеряемые кадры HUD');
    const free=box.y-workBox.y-workBox.height;
    if(process.env.GYM_ENERGY_CAPTURE==='1'){
      mkdirSync('.scratch/ui6-energy',{recursive:true});
      await page.screenshot({path:'.scratch/ui6-energy/mobile-energy-'+width+'-'+(baseline?'before':'after')+'.png',scale:'css'});
      console.log('ENERGY_GAP '+JSON.stringify({width,height,energy,free}));
    }
    if(!baseline){
      expect(free).toBeGreaterThanOrEqual(3);
      if(energy===0){
        await expect(intro).toHaveAttribute('data-ability-running','true');await expect(intro).toBeVisible();
        const first=await repeat.boundingBox();
        await expect(intro).toHaveAttribute('data-ability-running','false',{timeout:8500});
        await expect(intro).toBeHidden();
        const after=await repeat.boundingBox();
        if(!first||!after)throw Error('Кнопка повтора потеряна при завершении способности');
        expect(Math.abs(after.y-first.y)).toBeLessThan(1.5);
      }else await expect(intro).toBeHidden();
      await expect(hud.locator('.energy-meta strong')).toContainText(String(energy));
      await expect(hud.locator('.meter')).toBeVisible();
    }
    await work.locator('[data-do="stop"]').tap();
    await expect(intro).toBeVisible();
  }finally{
    await page.close().catch(()=>{});
    try{await server?.close()}finally{fixture.cleanup()}
  }
});
