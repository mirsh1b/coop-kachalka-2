import {test,expect} from '@playwright/test';
import {makeServer} from '../../server/http';
import {RoomStore} from '../../server/persistence';
import {createPlayerProgress,LIFTABLES,liftPower,MUSCLES,objectPreview,updatePower} from '../../shared/rpg';
import {layout} from '../../shared/world/layout';
import {createFixture,seedBrowser} from '../network/fixture';
import {setTimeout as sleep} from 'node:timers/promises';

import {settlePair} from '../../shared/rpg/pair';

test.use({
  viewport:{width:1366,height:768},reducedMotion:'reduce',
  deviceScaleFactor:process.env.CHROMIUM_PATH ? .5 : 1,
  trace:'off',video:'off',screenshot:'off'
});

test('Длинный подход: два независимых отсчёта, срыв паузой и успех 60 отдельных нажатий',async({context,page})=>{
  const zone=7,id=38,fixture=createFixture(zone);
  let server:Awaited<ReturnType<typeof makeServer>>|undefined;
  try {
    const store=new RoomStore(fixture.saveDir),save=store.load(fixture.code)!;
    const w=save.room.world,p=save.room.players[0],x=LIFTABLES[id-1];
    const anchor=layout(zone).find(a=>a.kind==='lift'&&Number(a.id)===id)!;
    Object.assign(p,createPlayerProgress());
    w.eventId=0;w.eventUntil=0;w.nextEvent=w.playTime+420000;
    const scale=.56*x.required/liftPower(p,id,w);
    for(const k of MUSCLES)p.stats[k]*=scale;
    updatePower(p,w);p.energy=p.maxEnergy;
    p.pos={x:anchor.x,y:0,z:anchor.z+1.55};
    // A real co-op room shares the stronger old athlete's gate even while the
    // guest is offline. Neither synthetic member may already qualify outright.
    const other=save.room.players[1];Object.assign(other,createPlayerProgress());
    other.stats={...p.stats};updatePower(other,w);other.energy=other.maxEnergy;
    settlePair(save);
    for(const member of save.room.players){
      const available=objectPreview(member,id,w);
      expect(liftPower(member,id,w)).toBeLessThan(x.required);
      expect(available.risk).toMatchObject({target:60,maxGapMs:1200,windowMs:8600});
    }
    store.commit(save);
    server=await makeServer({saveDir:fixture.saveDir});
    const port=await server.listen(0,'127.0.0.1');
    await context.addInitScript(seedBrowser,fixture.tickets[0]);
    await context.addInitScript(()=>localStorage.setItem('gog.ui.settings',JSON.stringify({quality:'low'})));
    const errors:string[]=[];
    let sent=0,confirmed=0;
    page.on('pageerror',e=>errors.push(e.name));
    page.on('websocket',socket=>{
      socket.on('framesent',({payload})=>{
        if(typeof payload==='string'&&payload.includes('"type":"strain"'))sent++;
      });
      socket.on('framereceived',({payload})=>{
        if(typeof payload==='string'&&payload.includes('"type":"lift"')&&payload.includes('На пределе!'))confirmed++;
      });
    });
    await page.goto('http://127.0.0.1:'+port);
    await page.locator('[data-do="resume"]').click();
    await expect(page.locator('.gu-active').getByRole('button',{name:new RegExp(x.name)})).toBeVisible({timeout:15000});
    await page.keyboard.press('KeyE');
    const station=page.locator('.gu-work.risky'),wallet=page.locator('.gu-profile .stat-coin');
    const tap=station.locator('[data-risk-tap]');
    const count=station.locator('.risk-count-row b');
    await expect(station.getByText('Рискованный подход')).toBeVisible();
    await expect(station.getByText('Пауза дольше 1,2 с сорвёт подход.')).toBeVisible();
    await expect(station.getByText('Окно · 8,6 с')).toBeVisible();
    await expect(count).toHaveText(/0\s*\/ 60 нажатий/);
    const money=await wallet.innerText();
    const click=()=>page.mouse.click(658,305);
    const limit=station.locator('.risk-clock:not(.risk-gap)'),
      gap=station.locator('.risk-gap');
    await click();
    await expect(count).toHaveText(/1\s*\/ 60 нажатий/);
    await expect(limit).toContainText('Вся серия');
    await expect(gap).toContainText('До срыва');
    const fixedDeadline=await limit.getAttribute('data-risk-clock');
    const firstGapDeadline=Number(await gap.getAttribute('data-risk-clock'));
    await sleep(175);
    await click();
    await expect(count).toHaveText(/2\s*\/ 60 нажатий/);
    expect(await limit.getAttribute('data-risk-clock')).toBe(fixedDeadline);
    expect(Number(await gap.getAttribute('data-risk-clock'))).toBeGreaterThan(firstGapDeadline);
    expect(sent).toBe(2);

    await expect(station).toHaveClass(/is-failed/,{timeout:2600});
    await expect(station.getByText(/Темп сбит: пауза 1,2 с/)).toBeVisible();
    await expect(wallet).toHaveText(money);
    await expect(tap).toBeDisabled();
    await expect(tap).toBeEnabled({timeout:3800});
    // Let the server snapshot and the enabled button settle before starting a new series.
    await sleep(95);

    // Real clicks at a legal cadence. If browser scheduling bunches a packet
    // near the server min-gap, at most four extra physical presses are allowed
    // inside the unchanged 8.6 s window. Never catch up with a burst of clicks.
    const started=performance.now();
    let last=started-118,attempted=0;
    while(!confirmed&&attempted<64&&performance.now()-started<8300){
      const wait=last+118-performance.now();
      if(wait>0)await sleep(wait);
      last=performance.now();
      await click();attempted++;
    }
    expect(attempted).toBeGreaterThanOrEqual(60);
    expect(sent).toBeLessThanOrEqual(2+attempted);
    // The effect pool recycles flying labels if the same lift completes several
    // quests. Check the real server event AND the inline status, not that transient effect.
    await expect(page.locator('.gu-work.is-lifted .risk-hint, .gu-work .earn-total.edge')).toBeVisible({timeout:2200});
    await expect(wallet).not.toHaveText(money,{timeout:2600});
    await expect.poll(()=>confirmed,{timeout:950}).toBe(1);
    await expect.poll(()=>sent,{timeout:800}).toBeGreaterThanOrEqual(62);
    await expect(station).not.toHaveClass(/is-straining/);
    expect(errors).toEqual([]);
  }finally {
    await page.close().catch(()=>{});
    try{await server?.close()}finally{fixture.cleanup()}
  }
});
