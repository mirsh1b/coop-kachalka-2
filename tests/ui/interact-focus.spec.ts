import {test,expect} from '@playwright/test';
import {makeServer} from '../../server/http';
import {RoomStore} from '../../server/persistence';
import {createPlayerProgress} from '../../shared/rpg';
import {layout} from '../../shared/world/layout';
import {createFixture,seedBrowser} from '../network/fixture';

test.use({viewport:{width:1024,height:640},reducedMotion:'reduce',
  deviceScaleFactor:process.env.CHROMIUM_PATH ? .5 : 1,
  video:'off',trace:'off',screenshot:'off'
});

test('Быстрый Escape→E у стойки: модалка блокирует E, затем один E работает сразу',async({context,page})=>{
  const fixture=createFixture(1);
  let server:Awaited<ReturnType<typeof makeServer>>|undefined;
  try {
    const store=new RoomStore(fixture.saveDir),save=store.load(fixture.code)!;
    const player=save.room.players[0];
    for(const p of save.room.players)Object.assign(p,createPlayerProgress());
    const a=layout(1).find(x=>x.kind==='exercise'&&x.id==='1')!;
    player.pos={x:a.x,y:0,z:a.z+1.5};
    store.commit(save);
    server=await makeServer({saveDir:fixture.saveDir});
    const port=await server.listen(0,'127.0.0.1');
    await context.addInitScript(seedBrowser,fixture.tickets[0]);
    await context.addInitScript(()=>localStorage.setItem('gog.ui.settings',JSON.stringify({quality:'low'})));
    await page.goto('http://127.0.0.1:'+port);
    await page.locator('[data-do="resume"]').click();
    const station=page.locator('.gu-active .gu-work');
    const near=page.locator('.gu-active [data-do="interact"]');
    await expect(near).toBeVisible({timeout:15000});
    await page.keyboard.press('KeyP');
    const menu=page.getByRole('dialog',{name:'Питомцы'});
    await expect(menu).toBeVisible();
    await page.keyboard.press('KeyE');
    await expect(menu).toBeVisible();
    await expect(station).toHaveCount(0);

    // Let the game sample the open modal. Then deliver both browser key events
    // in the same task so the renderer cannot accidentally hide the original race.
    await page.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
    const sameTask=await page.evaluate(()=>{
      const emit=(type:string,code:string,key:string,repeat=false)=>{
        const target=document.activeElement||document.body;
        target.dispatchEvent(new KeyboardEvent(type,{bubbles:true,cancelable:true,code,key,repeat}));
      };
      emit('keydown','Escape','Escape');emit('keyup','Escape','Escape');
      const closed=!document.querySelector('[role="dialog"]');
      emit('keydown','KeyE','e');
      const opened=!!document.querySelector('.gu-active .gu-work');
      emit('keydown','KeyE','e',true);
      const held=!!document.querySelector('.gu-active .gu-work');
      emit('keyup','KeyE','e');
      return {closed,opened,held};
    });
    expect(sameTask).toEqual({closed:true,opened:true,held:true});

    // Genuine mouse and key input, with no synthetic gameplay commands.
    const rep=station.locator('[data-do="repeat"]');
    await expect(rep).toBeEnabled();
    await rep.click();
    await expect(station.locator('.work-count')).toContainText('1 повт.');
    await page.keyboard.down('KeyE');await page.keyboard.down('KeyE');await page.keyboard.up('KeyE');
    await expect(station).toHaveCount(0);
    await expect(near).toBeVisible();
    await page.keyboard.press('KeyP');
    await expect(menu).toBeVisible();
    await page.keyboard.press('Escape');
    await page.keyboard.press('KeyE');
    await expect(station).toBeVisible();
    await page.keyboard.press('KeyE');
    await expect(station).toHaveCount(0);

    // Direct mouse interaction still has the same one-action path.
    await near.click();
    await expect(station).toBeVisible();
    await station.locator('[data-do="stop"]').click();
    await expect(station).toHaveCount(0);
  }finally{
    await page.close().catch(()=>{});
    try{await server?.close()}finally{fixture.cleanup()}
  }
});
