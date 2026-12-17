import {describe,it,expect} from 'vitest';
import {cursor} from '../../src/ui/timing';
import {effort} from '../../shared/rpg';

describe('Шкала повторений',()=>{
  it('показывает зелёную зону в серверном интервале ритма',()=>{
    for(const delta of [0,900,1049,1050,1250,1450,1451,1900,20000]){
      const x=cursor('rhythm',5000+delta,5000,false,false);
      expect(x>=.35&&x<=.65).toBe(delta>=1050&&delta<=1450);
    }
    expect(cursor('rhythm',1050,0,false,false)).toBe(0);
  });
  it('синхронизируется с игровой шкалой, движением и напарником',()=>{
    for(const t of [0,100,270,500,700,1100,1650,2200,4300]){
      expect(cursor('timing',t,0,false,false)).toBe(effort(t));
      expect(cursor('hold',t,0,true,true)).toBe(effort(t));
    }
    expect(cursor('sync',1400,0,true,false)).toBe(.5);
    expect(cursor('move',1400,0,true,false)).toBeLessThan(.35);
    expect(cursor('move',1400,0,false,true)).toBe(.5);
    expect(cursor('coop',1500,1000,false,false)).toBe(.5);
    expect(cursor('coop',2500,1000,false,false)).toBe(.5);
  });
});
