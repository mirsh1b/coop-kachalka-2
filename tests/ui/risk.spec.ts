import {test,expect} from '@playwright/test';
import {makeServer} from '../../server/http';
import {RoomStore} from '../../server/persistence';
import {createPlayerProgress,createRoomProgress} from '../../shared/rpg';
import {layout} from '../../shared/world/layout';
import {createFixture,seedBrowser} from '../network/fixture';
import {setTimeout as sleep} from 'node:timers/promises';

test.use({
  viewport:{width:1366,height:768},reducedMotion:'reduce',
  deviceScaleFactor:process.env.CHROMIUM_PATH ? .5 : 1,
  trace:'off',video:'off',screenshot:'off'
});

test('Ранняя попытка: удержание не заменяет клики, при неудаче нет приза',async({context,page},info)=>{
  // Offline fresh player at the station. Everything after entering uses real mouse events.
  const fixture=createFixture(1);
  let server:Awaited<ReturnType<typeof makeServer>>|undefined;
  try {
    const store=new RoomStore(fixture.saveDir);
    const save=store.load(fixture.code)!;
    const target=layout(1).find(a=>a.kind==='lift'&&a.id==='2')!;
    const p=save.room.players[0];
    Object.assign(save.room.world,createRoomProgress());
    for(const actor of save.room.players)Object.assign(actor,createPlayerProgress());
    p.pos={x:target.x,y:0,z:target.z+1.55};
    store.commit(save);
    server=await makeServer({saveDir:fixture.saveDir});
    const port=await server.listen(0,'127.0.0.1');
    await context.addInitScript(seedBrowser,fixture.tickets[0]);
    await context.addInitScript(()=>localStorage.setItem('gog.ui.settings',JSON.stringify({quality:'low'})));
    const errors:string[]=[];
    let taps=0;
    page.on('websocket',socket=>socket.on('framesent',({payload})=>{
      if(typeof payload==='string'&&payload.includes('"type":"strain"'))taps++;
    }));
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto('http://127.0.0.1:'+port);
    await page.locator('[data-do="resume"]').click();
    await expect(page.locator('.gu-active').getByRole('button',{name:/Бутылка воды 1,5 л/})).toBeVisible({timeout:15000});
    await page.keyboard.press('KeyE');
    const station=page.locator('.gu-work.risky');
    await expect(station.getByText('Рискованный подход')).toBeVisible();
    await expect(station.locator('.risk-count-row b')).toHaveText(/0\s*\/ 22 нажатий/);
    const wallet=page.locator('.gu-profile .stat-coin');
    const money=await wallet.innerText();
    await page.mouse.move(655,314);
    await page.mouse.down();
    await expect(station.locator('.risk-count-row b')).toHaveText(/1\s*\/ 22 нажатий/);
    await sleep(1100);
    expect(taps).toBe(1);
    await page.mouse.up();
    await expect(station).toHaveClass(/is-failed/,{timeout:3900});
    await expect(station.getByText(/Вес не пошёл/)).toBeVisible();
    await expect(wallet).toHaveText(money);
    await expect(station.locator('[data-risk-tap]')).toBeDisabled();
    await expect(station.locator('[data-risk-tap]')).toBeEnabled({timeout:4000});
    await station.locator('[data-risk-tap]').focus();
    await page.keyboard.down('Space');
    await page.keyboard.down('Space'); // OS key repeat is not a second manual input.
    await page.keyboard.up('Space');
    await expect(station.locator('.risk-count-row b')).toHaveText(/1\s*\/ 22 нажатий/);
    expect(taps).toBe(2);
    await expect(station).toHaveClass(/is-failed/,{timeout:3900});
    await expect(wallet).toHaveText(money);
    await expect(station.locator('[data-risk-tap]')).toBeEnabled({timeout:4000});

    // Keep individual clicks over the canvas: the panel reflows between ready and active.
    for(let i=0;i<22;i++){
      await page.mouse.click(655,314);
      if(i!==21)await sleep(99);
    }
    await expect(wallet).not.toHaveText(money,{timeout:3500});
    await expect(page.locator('.gain-rank').filter({hasText:'На пределе!'})).toBeVisible({timeout:2600});
    await expect(station).not.toHaveClass(/is-straining/);
    expect(errors).toEqual([]);
    if(process.env.GYM_RISK_SHOT)await page.screenshot({path:info.outputPath('Удачный рискованный подход.png')});
  }finally{
    await page.close().catch(()=>{});
    try{await server?.close()}finally{fixture.cleanup()}
  }
});
