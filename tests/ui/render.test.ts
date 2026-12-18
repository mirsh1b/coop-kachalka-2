import {describe,expect,it} from 'vitest';
import {initialFilters,NAV,renderPage,command,summary} from '../../src/ui/panels';
import {esc,n,meter} from '../../src/ui/kit';
import {createPlayerProgress,createRoomProgress,isGameAction} from '../../shared/rpg';
import type {RoomState} from '../../shared/types';
import {Activity} from '../../src/ui/active';
import {objective, rendezvous} from '../../src/ui/coach';
import {layout} from '../../shared/world/layout';
import {zoneById,CONTESTS} from '../../shared/rpg';
import {applyRoomFixture} from '../game/fixture';

function room():RoomState{
  return {
    code:'U1T2S3',started:true,now:1750000000000,tick:1,coop:null,world:createRoomProgress(),players:['a','b'].map((id,i)=>({
      ...createPlayerProgress(), id, name:i?'Атлет':'<script>ник</script>', online:true,ready:true,
      zone:1,anim:'idle',pos:{x:i?1:-1,y:0,z:4},yaw:Math.PI,
      look:{skin:'#edbc91',shirt:'#07dae5',hair:'#223344',shoes:'#ff9803',face:0,style:1,accessory:2}
    }))
  };
}
describe('Русский интерфейс',()=>{
  it('экранирует пользовательский текст и безопасно показывает большие числа',()=>{
    expect(esc('<b>\'&"')).toBe('&lt;b&gt;&#39;&amp;&quot;');
    expect(n(1e24)).toBe('1Sp');
    expect(n(1e6)).toBe('1M');
    expect(n(1e9)).toBe('1B');
    expect(n(Infinity)).toBe('0');
    expect(meter(NaN)).toContain('width:0%');
    expect(meter(3)).toContain('width:100%');
  });
  it('ведёт от первого тренажёра к общей точке, не выдавая следующие залы',()=>{
    const r=room(),p=r.players[0];
    const kit=layout(1).find(a=>a.kind==='exercise')!;
    const goal=layout(1).find(a=>a.kind==='coop')!;
    expect(objective(r,p,null)).toContain('слева');
    expect(objective(r,p,kit)).toContain('ЛКМ');
    expect(objective(r,p,kit)).not.toMatch(/зел[её]н/i);
    expect(objective(r,p,kit)).not.toContain(zoneById(2).name);
    r.world.teamReps=90;
    expect(rendezvous(r,p,kit,zoneById(1).goal)).toContain('в центре');
    expect(rendezvous(r,p,goal,zoneById(1).goal)).toContain('Q');
    r.players[1].online=false;
    expect(rendezvous(r,p,goal,zoneById(1).goal)).toContain('напарника');
  });
  it('различает шесть состязаний, движения и итоги на панели',()=>{
    const r=room(),me=r.players[0];
    const active=new Activity(()=>{},()=>{},()=>({room:r,me,near:null,blocked:false}));
    for(const c of CONTESTS){
      r.coop={
        phase:'active',kind:c.id===4?'carry':c.id===5?'push':'contest',contestId:c.id,
        objectId:0,hostId:me.id,zone:5,startsAt:r.now-2000,expiresAt:r.now+23000,
        progress:.5,target:12,sync:3,reps:{a:4,b:4},lastRep:{a:r.now,b:r.now},
        origins:{},scores:[350,90,420,150],bestAttempts:[130,115,105],handoffs:4
      };
      active.sync(r,me);
      const html=active.html(r,me,null);
      expect(html).toContain(c.name);
      expect(html).toContain('2. Ваша пара');
      if(c.id===1)expect(html).toContain('3/3');
      if(c.id===3)expect(html).toContain('Смен: 4');
      if(c.id===4||c.id===5)expect(html).toContain('Нажимайте отдельно от движения');
      r.coop.phase='won';
      expect(active.html(r,me,null)).not.toContain('data-do="repeat"');
    }
  });
  it('не описывает бонус синхронности как обязательный проход поздней серии',()=>{
    const r=room(),me=r.players[0];
    r.coop={phase:'active',kind:'earth',contestId:0,objectId:60,hostId:me.id,zone:12,
      startsAt:r.now-2200,expiresAt:r.now+23000,progress:.1,target:18,sync:0,reps:{a:3,b:3},
      lastRep:{a:r.now-200,b:r.now},origins:{},scores:[]};
    const active=new Activity(()=>{},()=>{},()=>({room:r,me,near:null,blocked:false}));
    active.sync(r,me);
    expect(active.html(r,me,null)).toContain('Синхронность даёт бонус, но не обязательна');
    expect(active.html(r,me,null)).not.toContain('В такт:');
  });
  it('объясняет отдельные нажатия, лёгкое удержание и экранные стрелки',()=>{
    const r=room(),html=renderPage('help',r.players[0],r,initialFilters);
    expect(html).toContain('серии требуют отдельных нажатий');
    expect(html).toContain('удерживать только в лёгком подходе');
    expect(html).toContain('экранными стрелками');
    expect(html).not.toContain('удерживайте для серии');
  });
  it('показывает каждый раздел и формирует валидные команды с начала до конца игры',()=>{
    for(const level of [0,1,3,5,12]){
      const r=room();
      if(level)applyRoomFixture(r,level);
      if(level===12)r.world.won=true;
      for(const [id] of NAV){
        const html=renderPage(id,r.players[0],r,initialFilters);
        expect(html.length).toBeGreaterThan(20);
        expect(html).not.toMatch(/<script>|NaN|undefined|Infinity/);
        for(const m of html.matchAll(/data-do="(do:[^"]+)"/g)){
          expect(isGameAction(command(m[1].split(':'))),m[1]).toBe(true);
        }
      }
      expect(summary(r)).toContain('&lt;script&gt;ник&lt;/script&gt;');
    }
    expect(command(['do','not-an-action'])).toBeNull();
  });
});
