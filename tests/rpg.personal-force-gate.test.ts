import {describe,expect,it} from 'vitest'
import {makePair} from '../scripts/balance/sim'
import {applyAction,GEAR,teamPower,movement,restRecoveryPerSecond,liftPower,weightOptions,MUSCLES,price,specCost} from '../shared/rpg'
import {cooperativeRequirement} from '../shared/rpg/coop'
import {settlePair} from '../shared/rpg/pair'
import type {GameAction,RoomState,SaveData} from '../shared/types'

function coordinator(room:RoomState){
  const [a,b]=room.players,data:SaveData={version:1,room,slots:{}}
  settlePair(data)
  return {a,b,go(action:GameAction,p=a){
    const previous=structuredClone(room)
    const result=applyAction(room,p.id,action,room.now)
    expect(result.ok,result.message).toBe(true)
    settlePair(data,previous,action,p.id)
  }}
}
const body=(r:RoomState)=>r.players.map(p=>MUSCLES.map(k=>p.stats[k]))
const gates=(r:RoomState)=>({
  team:teamPower(r),shared:r.players.map(p=>p.power),lift:r.players.map(p=>liftPower(p,3,r.world)),
  plate:r.players.map(p=>weightOptions(p,4,r.world).maxKg),
  unlocked:r.world.unlocked,completed:r.world.completed,
})
describe('personal modifiers never open a common strength gate',()=>{
  it('lets real speed purchases change movement but only a real strength purchase can cross the gate',()=>{
    const r=makePair()
    for(const p of r.players){
      Object.assign(p.stats,{arms:22,legs:22,chest:22,back:21.98,stamina:1,speed:1})
      p.money=10000;p.talentPoints=10
    }
    const {a,b,go}=coordinator(r),before=gates(r),frozen=body(r)
    const shoes=GEAR.find(x=>x.zone===1&&x.bonus==='speed')!
    const gloves=GEAR.find(x=>x.zone===1&&x.bonus==='arms')!
    const pace=[a,b].map(p=>movement(p,r.world).speed)
    expect(teamPower(r)).toBeCloseTo(179.96,9)
    expect(cooperativeRequirement(r,16)).not.toBe('')
    const preBuy={money:a.money,earned:a.totals.earned,quote:price(a,shoes,r.world)}
    go({type:'buy',itemId:shoes.id})
    expect(preBuy.money-a.money+a.totals.earned-preBuy.earned).toBe(preBuy.quote)
    expect(movement(a,r.world).speed).toBeGreaterThan(pace[0])
    expect(movement(b,r.world).speed).toBe(pace[1])
    expect(gates(r)).toEqual(before)
    expect(cooperativeRequirement(r,16)).not.toBe('')
    go({type:'unequip',itemId:shoes.id})
    go({type:'talent',talentId:'t2-0'})
    expect(movement(a,r.world).speed).toBeGreaterThan(pace[0])
    expect(gates(r)).toEqual(before)
    expect(cooperativeRequirement(r,16)).not.toBe('')
    go({type:'buy',itemId:gloves.id})
    expect(teamPower(r)).toBeGreaterThan(before.team)
    expect(cooperativeRequirement(r,16)).toBe('')
    expect(body(r)).toEqual(frozen)
  })
  it('only credits the real leg bonus of a paid specialization on an asymmetric old profile',()=>{
    const r=makePair()
    r.world.unlocked=3;r.world.completed=[1,2]
    for(const p of r.players){p.level=15;p.money=100000;p.pets.pet1=0;p.pet=null}
    r.players[0].spec='lucky' // switching from an existing, non-physical specialization is a paid purchase
    Object.assign(r.players[0].stats,{arms:20,legs:30,chest:20,back:20,stamina:16,speed:12})
    Object.assign(r.players[1].stats,{arms:18,legs:20,chest:19,back:21,stamina:6,speed:7})
    r.players.forEach((p,i)=>{
      p.lastWeight=i?20:25;p.record=p.lastWeight;p.totals.reps=6+i;p.totals.workouts=2
      p.totals.exercises={4:3+i};p.totals.personal={4:p.lastWeight}
    })
    const history=()=>r.players.map(p=>({last:p.lastWeight,record:p.record,reps:p.totals.reps,workouts:p.totals.workouts,
      exercises:{...p.totals.exercises},records:{...p.totals.personal}}))
    const {a,b,go}=coordinator(r)
    go({type:'setWeight',exerciseId:4,weight:25})
    go({type:'setWeight',exerciseId:4,weight:20},b)
    const old=gates(r),raw=body(r),legacy=structuredClone(r.world.pairProgress!.legacy),base=structuredClone(r.world.pairProgress!.base)
    const past={money:a.money,earned:a.totals.earned,quote:specCost(a,r.world,'athlete'),history:history()}
    const recover=restRecoveryPerSecond(a,r.world),pace=movement(a,r.world).speed
    const mateRest=restRecoveryPerSecond(b,r.world),matePace=movement(b,r.world).speed
    go({type:'specialize',spec:'athlete'})
    expect(past.quote).toBeGreaterThan(0)
    expect(past.money-a.money+a.totals.earned-past.earned).toBe(past.quote)
    expect(history()).toEqual(past.history)
    expect(restRecoveryPerSecond(a,r.world)).toBeGreaterThan(recover)
    expect(movement(a,r.world).speed).toBeGreaterThan(pace)
    expect(restRecoveryPerSecond(b,r.world)).toBe(mateRest)
    expect(movement(b,r.world).speed).toBe(matePace)
    expect(teamPower(r)-old.team).toBeCloseTo(3,9)
    expect(a.power).toBe(b.power)
    expect(body(r)).toEqual(raw)
    expect(r.world.pairProgress!.legacy).toEqual(legacy)
    expect(r.world.pairProgress!.base).toEqual(base)
    expect(r.world.unlocked).toBe(old.unlocked)
    expect(r.world.completed).toEqual(old.completed)
    expect([a.stationWeights?.[4],b.stationWeights?.[4]]).toEqual([25,20])
    expect(weightOptions(a,4,r.world).selected).toBe(25)
    expect(weightOptions(b,4,r.world).selected).toBe(20)
  })
})
