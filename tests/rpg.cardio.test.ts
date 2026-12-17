import {describe,it,expect} from 'vitest'
import type {GameAction} from '../shared/types'
import {makePair} from '../scripts/balance/sim'
import {applyAction,cardioSavings,CARDIO_CYCLE_MS,CARDIO_MILESTONE_MS,createPlayerProgress,
  isGameAction,liftPower,modifiers,movement,objectPreview,preview,recoveryPerSecond,tick,
  weightOptions} from '../shared/rpg'
import {cardioAnchor} from '../shared/world/cardio'
import {layout} from '../shared/world/layout'

function setup(){
  const room=makePair(),[p,partner]=room.players
  p.pos={x:cardioAnchor.x,y:0,z:cardioAnchor.z-1.6}
  room.world.nextEvent=Number.MAX_SAFE_INTEGER
  tick(room,room.now)
  const act=(type:GameAction['type'])=>applyAction(room,p.id,{type} as GameAction,room.now)
  const advance=(ms:number)=>{room.now+=ms;return tick(room,room.now)}
  return {room,p,partner,act,advance}
}
function succeed(f:ReturnType<typeof setup>){
  expect(f.act('cardioStep').ok).toBe(true)
  for(let i=1;i<=29;i++){
    const ms=[985,1070,925,1020,1000][i%5]
    // 29 human-spaced steps with some harmless receipt jitter.
    expect(f.advance(ms).filter(e=>e.type==='cardio')).toEqual([])
    expect(f.act('cardioStep').ok).toBe(true)
  }
  const elapsed=f.room.now-f.p.cardio!.startedAt
  const out=f.advance(CARDIO_CYCLE_MS-elapsed).filter(e=>e.type==='cardio')
  expect(out).toHaveLength(1);expect(out[0].amount).toBe(CARDIO_CYCLE_MS)
}

