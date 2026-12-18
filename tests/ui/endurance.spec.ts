import {test,expect} from '@playwright/test';
import type {BrowserContext,Page} from '@playwright/test';
import {makeServer} from '../../server/http';
import {RoomStore} from '../../server/persistence';
import {createPlayerProgress,LIFTABLES,liftPower,MUSCLES,objectPreview,updatePower} from '../../shared/rpg';
import {layout} from '../../shared/world/layout';
import {restAnchor} from '../../shared/world/rest';
import {createFixture,seedBrowser} from '../network/fixture';
import {setTimeout as sleep} from 'node:timers/promises';

test.use({viewport:{width:1366,height:768},reducedMotion:'reduce',
  deviceScaleFactor:process.env.CHROMIUM_PATH?.length ? .5 : 1,
  video:'off',trace:'off',screenshot:'off'
});

async function enter(context:BrowserContext,page:Page,fixture:ReturnType<typeof createFixture>,i:0|1,port:number){
  await context.addInitScript(seedBrowser,fixture.tickets[i]);
  await context.addInitScript(()=>localStorage.setItem('gog.ui.settings',JSON.stringify({quality:'low'})));
  await page.goto('http://127.0.0.1:'+port);
  await page.locator('[data-do="resume"]').click();
  await expect(page.locator('.gu-energy')).toBeVisible({timeout:15000});
}

test('Общий допуск в двух клиентах, но тяжёлый повтор утомляет только поднявшего',async({browser,context,page})=>{
  const fixture=createFixture(1);
  let other:BrowserContext|undefined, server:Awaited<ReturnType<typeof makeServer>>|undefined;
  try {
    const store=new RoomStore(fixture.saveDir),save=store.load(fixture.code)!;
    const w=save.room.world,[p,q]=save.room.players, id=2;
    const a=layout(1).find(a=>a.kind==='lift'&&Number(a.id)===id)!;
    const b=layout(1).find(a=>a.kind==='exercise'&&a.id==='1')!;
    for(const player of [p,q])Object.assign(player,createPlayerProgress());
    const scale=1.01*LIFTABLES[id-1].required/liftPower(p,id,w);
    for(const player of [p,q]){
      for(const k of MUSCLES)player.stats[k]*=scale;
      player.stats.recovery=.28;
      updatePower(player,w);
    }
    const plan=objectPreview(p,id,w);
    expect(plan.risk).toBeNull();
    expect(plan.intensity).toBeGreaterThanOrEqual(.91);
    p.energy=plan.energy+.7;q.energy=q.maxEnergy;
    p.pos={x:a.x,y:0,z:a.z+1.55};
    q.pos={x:b.x,y:0,z:b.z+1.5};
    store.commit(save);
    server=await makeServer({saveDir:fixture.saveDir});
    const port=await server.listen(0,'127.0.0.1');
    other=await browser.newContext({viewport:{width:1024,height:640},deviceScaleFactor:process.env.CHROMIUM_PATH?.length ? .5 : 1,reducedMotion:'reduce'});
    const teammate=await other.newPage();
    await Promise.all([enter(context,page,fixture,0,port),enter(other,teammate,fixture,1,port)]);
    const station=page.locator('.gu-active .gu-work'),mateStation=teammate.locator('.gu-active .gu-work');
    await expect(page.locator('.stat-power')).toContainText('Общая сила');
    await expect.poll(()=>teammate.locator('.stat-power').textContent()).toBe(await page.locator('.stat-power').textContent());
    await expect(page.locator('.energy-meta')).toContainText('Моя энергия');
    await expect(page.locator('.gu-active [data-do="interact"]')).toBeVisible();
    await page.keyboard.press('KeyE');
    await expect(station.getByText('Тяжёлая нагрузка')).toBeVisible();
    const before=await page.locator('.gu-energy .energy-meta strong').innerText();
    const presses=plan.pressRule;
    expect(presses?.target).toBeGreaterThan(1);
    for(let i=0;i<presses!.target;i++){
      if(i)await sleep(Math.max(180,presses!.minGapMs+45));
      await page.mouse.click(658,305);
      if(i===0)await expect(page.locator('.gu-energy .energy-meta strong')).toHaveText(before);
    }
    await expect(station).toHaveClass(/is-tired/);
    await expect(station.locator('.work-status small')).toContainText('Не хватает энергии');
    await expect(page.locator('.energy-rest-guide')).toContainText('Зона отдыха');
    const ownEnergy=page.locator('.gu-energy .energy-meta strong');
    await expect(ownEnergy).not.toHaveText(before);
    await expect(teammate.locator('.energy-rest-guide')).toHaveCount(0);
    const spent=await ownEnergy.textContent();
    await sleep(1450);
    expect(await ownEnergy.textContent()).toBe(spent);
    await page.keyboard.press('KeyE');

    // The guest uses a single intentional keyboard activation (not hold/repeat).
    await expect(teammate.locator('.gu-active [data-do="interact"]')).toBeVisible();
    await teammate.keyboard.press('KeyE');
    const rep=mateStation.locator('[data-do="repeat"]');
    await expect(rep).toBeEnabled();
    await rep.focus();
    await teammate.keyboard.press('Space');
    await expect(mateStation.locator('.work-count')).toContainText('1 повт.');
    await expect(mateStation.getByText(/Темп ·/)).toBeVisible();
  }finally {
    await page.close().catch(()=>{});
    await other?.close().catch(()=>{});
    try{await server?.close()}finally{fixture.cleanup()}
  }
});

