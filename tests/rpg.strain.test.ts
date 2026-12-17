import {describe,it,expect} from 'vitest'
import {makePair} from '../scripts/balance/sim'
import {applyAction,isGameAction,objectPreview,tick,liftPower,LIFTABLES} from '../shared/rpg'
import {validateDistance} from '../server/input'
import {layout} from '../shared/world/layout'
import type {GameAction,PlayerState} from '../shared/types'

function setup(){
  const room=makePair(),[p,q]=room.players, start=room.now
  const send=(a:GameAction,ms=0,who=p)=>applyAction(room,who.id,a,start+ms)
  const tap=(ms:number,id=2,who=p)=>send({type:'strain',objectId:id},ms,who)
  const baseline=(v:PlayerState=p)=>({money:v.money,xp:v.xp,reps:v.totals.reps,objects:{...v.totals.objects},record:v.record,team:room.world.teamReps})
  return {room,p,q,send,tap,start,baseline}
}
describe('early lift • deterministic solo effort',()=>{
  it('previews normal, risky, too-heavy and team-only without altering normal lift thresholds',()=>{
    const {room,p,send}=setup()
    expect(objectPreview(p,1,room.world).risk).toBeNull()
    expect(objectPreview(p,2,room.world).risk).toMatchObject({target:22,windowMs:3200,minGapMs:75})
    expect(objectPreview(p,3,room.world).risk).toBeNull()
    p.power=1000
    expect(objectPreview(p,16,room.world).risk).toBeNull()
    p.power=6
    expect(send({type:'lift',objectId:2,active:true}).ok).toBe(false)
    expect(send({type:'lift',objectId:1}).ok).toBe(true)
    expect(p.totals.objects).toEqual({1:1})
  })
  it('requires steadily more taps farther below normal strength on early and late-game equipment',()=>{
    const {p,room}=setup()
    for(const id of [2,35,59]){
      const targets:number[]=[]
      // Calibrate power directly here to test the full scaling curve, even on huge weights.
      const object=LIFTABLES[id-1], base=liftPower(p,id,room.world)/p.power
      for(const ratio of [.56,.65,.76,.88,.99]){
        p.power=object.required*ratio/base
        const plan=objectPreview(p,id,room.world).risk
        expect(plan).not.toBeNull();targets.push(plan!.target)
        expect((plan!.target-1)*125).toBeLessThan(plan!.windowMs) // 8 CPS can succeed
      }
      expect(targets).toEqual([...targets].sort((a,b)=>b-a))
      expect(new Set(targets).size).toBe(5)
      p.power=object.required*1.01/base;expect(objectPreview(p,id,room.world).risk).toBeNull()
      p.power=object.required*.5/base;expect(objectPreview(p,id,room.world).risk).toBeNull()
    }
  })
  it('receives a short burst at normal human cadence and awards once only to the lifting player',()=>{
    const {room,p,q,baseline,tap}=setup(),initial=baseline()
    for(let i=0;i<21;i++){
      const r=tap(138*i);expect(r.ok).toBe(true);expect(r.events).toEqual([])
      expect(baseline()).toEqual(initial)
    }
    const result=tap(138*21);expect(result.ok).toBe(true)
    expect(result.events.filter(e=>e.type==='lift')).toHaveLength(1)
    expect(p.totals.objects[2]).toBe(1);expect(p.totals.reps).toBe(1);expect(q.totals.reps).toBe(0)
    expect(p.money).toBeGreaterThan(0);expect(p.xp).toBeGreaterThan(0)
    expect(room.world.teamReps).toBe(1);expect(p.liftAttempt).toBeNull()
    expect(tap(138*21+80).ok).toBe(false);expect(p.totals.reps).toBe(1)
  })
  it('times out a held/single click without reward, energy or stale progress and offers a retry',()=>{
    const {room,p,tap,start,baseline}=setup(),initial=baseline()
    expect(tap(0).ok).toBe(true)
    const result=tick(room,start+3200)
    expect(result).toHaveLength(1);expect(result[0]).toMatchObject({type:'error',playerId:p.id,objectId:2})
    expect(result[0].message).toContain('1 из 22')
    expect(baseline()).toEqual(initial);expect(p.energy).toBe(100)
    expect(tap(4999).ok).toBe(false)
    expect(tap(5000).ok).toBe(true);expect(p.liftAttempt?.taps).toBe(1)
    expect(tick(room,start+5300)).toEqual([])
  })
  it('slow taps miss, a packet burst at one timestamp cannot fill the meter, and exact expiry never pays',()=>{
    const {p,baseline,tap}=setup(),initial=baseline()
    for(let i=0;i<100;i++)tap(0)
    expect(p.liftAttempt?.taps).toBe(1)
    for(let i=1;i<=7;i++)tap(i*400)
    expect(p.liftAttempt?.taps).toBe(8)
    expect(tap(3200).events[0]).toMatchObject({type:'error'})
    expect(baseline()).toEqual(initial)
  })
  it('never punishes faster manual taps near the rate ceiling and never banks an idle burst',()=>{
    for(const period of [125,90,76,74,60]){
      const {room,p,tap}=setup(),goal=objectPreview(p,2,room.world).risk!.target
      let finish=0,steps=0
      for(let ms=0;ms<3200&&!finish;ms+=period){steps++;if(tap(ms).events.some(e=>e.type==='lift'))finish=ms}
      expect(finish,period+' ms').toBeGreaterThan(0);expect(steps).toBeGreaterThanOrEqual(goal)
      expect(finish,period+' ms').toBeLessThanOrEqual(2700)
    }
    const {p,tap}=setup()
    tap(0);for(let n=0;n<40;n++)tap(1200)
    expect(p.liftAttempt?.taps).toBe(3) // first tap + at most two credited after jitter
  })
  it('uses only receipts and proximity, never client-specified count, effort, clock, or success',()=>{
    const {p,room,tap}=setup()
    expect(isGameAction({type:'strain',objectId:2})).toBe(true)
    for(const field of ['startedAt','elapsed','taps','success','active','target'])expect(isGameAction({type:'strain',objectId:2,[field]:22})).toBe(false)
    expect(isGameAction({type:'strain',objectId:61})).toBe(false)
    expect(validateDistance(room,p,{type:'strain',objectId:2})).toMatch(/Подойди/)
    const anchor=layout(1).find(x=>x.kind==='lift'&&x.id==='2')!
    p.pos={x:anchor.x-1.1,y:0,z:anchor.z};expect(validateDistance(room,p,{type:'strain',objectId:2})).toBeUndefined()
    expect(tap(0,3).ok).toBe(false);expect(tap(0,16).ok).toBe(false);expect(tap(0,6).ok).toBe(false)
    p.energy=0;expect(tap(0).ok).toBe(false)
  })
  it('won’t combine taps from two players, objects, exercise reps or cancelled attempts',()=>{
    const {p,q,tap,send}=setup()
    for(let i=0;i<8;i++){tap(i*110);tap(i*110,2,q)}
    expect(p.liftAttempt?.taps).toBe(8);expect(q.liftAttempt?.taps).toBe(8)
    expect(tap(980,1).ok).toBe(false);expect(p.liftAttempt?.taps).toBe(8)
    expect(send({type:'stop'},990).ok).toBe(true);expect(p.liftAttempt).toBeNull()
    expect(tap(1090).ok).toBe(true);expect(p.liftAttempt?.taps).toBe(1)
    expect(send({type:'train',exerciseId:1},1300,q).ok).toBe(true);expect(q.liftAttempt).toBeNull()
    expect(q.totals.objects[2]).toBeUndefined()
  })
  it('cannot bypass a cooperative gate, and partial solo taps clear when a team challenge begins',()=>{
    const {p,q,room,tap,send}=setup()
    tap(0);tap(0,2,q)
    expect(send({type:'invite',objectId:1},600).ok).toBe(true)
    expect(p.liftAttempt).toBeNull();expect(q.liftAttempt).toBeNull()
    expect(room.coop).not.toBeNull();expect(tap(700).ok).toBe(false)
  })
})
