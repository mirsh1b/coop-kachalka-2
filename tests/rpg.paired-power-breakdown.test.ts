import {describe,expect,it} from 'vitest'
import {makePair} from '../scripts/balance/sim'
import {applyAction,breakdown,GEAR,movement,restRecoveryPerSecond,teamPower} from '../shared/rpg'
import {settlePair} from '../shared/rpg/pair'
import type {Bonus,GameAction,SaveData} from '../shared/types'

function playground(solo=false){
  const r=makePair(),[a,b]=r.players
  if(solo)r.players.pop()
  r.world.unlocked=3;r.world.completed=[1,2]
  Object.assign(a.stats,{arms:20,legs:30,chest:11.7,back:20,stamina:16,speed:30})
  Object.assign(b.stats,{arms:8,legs:9,chest:7,back:8,stamina:6,speed:7})
  a.money=100000;a.level=17;a.talentPoints=8
  // Already owns the free strength pet; isolate what this purchase changes.
  a.pets.pet1=0;b.pets.pet1=0
  const data:SaveData={version:1,room:r,slots:{}}
  settlePair(data)
  const go=(action:GameAction)=>{
    const prior=structuredClone(r),out=applyAction(r,a.id,action,r.now)
    expect(out.ok,out.message).toBe(true)
    settlePair(data,prior,action,a.id)
  }
  const row=(key:Bonus)=>breakdown(a,r.world).find(v=>v.key===key)!
  return {r,a,go,row}
}

describe('paired player stats explain true strength without pretending that running gear boosts it',()=>{
  it('only shows personal shoes and running talent in speed; the mixed athlete spec contributes only legs to power',()=>{
    const {r,a,go,row}=playground()
    const power=row('power'),oldTeam=teamPower(r),speed=movement(a,r.world).speed,rest=restRecoveryPerSecond(a,r.world)
    go({type:'buy', itemId:'shoes-1'})
    expect(row('speed').equipment).toBeCloseTo(1.8,9)
    expect(row('power')).toEqual(power)
    expect(movement(a,r.world).speed).toBeGreaterThan(speed)
    expect(teamPower(r)).toBe(oldTeam)
    go({type:'talent',talentId:'t2-0'})
    expect(row('speed').talents).toBeCloseTo(1.8,9)
    expect(row('power')).toEqual(power)
    expect(teamPower(r)).toBe(oldTeam)
    go({type:'specialize',spec:'athlete'})
    expect(row('power').talents).toBeCloseTo(3,9)
    expect(row('power').equipment).toBe(0)
    expect(row('power').temp).toBe(0)
    expect(row('power').total).toBe(a.power)
    expect(teamPower(r)-oldTeam).toBeCloseTo(3,9)
    expect(row('stamina').total).toBeGreaterThan(row('stamina').base)
    expect(restRecoveryPerSecond(a,r.world)).toBeGreaterThan(rest)
  })
  it('keeps strength gloves and the explicit +5% power of a completed set, not the shoe movement portion',()=>{
    const {r,a,go,row}=playground()
    const old=row('power').total
    go({type:'buy',itemId:'gloves-1'})
    expect(row('power').equipment).toBeCloseTo(1,9)
    expect(row('power').total-old).toBeCloseTo(1,9)
    for(const item of GEAR.filter(v=>v.zone===1&&!['gloves-1','shoes-1'].includes(v.id)))go({type:'buy',itemId:item.id})
    const eight=row('power'),teamAtEight=teamPower(r)
    go({type:'buy',itemId:'shoes-1'})
    const nine=row('power'),realSet=.05*eight.total
    expect(row('speed').equipment).toBeCloseTo(1.8,9)
    expect(nine.equipment-eight.equipment).toBeCloseTo(realSet,9)
    expect(nine.total-eight.total).toBeCloseTo(realSet,9)
    expect(teamPower(r)-teamAtEight).toBeCloseTo(realSet,9)
    expect(nine.total).toBe(a.power)
    expect(nine.base+nine.equipment+nine.talents+nine.team+nine.temp).toBeCloseTo(nine.total,9)
    go({type:'pet',petId:'pet1'})
    expect(row('power').equipment-nine.equipment).toBeCloseTo(2.1,9)
    expect(row('power').total-nine.total).toBeCloseTo(2.1,9)
  })
  it('retains the unsplit personal power accounting in a solo room',()=>{
    const {r,a,go,row}=playground(true),base=row('power').total
    go({type:'buy',itemId:'shoes-1'})
    expect(r.world.pairProgress).toBeUndefined()
    expect(row('power').equipment).toBeCloseTo(1.8,9)
    expect(row('power').total-base).toBeCloseTo(1.8,9)
    expect(row('power').total).toBe(a.power)
  })
})
