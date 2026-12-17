import {test, expect, type Page} from '@playwright/test';

// The cloud runner uses software WebGL. Keep CSS dimensions intact; reduce its virtual device pixel ratio.
const dpr=process.env.CHROMIUM_PATH ? .5 : 1;
test.use({deviceScaleFactor:dpr, reducedMotion:'reduce',trace:'off',video:'off',screenshot:'off'});
const action=(p:Page,cmd:string)=>p.locator('[data-do="'+cmd+'"]').first();
const title=(p:Page)=>p.getByLabel('Никнейм');
async function inView(p:Page,selector:string) {
  const clipped=await p.locator(selector).evaluateAll(els=>els.filter(el=>{
    const rect=el.getBoundingClientRect();
    return rect.width && rect.height && (rect.left<-.51||rect.right>innerWidth+.51||rect.top<-.51||rect.bottom>innerHeight+.51);
  }).map(el=>el.className));
  expect(clipped).toEqual([]);
}

// Tests start with isolated contexts and fresh users. Browser storage never leaves this process.
test('Два игрока: вход по ссылке, редактор, синхронизация, возврат',async({browser,page,baseURL},testInfo)=>{
  const second=await browser.newContext({baseURL,viewport:{width:1366,height:768},deviceScaleFactor:dpr,reducedMotion:'reduce'});
  const errors:string[]=[];
  function monitor(p:Page){
    p.on('pageerror',e=>errors.push(e.message));
    p.on('response',r=>{if(r.status()>=400)errors.push(new URL(r.url()).pathname+': '+r.status())});
  }
  monitor(page);
  async function shot(p:Page,stage:string){
    const shot=process.env.GYM_SHOTS;
    if(shot&&(shot==='1'||shot.split(',').includes(stage)))await p.screenshot({path:testInfo.outputPath(stage+'.png')});
  }
  try{
    await page.goto('/');
    await expect(title(page)).toBeVisible({timeout:20000});
    await inView(page,'.gu-entry > *,.gu-entry button');
    await shot(page,'title');
    await action(page,'panel:settings').click();
    await action(page,'quality:low').click();
    await page.locator('[data-set="shake"]').uncheck();
    await page.keyboard.press('Escape');
    await action(page,'panel:look').click();
    await page.locator('[data-option="style"]').selectOption('2');
    await action(page,'saveLook').click();
    await page.reload();
    await action(page,'panel:settings').click();
    await expect(action(page,'quality:low')).toHaveClass(/picked/);
    await expect(page.locator('[data-set="shake"]')).not.toBeChecked();
    await action(page,'back').click();
    await action(page,'panel:look').click();
    await expect(page.locator('[data-option="style"]')).toHaveValue('2');
    await action(page,'back').click();
    await title(page).fill('Атлет');
    await action(page,'create').click();
    const code=(await page.locator('.gu-lobby .code').evaluate(e=>e.firstChild?.textContent))?.trim();
    expect(code).toMatch(/^[A-Z0-9]{6}$/);
    const partner=await second.newPage();monitor(partner);
    await partner.goto('/?room='+code);
    await expect(partner.getByLabel('Код комнаты')).toHaveValue(code!);
    await title(partner).fill('Рекордсменка');
    await action(partner,'join').click();
    await expect(page.locator('.gu-lobby')).toContainText('Рекордсменка');
    await shot(page,'lobby');
    await action(page,'panel:look').click();
    await page.locator('[data-option="accessory"]').selectOption('2');
    await shot(page,'lobby-editor');
    await action(page,'saveLook').click();
    await expect(partner.locator('.gu-lobby .member')).toHaveCount(2);
    await action(partner,'ready').click();
    await action(page,'ready').click();
    await expect(page.locator('.gu-profile')).toContainText('Атлет');
    await expect(partner.locator('.gu-friend')).toContainText('Атлет');
    await inView(page,'.gu-hud > *');
    await shot(page,'start');
    await page.keyboard.press('KeyE');
    await expect(page.locator('.gu-work')).toContainText('повт.');
    const energyGauge=await page.locator('.gu-energy .meter').elementHandle();
    await page.mouse.click(685,330);
    await expect(page.locator('.gu-work')).toContainText('1 повт.',{timeout:10000});
    // State updates keep the actual gauge node, so a change can animate instead
    // of rebuilding the entire bar before it reaches its previous target.
    expect(await energyGauge?.evaluate(el=>el.isConnected)).toBe(true);
    await energyGauge?.dispose();
    await shot(page,'training');
    await page.keyboard.press('KeyE');
    await page.keyboard.press('Escape');
    await action(page,'panel:look').click();
    await expect(page.locator('[data-option="accessory"]')).toHaveValue('2');
    await page.locator('[data-option="accessory"]').selectOption('3');
    await shot(page,'game-editor');
    await action(page,'saveLook').click();
    await page.keyboard.press('Escape');
    await page.keyboard.press('KeyB');
    await expect(page.locator('.modal')).toContainText('Перчатки');
    await shot(page,'shop');
    await page.keyboard.press('Escape');
    await page.keyboard.press('KeyK');
    await expect(page.locator('.talents .talent')).toHaveCount(8);
    await shot(page,'talents');
    await page.keyboard.press('Escape');
    await partner.goto('/');
    await action(partner,'resume').click();
    await expect(partner.locator('.gu-profile')).toContainText('Рекордсменка',{timeout:15000});
    await partner.reload();
    await expect(partner.locator('.gu-profile')).toContainText('Рекордсменка',{timeout:15000});
    await expect(page.locator('.gu-friend')).not.toContainText('Не в сети');
    expect(errors).toEqual([]);
  }finally{await second.close()}
});