describe('slow personal cardio',()=>{
  it('accepts a timed 30-second set, charges its own energy, never cash/force/team stats',()=>{
    const f=setup(),{p,partner,room,act,advance}=f
    const untouched=()=>({stats:p.stats,money:p.money,xp:p.xp,power:p.power,records:p.record,
      reps:p.totals.reps,team:room.world.teamReps,activity:p.lastActivity,friendship:room.world.friendship})
    const before=structuredClone(untouched())
    expect(act('cardioStart').ok).toBe(true);expect(p.energy).toBe(100)
    expect(p.cardio?.startedAt).toBe(0)
    succeed(f)
    expect(p.energy).toBeCloseTo(83.5,4)
    expect(p.cardioMs).toBe(CARDIO_CYCLE_MS);expect(p.cardio?.startedAt).toBe(0)
    expect(untouched()).toEqual(before)
    expect(partner.cardioMs??0).toBe(0);expect(partner.energy).toBe(100)
    const saved=p.cardioMs
    expect(advance(1).filter(e=>e.type==='cardio')).toEqual([]);expect(p.cardioMs).toBe(saved)
  })
  it('cannot accelerate from duplicate start, repeated same-time taps, or a pause',()=>{
    const f=setup(),{p,act,advance}=f
    expect(act('cardioStart').ok).toBe(true)
    const expiry=p.cardio?.activeUntil
    advance(3000);expect(act('cardioStart').ok).toBe(false);expect(p.cardio?.activeUntil).toBe(expiry)
    expect(act('cardioStep').ok).toBe(true)
    const until=p.cardio?.expiresAt
    for(let i=0;i<100;i++)expect(act('cardioStep').ok).toBe(true)
    expect(act('cardioStart').ok).toBe(false)
    expect(p.cardio?.expiresAt).toBe(until);expect(p.cardio?.taps).toBe(1)
    expect(advance(1700).find(e=>e.type==='cardio')?.amount).toBeUndefined()
    expect(p.cardio).toBeNull();expect(p.cardioMs??0).toBe(0)
    advance(26000);expect(p.cardioMs??0).toBe(0)
  })
  it('only credits completed work at the station and retains banked training on each cancellation',()=>{
    const f=setup(),{p,act,advance}=f
    expect(layout(1).filter(a=>a.kind==='cardio')).toEqual([cardioAnchor])
    expect(layout(2).some(a=>a.kind==='cardio')).toBe(false)
    p.cardioMs=CARDIO_CYCLE_MS
    expect(act('cardioStart').ok).toBe(true);expect(act('cardioStep').ok).toBe(true)
    p.pos.x+=.75
    expect(advance(250).filter(e=>e.type==='cardio')).toHaveLength(1);expect(p.cardio).toBeNull()
    p.pos={...p.pos,x:cardioAnchor.x+6}
    expect(act('cardioStart').ok).toBe(false)
    p.pos={...p.pos,x:cardioAnchor.x};p.pos.y=.4
    expect(act('cardioStart').ok).toBe(false)
    p.pos.y=0;p.energy=12
    expect(act('cardioStart').ok).toBe(false)
    p.energy=100
    expect(act('cardioStart').ok).toBe(true);expect(act('cardioStep').ok).toBe(true)
    expect(act('cardioStop').ok).toBe(true)
    expect(p.cardio).toBeNull();expect(p.cardioMs).toBe(CARDIO_CYCLE_MS)
  })
  it('requires 24 active minutes for one percent; banked history is personal and unrelated to gates or recovery',()=>{
    const f=setup(),{p,partner,room,act}=f
    const baselines={
      exercise:preview(p,6,1,room.world), formal:preview(p,6,1,room.world,false),
      run:movement(p,room.world), reserve:p.maxEnergy, power:liftPower(p,2,room.world),
      force:weightOptions(p,4,room.world), recovery:recoveryPerSecond(p,modifiers(p,room.world),room.world.eventId),
      risk:objectPreview(p,2,room.world)
    }
    const before=CARDIO_MILESTONE_MS-CARDIO_CYCLE_MS
    p.cardioMs=before;expect(cardioSavings(p)).toBeLessThan(.01)
    expect(act('cardioStart').ok).toBe(true);succeed(f)
    expect(p.cardioMs).toBe(CARDIO_MILESTONE_MS);expect(cardioSavings(p)).toBeCloseTo(.01,9)
    expect(cardioSavings(partner)).toBe(0)
    const after=preview(p,6,1,room.world)
    expect(after.energy).toBeCloseTo(baselines.exercise.energy*.99,1)
    expect(after.weight).toBe(baselines.exercise.weight);expect(after.cooldown).toBe(baselines.exercise.cooldown)
    expect(preview(p,6,1,room.world,false)).toEqual(baselines.formal)
    expect(objectPreview(p,2,room.world)).toEqual(baselines.risk)
    expect(movement(p,room.world)).toEqual(baselines.run);expect(p.maxEnergy).toBe(baselines.reserve)
    expect(liftPower(p,2,room.world)).toBe(baselines.power)
    expect(weightOptions(p,4,room.world)).toEqual(baselines.force)
    expect(recoveryPerSecond(p,modifiers(p,room.world),room.world.eventId)).toBe(baselines.recovery)
    const legacy={...createPlayerProgress(),cardioMs:undefined}
    expect(cardioSavings(legacy)).toBe(0)
  })
  it('validates compact requests with no claimed progress or time, and clears on accepted coop',()=>{
    for(const type of ['cardioStart','cardioStep','cardioStop']){
      expect(isGameAction({type})).toBe(true)
      for(const field of ['ms','startedAt','taps','amount','stamina','finished'])
        expect(isGameAction({type,[field]:24000})).toBe(false)
    }
    const f=setup(),{room,partner,p,act}=f
    expect(act('cardioStart').ok).toBe(true)
    partner.pos={...p.pos,x:p.pos.x+1.5}
    expect(applyAction(room,partner.id,{type:'invite',objectId:1},room.now).ok).toBe(true)
    expect(p.cardio).not.toBeNull() // an unaccepted invitation cannot throw away the individual's time
    expect(act('accept').ok).toBe(true)
    expect(p.cardio).toBeNull()
    expect(act('cardioStart').ok).toBe(false)
  })
})
