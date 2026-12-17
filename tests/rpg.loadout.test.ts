import {describe,it,expect} from 'vitest'
import {makePair} from '../scripts/balance/sim'
import {applyAction,isGameAction,MUSCLES,preview,tick,weightOptions} from '../shared/rpg'
import type {GameAction} from '../shared/types'
const build=(value=1)=>({arms:value,legs:value,chest:value,back:value,stamina:value,speed:value})
function playground(){
  const room=makePair(),[a,b]=room.players
  return {room,a,b,go:(action:GameAction,ms=0,p=a)=>applyAction(room,p.id,action,room.now+ms)}
}

describe('working weight bound to exercising muscles, not generic rating',()=>{
  it('uses obvious kilo steps and never unlocks a bench with arms or legs alone',()=>{
    const {room,a}=playground()
    const first=weightOptions(a,4,room.world)
    expect(first.options.slice(0,4).map(o=>o.kg)).toEqual([10,15,20,25])
    expect(first.options.slice(0,4).map(o=>o.available)).toEqual([true,false,false,false])
    expect(first.selected).toBeUndefined()
    a.power=50000;a.stats.arms=5000;a.stats.legs=5000
    const second=weightOptions(a,4,room.world)
    expect(second.maxKg).toBe(first.maxKg)
    expect(preview(a,4,2,room.world).available).toBe(false)
    expect(second.options[1].reason).toMatch(/грудь|спина/)
    a.stats.back=16;expect(weightOptions(a,4,room.world).maxKg).toBe(first.maxKg)
    a.stats.chest=16;expect(weightOptions(a,4,room.world).options[3].available).toBe(true)
  })
  it('rejects fractional, too-heavy or off-station settings and binds selected kilos through a completed approach',()=>{
    const {a,room,go}=playground()
    const select=(weight:number|null,id=4)=>go({type:'setWeight',exerciseId:id,weight})
    expect(select(15).ok).toBe(false)
    expect(select(10.1).ok).toBe(false)
    expect(select(10,18).ok).toBe(false)
    Object.assign(a.stats,build(16))
    expect(select(25).ok).toBe(true)
    expect(a.stationWeights?.[4]).toBe(25);expect(a.weightStation).toBe(4)
    expect(preview(a,4,1,room.world).weight).toBe(25)
    const simple={...a,stationWeights:{}}
    expect(preview(a,4,1,room.world).energy).toBeGreaterThan(preview(simple,4,1,room.world).energy)
    const result=go({type:'train',exerciseId:4,load:1})
    expect(result.events.find(e=>e.type==='train')?.amount).toBe(25)
    expect(a.lastWeight).toBe(25);expect(a.weightLocked).toBe(true)
    expect(select(15).ok).toBe(false)
    expect(go({type:'stop'}).ok).toBe(true)
    expect(a.weightLocked).toBe(false);expect(select(15).ok).toBe(true)
    expect(select(null).ok).toBe(true);expect(preview(a,4,1,room.world).weight).toBe(10)
    expect(isGameAction({type:'train',exerciseId:4,weight:25})).toBe(false)
    expect(isGameAction({type:'setWeight',exerciseId:4,weight:Infinity})).toBe(false)
    expect(isGameAction({type:'setWeight',exerciseId:4})).toBe(false)
  })
  it('bounds option construction even with an out-of-range last weight from an old save',()=>{
    const {a,room}=playground();const min=weightOptions(a,1,room.world)
    a.stationWeights={1:min.minKg+min.step*(Number.MAX_SAFE_INTEGER-1)}
    const repaired=weightOptions(a,1,room.world)
    expect(repaired.options.length).toBeLessThanOrEqual(9)
    expect(repaired.options.filter(x=>x.available).some(x=>x.kg===repaired.maxSelectableKg)).toBe(true)
  })
  it('can select a ninth or tenth increment after growth and still rejects the immediate locked step',()=>{
    const {a,room,go}=playground()
    Object.assign(a.stats,build(100))
    const initial=weightOptions(a,4,room.world)
    expect(initial.options).toHaveLength(8)
    expect([initial.minKg,initial.maxSelectableKg,initial.nextLockedKg]).toEqual([10,55,60])
    expect(go({type:'setWeight',exerciseId:4,weight:50}).ok).toBe(true)
    const next=weightOptions(a,4,room.world)
    expect(next.selected).toBe(50);expect(next.options.find(x=>x.kg===55)?.available).toBe(true)
    expect(go({type:'setWeight',exerciseId:4,weight:55}).ok).toBe(true)
    const edge=weightOptions(a,4,room.world,55)
    expect(edge.options.find(x=>x.kg===60)?.available).toBe(false)
    expect(go({type:'setWeight',exerciseId:4,weight:60}).ok).toBe(false)
    expect(go({type:'setWeight',exerciseId:4,weight:52.5}).ok).toBe(false)
    expect(go({type:'train',exerciseId:4}).events.find(e=>e.type==='train')?.amount).toBe(55)
    expect(preview(a,4,1,room.world).loadAmount).toBe(3) // bounded growth, despite the larger permitted mass
  })
  it('renders only nearby choices even at enormous strength and treats the exact server step as the authority',()=>{
    const {a,room,go}=playground()
    a.zone=12;room.world.unlocked=12
    Object.assign(a.stats,build(1e30))
    const all=weightOptions(a,18,room.world)
    expect(all.options).toHaveLength(8)
    expect(all.maxSelectableKg).toBeGreaterThan(1e16)
    const page=weightOptions(a,18,room.world,all.maxSelectableKg)
    expect(page.options.filter(x=>x.available).at(-1)?.kg).toBe(all.maxSelectableKg)
    expect(go({type:'setWeight',exerciseId:18,weight:all.maxSelectableKg}).ok).toBe(true)
    expect(go({type:'setWeight',exerciseId:18,weight:all.nextLockedKg!}).ok).toBe(false)
    expect(go({type:'setWeight',exerciseId:18,weight:Number.MAX_VALUE}).ok).toBe(false)
  })
  it('does not unlock a confirmed approach during a long pause or after a later sync intent expires',()=>{
    const {a,b,room,go}=playground(),start=room.now,id=17
    room.world.unlocked=3;a.zone=b.zone=3
    expect(go({type:'train',exerciseId:id},0,a).ok).toBe(true)
    expect(go({type:'train',exerciseId:id},240,b).ok).toBe(true)
    expect(a.totals.exercises[id]).toBe(1);expect(a.weightLocked).toBe(true)
    tick(room,start+5400)
    expect(a.weightLocked).toBe(true)
    expect(go({type:'train',exerciseId:id},5600,a).ok).toBe(true)
    expect(a.pendingSync?.exerciseId).toBe(id)
    tick(room,start+7400)
    expect(a.pendingSync).toBeNull();expect(a.weightLocked).toBe(true)
    expect(go({type:'setWeight',exerciseId:id,weight:null},7500,a).ok).toBe(false)
    expect(go({type:'stop'},7600,a).ok).toBe(true)
    expect(go({type:'setWeight',exerciseId:id,weight:null},7700,a).ok).toBe(true)
  })
  it('makes a real repeat grow only active groups and allows legacy default without stored weights',()=>{
    const {a,go,room}=playground(),before={...a.stats}
    delete a.stationWeights
    expect(a.stationWeights).toBeUndefined()
    const result=go({type:'train',exerciseId:4})
    expect(result.events.find(e=>e.type==='train')?.amount).toBe(10)
    for(const key of MUSCLES){
      if(['arms','chest','back'].includes(key))expect(a.stats[key]).toBeGreaterThan(before[key])
      else expect(a.stats[key]).toBe(before[key])
    }
    expect(preview(a,4,3,room.world).available).toBe(false)
  })
  it('takes common limits without combining mismatched legacy muscles, while choices and breath stay personal',()=>{
    const {a,b,room,go}=playground()
    const base=build(1)
    const left={...base,arms:100,legs:100},right={...base,chest:100,back:100}
    Object.assign(room.world,{pairProgress:{base,legacy:[left,right],power:6}})
    a.stats.stamina=1;b.stats.stamina=40
    a.power=1000;b.power=6
    expect(weightOptions(a,4,room.world).maxKg).toBe(weightOptions(b,4,room.world).maxKg)
    expect(weightOptions(a,4,room.world).maxKg).toBe(13.3)
    expect(go({type:'setWeight',exerciseId:4,weight:15},0,b).ok).toBe(false)
    Object.assign(base,build(16))
    expect(go({type:'setWeight',exerciseId:4,weight:25},0,a).ok).toBe(true)
    expect(go({type:'setWeight',exerciseId:4,weight:25},0,b).ok).toBe(true)
    const sa=preview(a,4,1,room.world),sb=preview(b,4,1,room.world)
    expect(sa.weight).toBe(sb.weight)
    expect(sa.intensity).toBe(sb.intensity)
    expect(sa.energy).toBeGreaterThan(sb.energy)
    expect(go({type:'setWeight',exerciseId:4,weight:15},0,b).ok).toBe(true)
    expect(a.stationWeights?.[4]).toBe(25);expect(b.stationWeights?.[4]).toBe(15)
  })
  it('cardio weights never use frozen shared endurance or speed as a gate',()=>{
    const {a,room}=playground()
    a.zone=2; room.world.unlocked=2
    const base={...build(180),stamina:1,speed:1}
    Object.assign(room.world,{pairProgress:{base,legacy:[],power:1}})
    expect(weightOptions(a,15,room.world).options.filter(o=>o.available).length).toBeGreaterThan(1)
    a.stats.speed=1000
    expect(weightOptions(a,15,room.world).limitingMuscle).toBe('legs')
  })
})
