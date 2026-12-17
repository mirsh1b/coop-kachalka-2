import {describe,it,expect} from 'vitest'
import {makePair} from '../scripts/balance/sim'
import {applyAction,personalTrainingProgress,preview,tick,objectPreview,liftPower,weightOptions,createPlayerProgress} from '../shared/rpg'
import {movePlayer} from '../server/input'
import {settlePair} from '../shared/rpg/pair'
import type {SaveData} from '../shared/types'
const bench={x:-3.1,y:0,z:0}

describe('personal technique and explicit recovery only',()=>{
  it('current/next personal stats are real and never widen the shared weight or risk tempo',()=>{
    const room=makePair(),[a,b]=room.players,data:SaveData={version:1,room,slots:{}}
    settlePair(data);const before=structuredClone(room)
    const min=personalTrainingProgress(a,room.world),risk=objectPreview(a,2,room.world).risk
    const base=weightOptions(a,4,room.world),power=liftPower(a,2,room.world)
    a.stats.speed=16;a.stats.stamina=16;a.totals.reps=220
    settlePair(data,before,{type:'stop'},a.id)
    const left=personalTrainingProgress(a,room.world),right=personalTrainingProgress(b,room.world)
    expect(a.power).toBe(b.power)
    expect(left.runMps).toBeGreaterThan(right.runMps)
    expect(left.approachMs).toBeLessThan(right.approachMs)
    expect(left.recoveryPerSecond).toBeGreaterThan(right.recoveryPerSecond)
    expect(left.speedAtPlus10PctMps).toBeGreaterThan(left.runMps)
    expect(left.restAtPlus10PctPerSecond).toBeGreaterThan(left.restBasePerSecond)
    expect(left.nextApproachAtReps).toBeGreaterThan(a.totals.reps)
    const probe={...a,totals:{...a.totals,reps:left.nextApproachAtReps!}}
    expect(preview(probe,1,1,room.world).cooldown).toBeLessThan(left.approachMs)
    probe.totals.reps--;expect(preview(probe,1,1,room.world).cooldown).toBe(left.approachMs)
    expect(preview(b,1,1,room.world).cooldown).toBe(min.approachMs)
    expect(liftPower(a,2,room.world)).toBe(power)
    expect(weightOptions(a,4,room.world)).toEqual(base)
    expect(objectPreview(a,2,room.world).risk).toEqual(risk)
  })
  it('zero energy can still walk to a valid station, even under the recovery event, and only E starts recovery',()=>{
    const room=makePair(),[a,b]=room.players;a.energy=0;b.energy=26
    a.pos={x:-1,y:0,z:0}
    room.world.eventId=12;room.world.eventUntil=120000;room.world.nextEvent=200000
    tick(room,room.now);room.now+=5000;tick(room,room.now)
    expect(a.energy).toBe(0);expect(b.energy).toBe(26)
    expect(movePlayer(room,a,{zone:1,pos:bench,yaw:0,anim:'walk'},360)).toBe(true)
    room.now+=2000;tick(room,room.now);expect(a.energy).toBe(0)
    expect(applyAction(room,a.id,{type:'rest'},room.now).ok).toBe(true)
    expect(a.energy).toBe(0)
    room.now+=500;tick(room,room.now);expect(a.energy).toBeGreaterThan(0);expect(b.energy).toBe(26)
    expect(applyAction(room,a.id,{type:'rest'},room.now).ok).toBe(true)
    const received=a.energy
    room.now+=5000;tick(room,room.now);expect(a.energy).toBe(received)
  })
  it('never restores instantly, does not stack per recipient, and helps only time actually spent resting',()=>{
    const room=makePair(),[a,b]=room.players
    a.pos={...bench};b.pos={...bench,z:.6};a.energy=0;b.energy=23
    tick(room,room.now)
    expect(applyAction(room,b.id,{type:'share'},room.now).ok).toBe(false)
    expect(applyAction(room,a.id,{type:'rest'},room.now).ok).toBe(true)
    room.now+=200
    expect(applyAction(room,b.id,{type:'share'},room.now).ok).toBe(true)
    expect(a.energy).toBe(0);expect(b.energy).toBe(19)
    expect(applyAction(room,b.id,{type:'share'},room.now).ok).toBe(false)
    room.now+=300;tick(room,room.now)
    expect(a.energy).toBeCloseTo(29.25*(.5+.30*.25));expect(b.energy).toBe(19)
    expect(applyAction(room,a.id,{type:'rest'},room.now).ok).toBe(true)
    expect(a.restAssistUntil).toBe(0)
    const receipt=a.energy
    room.now+=5000;tick(room,room.now)
    expect(a.energy).toBe(receipt);expect(b.energy).toBe(19)
  })
  it('old saves keep their stored energy without requiring new fields',()=>{
    const old=createPlayerProgress();delete old.restAssistFrom;delete old.restAssistUntil;delete old.cardioMs
    old.energy=7
    const room=makePair(),a=room.players[0];Object.assign(a,JSON.parse(JSON.stringify(old)))
    tick(room,room.now);room.now+=60_000;tick(room,room.now)
    expect(a.energy).toBe(7)
  })
})
