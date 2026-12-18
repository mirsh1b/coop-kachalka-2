import {test,expect,type Page} from '@playwright/test';
import {mkdirSync,mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {makeServer} from '../../server/http';
import {layout} from '../../shared/world/layout';

test.use({trace:'off',video:'off',screenshot:'off'});
const action=(p:Page,cmd:string)=>p.locator('[data-do="'+cmd+'"]').first();
const dpr=process.env.CHROMIUM_PATH ? .5 : 1;
const track=(p:Page)=>{
  let pos:{x:number;z:number}|undefined;
  let moves=0,presses=0;
  p.on('websocket',ws=>ws.on('framesent',({payload})=>{
    if(typeof payload!=='string')return;
    if(payload.includes('"type":"train"')&&payload.includes('"active":true'))presses++;
    if(!payload.includes('"move"'))return;
    try{
      const [tag,body]=JSON.parse(payload.slice(payload.indexOf('[')));
      if(tag==='move'&&Number.isFinite(body?.pos?.x)&&Number.isFinite(body?.pos?.z)){
        pos={x:body.pos.x,z:body.pos.z};moves++;
      }
    }catch{/* unrelated frame */}
  }));
  return {pos:()=>pos,moves:()=>moves,presses:()=>presses};
};

test('Чистый старт: на телефоне действие не перекрыто, стрелки ведут к первому снаряду, тап физически один',async({browser})=>{
  test.setTimeout(105000);
  const dir=mkdtempSync(join(tmpdir(),'gym-touch-'));
  const srv=await makeServer({saveDir:dir});
  const desk=await browser.newContext({viewport:{width:1366,height:768},deviceScaleFactor:dpr,reducedMotion:'reduce'});
  const phone=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:dpr,reducedMotion:'reduce',isMobile:true,hasTouch:true});
  try{
    for(const ctx of [desk,phone])await ctx.addInitScript(()=>localStorage.setItem('gog.ui.settings',JSON.stringify({quality:'low',shake:false})));
    const host=await desk.newPage(),guest=await phone.newPage(),moves=track(guest);
    const errors:string[]=[];
    for(const p of [host,guest])p.on('pageerror',e=>errors.push(e.message));
    const base='http://127.0.0.1:'+await srv.listen(0,'127.0.0.1');
    await host.goto(base);
    await host.getByLabel('Никнейм').fill('Влад');
    await action(host,'create').click();
    const code=(await host.locator('.gu-lobby .code').evaluate(el=>el.firstChild?.textContent))?.trim();
    expect(code).toMatch(/^[A-Z0-9]{6}$/);
    await guest.goto(base+'/?room='+encodeURIComponent(code!));
    await guest.getByLabel('Никнейм').fill('Юля');
    await action(guest,'join').tap();
    await action(guest,'ready').tap();await action(host,'ready').click();
    await expect(guest.locator('.gu-profile')).toContainText('Юля');
    const start=guest.locator('.gu-active .gu-hint [data-do="interact"]');
    const quick=guest.locator('.gu-quick'),touch=guest.locator('.gu-touch');
    await expect(start).toBeVisible();await expect(touch).toBeVisible();
    const actionRect=await start.boundingBox(),navRect=await quick.boundingBox();
    expect(actionRect).not.toBeNull();expect(navRect).not.toBeNull();
    expect(actionRect!.y+actionRect!.height).toBeLessThanOrEqual(navRect!.y-6);
    await start.tap();
    await expect(guest.getByRole('dialog')).toBeVisible();
    await guest.getByRole('button',{name:'Закрыть',exact:true}).tap();
    await expect(guest.getByRole('dialog')).toHaveCount(0);
    const snapshot=process.env.GYM_UI6_CAPTURE==='1';
    if(snapshot){mkdirSync('.scratch/ui6-after',{recursive:true});await guest.screenshot({path:'.scratch/ui6-after/03-mobile-first-hint-390.png',scale:'css'})}

    const starter=layout(1).find(a=>a.kind==='exercise')!;
    const aim=guest.locator('.gu-active').getByRole('button',{name:new RegExp('^'+starter.label)});
    const cdp=await phone.newCDPSession(guest);
    const drive=async(dir:string,done:()=>Promise<boolean>)=>{
      const box=await touch.locator('[data-move="'+dir+'"]').boundingBox();
      if(!box)throw Error('Нет мобильной стрелки: '+dir);
      const point={x:box.x+box.width/2,y:box.y+box.height/2,id:0};
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
      try{await expect.poll(done,{timeout:5500,intervals:[80,125,165]}).toBe(true)}
      finally{await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})}
    };
    await expect.poll(moves.pos,{timeout:5500}).toBeTruthy();
    const old=moves.pos()!;
    await drive('left',async()=>await aim.isVisible()||((moves.pos()?.x??old.x)<old.x-.6));
    if(!await aim.isVisible()){
      const dir=(moves.pos()?.x??old.x)>old.x?'right':'left';
      await drive(dir,()=>aim.isVisible());
    }
    await expect(aim).toBeVisible();
    await expect(host.locator('.gu-profile')).toContainText('Влад');
    await aim.tap();
    const work=guest.locator('.gu-work');
    const cycle=work.locator('[data-do="repeat"]');
    await expect(cycle).toBeVisible();
    await expect(touch).not.toBeVisible();
    if(snapshot)await guest.screenshot({path:'.scratch/ui6-after/04-mobile-workout-390.png',scale:'css'});
    const stable=await cycle.elementHandle();
    const count=moves.presses();
    await cycle.tap();
    await expect(work.locator('.work-count')).toContainText('1 повт.');
    await guest.waitForTimeout(420);
    expect(moves.presses()-count).toBe(1);
    expect(await stable?.evaluate(el=>el===document.querySelector('.gu-work [data-do="repeat"]'))).toBe(true);
    await stable?.dispose();
    await action(guest,'stop').tap();
    await expect(work).toHaveCount(0);
    await expect(touch).toBeVisible();
    expect(errors).toEqual([]);
  }finally{
    await desk.close().catch(()=>{});await phone.close().catch(()=>{});
    try{await srv.close()}finally{rmSync(dir,{recursive:true,force:true})}
  }
});
