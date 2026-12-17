import {describe,it,expect} from 'vitest'
import {makePair} from '../scripts/balance/sim'
import {applyAction,tick} from '../shared/rpg'
const bench={x:-3.1,y:0,z:0}
function play(){
  const room=makePair(),[a,b]=room.players
  a.pos={...bench};b.pos={...bench,z:-.5};a.energy=10;b.energy=45
  a.fatigue={legs:.6}
  tick(room,room.now)
  const rest=()=>applyAction(room,a.id,{type:'rest'},room.now)
  const step=(ms:number)=>{room.now+=ms;return tick(room,room.now)}
  return {room,a,b,rest,step}
}
describe('staged server rest',()=>{
  it('only credits the seconds spent resting, never press spamming or the other player',()=>{
    const {a,b,rest,step}=play()
    for(let i=0;i<19;i++)expect(rest().ok).toBe(true)
    expect(a.energy).toBe(10);expect(b.energy).toBe(45)
    step(500)
    expect(a.energy).toBeCloseTo(24.625);expect(b.energy).toBe(45)
    expect(a.fatigue.legs).toBeCloseTo(.479)
    const snapshot=a.energy
    expect(rest().ok).toBe(true);expect(a.energy).toBe(snapshot);expect(a.resting).toBeNull()
    step(1000)
    expect(a.energy).toBe(snapshot)
  })
  it('stops at movement and cannot start again from outside the rest zone',()=>{
    const {a,rest,step}=play()
    expect(rest().ok).toBe(true);step(750)
    const before=a.energy
    a.pos.x+=.7
    step(250);expect(a.resting).toBeNull();expect(a.energy-before).toBe(0)
    a.pos.x+=1.3
    expect(rest().ok).toBe(false)
  })
  it('finishes in under four seconds from empty and never overshoots',()=>{
    const {a,rest,step}=play()
    a.energy=0;expect(rest().ok).toBe(true)
    for(let i=0;i<3;i++)step(1000)
    expect(a.energy).toBeCloseTo(87.75);expect(a.resting).not.toBeNull()
    expect(step(1000)).toEqual([{type:'rest',playerId:a.id,message:'Силы восстановлены'}])
    expect(a.energy).toBe(100);expect(a.resting).toBeNull();expect(step(1000)).toEqual([])
  })
})
