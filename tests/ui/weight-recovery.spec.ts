import {test,expect,type Locator} from '@playwright/test';
import {mkdirSync} from 'node:fs';
import {makeServer} from '../../server/http';
import {RoomStore} from '../../server/persistence';
import {createPlayerProgress,MUSCLES,updatePower,weightOptions} from '../../shared/rpg';
import type {GameAction} from '../../shared/types';
import {layout} from '../../shared/world/layout';
import {kg} from '../../src/ui/kit';
import {createFixture,seedBrowser} from '../network/fixture';

const baseline=process.env.GYM_RECOVERY_BASELINE==='1';
test.use({deviceScaleFactor:process.env.CHROMIUM_PATH ? .5 : 1,reducedMotion:'reduce',trace:'off',video:'off',screenshot:'off'});
const scenarios=[
  {width:360,height:765,mobile:true,stored:55,allowed:25,issue:'above'},
  {width:390,height:844,mobile:true,stored:18.5,allowed:20,issue:'step'},
  {width:1024,height:640,mobile:false,stored:17.5,allowed:15,issue:'step'},
] as const;
for(const {width,height,mobile,stored,allowed,issue} of scenarios)test('Старый вес '+issue+' / '+width+': понятный выбор без самоповтора',async({browser})=>{
  const fixture=createFixture(1);
  let server:Awaited<ReturnType<typeof makeServer>>|undefined;
  const context=await browser.newContext({viewport:{width,height},hasTouch:mobile,isMobile:mobile,
    deviceScaleFactor:process.env.CHROMIUM_PATH ? .5 : 1,reducedMotion:'reduce'});
  const press=(node:Locator)=>mobile?node.tap():node.click();
  const eid=4;
  try{
    const store=new RoomStore(fixture.saveDir),save=store.load(fixture.code)!;
    const [player,mate]=save.room.players;
    const anchor=layout(1).find(x=>x.kind==='exercise'&&Number(x.id)===eid)!;
    for(const p of [player,mate]){
      Object.assign(p,createPlayerProgress());
      for(const m of MUSCLES)p.stats[m]=16;
      updatePower(p,save.room.world);p.energy=p.maxEnergy;
    }
    player.pos={x:anchor.x,y:0,z:anchor.z+1.5};
    player.stationWeights={[eid]:stored,1:1};
    mate.stationWeights={[eid]:15};
    player.totals.personal[eid]=65;
    player.totals.reps=7;
    const startMoney=player.money, startEnergy=player.energy;
    const cap=weightOptions(player,eid,save.room.world).maxSelectableKg;
    expect(cap).toBe(25);
    expect(weightOptions(player,eid,save.room.world,allowed).options.some(w=>w.available&&w.kg===allowed)).toBe(true);
    store.commit(save);

    await context.addInitScript(seedBrowser,fixture.tickets[0]);
    await context.addInitScript(()=>localStorage.setItem('gog.ui.settings',JSON.stringify({quality:'low',effects:false,shake:false})));
    const page=await context.newPage(),out:GameAction[]=[],errors:string[]=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('websocket',ws=>ws.on('framesent',({payload})=>{
      if(typeof payload!=='string'||!payload.startsWith('42'))return;
      try{
        const [tag,x]=JSON.parse(payload.slice(payload.indexOf('[')));
        if(tag==='command'&&x?.cmd?.op==='action')out.push(x.cmd.action);
      }catch{/* unrelated frame */}
    }));
    server=await makeServer({saveDir:fixture.saveDir});
    await page.goto('http://127.0.0.1:'+await server.listen(0,'127.0.0.1'));
    await press(page.locator('[data-do="resume"]'));
    await press(page.locator('.gu-active [data-do="interact"]'));
    const work=page.locator('.gu-work[data-work-key="exercise:4"]');
    const value=work.locator('.weight-value'),warning=work.locator('[data-saved-weight-issue]');
    const repeat=work.locator('[data-do="repeat"]');
    const setPackets=()=>out.filter(a=>a.type==='setWeight');
    const requested=baseline&&issue==='step'?10:stored;
    await expect(value).toHaveAttribute('data-kg',String(requested));
    await expect(work.locator('.work-meta')).toContainText('Рекорд: 65 кг');
    if(process.env.GYM_RECOVERY_CAPTURE==='1'){
      mkdirSync('.scratch/legacy-weight',{recursive:true});
      await page.screenshot({path:'.scratch/legacy-weight/'+width+'-'+(baseline?'before':'after')+'.png',scale:'css'});
    }
    if(baseline){
      await expect(warning).toHaveCount(0);
      if(issue==='step'){
        await expect.poll(setPackets).toEqual([{type:'setWeight',exerciseId:eid,weight:10}]);
        await expect(repeat).toBeEnabled();
      }else{
        await expect(repeat).toHaveCount(0);expect(setPackets()).toEqual([]);
      }
    }else{
      await expect(warning).toHaveAttribute('data-saved-weight-issue',issue);
      await expect(warning).toContainText(issue==='above'?'Сохранённый вес выше допуска':'не совпадает с текущим шагом');
      await expect(warning).toContainText('выберет '+kg(allowed)+' кг');
      await expect(warning).toBeInViewport({ratio:.92});
      await expect(repeat).toHaveCount(0);
      if(mobile)await page.touchscreen.tap(Math.floor(width/2),Math.floor(height*.29));
      else await page.keyboard.press('Space');
      await page.waitForTimeout(160);
      expect(out.filter(a=>a.type==='train'||a.type==='setWeight')).toEqual([]);

      const action=work.getByRole('button',{name:'Выбрать доступный вес: '+kg(allowed)+' кг',exact:true});
      await expect(action).toBeEnabled();
      await expect(action).toBeInViewport({ratio:.95});
      if(mobile)await press(action);
      else{await action.focus();await page.keyboard.press('Enter')}
      await expect(value).toHaveAttribute('data-kg',String(allowed));
      await expect(warning).toHaveCount(0);
      await expect(repeat).toBeEnabled();
      expect(setPackets()).toEqual([{type:'setWeight',exerciseId:eid,weight:allowed}]);
    }
    expect(out.filter(a=>a.type==='train')).toEqual([]);
    expect(errors).toEqual([]);
    await context.close();
    await server.close();server=undefined;
    const result=store.load(fixture.code)!;
    const [checked,other]=result.room.players;
    expect(checked.stationWeights?.[eid]).toBe(baseline?requested:allowed);
    expect(checked.stationWeights?.[1]).toBe(1);
    expect(checked.totals.personal[eid]).toBe(65);expect(checked.totals.reps).toBe(7);
    expect(checked.energy).toBe(startEnergy);expect(checked.money).toBe(startMoney);
    expect(other.stationWeights?.[eid]).toBe(15);
  }finally{
    await context.close().catch(()=>{});
    try{await server?.close()}finally{fixture.cleanup()}
  }
});
