import {describe,expect,it} from 'vitest'
import {makePair} from '../scripts/balance/sim'
import type {CoopKind} from '../shared/rpg/types'
import {EXERCISES,LIFTABLES,MUSCLES,ZONES,objectPreview,preview,updatePower,weightOptions} from '../shared/rpg'
import {coopTapRule,relativeStationPressure,soloTapRule,workDose} from '../shared/rpg/hardcore-tuning'

const kinds:readonly [CoopKind,number][]=[
  ['lift',0],['carry',0],['push',0],['earth',0],['marathon',0],
  ['contest',1],['contest',2],['contest',3],['carry',4],['push',5],['contest',6],
]
const manualPlan=(r:NonNullable<ReturnType<typeof soloTapRule>>)=>{
  expect(r.target).toBeGreaterThanOrEqual(3)
  expect(r.target).toBeLessThanOrEqual(7)
  expect(r.minGapMs).toBeGreaterThan(75)
  expect(r.maxGapMs).toBeGreaterThan(500)
  expect(r.maxGapMs).toBeLessThan(1200) // 0.8 cps cannot quietly complete a burst
  expect((r.target-1)*400+160).toBeLessThan(r.windowMs) // 2.5 cps plus jitter
}
describe('manual hard work is distinct without a permanent force tax',()=>{
  it('keeps a real warm-up, creates a pressure curve for a newly stepped load, and releases it when earned',()=>{
    const raw=relativeStationPressure(1.31,15,19.95,0)
    expect(raw).toBeCloseTo(1.31)
    const newLoad=relativeStationPressure(.60,22.5,24,1)
    const oldLoad=relativeStationPressure(.60,22.5,38,1)
    expect(newLoad).toBeGreaterThan(1.2)
    expect(oldLoad).toBeLessThan(.9)
    expect(soloTapRule('train',.5,1)).toBeNull()
    manualPlan(soloTapRule('train',newLoad,1)!)
    expect(soloTapRule('train',oldLoad,1)).toBeNull()
    expect(workDose('train',newLoad,1,true)).toBeGreaterThan(workDose('train',oldLoad,1,false)*1.5)
    expect(workDose('train',99,12,true)).toBeLessThan(2.65)
  })
  it('gives press rules to difficult weights and every paired station, but not the starter warm-up or risk override',()=>{
    const room=makePair(),p=room.players[0],w=room.world
    expect(preview(p,1,1,w).pressRule).toBeNull()
    manualPlan(preview(p,6,1,w).pressRule!)
    expect(preview(p,999,1,w).pressRule).toBeNull()
    expect(objectPreview(p,1,w).pressRule).toBeNull()
    expect(objectPreview(p,2,w).risk).not.toBeNull()
    expect(objectPreview(p,2,w).pressRule).toBeNull()
    expect(objectPreview(p,16,w).pressRule).toBeNull()
    for(const ex of EXERCISES.filter(e=>e.mechanic==='sync')){
      const zone=ZONES.find(z=>z.exercises.includes(ex.id))!
      qAt(zone.id)
      expect(preview(p,ex.id,1,w).available).toBe(true)
      manualPlan(preview(p,ex.id,1,w).pressRule!)
    }
    function qAt(zone:number){
      p.zone=zone
      for(const k of MUSCLES)p.stats[k]=ZONES[zone-1]!.required*.19
      updatePower(p,w)
    }
  })
  it('makes a near-limit light implement a real series, without a deadlift-size energy bill',()=>{
    const room=makePair(),p=room.players[0],w=room.world
    p.stats.arms=2.5
    updatePower(p,w)
    p.energy=p.maxEnergy
    const light=preview(p,1,1,w)
    const oldCap=weightOptions(p,1,w).maxSelectableKg
    const exact=preview({...p,stationWeights:{1:oldCap}},1,1,w)
    expect(light.pressRule).toBeNull()
    manualPlan(exact.pressRule!)
    expect(exact.energy/light.energy).toBeGreaterThan(1.8)
    expect(exact.energy/light.energy).toBeLessThan(4.8)
    expect(exact.workDose/light.workDose).toBeGreaterThan(1.65)
    expect(preview(p,6,1,w).energy).toBeGreaterThan(exact.energy)
  })
  it('distinguishes gate and contest effort without making the slowest normal manual policy impossible',()=>{
    for(let zone=1;zone<=12;zone++){
      for(const [kind,id] of kinds)for(const ratio of [.8,1,1.3,2])manualPlan(coopTapRule(kind,id,zone,ratio))
      expect(coopTapRule('contest',1,zone,1).target).toBeGreaterThan(coopTapRule('contest',2,zone,1).target)
      expect(coopTapRule('contest',6,zone,1).target).toBeLessThanOrEqual(4)
      expect(coopTapRule('lift',0,zone,1).target).toBeGreaterThanOrEqual(coopTapRule('lift',0,zone,1.6).target)
    }
    const minute=coopTapRule('contest',2,5,1)
    expect(((minute.target-1)*400+650)*32).toBeLessThan(60_000)
  })
  it('checks all 18 training stations and all object ids without changing counts or force thresholds',()=>{
    const room=makePair(), p=room.players[0],w=room.world
    for(const ex of EXERCISES){
      p.zone=ex.zone
      const z=ZONES[p.zone-1]!
      for(const k of MUSCLES)p.stats[k]=Math.max(1,z.required*.20)
      updatePower(p,w)
      const x=preview(p,ex.id,1,w)
      expect(x.available,ex.name).toBe(true)
      expect(Number.isFinite(x.energy)&&x.energy>0,ex.name).toBe(true)
      expect(x.energy).toBeLessThan(p.maxEnergy)
      expect(x.workDose).toBeGreaterThan(1)
      if(x.pressRule)manualPlan(x.pressRule)
    }
    for(const o of LIFTABLES){
      const x=objectPreview(p,o.id,w)
      expect(x.weight).toBe(o.weight)
      if(x.pressRule)manualPlan(x.pressRule)
    }
  })
})
