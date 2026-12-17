import {test,expect} from '@playwright/test';
import type {BrowserContext,Page} from '@playwright/test';
import {makeServer} from '../../server/http';
import {RoomStore} from '../../server/persistence';
import {ACHIEVEMENTS,QUESTS,createPlayerProgress,createRoomProgress,MUSCLES,PETS,updatePower,weightOptions,xpRequired} from '../../shared/rpg';
import {layout} from '../../shared/world/layout';
import {createFixture,seedBrowser} from '../network/fixture';
import {setTimeout as sleep} from 'node:timers/promises';

test.use({viewport:{width:1366,height:768},reducedMotion:'reduce',
  deviceScaleFactor:process.env.CHROMIUM_PATH && !process.env.CAPTURE_UI ? .5 : 1,trace:'off',video:'off',screenshot:'off'
});

async function enter(context:BrowserContext,page:Page,fixture:ReturnType<typeof createFixture>,i:0|1,port:number){
  await context.addInitScript(seedBrowser,fixture.tickets[i]);
  await context.addInitScript(()=>localStorage.setItem('gog.ui.settings',JSON.stringify({quality:'low'})));
  await page.goto('http://127.0.0.1:'+port);
  await page.locator('[data-do="resume"]').click();
  await expect(page.locator('.gu-energy')).toBeVisible({timeout:15000});
}

const placement=(id:number)=>{
  const a=layout(1).find(x=>x.kind==='exercise'&&Number(x.id)===id)!;
  return {x:a.x,y:0,z:a.z+1.5};
};

test('Вес в кг: клавиши, видимость напарнику и фиксация до завершения подхода',async({browser,context,page})=>{
  const fixture=createFixture(1);
  let server:Awaited<ReturnType<typeof makeServer>>|undefined,guest:BrowserContext|undefined;
  try {
    const store=new RoomStore(fixture.saveDir),save=store.load(fixture.code)!;
    const w=save.room.world,[p,q]=save.room.players;
    for(const player of [p,q]){
      Object.assign(player,createPlayerProgress());
      for(const k of MUSCLES)player.stats[k]=12;
      updatePower(player,w);
    }
    p.pos=placement(1);
    const choices=weightOptions(p,1,w).options.filter(x=>x.available).map(x=>x.kg);
    expect(choices.length).toBeGreaterThanOrEqual(2);
    store.commit(save);
    server=await makeServer({saveDir:fixture.saveDir});
    const port=await server.listen(0,'127.0.0.1');
    guest=await browser.newContext({viewport:{width:1024,height:640},deviceScaleFactor:process.env.CHROMIUM_PATH ? .5 : 1,reducedMotion:'reduce'});
    const teammate=await guest.newPage();
    await Promise.all([enter(context,page,fixture,0,port),enter(guest,teammate,fixture,1,port)]);
    await expect(page.locator('.gu-active [data-do="interact"]')).toBeVisible({timeout:15000});
    await page.keyboard.press('KeyE');
    const station=page.locator('.gu-work'),value=station.locator('.weight-value'),up=station.locator('[data-do="weight:up"]'),down=station.locator('[data-do="weight:down"]');
    const partner=teammate.locator('.partner-weight');
    await expect(value).toHaveAttribute('data-kg',String(choices[0]));
    await expect(partner).toHaveAttribute('data-kg',String(choices[0]));
    await expect(down).toBeDisabled();
    await expect(up).toBeEnabled();
    await page.keyboard.press('Equal');
    await expect(value).toHaveAttribute('data-kg',String(choices[1]));
    await expect(partner).toHaveAttribute('data-kg',String(choices[1]));
    await expect(station.getByText('Ограничивает:',{exact:false})).toBeVisible();
    if(process.env.CAPTURE_UI)await page.screenshot({path:'qa/weight-early.png',scale:'css'});
    await down.click();
    await expect(value).toHaveAttribute('data-kg',String(choices[0]));
    await up.click();
    await expect(value).toHaveAttribute('data-kg',String(choices[1]));
    await station.locator('[data-do="repeat"]').focus();
    await page.keyboard.press('Space');
    await expect(station.locator('.work-count')).toContainText('1 повт.');
    await expect(station.locator('.weight-lock')).toBeVisible();
    await expect(partner).toContainText('в подходе');
    await expect(up).toBeDisabled();
    await expect(down).toBeDisabled();
    await page.keyboard.press('Minus');
    await sleep(4550);
    await expect(station.locator('.weight-lock')).toBeVisible();
    await expect(value).toHaveAttribute('data-kg',String(choices[1]));
    await expect(partner).toHaveAttribute('data-kg',String(choices[1]));
    await page.keyboard.press('KeyE');
    await expect(station).toHaveCount(0);
    await expect(partner).toHaveCount(0);
    await page.keyboard.press('KeyE');
    await expect(value).toHaveAttribute('data-kg',String(choices[1]));
    await expect(down).toBeEnabled();
  }finally{
    await page.close().catch(()=>{});
    await guest?.close().catch(()=>{});
    try{await server?.close()}finally{fixture.cleanup()}
  }
});