test('Отдых на узком экране восстанавливает постепенно; E, кнопка и шаг дают встать',async({context,page})=>{
  const fixture=createFixture(1);
  let server:Awaited<ReturnType<typeof makeServer>>|undefined;
  try {
    const store=new RoomStore(fixture.saveDir), save=store.load(fixture.code)!;
    const p=save.room.players[0];
    Object.assign(p,createPlayerProgress());
    p.energy=21;p.fatigue.arms=.75;
    p.pos={x:restAnchor.x+.05,y:0,z:restAnchor.z};
    store.commit(save);
    server=await makeServer({saveDir:fixture.saveDir});
    const port=await server.listen(0,'127.0.0.1');
    await page.setViewportSize({width:1024,height:640});
    await enter(context,page,fixture,0,port);
    const start=page.locator('.gu-active').getByRole('button',{name:/Отдохнуть/});
    const rest=page.locator('.gu-rest');
    const value=rest.locator('[role="progressbar"]');
    await expect(start).toBeVisible({timeout:15000});
    await page.keyboard.press('KeyE');
    await expect(rest.getByText('Отдыхаете')).toBeVisible();
    const first=Number(await value.getAttribute('aria-valuenow'));
    expect(first).toBeLessThan(80);
    await expect.poll(async()=>Number(await value.getAttribute('aria-valuenow'))).toBeGreaterThan(first+4);
    await page.keyboard.press('KeyE');
    await expect(rest).toHaveCount(0);
    await start.click();
    await expect(value).toBeVisible();
    const button=rest.getByRole('button',{name:/Встать/});
    const sameButton=await button.elementHandle();
    const beforeClick=Number(await value.getAttribute('aria-valuenow'));
    await button.focus();
    await expect.poll(async()=>Number(await value.getAttribute('aria-valuenow'))).toBeGreaterThan(beforeClick+7);
    expect(await sameButton!.evaluate(node=>node===document.querySelector('.gu-rest [data-do="rest:stop"]'))).toBe(true);
    await expect(button).toBeFocused();
    await button.click({timeout:3800});
    await expect(rest).toHaveCount(0);
    await start.click();
    await expect(value).toBeVisible();
    await page.keyboard.down('KeyW');
    await sleep(420);
    await page.keyboard.up('KeyW');
    await expect(rest).toHaveCount(0);
  }finally{
    await page.close().catch(()=>{});
    try{await server?.close()}finally{fixture.cleanup()}
  }
});
