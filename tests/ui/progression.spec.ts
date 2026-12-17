import {test,expect} from '@playwright/test';
import type {BrowserContext,Page} from '@playwright/test';
import {setTimeout as delay} from 'node:timers/promises';
import {makeServer} from '../../server/http';
import {RoomStore} from '../../server/persistence';
import {createPlayerProgress,updatePower} from '../../shared/rpg';
import {layout} from '../../shared/world/layout';
import {createFixture,seedBrowser} from '../network/fixture';

const dpr=process.env.CHROMIUM_PATH&&!process.env.CAPTURE_PROGRESS ? .5 : 1;
test.use({viewport:{width:1366,height:768},deviceScaleFactor:dpr,reducedMotion:'reduce',
  video:'off',trace:'off',screenshot:'off'
});
type Fixture=ReturnType<typeof createFixture>;
async function enter(context:BrowserContext,page:Page,fixture:Fixture,port:number,i:0|1=0){
  await context.addInitScript(seedBrowser,fixture.tickets[i]);
  await context.addInitScript(()=>localStorage.setItem('gog.ui.settings',JSON.stringify({quality:'low'})));
  await page.goto('http://127.0.0.1:'+port);
  await page.locator('[data-do="resume"]').click();
  await expect(page.locator('.gu-energy')).toBeVisible({timeout:15000});
}

const energy=(p:Page)=>p.locator('.energy-meta strong');
const energyLevel=async(p:Page)=>Number((await energy(p).textContent())!.split('/')[0].replace(/[ \u00a0\u202f]/g,'').replace(',','.'));

