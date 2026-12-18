import {describe,it,expect} from 'vitest'
import {makePair} from '../scripts/balance/sim'
import {confirmed} from './rpg5-review/approach'
import {applyAction,MUSCLES,objectPreview,preview,tick,updatePower} from '../shared/rpg'

function player(force=1){
  const room=makePair(),[p,partner]=room.players,start=room.now
  for(const key of MUSCLES)p.stats[key]*=force
  updatePower(p,room.world,start);p.energy=p.maxEnergy
  tick(room,start)
  const action=(exerciseId:number)=>{
    const output=confirmed(room,p,{type:'train',exerciseId},room.now)
    room.now=output.at
    return output.result
  }
  const step=(ms:number)=>{room.now+=ms;return tick(room,room.now)}
  return {room,p,partner,start,action,step}
}

function nonstop(id:number,force:number){
  const {p,action,step}=player(force)
  for(let n=0;n<100;n++){
    if(!action(id).ok)return {reps:n,energy:p.energy}
    step(980)
  }
  return {reps:100,energy:p.energy}
}

describe('personal endurance and meaningful rest',()=>{
  it('uses the same load for stronger and weaker athletes without letting a novice do 50 heavy repeats',()=>{
    const a=player(),b=player(2)
    const heavy=preview(a.p,6,1,a.room.world),heavyStrong=preview(b.p,6,1,b.room.world)
    expect(heavy.weight).toBe(heavyStrong.weight)
    expect(heavy.energy).toBeGreaterThan(heavyStrong.energy)
    expect(heavy.intensity).toBeGreaterThan(1.2)
    const out=nonstop(6,1),adapted=nonstop(6,2),light=nonstop(1,1)
    expect(out.reps).toBeGreaterThanOrEqual(5);expect(out.reps).toBeLessThanOrEqual(12)
    // V2 pays more useful work for a committed hard set. A novice adapts
    // slightly within its first set; neither it nor the practiced athlete is
    // granted extra stamina for micro-taps. The gap still must be meaningful.
    expect(adapted.reps).toBeGreaterThanOrEqual(Math.ceil(out.reps*1.6))
    expect(adapted.reps).toBeGreaterThanOrEqual(15);expect(adapted.reps).toBeLessThanOrEqual(30)
    expect(light.reps).toBeGreaterThan(adapted.reps)
  })
  it('shows distinct costs for loaded increments even before physical input',()=>{
    const {p,room}=player(10)
    const weights=[1,2,3].map(n=>preview(p,6,n as 1|2|3,room.world))
    expect(weights.every(terms=>terms.available)).toBe(true)
    expect(weights.map(t=>t.weight)).toEqual([15,22.5,30])
    expect(weights[0].energy).toBeLessThan(weights[1].energy)
    expect(weights[1].energy).toBeLessThan(weights[2].energy)
  })
  it('recovers server time after exertion without a refund for stopping or a benefit to the other player',()=>{
    const {room,p,partner,start,action,step}=player()
    expect(action(6).ok).toBe(true)
    const spent=p.energy
    expect(spent).toBeLessThan(p.maxEnergy-12)
    const before=partner.energy
    expect(applyAction(room,p.id,{type:'stop'},room.now).ok).toBe(true)
    step(750)
    expect(p.energy).toBe(spent);expect(partner.energy).toBe(before)
    step(1200)
    expect(p.energy).toBe(spent)
    p.pos={x:-3.1,y:0,z:0}
    const beforeRest=p.energy
    const rest=applyAction(room,p.id,{type:'rest'},room.now)
    expect(rest.ok).toBe(true);expect(p.energy).toBe(beforeRest)
    step(1000)
    expect(p.energy-beforeRest).toBeCloseTo(Math.min(29.25,p.maxEnergy-beforeRest))
    for(let i=0;i<6&&p.resting;i++)step(1000)
    expect(p.energy).toBe(p.maxEnergy);expect(p.resting).toBeNull()
    expect(action(6).ok).toBe(true)
  })
  it('provides equal relative load from common strength, separate personal cost and recovery',()=>{
    const {room,p,partner}=player()
    partner.stats.arms=9999;partner.stats.back=9999;partner.stats.legs=9999
    partner.stats.stamina=25
    const base=Object.fromEntries(MUSCLES.map(k=>[k,14/6]))
    Object.assign(room.world,{pairProgress:{base}})
    const a=preview(p,6,1,room.world),b=preview(partner,6,1,room.world)
    expect(a.intensity).toBe(b.intensity)
    expect(a.weight).toBe(b.weight)
    expect(b.energy).toBeLessThan(a.energy)
  })
  it('raises ordinary approach cadence gradually, never the number of taps or allowed interval of a hard lift',()=>{
    const {room,p}=player()
    const first=preview(p,1,1,room.world).cooldown
    const risk=objectPreview(p,2,room.world).risk
    p.totals.reps=3000
    expect(preview(p,1,1,room.world).cooldown).toBeLessThan(first)
    expect(preview(p,1,1,room.world).cooldown).toBeGreaterThanOrEqual(Math.round(first/1.18))
    expect(objectPreview(p,2,room.world).risk).toEqual(risk)
  })
})
