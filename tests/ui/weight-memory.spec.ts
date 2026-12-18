import {test,expect,type Locator,type Page} from '@playwright/test';
import {mkdirSync} from 'node:fs';
import {setTimeout as wait} from 'node:timers/promises';
import {makeServer} from '../../server/http';
import {RoomStore} from '../../server/persistence';
import {createPlayerProgress,MUSCLES,updatePower,weightOptions} from '../../shared/rpg';
import type {GameAction} from '../../shared/types';
import {layout} from '../../shared/world/layout';
import {createFixture,seedBrowser} from '../network/fixture';

test.use({trace:'off',video:'off',screenshot:'off'});
const baseline=process.env.GYM_MEMORY_BASELINE==='1';
const input=(location:Locator,mobile:boolean)=>mobile?location.tap():location.click();
const act=(p:Page,key:string)=>p.locator('.gu-active [data-do="'+key+'"]');
const info=(p:Page)=>p.locator('.gu-work .weight-memory');
const value=(p:Page)=>p.locator('.gu-work .weight-value');

// Two disposable profiles; all weights and reps after bootstrap are real browser actions.
test('Свой подтверждённый вес, повторения и возврат видны на 390/1024, без автоподхода',async({browser})=>{
  test.setTimeout(125000);
  const fixture=createFixture(1),ctxs:Awaited<ReturnType<typeof browser.newContext>>[]=[];
  let server:Awaited<ReturnType<typeof makeServer>>|undefined;
  try{
    const store=new RoomStore(fixture.saveDir),save=store.load(fixture.code)!;
    const eid=4,a=layout(1).find(v=>v.kind==='exercise'&&Number(v.id)===eid)!;
    for(const [i,p] of save.room.players.entries()){
      Object.assign(p,createPlayerProgress());
      for(const k of MUSCLES)p.stats[k]=16;
      updatePower(p,save.room.world);p.energy=p.maxEnergy;
      p.pos={x:a.x+(i ? .63 : -.63),y:0,z:a.z+1.45};
      p.totals.personal[eid]=i?35:40; // historical record is deliberately not either live plate.
    }
    const [light,next]=weightOptions(save.room.players[0],eid,save.room.world).options.filter(v=>v.available).map(v=>v.kg);
    expect(light).toBe(10);expect(next).toBe(15);
    store.commit(save);
    server=await makeServer({saveDir:fixture.saveDir,dist:baseline?process.env.GYM_MEMORY_BASELINE_DIST:undefined});
    const base='http://127.0.0.1:'+await server.listen(0,'127.0.0.1');
    const order=[true,false];
    for(const mobile of order)ctxs.push(await browser.newContext({
      viewport:mobile?{width:390,height:844}:{width:1024,height:640},
      isMobile:mobile,hasTouch:mobile,deviceScaleFactor:process.env.CHROMIUM_PATH ? .5 : 1,reducedMotion:'reduce',
    }));
    const wire:GameAction[][]=[[],[]],errors:string[]=[];
    const pages:Page[]=[];
    for(const [i,ctx] of ctxs.entries()){
      await ctx.addInitScript(seedBrowser,fixture.tickets[i]);
      await ctx.addInitScript(()=>localStorage.setItem('gog.ui.settings',JSON.stringify({quality:'low',shake:false,effects:false})));
      const p=await ctx.newPage();pages.push(p);
      p.on('pageerror',e=>errors.push(e.message));
      p.on('websocket',ws=>ws.on('framesent',({payload})=>{
        if(typeof payload!=='string'||!payload.startsWith('42'))return;
        try{const [tag,x]=JSON.parse(payload.slice(payload.indexOf('[')));
          if(tag==='command'&&x?.cmd?.op==='action')wire[i].push(x.cmd.action);
        }catch{/* Not a command frame. */}
      }));
      await p.goto(base);await input(p.locator('[data-do="resume"]'),order[i]);
      await expect(p.locator('.gu-profile')).toBeVisible();
      await input(act(p,'interact'),order[i]);
      await expect(value(p)).toHaveAttribute('data-kg',String(light));
      await expect(info(p)).toHaveCount(0);
    }
    const [phone,desktop]=pages;
    await input(act(desktop,'repeat'),false);
    await expect(desktop.locator('.work-count')).toContainText('1 повт.');
    await expect(info(phone)).toHaveCount(0); // proof that the other player's rep is not ours.
    await input(act(phone,'repeat'),true);
    await expect(phone.locator('.work-count')).toContainText('1 повт.');
    await wait(1100);
    await input(act(phone,'repeat'),true);
    await expect(phone.locator('.work-count')).toContainText('2 повт.');
    for(const [i,p] of pages.entries()){
      await input(act(p,'stop'),order[i]);
      await expect(p.locator('.gu-work')).toHaveCount(0);
      await input(act(p,'interact'),order[i]);
      if(!baseline){
        await expect(info(p).locator('[data-last-kg]')).toHaveAttribute('data-last-kg',String(light));
        await expect(info(p).locator('[data-selected-reps]')).toHaveAttribute('data-selected-reps',i?'1':'2');
      }
      await input(act(p,'weight:up'),order[i]);
      await expect(value(p)).toHaveAttribute('data-kg',String(next));
      await expect(p.locator('.work-meta')).toContainText('Рекорд: '+(i?'35':'40')+' кг');
      const tag=baseline?'before':'after';
      if(process.env.GYM_MEMORY_CAPTURE==='1'){
        mkdirSync('.scratch/ui6-memory',{recursive:true});
        await p.screenshot({path:'.scratch/ui6-memory/weight-memory-'+(i?'1024':'390')+'-'+tag+'.png',scale:'css'});
      }
      if(baseline){await expect(info(p)).toHaveCount(0);continue}
      await expect(info(p).locator('[data-last-kg]')).toHaveAttribute('data-last-kg',String(light));
      await expect(info(p).locator('[data-selected-reps]')).toHaveAttribute('data-selected-reps','0');
      const before=wire[i].length;
      await input(act(p,'weightRecall'),order[i]);
      await expect(value(p)).toHaveAttribute('data-kg',String(light));
      expect(wire[i].slice(before)).toEqual([{type:'setWeight',exerciseId:eid,weight:light}]);
      await expect(info(p).locator('[data-selected-reps]')).toHaveAttribute('data-selected-reps',i?'1':'2');
      await expect(p.locator('.work-count')).toContainText('0 повт.');
    }
    expect(errors).toEqual([]);
  }finally{
    await Promise.all(ctxs.map(c=>c.close().catch(()=>{})));
    try{await server?.close()}finally{fixture.cleanup()}
  }
});
