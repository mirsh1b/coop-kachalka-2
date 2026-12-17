import {describe,expect,it} from 'vitest';
import {initialFilters,NAV,renderPage,command,summary} from '../../src/ui/panels';
import {esc,n,meter} from '../../src/ui/kit';
import {createPlayerProgress,createRoomProgress,isGameAction} from '../../shared/rpg';
import type {RoomState} from '../../shared/types';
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

