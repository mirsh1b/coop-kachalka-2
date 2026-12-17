import {describe,it,expect} from 'vitest'
import type {RoomState} from '../shared/types'
import {ZONES} from '../shared/rpg'
import {simulate,profiles,type Profile} from '../scripts/balance/sim'

describe('full campaign via production reducers, simulated time/positions, not a live playthrough',()=>{
  for(const key of Object.keys(profiles) as Profile[]){
    it('reaches Earth, '+key,()=>{
      const stages:string[]=[]
      const r=simulate(key,2761,{checkpoint:(stage,zone,json)=>{
        const saved:RoomState=JSON.parse(json)
        const cleared=stage==='beforeGate'?zone-1:zone
        stages.push(stage)
        expect(saved.coop).toBeNull()
        expect(saved.world.completed).toEqual(ZONES.slice(0,cleared).map(z=>z.id))
        expect(saved.world.unlocked).toBe(Math.min(12,cleared+1))
        expect(saved.world.won).toBe(cleared===12)
        for(const p of saved.players){
          expect(p.zone).toBe(zone)
          expect(p.money).toBeGreaterThanOrEqual(0)
          expect(p.energy).toBeGreaterThanOrEqual(0)
          expect(p.energy).toBeLessThanOrEqual(p.maxEnergy)
          expect(new Set(p.inventory).size).toBe(p.inventory.length)
          expect(new Set(p.quests.completed).size).toBe(p.quests.completed.length)
          expect(new Set(p.achievements).size).toBe(p.achievements.length)
          expect(Object.values(p.stats).every(Number.isFinite)).toBe(true)
          expect(p.totals.objects[ZONES[zone-1].challenge]??0).toBe(Number(cleared===zone))
        }
      }})
      expect(stages).toEqual([...ZONES.flatMap(()=>['beforeGate','afterGate']),'postgame'])
      expect(r.minutes).toBeGreaterThanOrEqual(key==='optimizer'?95:105)
      expect(r.minutes).toBeLessThanOrEqual(key==='beginner'?150:140)
      expect(r.restStops).toBeGreaterThan(120)
      expect(r.byZone.length).toBe(12)
      expect(r.byZone[0]).toBeGreaterThanOrEqual(7.5)
      expect(r.byZone[0]).toBeLessThanOrEqual(12)
      expect(r.byZone.every((n,i)=>n>(r.byZone[i-1]??0))).toBe(true)
      expect(r.features.firstRep).toBeLessThan(.5)
      expect(r.features.coop).toBeGreaterThan(1)
      expect(r.features.coop).toBeLessThan(3.6)
      expect(r.features.purchase).toBeLessThan(5)
      expect(r.features.talent).toBeLessThan(25)
      expect(r.features.spec).toBeLessThan(40)
      expect(r.players.every(p=>p.level===100&&p.money>=0&&p.stations===18&&p.talents>0&&p.purchases>0)).toBe(true)
      expect(r.friendship).toBeLessThanOrEqual(30)
      if(key==='regular')expect(r.players.every(p=>p.objects===60)).toBe(true)
    })
  }
})
