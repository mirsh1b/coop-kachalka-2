import {test,expect,type Page,type BrowserContext} from '@playwright/test';
import {makeServer} from '../../server/http';
import {RoomStore} from '../../server/persistence';
import {createPlayerProgress,MUSCLES,updatePower} from '../../shared/rpg';
import {stationAdvice} from '../../shared/rpg/station-coach';
import type {CoopActionState,GameAction,GameEvent,RoomState,RoomPatch,Ticket} from '../../shared/types';
import {layout} from '../../shared/world/layout';
import {createFixture,seedBrowser} from '../network/fixture';
import {mkdirSync} from 'node:fs';

test.use({trace:'off',video:'off',screenshot:'off'});
const dpr=process.env.CHROMIUM_PATH&&!process.env.GYM_UI6_NATIVE ? .5 : 1;
const sleep=(ms:number)=>new Promise<void>(resolve=>setTimeout(resolve,ms));
const capture=async(p:Page,name:string)=>{
  if(process.env.GYM_UI6_CAPTURE!=='1')return;
  mkdirSync('.scratch/ui6-after',{recursive:true});
  await p.screenshot({path:'.scratch/ui6-after/'+name+'.png',scale:'css'});
};
function observe(p:Page,owner:string){
  const actions:GameAction[]=[],events:GameEvent[]=[],errors:string[]=[];
  let coop:CoopActionState|null=null, energy:number|undefined;
  p.on('pageerror',e=>errors.push(e.message));
  p.on('websocket',ws=>{
    ws.on('framesent',({payload})=>{
      if(typeof payload!=='string'||!payload.startsWith('42'))return;
      try{
        const [kind,x]=JSON.parse(payload.slice(payload.indexOf('[')));
        if(kind==='command'&&x?.cmd?.op==='action')actions.push(x.cmd.action);
      }catch{/* Ignore non-event frames. */}
    });
    ws.on('framereceived',({payload})=>{
      if(typeof payload!=='string'||!payload.startsWith('42'))return;
      try{
        const [kind,x]=JSON.parse(payload.slice(payload.indexOf('[')));
        if(kind==='events')events.push(...x as GameEvent[]);
        if(kind==='snapshot'||kind==='patch'){
          const data=x as RoomState|RoomPatch;
          if(Object.hasOwn(data,'coop'))coop=data.coop??null;
          const row=data.players?.find(v=>v.id===owner);
          if(typeof row?.energy==='number')energy=row.energy;
        }
      }catch{/* Ignore non-event frames. */}
    });
  });
  return {actions,events,errors,coop:()=>coop,energy:()=>energy};
}
async function resume(ctx:BrowserContext,ticket:Ticket,base:string,touch=false){
  await ctx.addInitScript(seedBrowser,ticket);
  await ctx.addInitScript(()=>localStorage.setItem('gog.ui.settings',JSON.stringify({quality:'low',effects:false,shake:false})));
  const p=await ctx.newPage(),wire=observe(p,ticket.id);
  await p.goto(base);
  const resume=p.locator('[data-do="resume"]');
  if(touch)await resume.tap();else await resume.click();
  await expect(p.locator('.gu-profile')).toBeVisible();
  return {p,wire};
}