test('Стартовый профиль: понятные требования питомцев, каталог, фокус и карта без раскрытия будущих питомцев',async({context,page})=>{
  const fixture=createFixture(1);
  let server:Awaited<ReturnType<typeof makeServer>>|undefined;
  try{
    const store=new RoomStore(fixture.saveDir),save=store.load(fixture.code)!;
    save.room.world=createRoomProgress();
    for(const p of save.room.players)Object.assign(p,createPlayerProgress());
    store.commit(save);
    server=await makeServer({saveDir:fixture.saveDir});
    const port=await server.listen(0,'127.0.0.1');
    await page.setViewportSize({width:1024,height:640});
    await enter(context,page,fixture,0,port);
    await page.keyboard.press('KeyP');
    const modal=page.getByRole('dialog',{name:'Питомцы'});
    await expect(modal.getByText('Как получить питомца')).toBeVisible();
    await expect(modal.getByText('Зал 1 / 3')).toBeVisible();
    await expect(modal.getByText('Уровень 1 / 15')).toBeVisible();
    await expect(modal.locator('[data-do^="do:pet:"]')).toHaveCount(0);
    if(process.env.CAPTURE_UI)await page.screenshot({path:'qa/pets-early.png',scale:'css'});
    await modal.getByRole('button',{name:'Открыть каталог'}).focus();
    await page.keyboard.press('Enter');
    await expect(modal.getByText('Каталог пока закрыт')).toBeVisible();
    await expect(modal.locator('[data-pets-heading]')).toBeFocused();
    for(const p of PETS)await expect(modal.getByText(p.name,{exact:true})).toHaveCount(0);
    await modal.getByRole('button',{name:'К моим питомцам'}).click();
    await expect(modal.getByText('Как получить питомца')).toBeVisible();
    await modal.getByRole('button',{name:'Карта залов'}).click();
    await expect(page.getByRole('dialog',{name:'Карта'})).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  }finally{
    await page.close().catch(()=>{});
    try{await server?.close()}finally{fixture.cleanup()}
  }
});

test('Питомцы: честная нехватка монет, затем реальный бесплатный наградной путь и экипировка',async({context,page})=>{
  const fixture=createFixture(3);
  let server:Awaited<ReturnType<typeof makeServer>>|undefined;
  try{
    const store=new RoomStore(fixture.saveDir),save=store.load(fixture.code)!;
    const first=PETS[0];
    for(const p of save.room.players){
      Object.assign(p,createPlayerProgress());p.zone=1;p.level=14;p.xpNext=xpRequired(14);p.xp=p.xpNext-1;
      p.money=0;updatePower(p,save.room.world);
    }
    save.room.players[0].pos=placement(1);
    store.commit(save);
    server=await makeServer({saveDir:fixture.saveDir});
    const port=await server.listen(0,'127.0.0.1');
    await enter(context,page,fixture,0,port);
    await page.keyboard.press('KeyP');
    const menu=page.getByRole('dialog',{name:'Питомцы'});
    await expect(menu.getByText('Уровень 14 / 15')).toBeVisible();
    await menu.getByRole('button',{name:'Открыть каталог'}).click();
    const available=menu.locator('.pet-card').filter({has:page.getByRole('heading',{name:first.name})});
    await expect(available.getByText(/Не хватает .* монет/)).toBeVisible();
    await expect(available.getByRole('button',{name:/Купить/})).toBeDisabled();
    await menu.getByRole('button',{name:'К моим питомцам'}).click();
    await page.keyboard.press('Escape');
    await expect(page.locator('.gu-active [data-do="interact"]')).toBeVisible();
    await page.keyboard.press('KeyE');
    const rep=page.locator('.gu-work [data-do="repeat"]');
    await expect(rep).toBeEnabled({timeout:4500});
    await rep.click();
    await expect(page.locator('.gu-work .work-count')).toContainText('1 повт.');
    await expect(page.locator('.level-chip').first()).toContainText('15');
    await page.keyboard.press('KeyE');
    await page.keyboard.press('KeyP');
    const gained=menu.locator('.pet-card').filter({has:page.getByRole('heading',{name:first.name})});
    await expect(gained).toBeVisible();
    await expect(gained.getByText('С вами')).toBeVisible();
    await gained.getByRole('button',{name:'Оставить отдыхать'}).click();
    await expect(gained.getByText('Отдыхает')).toBeVisible();
    await gained.getByRole('button',{name:'Взять с собой'}).click();
    await expect(gained.getByText('С вами')).toBeVisible();
  }finally{
    await page.close().catch(()=>{});
    try{await server?.close()}finally{fixture.cleanup()}
  }
});

