import {describe,it,expect} from 'vitest'
import {applyAction,liftPower,LIFTABLES,objectPreview,tick,ZONES} from '../shared/rpg'
import {makePair,simulate,type Profile} from '../scripts/balance/sim'
import type {RoomState} from '../shared/types'

const exemplars=[38,47,55,59]
function fixture(id=38,ratio=.56){
  const room=makePair(),[p,friend]=room.players, item=LIFTABLES[id-1]
  p.zone=item.zone;friend.zone=item.zone;room.world.unlocked=item.zone
  p.power=item.required*ratio/(liftPower(p,id,room.world)/p.power)
  const start=room.now
  const send=(ms:number)=>applyAction(room,p.id,{type:'strain',objectId:id},start+ms)
  const noPayout=()=>[p.money,p.xp,p.record,p.totals.lifted,p.totals.reps,room.world.teamReps]
  return {room,p,friend,item,start,send,noPayout}
}

describe('late giant objects • higher intensity without grind',()=>{
  it('only puts late solo weights into the long challenge and keeps early and team parameters',()=>{
    expect(LIFTABLES.filter(x=>x.giant)).toHaveLength(19)
    expect(LIFTABLES.filter(x=>x.giant).every(x=>x.zone>=7&&!x.teamOnly)).toBe(true)
    expect(LIFTABLES[0]).toMatchObject({weight:.5,required:1,giant:false})
    expect(LIFTABLES[1]).toMatchObject({weight:1.5,required:9,giant:false})
    expect(LIFTABLES[37]).toMatchObject({weight:270_000,required:6_000_000,giant:true})
    expect(LIFTABLES[38]).toMatchObject({weight:420_000,required:500_000_000,giant:false,teamOnly:true})
    expect(LIFTABLES[59]).toMatchObject({weight:5.972e24,required:1e22,giant:false,teamOnly:true})
    expect(objectPreview(fixture(2).p,2,fixture(2).room.world).risk?.windowMs).toBe(3200)
  })
  it('makes the player click much more without demanding an inhuman rate',()=>{
    for(const id of exemplars){
      for(const ratio of [.56,.69,.83,.99]){
        const {p,room,send,item}=fixture(id,ratio)
        const plan=objectPreview(p,id,room.world).risk!
        expect(plan).toMatchObject({windowMs:8600,maxGapMs:1200})
        expect(plan.target).toBe(Math.round(44+(1-ratio)/.45*16))
        expect((plan.target-1)*140).toBeLessThan(plan.windowMs)
        const result=applyAction(room,p.id,{type:'lift',objectId:id},room.now)
        expect(result.ok).toBe(false)
        expect(send(0).ok).toBe(true)
        const a=p.liftAttempt!
        expect(a.expiresAt-room.now).toBe(8600);expect(a.mustTapBy!-room.now).toBe(1200)
        expect(a.target).toBe(plan.target);expect(item.giant).toBe(true)
      }
    }
  })
  it('credits 60 physical inputs at 7–8 CPS with realistic jitter and only one terminal reward',()=>{
    for(const id of exemplars){
      const {room,p,friend,send,noPayout}=fixture(id),before=noPayout()
      const jitter=[0,-52,37,8,-33,45,-45,15,12,44,0]
      let eventFound=false
      for(let i=0;i<60;i++){
        const reply=send(i*133+jitter[i%jitter.length])
        expect(reply.ok).toBe(true)
        if(i<59)expect(noPayout()).toEqual(before)
        else expect(reply.events.filter(e=>e.type==='lift')).toHaveLength(1)
        eventFound ||= reply.events.some(e=>e.type==='lift')
      }
      expect(eventFound).toBe(true);expect(p.totals.objects[id]).toBe(1);expect(friend.totals.reps).toBe(0)
      expect(p.liftAttempt).toBeNull();expect(send(8000).ok).toBe(false)
      expect(room.world.teamReps).toBe(1)
    }
  })
  it('distinguishes pausing from not pressing enough, never paying failed or held approaches',()=>{
    const slow=fixture(),before=slow.noPayout()
    for(let i=0;i<21;i++)expect(slow.send(i*400).ok).toBe(true)
    expect(slow.send(8600).events[0]).toMatchObject({type:'error'})
    expect(slow.p.liftAttempt).toBeNull()
    expect(slow.noPayout()).toEqual(before)
    const hold=fixture()
    const initial=hold.noPayout()
    hold.send(0)
    expect(tick(hold.room,hold.start+1199)).toEqual([])
    const pause=tick(hold.room,hold.start+1200)
    expect(pause).toHaveLength(1);expect(pause[0].message).toContain('Темп сбит: пауза 1,2 с')
    expect(pause[0].message).toContain('1 из 60')
    expect(hold.send(2999).ok).toBe(false)
    expect(hold.send(3000).ok).toBe(true)
    expect(hold.p.liftAttempt?.taps).toBe(1);expect(hold.noPayout()).toEqual(initial)
    const full=fixture()
    for(let i=0;i<22;i++)full.send(i*390)
    const events=tick(full.room,full.start+8600)
    expect(events[0].message).toContain('за 8,6 с')
    expect(events[0].message).not.toContain('3,2')
  })
  it('every late giant remains liftable normally at the corresponding earned checkpoint, across three complete campaigns',()=>{
    for(const mode of ['beginner','regular','optimizer'] as Profile[]){
      let checked=0
      const result=simulate(mode,2761,{checkpoint(stage,zone,value){
        if(stage!=='beforeGate'||zone<7)return
        const room=JSON.parse(value) as RoomState
        const ids=ZONES[zone-1].objects.filter(id=>LIFTABLES[id-1].giant)
        for(const id of ids){
          for(const [index,p] of room.players.entries()){
            const copy:RoomState=structuredClone(room)
            const actor=copy.players[index]
            actor.energy=actor.maxEnergy;actor.lastRep=0;actor.totals.reps=0
            expect(objectPreview(actor,id,copy.world).risk).toBeNull()
            const lift=applyAction(copy,p.id,{type:'lift',objectId:id},copy.now)
            expect(lift.ok).toBe(true)
            expect(lift.events.find(e=>e.type==='lift')?.amount).toBe(LIFTABLES[id-1].weight)
            checked++
          }
        }
      }})
      expect(result.byZone).toHaveLength(12)
      expect(checked).toBe(38)
    }
  },15000)
})
