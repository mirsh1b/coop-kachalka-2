import {test,expect} from '@playwright/test';
import type {BrowserContext,Page} from '@playwright/test';
import {setTimeout as delay} from 'node:timers/promises';
import {makeServer} from '../../server/http';
import {RoomStore} from '../../server/persistence';
import {createPlayerProgress,updatePower,CARDIO_CYCLE_MS,CARDIO_MILESTONE_MS} from '../../shared/rpg';
import {layout} from '../../shared/world/layout';
import {createFixture,seedBrowser} from '../network/fixture';

const dpr=process.env.CHROMIUM_PATH&&!process.env.CAPTURE_CARDIO ? .5 : 1;
test.use({viewport:{width:1366,height:768},deviceScaleFactor:dpr,reducedMotion:'reduce',
  video:'off',trace:'off',screenshot:'off'
});

type Fixture=ReturnType<typeof createFixture>;
function seed(fixture:Fixture,credit=0){
  const store=new RoomStore(fixture.saveDir),save=store.load(fixture.code)!;
  const [p,q]=save.room.players,z=layout(1);
  const a=z.find(x=>x.kind==='cardio')!,b=z.find(x=>x.kind==='exercise'&&x.id==='1')!;
  for(const player of [p,q]){
    Object.assign(player,createPlayerProgress());
    updatePower(player,save.room.world);player.energy=player.maxEnergy;
  }
  p.cardioMs=credit;
  p.pos={x:a.x,y:0,z:a.z-.12};
  q.pos={x:b.x,y:0,z:b.z+1.5};
  store.commit(save);
}

async function enter(context:BrowserContext,page:Page,fixture:Fixture,port:number,i:0|1=0){
  await context.addInitScript(seedBrowser,fixture.tickets[i]);
  await context.addInitScript(()=>localStorage.setItem('gog.ui.settings',JSON.stringify({quality:'low'})));
  await page.goto('http://127.0.0.1:'+port);
  await page.locator('[data-do="resume"]').click();
  await expect(page.locator('.gu-energy')).toBeVisible({timeout:15000});
}

const card=(p:Page)=>p.locator('.gu-cardio');
const prompt=(p:Page)=>p.locator('.cardio-entry [data-do="interact"]');

test('Кардио на узком экране: видимый старт, прерывание, клавиши и отдельный клик',async({context,page})=>{
  const fixture=createFixture(1);
  let server:Awaited<ReturnType<typeof makeServer>>|undefined;
  try {
    seed(fixture);
    server=await makeServer({saveDir:fixture.saveDir});
    const port=await server.listen(0,'127.0.0.1');
    await page.setViewportSize({width:1024,height:640});
    let sentSteps=0;
    page.on('websocket',socket=>socket.on('framesent',({payload})=>{
      if(typeof payload==='string'&&payload.includes('"type":"cardioStep"'))sentSteps++;
    }));
    await enter(context,page,fixture,port);
    const panel=card(page);
    await expect(prompt(page)).toBeVisible({timeout:15000});
    await page.keyboard.press('KeyP');
    await expect(page.getByRole('dialog',{name:'Питомцы'})).toBeVisible();
    await page.keyboard.press('KeyE');
    await expect(panel).toHaveCount(0);
    await page.keyboard.press('Escape');
    await page.keyboard.press('KeyE');
    await expect(panel).toHaveAttribute('data-cardio-state','ready');
    await expect(panel.getByText(/Первый шаг за/)).toBeVisible();
    await expect(panel.getByText(/Примерно один шаг в секунду/)).toBeVisible();
    await expect(panel.locator('[data-cardio-bar="credit"]')).toHaveAttribute('data-ms','0');
    await expect(panel.getByText('0:00 / 24:00')).toBeVisible();
    const area=await panel.boundingBox();
    expect(area&&area.x>=0&&area.x+area.width<=1024&&area.y>=0&&area.y+area.height<=640).toBeTruthy();
    if(process.env.CAPTURE_CARDIO)await page.screenshot({path:'qa/cardio-starter.png',scale:'css'});
    const firstButton=await panel.locator('[data-do="cardio:step"]').elementHandle();
    await page.keyboard.down('Space');
    for(let i=0;i<4;i++){await delay(90);await page.keyboard.down('Space')}
    await page.keyboard.up('Space');
    await expect(panel).toHaveAttribute('data-cardio-state','active');
    await expect(panel.locator('[data-cardio-text="taps"]')).toHaveText('1 шаг');
    await expect.poll(()=>sentSteps).toBe(1);
    expect(await firstButton?.evaluate(el=>el===document.querySelector('.gu-cardio [data-do="cardio:step"]'))).toBe(true);
    // An actual missed beat exits the cycle and cannot increment the saved time.
    await expect(panel).toHaveCount(0,{timeout:3700});
    await prompt(page).click();
    await expect(panel).toHaveAttribute('data-cardio-state','ready');
    await expect(panel.locator('[data-cardio-bar="credit"]')).toHaveAttribute('data-ms','0');
    const step=panel.locator('[data-do="cardio:step"]');
    await step.click();
    await expect(panel.locator('[data-cardio-text="taps"]')).toHaveText('1 шаг');
    await expect.poll(()=>sentSteps).toBe(2);
    await page.keyboard.press('Escape');
    await expect(panel).toHaveCount(0);
    await prompt(page).click();
    await expect(panel.locator('[data-cardio-bar="credit"]')).toHaveAttribute('data-ms','0');
    await panel.locator('[data-do="cardio:stop"]').click();
    await expect(panel).toHaveCount(0);
  }finally{
    await page.close().catch(()=>{});
    try{await server?.close()}finally{fixture.cleanup()}
  }
});

