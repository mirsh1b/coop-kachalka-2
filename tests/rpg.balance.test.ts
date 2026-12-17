import {describe,it,expect} from 'vitest'
import {simulate,profiles,type Profile} from '../scripts/balance/sim'

describe('full campaign via production reducers, simulated time/positions, not a live playthrough',()=>{
  for(const key of Object.keys(profiles) as Profile[]){
    it('reaches Earth, '+key,()=>{
      const r=simulate(key,2761)
      expect(r.minutes).toBeGreaterThanOrEqual(120)
      expect(r.minutes).toBeLessThanOrEqual(180)
      expect(r.byZone.length).toBe(12)
      expect(r.byZone[0]).toBeGreaterThanOrEqual(8)
      expect(r.byZone[0]).toBeLessThanOrEqual(12)
      expect(r.byZone.every((n,i)=>n>(r.byZone[i-1]??0))).toBe(true)
      expect(r.features.firstRep).toBeLessThan(.5)
      expect(r.features.coop).toBeGreaterThan(1)
      expect(r.features.coop).toBeLessThan(3.2)
      expect(r.features.purchase).toBeLessThan(5)
      expect(r.features.talent).toBeLessThan(25)
      expect(r.features.spec).toBeLessThan(40)
      expect(r.players.every(p=>p.level===100&&p.money>=0&&p.stations===18&&p.talents>0&&p.purchases>0)).toBe(true)
      expect(r.friendship).toBeLessThanOrEqual(30)
      if(key==='regular')expect(r.players.every(p=>p.objects===60)).toBe(true)
    })
  }
})