test('Тренер предлагает реальный вес: на телефоне тап только меняет вес, не запускает подход',async({browser})=>{
  const fixture=createFixture(1);
  const ctx=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:dpr,reducedMotion:'reduce',isMobile:true,hasTouch:true});
  let server:Awaited<ReturnType<typeof makeServer>>|undefined;
  try{
    const store=new RoomStore(fixture.saveDir),data=store.load(fixture.code)!;
    const w=data.room.world,[actor]=data.room.players;
    for(const p of data.room.players){
      Object.assign(p,createPlayerProgress());
      for(const key of MUSCLES)p.stats[key]=16;
      updatePower(p,w);p.energy=p.maxEnergy;
    }
    const a=layout(1).find(v=>v.kind==='exercise'&&v.id==='4')!;
    actor.pos={x:a.x,y:0,z:a.z+1.5};
    const advice=stationAdvice(actor,4,w);
    expect(advice.control?.kg).toBeTruthy();expect(advice.challenge?.taps).toBeGreaterThanOrEqual(3);
    store.commit(data);
    server=await makeServer({saveDir:fixture.saveDir});
    const {p,wire}=await resume(ctx,fixture.tickets[0],'http://127.0.0.1:'+await server.listen(0,'127.0.0.1'),true);
    await p.locator('.gu-hint [data-do="interact"]').tap();
    const work=p.locator('.gu-work'),coach=work.getByRole('complementary',{name:'Тренер по весу'});
    await expect(coach).toBeVisible();
    const suggested=advice.challenge!.kg;
    const weight=work.locator('.weight-value');
    const choose=coach.locator('[data-do="weightAdvice:'+suggested+'"]');
    await expect(choose).toBeEnabled();
    await expect(coach).toContainText('энергии');
    const btn=await choose.elementHandle(),rep=await work.locator('[data-do="repeat"]').elementHandle();
    await sleep(570); // cross multiple live server time snapshots without replacing the choice
    expect(await btn?.evaluate(el=>el.isConnected)).toBe(true);
    await choose.tap();
    await expect(weight).toHaveAttribute('data-kg',String(suggested));
    await expect(work.locator('[data-press-target]')).toHaveAttribute('data-press-target',String(advice.challenge!.taps));
    expect(await rep?.evaluate(el=>el===document.querySelector('.gu-work [data-do="repeat"]'))).toBe(true);
    const commands=wire.actions.filter(v=>v.type==='setWeight'&&v.weight===suggested);
    expect(commands).toEqual([{type:'setWeight',exerciseId:4,weight:suggested}]);
    expect(wire.actions.filter(v=>v.type==='train')).toHaveLength(0);
    await expect(work.locator('.work-count')).toContainText('0 повт.');
    expect(wire.errors).toEqual([]);
    await capture(p,'05-mobile-weight-coach-390');
  }finally{
    await ctx.close().catch(()=>{});
    try{await server?.close()}finally{fixture.cleanup()}
  }
});

