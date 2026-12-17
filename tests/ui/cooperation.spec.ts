import { test, expect, type Page, type BrowserContext } from '@playwright/test';
import { makeServer } from '../../server/http';
import { createFixture, seedBrowser } from '../network/fixture';

// No room credentials should appear in screenshots or Playwright traces.
test.use({ trace:'off', video:'off', screenshot:'off' });
const zone = Number(process.env.GYM_QA_ZONE || 1);

// This is an offline preparation step only. All subsequent actions use the production browser UI.
test('Оба игрока выполняют совместное испытание на изолированном сохранении', async({browser}) => {
  const fixture = createFixture(zone);
  const clients:BrowserContext[] = [];
  const pages:Page[] = [];
  const errors:string[] = [];
  let server:Awaited<ReturnType<typeof makeServer>>|undefined;
  const both = (fn:(p:Page)=>Promise<unknown>)=>Promise.all(pages.map(fn));
  try {
    server = await makeServer({saveDir:fixture.saveDir});
    const port = await server.listen(0,'127.0.0.1');
    for (const ticket of fixture.tickets) {
      const client = await browser.newContext({
        viewport:{width:1366,height:768}, reducedMotion:'reduce',
        deviceScaleFactor:process.env.CHROMIUM_PATH ? .5 : 1,
      });
      clients.push(client);
      await client.addInitScript(seedBrowser,ticket);
      await client.addInitScript(()=>localStorage.setItem('gog.ui.settings',JSON.stringify({quality:'low'})));
      const page = await client.newPage();
      pages.push(page);
      page.on('pageerror',e=>errors.push(e.message));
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
    if ([1,2,6].includes(zone)) await both(p=>p.keyboard.down('KeyW'));
    await both(async p=>{
      await p.mouse.move(660,320);
      await p.mouse.down();
    });
    await both(p=>p.locator('.gu-work').getByText('Готово!',{exact:true}).waitFor({timeout:26000}));
    await both(async p=>{await p.mouse.up(); await p.keyboard.up('KeyW')});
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

