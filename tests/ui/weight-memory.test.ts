import {describe,expect,it} from 'vitest';
import type {GameEvent,RoomState} from '../../shared/types';
import {createRoomProgress} from '../../shared/rpg';
import {WeightHistory,weightMemoryHTML} from '../../src/ui/weight-memory';
const room=():RoomState=>({code:'FIX001',started:true,world:createRoomProgress(),players:[],coop:null,now:1,tick:1});
const rep=(weight:number,exerciseId=4,id='own'):GameEvent=>({type:'train',playerId:id,exerciseId,amount:weight,message:'Факт'});

describe('Личная история подтверждённых повторов',()=>{
  it('разделяет последний вес, повторы выбранного веса и разные снаряды',()=>{
    const r=room(),log=new WeightHistory();
    for(const value of [10,10,15])log.record(r,'own',rep(value));
    log.record(r,'own',rep(20,5));
    log.record(r,'own',rep(35,4,'friend'));
    expect(log.get(4,10)).toEqual({lastKg:15,selectedCount:2});
    expect(log.get(4,15)).toEqual({lastKg:15,selectedCount:1});
    expect(log.get(4,25)).toEqual({lastKg:15,selectedCount:0});
    expect(log.get(5,20)).toEqual({lastKg:20,selectedCount:1});
    expect(log.get(6,20)).toBeUndefined();
  });
  it('не добавляет выбор, отказ, рекорд и некорректные события, очищает другой сеанс',()=>{
    const r=room(),log=new WeightHistory();
    for(const e of [{...rep(10),type:'error'},{...rep(14),type:'record'},rep(0),rep(Infinity),rep(15,0),rep(40,5,'friend')] as GameEvent[])
      log.record(r,'own',e);
    expect(log.get(4,10)).toBeUndefined();expect(log.get(5,40)).toBeUndefined();
    log.record(r,'own',rep(10));log.sync(r,'own');
    expect(log.get(4,10)?.selectedCount).toBe(1);
    log.sync(r,'guest');expect(log.get(4,10)).toBeUndefined();
    log.record(r,'guest',rep(10,4,'guest'));
    r.world.prestige++;
    log.sync(r,'guest');expect(log.get(4,10)).toBeUndefined();
    log.record(r,'guest',rep(10,4,'guest'));
    log.sync({...r,code:'FIX002'},'guest');expect(log.get(4,10)).toBeUndefined();
  });
  it('не показывает выдуманный прошлый подход и не предлагает недоступный шаг',()=>{
    expect(weightMemoryHTML(undefined,false,false)).toBe('');
    const note={lastKg:15,selectedCount:2};
    const html=weightMemoryHTML(note,false,false);
    expect(html).toContain('Последний повтор');expect(html).toContain('за сеанс');expect(html).not.toContain('прошлый подход');
    expect(html).not.toContain('weightRecall');
    expect(weightMemoryHTML(note,true,true)).toMatch(/data-do="weightRecall"[^>]+ disabled/);
  });
});
