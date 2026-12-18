import {test,expect,type Locator,type Page} from '@playwright/test';
import {mkdirSync} from 'node:fs';
import {makeServer} from '../../server/http';
import {RoomStore} from '../../server/persistence';
import {createFixture,seedBrowser} from '../network/fixture';

test.use({trace:'off',video:'off',screenshot:'off'});
const before=process.env.GYM_LOOK_BASELINE==='1';
const touch=(location:Locator,mobile:boolean)=>mobile?location.tap():location.click();
const shot=async(p:Page,name:string)=>{
  if(process.env.GYM_LOOK_CAPTURE!=='1')return;
  mkdirSync('.scratch/ui6-look',{recursive:true});
  await p.waitForTimeout(230);
  await p.screenshot({path:'.scratch/ui6-look/'+name+'.png',scale:'css'});
};
async function editor(p:Page,mobile:boolean){
  if(!await p.getByRole('dialog').isVisible())
    await touch(p.locator('.gu-quick [data-do="nav:help"]'),mobile);
  await touch(p.getByRole('button',{name:'Внешность',exact:true}),mobile);
  const modal=p.getByRole('dialog');
  await expect(modal).toHaveClass(/look-panel/);
  return modal;
}

test('Сравнение показывает реальный образ в 390/1024 и не отправляет правку до сохранения',async({browser})=>{
  test.setTimeout(120000);
  const fixture=createFixture(1),contexts:Awaited<ReturnType<typeof browser.newContext>>[]=[];
  let server:Awaited<ReturnType<typeof makeServer>>|undefined;
  try{
    const store=new RoomStore(fixture.saveDir),original=store.load(fixture.code)!.room.players.map(p=>({...p.look}));
    server=await makeServer({saveDir:fixture.saveDir,dist:before?process.env.GYM_LOOK_BASELINE_DIST:undefined});
    const base='http://127.0.0.1:'+await server.listen(0,'127.0.0.1');
    const pages:Page[]=[],wire:string[][]=[[],[]],errors:string[]=[];
    const width=[390,1024];
    for(const [i,mobile] of [true,false].entries()){
      const ctx=await browser.newContext({viewport:{width:width[i],height:mobile?844:640},hasTouch:mobile,isMobile:mobile,
        deviceScaleFactor:process.env.CHROMIUM_PATH ? .5 : 1,reducedMotion:'reduce'});
      contexts.push(ctx);await ctx.addInitScript(seedBrowser,fixture.tickets[i]);
      await ctx.addInitScript(()=>localStorage.setItem('gog.ui.settings',JSON.stringify({quality:'low',effects:false,shake:false})));
      const p=await ctx.newPage();pages.push(p);
      p.on('pageerror',e=>errors.push(e.message));
      p.on('websocket',ws=>ws.on('framesent',({payload})=>{
        if(typeof payload!=='string'||!payload.startsWith('42'))return;
        try{const [tag,v]=JSON.parse(payload.slice(payload.indexOf('[')));
          if(tag==='command'&&v?.cmd?.op==='look')wire[i].push(v.cmd.look.hair);
        }catch{/* Not a command. */}
      }));
      await p.goto(base);await touch(p.locator('[data-do="resume"]'),mobile);
      await expect(p.locator('.gu-profile')).toBeVisible();
    }
    for(const [i,mobile] of [true,false].entries()){
      const p=pages[i],modal=await editor(p,mobile);
      const hair=modal.locator('[data-color="hair"]'),shoes=modal.locator('[data-color="shoes"]');
      await expect(hair).toHaveValue(original[i].hair);
      await hair.fill('#ef3515');await shoes.fill('#13e7ef');
      await modal.locator('[data-option="accessory"]').selectOption('2');
      expect(wire[i]).toEqual([]);
      if(before){
        await expect(modal.getByRole('group',{name:'Сравнение внешности'})).toHaveCount(0);
        await shot(p,'look-'+width[i]+'-legacy');
        await touch(modal.getByRole('button',{name:'Отмена',exact:true}),mobile);
        continue;
      }
      const originalButton=modal.getByRole('button',{name:/До: сохранённый образ/});
      const editedButton=modal.getByRole('button',{name:/После: черновик/});
      await expect(editedButton).toHaveAttribute('aria-pressed','true');
      const expand=modal.locator('[data-do="lookExpand"]');
      await touch(expand,mobile);
      await expect(expand).toHaveText('К настройкам');
      await expect(hair).toBeHidden();
      const rect=await modal.boundingBox();
      expect(rect?.height).toBeLessThan(168);
      expect(rect?.y).toBeGreaterThan((mobile?844:640)*.70);
      // A tap on the exposed model is not an implicit discard.
      if(mobile)await p.touchscreen.tap(196,290);else await p.mouse.click(730,280);
      await expect(expand).toHaveText('К настройкам');
      await touch(originalButton,mobile);
      await expect(originalButton).toHaveAttribute('aria-pressed','true');
      await expect(modal.locator('[data-look-status]')).toHaveText('Сейчас: сохранённый образ');
      await shot(p,'look-'+width[i]+'-saved');
      await touch(editedButton,mobile);
      await expect(editedButton).toHaveAttribute('aria-pressed','true');
      await shot(p,'look-'+width[i]+'-draft');
      expect(wire[i]).toEqual([]);
      expect(store.load(fixture.code)!.room.players[i].look).toEqual(original[i]);
      if(mobile)await touch(expand,true);
      else{
        const close=modal.getByRole('button',{name:'Закрыть',exact:true});
        await close.focus();await p.keyboard.press('Shift+Tab');
        await expect(expand).toBeFocused();
        await p.keyboard.press('Escape'); // first Escape returns from a clear view to the editor.
      }
      await expect(hair).toBeVisible();
      await expect(hair).toHaveValue('#ef3515');
      await expect(shoes).toHaveValue('#13e7ef');
      if(mobile){
        await touch(modal.getByRole('button',{name:'Отмена',exact:true}),true);
        const opened=await editor(p,true);
        await expect(opened.locator('[data-color="hair"]')).toHaveValue(original[i].hair);
        expect(wire[i]).toEqual([]);
      }else{
        await touch(modal.getByRole('button',{name:'Сохранить образ',exact:true}),false);
        await expect.poll(()=>store.load(fixture.code)!.room.players[i].look.hair).toBe('#ef3515');
        expect(wire[i]).toEqual(['#ef3515']);
        expect(store.load(fixture.code)!.room.players[0].look).toEqual(original[0]);
      }
    }
    expect(errors).toEqual([]);
  }finally{
    await Promise.all(contexts.map(ctx=>ctx.close().catch(()=>{})));
    try{await server?.close()}finally{fixture.cleanup()}
  }
});