test('Прокачка: общая сила и отличающиеся личные параметры двух профилей, клавиатура и возврат в зал',async({browser,context,page})=>{
  const fixture=createFixture(1);
  let server:Awaited<ReturnType<typeof makeServer>>|undefined,guest:BrowserContext|undefined;
  try {
    const store=new RoomStore(fixture.saveDir),save=store.load(fixture.code)!;
    for(const p of save.room.players)Object.assign(p,createPlayerProgress());
    const [a,b]=save.room.players;
    a.stats.speed=24;b.stats.speed=1;
    a.stats.stamina=18;b.stats.stamina=1;
    a.totals.reps=240;
    for(const p of [a,b])updatePower(p,save.room.world);
    store.commit(save);
    server=await makeServer({saveDir:fixture.saveDir});
    const port=await server.listen(0,'127.0.0.1');
    guest=await browser.newContext({viewport:{width:1024,height:640},deviceScaleFactor:dpr,reducedMotion:'reduce'});
    const teammate=await guest.newPage();
    await Promise.all([enter(context,page,fixture,port),enter(guest,teammate,fixture,port,1)]);
    const avatar=page.getByRole('button',{name:'Открыть прокачку'});
    await avatar.click();
    await teammate.keyboard.press('Tab');
    const left=page.getByRole('dialog',{name:'Прокачка'}),right=teammate.getByRole('dialog',{name:'Прокачка'});
    await expect(left.getByRole('button',{name:'Командное'})).toHaveAttribute('aria-pressed','true');
    const teamLeft=left.locator('[data-progress-stat="team"] .progress-current');
    const teamRight=right.locator('[data-progress-stat="team"] .progress-current');
    await expect.poll(()=>teamRight.textContent()).toBe(await teamLeft.textContent());
    await expect(left.getByRole('button',{name:'Общие таланты'})).toBeVisible();

    const personal=left.getByRole('button',{name:'Личное'});
    await personal.focus();
    await page.keyboard.press('Enter');
    await expect(personal).toBeFocused();
    await expect(personal).toHaveAttribute('aria-pressed','true');
    await right.getByRole('button',{name:'Личное'}).click();
    for(const menu of [left,right]){
      await expect(menu.locator('[data-progress-stat="run"]')).toContainText('При +10% к скорости');
      await expect(menu.locator('[data-progress-stat="tempo"]')).toContainText('Следующее улучшение');
      await expect(menu.locator('[data-progress-stat="rest"]')).toContainText('Энергия возвращается только в зоне отдыха');
      await expect(menu.locator('[data-progress-stat="cardio"]')).toContainText('До отметки −1%');
      await expect(menu).not.toContainText(/NaN|undefined|Infinity/);
    }
    for(const id of ['run','tempo','rest']){
      const a=left.locator('[data-progress-stat="'+id+'"] .progress-current');
      const b=right.locator('[data-progress-stat="'+id+'"] .progress-current');
      await expect.poll(()=>a.textContent()).not.toBe(await b.textContent());
    }
    const bad=await right.locator('.progress-pane, .progress-card, .progress-current, .progress-head').evaluateAll(nodes=>
      nodes.filter(node=>node.scrollWidth>node.clientWidth+3).map(node=>node.className));
    expect(bad).toEqual([]);

    if(process.env.CAPTURE_PROGRESS)await teammate.screenshot({path:'qa/progress-personal-actual.png',scale:'css'});
    await left.getByRole('button',{name:'Разбор бонусов'}).click();
    await expect(left.locator('.progress-details .bonus-table')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(left).toHaveCount(0);
    await expect(avatar).toBeFocused();
    await right.getByRole('button',{name:/Вернуться в зал/}).click();
    await expect(right).toHaveCount(0);
  }finally{
    await page.close().catch(()=>{});
    await guest?.close().catch(()=>{});
    try{await server?.close()}finally{fixture.cleanup()}
  }
});

test('При нуле нет пассивной энергии: обычный подход объясняет отказ, идти к отдыху можно',async({browser,context,page})=>{
  const fixture=createFixture(1);
  let server:Awaited<ReturnType<typeof makeServer>>|undefined,guest:BrowserContext|undefined;
  try{
    const store=new RoomStore(fixture.saveDir),save=store.load(fixture.code)!;
    const [a,b]=save.room.players,z=layout(1);
    const seat=z.find(x=>x.kind==='rest')!,ex=z.find(x=>x.kind==='exercise'&&x.id==='1')!;
    for(const p of [a,b]){
      Object.assign(p,createPlayerProgress());p.energy=0;
    }
    // In the default camera, W moves toward negative Z.
    a.pos={x:seat.x,y:0,z:seat.z+3.45};
    b.pos={x:ex.x,y:0,z:ex.z+1.5};
    store.commit(save);
    server=await makeServer({saveDir:fixture.saveDir});
    const port=await server.listen(0,'127.0.0.1');
    await page.setViewportSize({width:1024,height:640});
    guest=await browser.newContext({viewport:{width:1366,height:768},deviceScaleFactor:dpr,reducedMotion:'reduce'});
    const teammate=await guest.newPage();
    await Promise.all([enter(context,page,fixture,port),enter(guest,teammate,fixture,port,1)]);
    await expect(page.locator('.energy-rest-guide')).toContainText('Идти можно и без энергии');
    await expect(page.locator('.energy-rest-guide')).toContainText('м по прямой');
    expect(await energyLevel(page)).toBe(0);
    expect(await energyLevel(teammate)).toBe(0);
    await teammate.keyboard.press('KeyE');
    const ordinary=teammate.locator('.gu-work');
    await expect(ordinary.locator('.work-status')).toContainText('Не хватает энергии');
    await expect(ordinary.locator('[data-do="repeat"]')).toBeDisabled();
    await delay(1100);
    expect(await energyLevel(page)).toBe(0);

    const groundHint=page.locator('.gu-active').getByRole('button',{name:/Отдохнуть/});
    await page.keyboard.down('KeyW');
    try{await expect(groundHint).toBeVisible({timeout:4000})}
    finally{await page.keyboard.up('KeyW')}
    expect(await energyLevel(page)).toBe(0);
    await page.keyboard.press('KeyE');
    const rest=page.locator('.gu-rest');
    await expect(rest.getByText('Отдыхаете')).toBeVisible();
    await expect(rest.locator('[data-rest-rate]')).toContainText('энергии/с');
    await expect.poll(()=>energyLevel(page)).toBeGreaterThan(5);
    const beforeStop=await energyLevel(page);
    expect(beforeStop).toBeLessThan(80);
    await rest.getByRole('button',{name:/Встать/}).click();
    await expect(rest).toHaveCount(0);
    const stopped=await energyLevel(page);
    expect(stopped).toBeGreaterThanOrEqual(beforeStop);
    await delay(1050);
    expect(await energyLevel(page)).toBe(stopped);
    expect(await energyLevel(teammate)).toBe(0);
  }finally{
    await page.close().catch(()=>{});
    await guest?.close().catch(()=>{});
    try{await server?.close()}finally{fixture.cleanup()}
  }
});
