import {describe,expect,it} from 'vitest'
import {makePair} from '../scripts/balance/sim'
import {applyAction,preview,updatePower,weightOptions} from '../shared/rpg'
import {stationAdvice} from '../shared/rpg/station-coach'

function athletes(){
  const room=makePair(),[a,b]=room.players
  for(const p of room.players){p.stats.arms=16;p.stats.chest=16;p.stats.back=16;updatePower(p,room.world);p.energy=p.maxEnergy}
  return {room,a,b}
}
describe('station coach • two actionable load choices, not progression mutations',()=>{
  it('recommends an actually selectable working weight and a distinct manual effort',()=>{
    const {room,a}=athletes(),before=structuredClone(a),w=room.world
    const choices=stationAdvice(a,4,w,weightOptions(a,4,w))
    expect(a).toEqual(before)
    expect(choices.state).toBe('ready')
    const light=choices.control!,heavy=choices.challenge!
    expect(light.kg).toBeLessThan(heavy.kg)
    expect(light.estimatedSets).toBeGreaterThan(heavy.estimatedSets!)
    expect(heavy.taps).toBeGreaterThanOrEqual(3)
    for(const advice of [light,heavy]){
      const result=applyAction(room,a.id,{type:'setWeight',exerciseId:4,weight:advice.kg},room.now)
      expect(result.ok).toBe(true)
      const info=preview(a,4,1,w)
      expect(info.available).toBe(true)
      expect(info.weight).toBe(advice.kg)
      expect(info.energy).toBe(advice.energy)
      expect(info.pressRule?.target??1).toBe(advice.taps)
    }
  })
  it('guides to the rest zone instead of selling a set with no personal energy',()=>{
    const {room,a,b}=athletes()
    const first=stationAdvice(a,4,room.world)
    a.energy=0
    expect(stationAdvice(a,4,room.world)).toEqual({state:'rest',control:null,challenge:null})
    expect(stationAdvice(b,4,room.world)).toEqual(first)
    a.energy=a.maxEnergy;a.weightStation=4;a.weightLocked=true
    expect(stationAdvice(a,4,room.world)).toEqual({state:'locked',control:null,challenge:null})
    a.weightLocked=false;a.zone=2
    expect(stationAdvice(a,4,room.world)).toEqual({state:'unavailable',control:null,challenge:null})
  })
  it('handles single options and the explicit temporary free-energy event without duplicate cards or division by zero',()=>{
    const room=makePair(),[a]=room.players
    const before=stationAdvice(a,1,room.world)
    expect(before.state).toBe('ready')
    expect(before.control?.kg).toBe(.5)
    expect(before.challenge).toBeNull()
    a.energy=0;room.world.eventId=6
    const free=stationAdvice(a,1,room.world)
    expect(free.state).toBe('ready')
    expect(free.control).toEqual({kg:.5,energy:0,taps:1,estimatedSets:null})
  })
  it('does not assume a player can reach a high number just because the available step window is small',()=>{
    const {room,a}=athletes()
    a.zone=10;room.world.unlocked=10
    for(const key of ['arms','chest','back'] as const)a.stats[key]=1e23
    updatePower(a,room.world)
    const rec=stationAdvice(a,4,room.world)
    expect(rec.state).toBe('ready')
    for(const setting of [rec.control,rec.challenge].filter(x=>x!==null)){
      expect(Number.isFinite(setting.kg)&&setting.kg>0).toBe(true)
      const legal=weightOptions(a,4,room.world,setting.kg)
      expect(legal.options.some(o=>o.kg===setting.kg&&o.available)).toBe(true)
    }
  })
})