test('Страховка в двух живых окнах: один платный клик продлевает только паузу друга',async({browser})=>{
  test.setTimeout(120_000);
  const fixture=createFixture(1),contexts:BrowserContext[]=[];
  let server:Awaited<ReturnType<typeof makeServer>>|undefined;
  try{
    const store=new RoomStore(fixture.saveDir),save=store.load(fixture.code)!;
    const a=layout(1).find(v=>v.kind==='coop')!;
    save.room.players.forEach((p,n)=>{p.pos={x:a.x+(n ? .85 : -.85),y:0,z:a.z+1.1}});
    store.commit(save);
    server=await makeServer({saveDir:fixture.saveDir});
    const base='http://127.0.0.1:'+await server.listen(0,'127.0.0.1');
    for(const viewport of [{width:1366,height:768},{width:1024,height:640}])
      contexts.push(await browser.newContext({viewport,deviceScaleFactor:dpr,reducedMotion:'reduce'}));
    const [{p:host,wire:h},{p:friend,wire:f}]=await Promise.all(contexts.map((ctx,i)=>resume(ctx,fixture.tickets[i],base)));
    const [self,other]=fixture.tickets.map(t=>t.id);
    const tap=async(p:Page)=>{
      const r=await p.locator('.gu-work [data-do="repeat"]').boundingBox();
      if(!r)throw new Error('Не видно кнопки нажатия');
      await p.mouse.click(r.x+r.width*.54,r.y+r.height*.5);
    };
    await expect(host.locator('[data-do="team"]')).toBeVisible();
    await host.keyboard.press('KeyQ');
    const accept=friend.locator('[data-do="do:accept"]');
    await expect(accept).toBeVisible();
    const liveAccept=await accept.elementHandle();
    const timer=friend.locator('.gu-invite .cap span'), original=await timer.textContent();
    await expect(timer).not.toHaveText(original??'',{timeout:3300});
    expect(await liveAccept?.evaluate(el=>el===document.querySelector('[data-do="do:accept"]'))).toBe(true);
    await accept.click();
    const spot=host.locator('[data-do="spot"]');
    await expect(spot).toHaveAttribute('data-spot-state','setup',{timeout:13000});
    await Promise.all([host,friend].map(async page=>{
      const control=page.locator('.gu-work.paired [data-do="repeat"]');
      await expect(control).toBeVisible();
      expect(await control.locator('span').first().evaluate(el=>{
        const r=document.createRange();r.selectNodeContents(el);return r.getClientRects().length;
      })).toBe(1);
    }));
    // The physical control is already present, but cannot send an intent until a valid pause.
    await spot.focus();await host.keyboard.press('Enter');
    expect(h.actions.filter(x=>x.type==='spotTap')).toHaveLength(0);
    const rule=h.coop()!.tapRule!;
    const pacing=Math.max(210,rule.minGapMs+90);
    expect(rule.target).toBeGreaterThanOrEqual(3);
    for(let n=0;n<rule.target;n++){if(n)await sleep(pacing);await tap(host)}
    await expect.poll(()=>h.coop()?.reps[self]??0).toBe(1);
    await expect(spot).toHaveAttribute('data-spot-state','hold');
    await spot.focus();
    await tap(friend);await sleep(pacing);await tap(friend);
    await expect.poll(()=>h.coop()?.taps?.[other]?.count,{intervals:[12,25,40],timeout:650}).toBe(2);
    const before=h.coop()!,pending=before.taps![other];
    const oldDeadline=pending.mustTapBy,startingEnergy=h.energy();
    expect(startingEnergy).toBeGreaterThan(4);
    // Play the actual highlighted button, not a guessed client/server timestamp.
    await expect(spot).toHaveAttribute('data-spot-state','ready',{timeout:690});
    await host.keyboard.press('Enter');
    await expect.poll(()=>h.actions.filter(x=>x.type==='spotTap').length,{intervals:[20,35,70],timeout:1100}).toBe(1);
    await expect.poll(()=>h.coop()?.spottedBy?.[self]??false,{intervals:[18,40],timeout:1200}).toBe(true);
    const tracked=h.coop()!;
    expect(tracked.taps?.[other]?.count).toBe(2);
    expect(tracked.taps?.[other]?.mustTapBy).toBe(Math.min(oldDeadline+250,pending.expiresAt,before.expiresAt));
    expect(tracked.expiresAt).toBe(before.expiresAt);
    expect(tracked.reps[other]).toBe(0);
    expect(h.energy()).toBeCloseTo(startingEnergy!-4,9);
    const wait=oldDeadline+40-Date.now();
    if(wait>0)await sleep(wait);
    await tap(friend);
    await expect.poll(()=>f.coop()?.reps[other]??0,{timeout:1800}).toBe(1);
    await expect(spot).toHaveAttribute('data-spot-state','used');
    await spot.focus();await host.keyboard.down('Enter');await host.keyboard.down('Enter');await host.keyboard.up('Enter');
    expect(h.actions.filter(v=>v.type==='spotTap')).toEqual([{type:'spotTap',startsAt:before.startsAt}]);
    expect(h.energy()).toBeCloseTo(startingEnergy!-4,9);
    expect([...h.errors,...f.errors]).toEqual([]);
    await capture(host,'06-two-player-spot-1366');
  }finally{
    await Promise.all(contexts.map(c=>c.close().catch(()=>{})));
    try{await server?.close()}finally{fixture.cleanup()}
  }
});
