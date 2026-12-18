import {test,expect} from '@playwright/test';
import {makeServer} from '../../server/http';
import {RoomStore} from '../../server/persistence';
import {createPlayerProgress,MUSCLES,preview,updatePower} from '../../shared/rpg';
import {layout} from '../../shared/world/layout';
import {createFixture,seedBrowser} from '../network/fixture';
test.use({viewport:{width:1024,height:640},deviceScaleFactor:process.env.CHROMIUM_PATH ? .5 : 1,reducedMotion:'reduce',trace:'off',video:'off',screenshot:'off'});
test('Клавиша Enter на цифровом блоке: удержание не должно повторять усилие',async({page,context})=>{
  const fixture=createFixture(1);
  let server:Awaited<ReturnType<typeof makeServer>>|undefined;
  try{
    const store=new RoomStore(fixture.saveDir),saved=store.load(fixture.code)!;
    const p=saved.room.players[0],id=4, a=layout(1).find(x=>x.kind==='exercise'&&x.id==='4')!;
    Object.assign(p,createPlayerProgress());
    for(const k of MUSCLES)p.stats[k]=16;
    updatePower(p,saved.room.world);p.energy=p.maxEnergy;
    p.stationWeights={[id]:25};p.weightStation=id;p.pos={x:a.x,y:0,z:a.z+1.5};
    const rule=preview(p,id,1,saved.room.world).pressRule!;
    expect(rule.target).toBeGreaterThan(2);
    store.commit(saved);
    let trains=0;
    page.on('websocket',ws=>ws.on('framesent',({payload})=>{
      if(typeof payload==='string'&&payload.startsWith('42')&&payload.includes('"type":"train"'))trains++;
    }));
    await context.addInitScript(seedBrowser,fixture.tickets[0]);
    await context.addInitScript(()=>localStorage.setItem('gog.ui.settings',JSON.stringify({quality:'low',effects:false,shake:false})));
    server=await makeServer({saveDir:fixture.saveDir});
    await page.goto('http://127.0.0.1:'+await server.listen(0,'127.0.0.1'));
    await page.locator('[data-do="resume"]').click();
    await page.locator('.gu-active [data-do="interact"]').click();
    const card=page.locator('.gu-work'),button=card.locator('[data-do="repeat"]'),series=card.locator('[data-press-count]');
    await button.focus();
    await page.keyboard.down('NumpadEnter');
    try{
      await expect(series).toHaveAttribute('data-press-count','1',{timeout:1500});
      await page.waitForTimeout(rule.minGapMs+35);
      await page.keyboard.down('NumpadEnter'); // dispatches native autoRepeat; no keyup in between
      if(process.env.GYM_NUMPAD_BEFORE==='1')await expect(series).toHaveAttribute('data-press-count','2',{timeout:1200});
      else{await page.waitForTimeout(140);await expect(series).toHaveAttribute('data-press-count','1',{timeout:1200})}
    }finally{await page.keyboard.up('NumpadEnter')}
    expect(trains).toBe(process.env.GYM_NUMPAD_BEFORE==='1'?2:1);
    await expect(card.locator('.work-count')).toContainText('0 повт.');
  }finally{await page.close().catch(()=>{});try{await server?.close()}finally{fixture.cleanup()}}
});
