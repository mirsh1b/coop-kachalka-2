import {test,expect} from '@playwright/test';
import type {Page} from '@playwright/test';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {makeServer} from '../../server/http';

const click=(p:Page,cmd:string)=>p.locator('[data-do="'+cmd+'"]').first().click();
test.use({viewport:{width:1024,height:640},deviceScaleFactor:process.env.CHROMIUM_PATH ? .5 : 1,
  video:'off',trace:'off',screenshot:'off'});

test('Смена адреса: подсказка о прежнем приглашении и возврат в свой слот',async({browser,page})=>{
  const saves=mkdtempSync(join(tmpdir(),'ui461-origin-'));
  const server=await makeServer({saveDir:saves});
  let context:Awaited<ReturnType<typeof browser.newContext>>|undefined;
  try {
    const port=await server.listen(0,'127.0.0.1');
    const original='http://127.0.0.1:'+port,alias='http://localhost:'+port;
    await page.goto(original);
    await page.getByLabel('Никнейм').fill('Влад');
    await click(page,'create');
    const code=(await page.locator('.gu-lobby .code').evaluate(e=>e.firstChild?.textContent))?.trim();
    expect(code).toMatch(/^[A-Z0-9]{6}$/);
    const invite='/?room='+encodeURIComponent(code!);
    context=await browser.newContext({viewport:{width:1024,height:640},deviceScaleFactor:process.env.CHROMIUM_PATH ? .5 : 1});
    const guest=await context.newPage();

    await guest.goto(original+invite);
    await guest.getByLabel('Никнейм').fill('Лера');
    await click(guest,'join');
    await expect(guest.locator('.gu-lobby .member')).toHaveCount(2);
    await expect(page.locator('.gu-lobby .member').nth(1)).toContainText('Лера');

    await guest.goto(alias+invite);
    await guest.getByLabel('Никнейм').fill('Лера');
    const hint=guest.locator('.join-origin-help');
    await expect(hint).toBeHidden();
    await click(guest,'join');
    await expect(guest.getByText('Оба места в комнате заняты',{exact:true})).toBeVisible();
    await expect(hint).toContainText('Откройте прежнее приглашение (тот же IP и порт) в том же профиле браузера.');
    await expect(hint).toBeVisible();
    await expect(hint).toBeInViewport({ratio:.9});
    await guest.getByLabel('Никнейм').fill('Юлия');
    await expect(hint).toBeHidden();

    await guest.goto(original+invite);
    await expect(guest.getByLabel('Код комнаты')).toHaveValue(code!);
    await click(guest,'join');
    await expect(guest.locator('.gu-lobby .member')).toHaveCount(2);
    await expect(guest.locator('.gu-lobby .member').first()).toContainText('Лера');
    await expect(hint).toHaveCount(0);
  }finally{
    await context?.close().catch(()=>{});
    await page.close().catch(()=>{});
    try{await server.close()}finally{rmSync(saves,{recursive:true,force:true})}
  }
});
