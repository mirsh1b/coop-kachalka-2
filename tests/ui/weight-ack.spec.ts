import {test,expect} from '@playwright/test';
import {makeServer} from '../../server/http';
import {RoomStore} from '../../server/persistence';
import {createPlayerProgress,MUSCLES,updatePower,weightOptions} from '../../shared/rpg';
import {layout} from '../../shared/world/layout';
import {kg} from '../../src/ui/kit';
import {createFixture,seedBrowser} from '../network/fixture';
import {setTimeout as sleep} from 'node:timers/promises';

test.use({viewport:{width:1366,height:768},reducedMotion:'reduce',
  deviceScaleFactor:process.env.CHROMIUM_PATH ? .5 : 1,
  video:'off',trace:'off',screenshot:'off'
});

test('Первый E→ЛКМ работает до ответа; ЛКМ на изменённом весе ждёт подтверждения',async({context,page})=>{
  const fixture=createFixture(1);
  let server:Awaited<ReturnType<typeof makeServer>>|undefined;
  const withheld:(()=>void)[]=[];
  let gate=false,trains=0,weights=0;
  const release=()=>{gate=false;for(const send of withheld.splice(0))send()};
  try {
    const store=new RoomStore(fixture.saveDir),save=store.load(fixture.code)!;
    const w=save.room.world,p=save.room.players[0];
    for(const athlete of save.room.players){
      Object.assign(athlete,createPlayerProgress());
      for(const k of MUSCLES)athlete.stats[k]=12;
      updatePower(athlete,w);
    }
    const a=layout(1).find(x=>x.kind==='exercise'&&x.id==='1')!;
    p.pos={x:a.x,y:0,z:a.z+1.5};
    const options=weightOptions(p,1,w).options.filter(x=>x.available);
    expect(options.length).toBeGreaterThan(1);
    const [usual,heavier]=options.map(x=>x.kg);
    store.commit(save);
    server=await makeServer({saveDir:fixture.saveDir});
    const port=await server.listen(0,'127.0.0.1');
    // Keep the real server, actual input and outbound packet ordering. Delay only
    // authoritative snapshots in the two short intervals in which the user clicks.
    await page.routeWebSocket('**/socket.io/**',route=>{
      const peer=route.connectToServer();
      route.onMessage(msg=>{
        if(typeof msg==='string'){
          if(msg.includes('"type":"train"'))trains++;
          if(msg.includes('"type":"setWeight"'))weights++;
        }
        peer.send(msg);
      });
      peer.onMessage(msg=>{
        if(gate&&typeof msg==='string'&&msg.startsWith('4'))withheld.push(()=>route.send(msg));
        else route.send(msg);
      });
    });
    await context.addInitScript(seedBrowser,fixture.tickets[0]);
    await context.addInitScript(()=>localStorage.setItem('gog.ui.settings',JSON.stringify({quality:'low'})));
    await page.goto('http://127.0.0.1:'+port);
    await page.locator('[data-do="resume"]').click();
    await expect(page.locator('.gu-active [data-do="interact"]')).toBeVisible({timeout:15000});
    const station=page.locator('.gu-work'),value=station.locator('.weight-value'),up=station.locator('[data-do="weight:up"]');
    const rep=station.locator('[data-do="repeat"]');

    gate=true;
    await page.keyboard.press('KeyE');
    await expect(value).toHaveAttribute('data-kg',String(usual));
    await expect(rep).toBeEnabled();
    await page.mouse.click(658,305);
    await expect.poll(()=>trains,{timeout:1600}).toBe(1);
    await expect.poll(()=>withheld.length,{timeout:1600}).toBeGreaterThan(0);
    expect(weights).toBeGreaterThan(0);
    release();
    await expect(station.locator('.work-count')).toContainText('1 повт.');
    await page.keyboard.press('KeyE');
    await expect(station).toHaveCount(0);
    await sleep(1100); // Let the real cooldown expire; it cannot mask the guard in phase two.

    await page.keyboard.press('KeyE');
    await expect(up).toBeEnabled();
    gate=true;
    const before=weights;
    await up.click();
    await expect(station.locator('.weight-pending')).toBeVisible();
    await expect.poll(()=>weights,{timeout:1600}).toBeGreaterThan(before);
    await expect(rep).toBeDisabled();
    await page.mouse.click(658,305);
    await sleep(130);
    expect(trains).toBe(1);
    expect(withheld.length).toBeGreaterThan(0);
    await expect(value).toHaveAttribute('data-kg',String(usual));
    release();

    await expect(value).toHaveAttribute('data-kg',String(heavier));
    await expect(rep).toBeEnabled();
    await rep.click();
    await expect(station.locator('.work-count')).toContainText('1 повт.');
    await expect(station.locator('.work-meta')).toContainText('Рекорд: '+kg(heavier)+' кг');
    await expect.poll(()=>trains,{timeout:1600}).toBe(2);
  }finally{
    release();
    await page.close().catch(()=>{});
    try{await server?.close()}finally{fixture.cleanup()}
  }
});