test('Питомцы: покупка доступна до бесплатной награды и списывает указанную цену один раз',async({context,page})=>{
  const fixture=createFixture(3);
  let server:Awaited<ReturnType<typeof makeServer>>|undefined;
  try{
    const store=new RoomStore(fixture.saveDir),save=store.load(fixture.code)!;
    const first=PETS[0], left=7;
    for(const p of save.room.players){
      Object.assign(p,createPlayerProgress());p.zone=1;p.money=first.price+left;
      // Isolate the quoted price from any unrelated first-purchase/quest bonuses.
      p.quests.completed=QUESTS.filter(x=>x.zone<=save.room.world.unlocked).map(x=>x.id);
      p.achievements=ACHIEVEMENTS.filter(x=>x.zone<=save.room.world.unlocked).map(x=>x.id);
      updatePower(p,save.room.world);
    }
    store.commit(save);
    server=await makeServer({saveDir:fixture.saveDir});
    const port=await server.listen(0,'127.0.0.1');
    await enter(context,page,fixture,0,port);
    const quick=page.locator('.gu-quick [data-do="nav:pets"]');
    await quick.focus();
    await page.keyboard.press('Enter');
    const menu=page.getByRole('dialog',{name:'Питомцы'});
    await menu.getByRole('button',{name:'Открыть каталог'}).click();
    const card=menu.locator('.pet-card').filter({has:page.getByRole('heading',{name:first.name})});
    const wallet=menu.locator('.panel-wallet .wallet');
    await expect(card.getByText('Можно купить')).toBeVisible();
    await card.getByRole('button',{name:/Купить и взять/}).click();
    await expect(card.getByText('С вами')).toBeVisible();
    await expect(wallet).toHaveText(String(left));
    await card.getByRole('button',{name:'Оставить отдыхать'}).click();
    await card.getByRole('button',{name:'Взять с собой'}).click();
    await expect(wallet).toHaveText(String(left));
    await page.keyboard.press('Escape');
    await expect(quick).toBeFocused();
  }finally{
    await page.close().catch(()=>{});
    try{await server?.close()}finally{fixture.cleanup()}
  }
});

test('Большой диапазон веса: следующие шаги доступны после восьмой позиции без длинного списка',async({context,page})=>{
  const fixture=createFixture(1);
  let server:Awaited<ReturnType<typeof makeServer>>|undefined;
  try {
    const store=new RoomStore(fixture.saveDir),save=store.load(fixture.code)!;
    const w=save.room.world;
    for(const p of save.room.players){
      Object.assign(p,createPlayerProgress());
      for(const k of MUSCLES)p.stats[k]=400;
      updatePower(p,w);
    }
    const p=save.room.players[0];p.pos=placement(1);
    const plan=weightOptions(p,1,w),base=plan.options[0].kg;
    expect((plan.maxSelectableKg-base)/plan.step).toBeGreaterThan(10);
    store.commit(save);
    server=await makeServer({saveDir:fixture.saveDir});
    const port=await server.listen(0,'127.0.0.1');
    await enter(context,page,fixture,0,port);
    await expect(page.locator('.gu-active [data-do="interact"]')).toBeVisible({timeout:15000});
    await page.keyboard.press('KeyE');
    const plus=page.locator('.weight-controls [data-do="weight:up"]'), mass=page.locator('.weight-value');
    const menu=page.getByRole('group',{name:'Рабочий вес'});
    await expect(mass).toHaveAttribute('data-kg',String(base));
    for(let i=1;i<=10;i++){
      await expect(plus).toBeEnabled();
      await page.keyboard.press('Equal');
      await expect(mass).toHaveAttribute('data-kg',String(Math.round((base+i*plan.step)*10)/10));
    }
    await expect(menu.locator('button')).toHaveCount(2);
    await plus.focus();
    await page.keyboard.press('End');
    await expect(mass).toHaveAttribute('data-kg',String(plan.maxSelectableKg));
    await expect(plus).toBeDisabled();
    await expect(menu.getByText('Следующий',{exact:false})).toBeVisible();
    const minus=menu.getByRole('button',{name:'Уменьшить вес'});
    await minus.focus();
    await page.keyboard.press('Home');
    await expect(mass).toHaveAttribute('data-kg',String(plan.minKg));
    await expect(minus).toBeDisabled();
  }finally{
    await page.close().catch(()=>{});
    try{await server?.close()}finally{fixture.cleanup()}
  }
});
