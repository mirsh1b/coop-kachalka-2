import {test,expect} from '@playwright/test';
import type {Page} from '@playwright/test';
import {mkdtempSync,mkdirSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {setTimeout as wait} from 'node:timers/promises';
import {makeServer} from '../../server/http';
import {layout} from '../../shared/world/layout';

const shots=process.env.UI461_CAPTURE==='before'||process.env.UI461_CAPTURE==='after'?process.env.UI461_CAPTURE:'';
const dpr=process.env.CHROMIUM_PATH&&!shots ? .5 : 1;
const baseline=process.env.UI461_BASELINE==='1';
test.use({viewport:{width:1366,height:768},deviceScaleFactor:dpr,reducedMotion:'reduce',
  video:'off',trace:'off',screenshot:'off'
});
const action=(p:Page,cmd:string)=>p.locator('[data-do="'+cmd+'"]').first();
const energy=async(p:Page)=>Number((await p.locator('.energy-meta strong').textContent())!.split('/')[0].replace(/[ \u00a0\u202f]/g,'').replace(',','.'));

function movement(p:Page) {
  let pos:{x:number,z:number}|undefined;
  p.on('websocket',socket=>socket.on('framesent',({payload})=>{
    if(typeof payload!=='string'||!payload.includes('"move"'))return;
    try {
      const [tag,frame]=JSON.parse(payload.slice(payload.indexOf('[')));
      if(tag==='move'&&Number.isFinite(frame?.pos?.x)&&Number.isFinite(frame?.pos?.z))pos=frame.pos;
    } catch { /* unrelated transport frame */ }
  }));
  return ()=>pos;
}
async function drive(p:Page,position:ReturnType<typeof movement>,axis:'x'|'z',target:number,until?:()=>Promise<boolean>,margin=.3){
  await expect.poll(position,{timeout:5000}).toBeTruthy();
  const before=position()![axis];
  if(await until?.()||Math.abs(before-target)<=margin)return;
  const plus=target>before;
  const key=axis==='x'?(plus?'KeyD':'KeyA'):(plus?'KeyS':'KeyW');
  await p.keyboard.down(key);
  try{
    await expect.poll(async()=>!!await until?.()||(plus?position()![axis]>=target-margin:position()![axis]<=target+margin),
      {timeout:5100,intervals:[80,100,150]}).toBe(true);
  }catch(error){
    const at=position()!;
    throw new Error('Ввод '+key+': '+axis+' с '+before.toFixed(2)+' до '+at[axis].toFixed(2)+' (цель '+target+'); '+
      'позиция '+at.x.toFixed(2)+','+at.z.toFixed(2)+'; подсказка: '+await p.locator('.gu-active').innerText(),{cause:error});
  }finally{await p.keyboard.up(key)}
}
async function lowQuality(p:Page){
  await action(p,'panel:settings').click();
  await action(p,'quality:low').click();
  await p.locator('[data-set="shake"]').uncheck();
  await p.keyboard.press('Escape');
}
async function captured(p:Page,name:string){
  if(!shots)return;
  mkdirSync('qa/'+shots,{recursive:true});
  await p.screenshot({path:'qa/'+shots+'/'+name+'.png',scale:'css'});
}
async function fits(p:Page,selector:string){
  const outside=await p.locator(selector).evaluateAll(nodes=>nodes.filter(el=>{
    const rect=el.getBoundingClientRect();
    return rect.width>0&&rect.height>0&&(rect.left<-.5||rect.right>innerWidth+.5||rect.top<-.5||rect.bottom>innerHeight+.5);
  }).map(el=>el.className));
  expect(outside,selector).toEqual([]);
}

test('С чистой парой: образ Юли, первый вес, прогресс, кардио, зона отдыха и питомцы',async({browser,page})=>{
  test.setTimeout(150000);
  const saves=mkdtempSync(join(tmpdir(),'ui461-fresh-'));
  const server=await makeServer({saveDir:saves});
  let second:Awaited<ReturnType<typeof browser.newContext>>|undefined;
  try {
    const port=await server.listen(0,'127.0.0.1'),url='http://127.0.0.1:'+port;
    second=await browser.newContext({viewport:{width:1024,height:640},deviceScaleFactor:dpr,reducedMotion:'reduce'});
    const guest=await second.newPage(),hostMotion=movement(page),guestMotion=movement(guest);
    const errors:string[]=[];
    for(const p of [page,guest])p.on('pageerror',e=>errors.push(e.name));

    await page.goto(url);
    await expect(page.getByLabel('Никнейм')).toBeVisible({timeout:15000});
    await lowQuality(page);
    if(!baseline)await expect(page.locator('.entry-role-note')).toContainText('Гость: Юля');
    await page.getByLabel('Никнейм').fill('Влад');
    await action(page,'create').click();
    const code=(await page.locator('.gu-lobby .code').evaluate(e=>e.firstChild?.textContent))?.trim();
    expect(code).toMatch(/^[A-Z0-9]{6}$/);

    await guest.goto(url+'/?room='+encodeURIComponent(code!));
    await expect(guest.getByLabel('Код комнаты')).toHaveValue(code!);
    if(!baseline)await expect(guest.locator('.entry-role-note')).toContainText('Юля');
    await guest.getByLabel('Никнейм').fill('Лера'); // The character must not be inferred from a nickname.
    await action(guest,'join').click();
    await expect(page.locator('.gu-lobby')).toContainText('Лера');
    await expect(guest.locator('.gu-lobby .member')).toHaveCount(2);
    await fits(guest,'.gu-lobby');
    await lowQuality(guest);
    if(!baseline)await expect(action(guest,'panel:look')).toContainText('Настроить Юлю');
    await action(guest,'panel:look').click();
    const look=guest.locator('.shade.side [role="dialog"]'),hair=look.locator('[data-option="style"]');
    await expect(look).toBeVisible();
    if(!baseline)await expect(look).toHaveAccessibleName('Образ Юли');
    await hair.selectOption('1');
    await expect(hair.locator('option:checked')).toHaveText(baseline?'Ирокез':'Высокий хвост');
    await look.locator('[data-option="accessory"]').selectOption('2');
    await action(guest,'saveLook').click();

    await action(guest,'ready').click();await action(page,'ready').click();
    await expect(page.locator('.gu-profile')).toContainText('Влад');
    await expect(guest.locator('.gu-profile')).toContainText('Лера');
    await guest.keyboard.press('Escape');
    await action(guest,'panel:look').click();
    await expect(hair).toHaveValue('1');
    await expect(look.locator('[data-option="accessory"]')).toHaveValue('2');
    await fits(guest,'.shade.side .modal');
    await wait(240);
    await captured(guest,'01-yulia-editor-1024');
    if(!baseline){
      await hair.selectOption('0');
      await look.getByRole('button',{name:'Отмена'}).click();
      await action(guest,'panel:look').click();
      await expect(hair).toHaveValue('1');
    }
    await guest.keyboard.press('Escape');
    if(await guest.getByRole('dialog').count())await guest.keyboard.press('Escape');

    await page.keyboard.press('KeyE');
    const workout=page.locator('.gu-work').filter({has:page.locator('.weight-select')});
    await expect(workout).toBeVisible();
    await expect(workout.locator('.weight-value')).toHaveAttribute('data-kg','0.5');
    await expect(workout.locator('[data-do="weight:up"]')).toBeDisabled();
    if(!baseline){
      await expect(workout.getByText('Доступно сейчас: 0,5 кг')).toBeVisible();
      await expect(workout.getByText('Следующий вес: 0,8 кг. Нужно развить силу рук.')).toBeVisible();
    }
    await fits(page,'.gu-work');
    await captured(page,'02-first-weight-1366');

    const repeat=workout.locator('[data-do="repeat"]');
    await repeat.click();
    await expect(workout.locator('.work-count')).toContainText('1 повт.');
    await page.mouse.move(685,330);
    await page.mouse.down();
    try{
      await expect(workout.locator('.work-count')).toHaveText(/· (?:[7-9]|1\d) повт\./,{timeout:14000});
    }finally{await page.mouse.up()}
    await page.keyboard.press('KeyE');
    await expect(workout).toHaveCount(0);

    await guest.keyboard.press('Tab');
    const progression=guest.getByRole('dialog',{name:'Прокачка'});
    await expect(progression.getByRole('button',{name:'Командное'})).toHaveAttribute('aria-pressed','true');
    await expect(progression.getByText('Общая сила для веса')).toBeVisible();
    await progression.getByRole('button',{name:'Личное'}).click();
    await expect(progression.locator('[data-progress-stat]')).toHaveCount(4);
    await expect(progression.locator('[data-progress-stat="cardio"]')).toContainText('0:00 / 24:00');
    await guest.keyboard.press('Escape');

    await guest.keyboard.press('KeyP');
    const pets=guest.getByRole('dialog',{name:'Питомцы'});
    await expect(pets.getByText('Как получить питомца')).toBeVisible();
    await expect(pets.getByText('Зал 1 / 3')).toBeVisible();
    await pets.getByRole('button',{name:'Открыть каталог'}).click();
    await expect(pets.getByText('Каталог пока закрыт')).toBeVisible();
    await expect.poll(guestMotion).toBeTruthy();
    const menuZ=guestMotion()!.z;
    await guest.keyboard.down('KeyS');
    try{await wait(300);expect(guestMotion()!.z).toBeCloseTo(menuZ,2)}finally{await guest.keyboard.up('KeyS')}
    await guest.keyboard.press('Escape');
    await expect(guest.getByRole('dialog')).toHaveCount(0);

    const cardioAnchor=layout(1).find(a=>a.kind==='cardio')!;
    const cardioHint=guest.locator('.cardio-entry [data-do="interact"]');
    if(!await cardioHint.isVisible()){
      await drive(guest,guestMotion,'z',cardioAnchor.z-.95,()=>cardioHint.isVisible());
      if(!await cardioHint.isVisible())await drive(guest,guestMotion,'x',cardioAnchor.x,()=>cardioHint.isVisible());
    }
    await expect(cardioHint).toBeVisible();
    await guest.keyboard.press('KeyE');
    const cardio=guest.locator('.gu-cardio'),step=cardio.locator('[data-do="cardio:step"]');
    await expect(cardio).toHaveAttribute('data-cardio-state','ready');
    await expect(cardio.getByText(/Первый шаг за/)).toBeVisible();
    await guest.keyboard.press('Space');
    await expect(cardio.locator('[data-cardio-text="taps"]')).toHaveText('1 шаг');
    await wait(430);
    await step.click();
    await expect(cardio.locator('[data-cardio-text="taps"]')).toHaveText('2 шага');
    await guest.keyboard.press('Escape');
    await expect(cardio).toHaveCount(0);
    const guestEnergy=await energy(guest);

    const seat=layout(1).find(a=>a.kind==='rest')!;
    const restHint=page.locator('.gu-active').getByRole('button',{name:/Отдохнуть/});
    if(!await restHint.isVisible()){
      await drive(page,hostMotion,'z',seat.z+1.5,()=>restHint.isVisible());
      if(!await restHint.isVisible())await drive(page,hostMotion,'x',seat.x+.5,()=>restHint.isVisible());
    }
    await expect(restHint).toBeVisible();
    const spent=await energy(page);
    expect(spent).toBeLessThan(95);
    // Before E, subscribe to the actual card nodes. A small deficit can fill
    // in under a second; polling the rendered card *after* a slow frame can
    // miss a perfectly valid start and finish.
    await page.evaluate(()=>{
      document.body.dataset.qaRestRateSeen='no';
      const find=(node:Node)=>node instanceof HTMLElement
        ? (node.matches('[data-rest-rate]')?node:node.querySelector('[data-rest-rate]')):null;
      const observer=new MutationObserver(records=>{
        for(const record of records)for(const node of [...record.addedNodes,...record.removedNodes]){
          if(find(node)?.textContent?.includes('энергии/с')){
            document.body.dataset.qaRestRateSeen='yes';observer.disconnect();return;
          }
        }
      });
      observer.observe(document.body,{childList:true,subtree:true});
    });
    await page.keyboard.press('KeyE');
    await expect.poll(()=>page.evaluate(()=>document.body.dataset.qaRestRateSeen),{timeout:6500}).toBe('yes');
    await expect.poll(()=>energy(page),{timeout:4500,intervals:[80,100,120]}).toBeGreaterThan(spent);
    expect(await energy(guest)).toBe(guestEnergy);
    expect(errors).toEqual([]);
  }finally{
    await page.close().catch(()=>{});
    await second?.close().catch(()=>{});
    try{await server.close()}finally{rmSync(saves,{recursive:true,force:true})}
  }
});
