import {describe,expect,it} from 'vitest'
import {makePair} from '../scripts/balance/sim'
import {applyAction,preview,teamPower,weightOptions} from '../shared/rpg'
import {settlePair} from '../shared/rpg/pair'
import type {SaveData} from '../shared/types'
import {confirmed} from './rpg5-review/approach'

function restore(kg:number){
  const r=makePair(),[a,b]=r.players
  r.world.unlocked=2;r.world.completed=[1];a.money=10000;b.money=480
  Object.assign(a.stats,{arms:20,legs:30,chest:11.7,back:20,stamina:16,speed:12})
  Object.assign(b.stats,{arms:8,legs:9,chest:7,back:8,stamina:6,speed:7})
  const data:SaveData={version:1,room:r,slots:{}}
  settlePair(data)
  const previous=structuredClone(r),action={type:'buy',itemId:'shoes-1'} as const
  expect(applyAction(r,a.id,action,r.now).ok).toBe(true)
  settlePair(data,previous,action,a.id)
  // The actual 5.0 writer admitted 25 kg after this purchase. The new reader
  // must not erase either player's independent saved choice or paid history.
  a.stationWeights={4:kg,1:3};b.stationWeights={4:10}
  a.lastWeight=25;a.record=25;a.totals.lifted=175;a.totals.reps=7;a.totals.exercises={4:7};a.totals.personal={4:25}
  r.world.teamReps=7
  const disk:SaveData=JSON.parse(JSON.stringify(data))
  const snapshot=structuredClone(disk)
  settlePair(disk)
  return {r:disk.room,a:disk.room.players[0],b:disk.room.players[1],snapshot}
}

const diary=(r:SaveData['room'])=>r.players.map(p=>({weights:p.stationWeights,t:p.totals,record:p.record,lastWeight:p.lastWeight,
  energy:p.energy,money:p.money,inventory:p.inventory,equipment:p.equipment,body:p.stats,talents:p.talents}))

describe('formerly selected workout weights remain legible until an explicit legal replacement',()=>{
  it('retains the saved 25 and paid history at a true 24.9 limit, blocks unearned reps, resumes at a chosen 20',()=>{
    const {r,a,b,snapshot}=restore(25), before=structuredClone(diary(r)), station=4
    expect(teamPower(r)).toBeCloseTo(154.7,10)
    expect(diary(r)).toEqual(diary(snapshot.room))
    expect(r.world.unlocked).toBe(2);expect(r.world.completed).toEqual([1]);expect(r.world.teamReps).toBe(7)
    const plan=weightOptions(a,station,r.world)
    expect(plan).toMatchObject({selected:25,maxKg:24.9,maxSelectableKg:20,savedWeightIssue:{storedKg:25,availableKg:20,reason:'above'}})
    expect(plan.options.find(v=>v.kg===25)?.available).toBe(false)
    expect(plan.options.find(v=>v.kg===20)?.available).toBe(true)
    expect(preview(a,station,1,r.world)).toMatchObject({available:false,weight:25,pressRule:null,savedWeightIssue:plan.savedWeightIssue})
    expect(weightOptions(b,station,r.world)).toMatchObject({selected:10,maxKg:24.9})
    expect(weightOptions(b,station,r.world).savedWeightIssue).toBeUndefined()
    const reject=applyAction(r,a.id,{type:'train',exerciseId:station,active:true},r.now)
    expect(reject.ok).toBe(false);expect(reject.message).toMatch(/25|24,9/);expect(reject.events).toEqual([])
    expect(applyAction(r,a.id,{type:'setWeight',exerciseId:station,weight:25},r.now).ok).toBe(false)
    expect(diary(r)).toEqual(before);expect(a.pressSet).toBeFalsy();expect(r.world.teamReps).toBe(7)
    const actual=plan.options.find(v=>v.available&&v.kg===20)!
    expect(applyAction(r,a.id,{type:'setWeight',exerciseId:station,weight:actual.kg},r.now).ok).toBe(true)
    expect([a.stationWeights?.[4],a.stationWeights?.[1],b.stationWeights?.[4]]).toEqual([20,3,10])
    expect(a.totals.personal[4]).toBe(25);expect(a.record).toBe(25);expect(a.lastWeight).toBe(25)
    expect(preview(a,station,1,r.world)).toMatchObject({available:true,weight:20})
    expect(preview(a,station,1,r.world).savedWeightIssue).toBeUndefined()
    const paid=confirmed(r,a,{type:'train',exerciseId:station},r.now).result
    expect(paid.ok,paid.message).toBe(true)
    expect(paid.events).toContainEqual(expect.objectContaining({playerId:a.id,type:'train',amount:20}))
    expect(a.totals.reps).toBe(8);expect(r.world.teamReps).toBe(8);expect(a.record).toBe(25)
    expect(a.energy).toBeLessThan(before[0].energy);expect(b.energy).toBe(before[1].energy)
  })
  it.each([[7.5,10],[12.5,10],[13,15],[19,20],[23.6,20]])('retains obsolete non-step %s kg and specifically suggests %s kg', (saved,fallback)=>{
    const {r,a,b}=restore(saved),station=4, before=structuredClone(diary(r))
    const plan=weightOptions(a,station,r.world)
    expect(plan).toMatchObject({selected:undefined,savedWeightIssue:{storedKg:saved,availableKg:fallback,reason:'step'}})
    expect(plan.options.some(v=>v.available&&v.kg===fallback)).toBe(true)
    for(const load of [1,2,3] as const){
      expect(preview(a,station,load,r.world)).toMatchObject({available:false,weight:saved,pressRule:null,savedWeightIssue:plan.savedWeightIssue})
      expect(applyAction(r,a.id,{type:'train',exerciseId:station,load,active:true},r.now).ok).toBe(false)
    }
    expect(diary(r)).toEqual(before);expect(r.world.teamReps).toBe(7)
    expect(applyAction(r,a.id,{type:'setWeight',exerciseId:station,weight:fallback},r.now).ok).toBe(true)
    expect(preview(a,station,1,r.world)).toMatchObject({available:true,weight:fallback})
    expect(preview(a,station,1,r.world).savedWeightIssue).toBeUndefined()
    expect(b.stationWeights?.[station]).toBe(10);expect(a.totals.personal[station]).toBe(25)
  })
  it('does not make a room requirement into a weight issue or add a new gate to an ordinary legacy default',()=>{
    const {r,a,b}=restore(13)
    const locked=weightOptions(a,18,r.world)
    expect(locked.options).toEqual([])
    expect(locked.savedWeightIssue).toBeUndefined()
    expect(preview(a,18,1,r.world).reason).toContain('другом зале')
    delete b.stationWeights
    expect(preview(b,4,1,r.world)).toMatchObject({available:true,weight:10})
    expect(preview(b,4,1,r.world).savedWeightIssue).toBeUndefined()
    const paid=confirmed(r,b,{type:'train',exerciseId:4},r.now).result
    expect(paid.events).toContainEqual(expect.objectContaining({playerId:b.id,type:'train',amount:10}))
    expect(b.stationWeights).toBeUndefined();expect(a.stationWeights?.[4]).toBe(13)
  })
})
