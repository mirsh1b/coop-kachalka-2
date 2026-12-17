import { test, expect } from '@playwright/test';
import { makeServer } from '../../server/http';
import { createFixture, seedBrowser } from '../network/fixture';
import { NAV } from '../../src/ui/panels';

// Keep desktop CSS viewport sizes even on the software WebGL test runner.
test.use({
  trace:'off', video:'off', screenshot:'off', reducedMotion:'reduce',
  deviceScaleFactor:process.env.CHROMIUM_PATH ? .5 : 1,
});

for(const [width,height] of [[1366,768],[1920,1080],[2560,1440]]) {
  // Each test receives a fresh browser context, server and isolated save. Set the real
  // viewport before the WebGL context is born to avoid carrying prior GPU allocations.
  test(`Все разделы помещаются на ${width}×${height}`, async({context,page})=>{
    const fixture=createFixture(3);
    const errors:string[]=[];
    let server:Awaited<ReturnType<typeof makeServer>>|undefined;
    try {
      await page.setViewportSize({width,height});
      server=await makeServer({saveDir:fixture.saveDir});
      const port=await server.listen(0,'127.0.0.1');
      await context.addInitScript(seedBrowser,fixture.tickets[0]);
      await context.addInitScript(()=>localStorage.setItem('gog.ui.settings',JSON.stringify({quality:'low'})));
      page.on('pageerror',e=>errors.push(e.message));
      page.on('response',r=>{if(r.status()>=400)errors.push(new URL(r.url()).pathname+': '+r.status())});
      await page.goto('http://127.0.0.1:'+port);
      await page.locator('[data-do="resume"]').click();
      await expect(page.locator('.gu-profile')).toBeVisible({timeout:15000});
      await expect(page.locator('#veil')).toBeHidden({timeout:15000});
      const boxes=await page.locator('.gu-hud > .glass, .gu-rail > .glass, .gu-quick, .gu-active > .glass').evaluateAll(nodes=>
        nodes.filter(el=>el.clientWidth).map(el=>{
          const {left,right,top,bottom}=el.getBoundingClientRect();
          return {left,right,top,bottom,name:el.className};
        })
      );
      for(const [index,box] of boxes.entries()){
        expect(box.left>=-.5&&box.right<=width+.5&&box.top>=-.5&&box.bottom<=height+.5,box.name).toBe(true);
        const overlap=boxes.slice(index+1).filter(b=>box.left<b.right&&box.right>b.left&&box.top<b.bottom&&box.bottom>b.top);
        expect(overlap,box.name).toEqual([]);
      }
      await page.keyboard.press('KeyB');
      for(const [id,title] of NAV) {
        const tab=page.locator('.gnav [data-do="nav:'+id+'"]');
        await tab.click();
        await expect(page.locator('#modal-heading')).toHaveText(title);
        await expect(page.locator('.modal .scroll')).not.toContainText(/NaN|undefined|Infinity/);
        // Vertical scrolling inside cards/list panels is intentional; horizontal clipping is not.
        const clipped=await page.locator('.modal, .modal .body, .modal .scroll, .modal .gb, .modal .gcard, .modal .row, .modal .line, .modal .filters')
          .evaluateAll(nodes=>nodes.filter(el=>{
            const bounds=el.getBoundingClientRect();
            return el.scrollWidth>el.clientWidth+3||bounds.left<-.5||bounds.right>innerWidth+.5;
          }).map(el=>el.className));
        expect(clipped,title+' / '+width).toEqual([]);
      }
      await page.keyboard.press('Escape');
      await expect(page.locator('.gu-profile')).toBeVisible();
      expect(errors).toEqual([]);
    } finally {
      await page.close().catch(()=>{});
      try {await server?.close()} finally {fixture.cleanup()}
    }
  });
}
