import { test, expect, type Page, type BrowserContext } from '@playwright/test';
import { makeServer } from '../../server/http';
import { createFixture, seedBrowser } from '../network/fixture';

// No room credentials should appear in screenshots or Playwright traces.
test.use({ trace:'off', video:'off', screenshot:'off' });
const zone = Number(process.env.GYM_QA_ZONE || 1);

// This is an offline preparation step only. All subsequent actions use the production browser UI.
test('Оба игрока выполняют совместное испытание на изолированном сохранении', async({browser}) => {
  test.setTimeout(145_000);
  const fixture = createFixture(zone);
  const clients:BrowserContext[] = [];
  const pages:Page[] = [];
  const errors:string[] = [];
  const taps = new Map<Page,number>();
  let server:Awaited<ReturnType<typeof makeServer>>|undefined;
  const both = (fn:(p:Page)=>Promise<unknown>)=>Promise.all(pages.map(fn));
  try {
    server = await makeServer({saveDir:fixture.saveDir});
    const port = await server.listen(0,'127.0.0.1');
    for (const [slot,ticket] of fixture.tickets.entries()) {
      const client = await browser.newContext({
        viewport:slot?{width:1024,height:640}:{width:1366,height:768}, reducedMotion:'reduce',
        deviceScaleFactor:process.env.CHROMIUM_PATH ? .5 : 1,
      });
      clients.push(client);
      await client.addInitScript(seedBrowser,ticket);
      await client.addInitScript(()=>localStorage.setItem('gog.ui.settings',JSON.stringify({quality:'low'})));
      const page = await client.newPage();
      pages.push(page);
      page.on('pageerror',e=>errors.push(e.message));
      page.on('websocket',ws=>ws.on('framesent',({payload})=>{
        if(typeof payload==='string'&&payload.includes('"type":"rep"')){
          taps.set(page,(taps.get(page)??0)+1);
        }
      }));
      page.on('response',r=>{if(r.status()>=400)errors.push(new URL(r.url()).pathname+': '+r.status())});
      await page.goto('http://127.0.0.1:'+port);
      await page.locator('[data-do="resume"]').click();
      await page.locator('.gu-profile').waitFor();
    }
    await both(async p=>{
      await p.keyboard.down('KeyW');
      await p.locator('[data-do="team"]').waitFor({timeout:11000});
      await p.keyboard.up('KeyW');
    });
    const [host,guest] = pages;
    await host.keyboard.press('KeyQ');
    await guest.locator('[data-do="do:accept"]').waitFor({timeout:9000});
    await guest.keyboard.press('KeyQ');
    await both(p=>p.locator('.gu-work').waitFor());
    await both(p=>p.locator('[data-do="repeat"]').waitFor({timeout:12000}));

    const repeat=(p:Page)=>p.locator('.gu-work [data-do="repeat"]');
    const counter=(p:Page)=>p.locator('.gu-work [data-press-target]').first();
    await both(p=>expect(counter(p)).toBeVisible());
    const target=Number(await counter(host).getAttribute('data-press-target'));
    const minGap=Number(await counter(host).getAttribute('data-press-min-gap'));
    const maxGap=Number(await counter(host).getAttribute('data-press-max-gap'));
    expect(target).toBeGreaterThan(1);
    expect(minGap).toBeGreaterThan(0);
    expect(await counter(guest).getAttribute('data-press-target')).toBe(String(target));
    const move=[1,2,6].includes(zone);
    if(move)await both(p=>p.keyboard.down('KeyW'));
    try{
      const point=await repeat(host).boundingBox();
      if(!point)throw Error('Не видна кнопка совместного нажатия');
      const physical=await repeat(host).elementHandle();
      if(!physical)throw Error('Нет DOM кнопки совместного нажатия');
      const initial=taps.get(host)??0;
      await host.mouse.move(point.x+point.width/2,point.y+point.height/2);
      await host.mouse.down();
      try{await host.waitForTimeout(Math.min(Math.max(380,minGap*2),maxGap||760))}
      finally{await host.mouse.up()}
      expect((taps.get(host)??0)-initial).toBe(1);
      expect(await physical.evaluate(btn=>btn===document.querySelector('.gu-work [data-do="repeat"]'))).toBe(true);
      await physical.dispose();
      const old=taps.get(guest)??0;
      await repeat(guest).focus();
      await guest.keyboard.down('Space');
      try{for(let i=0;i<3;i++)await guest.keyboard.down('Space')}
      finally{await guest.keyboard.up('Space')}
      expect((taps.get(guest)??0)-old).toBe(1);
      const pace=Math.max(125,minGap+48);
      const until=Date.now()+55_000;
      let ended=false;
      while(Date.now()<until){
        if(await host.locator('.gu-work').getByText('Готово!',{exact:true}).isVisible()){ended=true;break}
        await both(async p=>{
          const btn=repeat(p);
          if(await btn.isVisible()&&await btn.isEnabled()){
            const point=await btn.boundingBox();
            if(point)await p.mouse.click(point.x+point.width/2,point.y+point.height/2);
          }
        });
        await new Promise(r=>setTimeout(r,pace));
      }
      expect(ended,'Отдельные клики обоих должны завершить совместный подход').toBe(true);
      await both(p=>p.locator('.gu-work').getByText('Готово!',{exact:true}).waitFor({timeout:3000}));
    }finally{if(move)await both(p=>p.keyboard.up('KeyW'))}
    if (zone===12) {
      await both(p=>p.locator('.finale').waitFor({timeout:18000}));
      await both(p=>p.getByRole('button',{name:'Продолжить игру'}).click());
      await both(p=>p.locator('.gu-profile').waitFor());
    }
    expect(errors).toEqual([]);
  } finally {
    await Promise.all(clients.map(c=>c.close().catch(()=>{})));
    try { await server?.close() } finally { fixture.cleanup() }
  }
});