test('Один полный ритм засчитывается только своему профилю и пересекает первый порог',async({browser,context,page})=>{
  test.setTimeout(130000);
  const fixture=createFixture(1);
  let server:Awaited<ReturnType<typeof makeServer>>|undefined,guest:BrowserContext|undefined;
  try {
    // A prepared profile is one interval from the first bonus; we do not
    // change the server clock or bypass any of the next thirty seconds.
    const before=CARDIO_MILESTONE_MS-CARDIO_CYCLE_MS;
    seed(fixture,before);
    server=await makeServer({saveDir:fixture.saveDir});
    const port=await server.listen(0,'127.0.0.1');
    guest=await browser.newContext({viewport:{width:1024,height:640},deviceScaleFactor:dpr,reducedMotion:'reduce'});
    const teammate=await guest.newPage();
    await Promise.all([enter(context,page,fixture,port),enter(guest,teammate,fixture,port,1)]);
    await expect(prompt(page)).toBeVisible();
    const selfPower=await page.locator('.stat-power').textContent();
    const mateEnergy=await teammate.locator('.energy-meta strong').textContent();
    const selfEnergy=await page.locator('.energy-meta strong').textContent();
    const panel=card(page);
    await page.keyboard.press('KeyE');
    await expect(panel).toHaveAttribute('data-cardio-state','ready');
    await expect(panel.locator('[data-cardio-bar="credit"]')).toHaveAttribute('data-ms',String(before));
    await expect(card(teammate)).toHaveCount(0);
    const start=performance.now();
    for(let i=0;i<32;i++){
      const left=start+i*950-performance.now();
      if(left>0)await delay(left);
      if(i%2===0)await page.keyboard.press('Space');
      else await page.mouse.click(658,305);
    }
    await expect(panel.locator('[data-cardio-bar="credit"]')).toHaveAttribute('data-ms',String(CARDIO_MILESTONE_MS),{timeout:3600});
    await expect(panel.locator('[data-cardio-text="effect"]')).toContainText('−1%');
    await expect(panel).toHaveAttribute('data-cardio-state','ready');
    expect(await page.locator('.stat-power').textContent()).toBe(selfPower);
    expect(await teammate.locator('.energy-meta strong').textContent()).toBe(mateEnergy);
    await expect(card(teammate)).toHaveCount(0);
    expect(await page.locator('.energy-meta strong').textContent()).not.toBe(selfEnergy);
    await page.keyboard.press('KeyE');
    await expect(panel).toHaveCount(0);
    await expect(teammate.locator('.gu-active [data-do="interact"]')).toBeVisible();
    await teammate.keyboard.press('KeyE');
    const ordinary=teammate.locator('.gu-work [data-do="repeat"]');
    await expect(ordinary).toBeEnabled();
    const target=await ordinary.boundingBox();
    if(!target)throw new Error('Не виден повтор у второго профиля после кардио');
    await teammate.mouse.click(target.x+target.width/2,target.y+target.height/2);
    await expect(teammate.locator('.work-count')).toContainText('1 повт.');
  }finally{
    await page.close().catch(()=>{});
    await guest?.close().catch(()=>{});
    try{await server?.close()}finally{fixture.cleanup()}
  }
});
