import { describe,expect,it } from 'vitest'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { RoomStore, recover } from '../../server/persistence'
import { createFixture } from './fixture'

describe('on-disk room protection',()=>{
  it('only loads committed, intact snapshots and never serializes a recovery token',()=>{
    const fixture=createFixture(6)
    try {
      const store=new RoomStore(fixture.saveDir)
      const filename=join(fixture.saveDir,fixture.code+'.ggsave')
      const original=readFileSync(filename,'utf8')
      expect(original).not.toContain(fixture.tickets[0].token)
      const data=store.load(fixture.code)!
      expect(recover(data,fixture.tickets[1].token)?.id).toBe(fixture.tickets[1].id)
      expect(recover(data,fixture.code)).toBeUndefined()
      expect(()=>store.load('..')).toThrow()
      writeFileSync(filename+'.aborted.tmp',original.slice(0,200))
      expect(store.load(fixture.code)).toEqual(data)
      writeFileSync(filename,original.slice(0,-50))
      expect(()=>store.load(fixture.code)).toThrow('целостность')
      expect(readFileSync(filename,'utf8')).toBe(original.slice(0,-50))
    } finally {fixture.cleanup()}
  })
  it('keeps partial series out of every disk snapshot without changing live effort or earned progress',()=>{
    const f=createFixture(1)
    try {
      const store=new RoomStore(f.saveDir), data=store.load(f.code)!
      const [a,b]=data.room.players
      const now=data.room.now
      const taps={count:2,startedAt:now,lastTapAt:now+160,creditAt:now+160,
        expiresAt:now+1920,mustTapBy:now+920}
      const rule={target:4,windowMs:1920,minGapMs:130,maxGapMs:760}
      a.pressSet={...taps,...rule,kind:'train',id:1,load:1,lockOwned:true}
      a.manualStreak=3
      a.stationWeights={1:12};a.energy=43;a.money=290;a.totals.reps=7
      data.slots[a.id].lastSeq=23
      data.room.coop={kind:'carry',phase:'active',objectId:16,hostId:a.id,zone:1,
        startsAt:now,expiresAt:now+90000,progress:.25,target:4,sync:0,
        reps:{[a.id]:1,[b.id]:0},lastRep:{[a.id]:now,[b.id]:0},contestId:0,scores:[],
        origins:{},tapRule:rule,taps:{[a.id]:taps},spottedBy:{[b.id]:true}}
      store.commit(data)
      expect(a.pressSet.count).toBe(2)
      expect(a.manualStreak).toBe(3)
      expect(data.room.coop.taps![a.id].count).toBe(2)
      const restored=store.load(f.code)!, p=restored.room.players[0]
      expect(p.pressSet).toBeUndefined()
      expect(p.manualStreak).toBeUndefined()
      expect(restored.room.coop?.taps).toBeUndefined()
      expect(p.stationWeights).toEqual({1:12})
      expect(p.energy).toBe(43)
      expect(p.money).toBe(290)
      expect(p.totals.reps).toBe(7)
      expect(restored.slots[a.id].lastSeq).toBe(23)
      expect(restored.room.coop?.reps[a.id]).toBe(1)
      expect(restored.room.coop?.spottedBy?.[b.id]).toBe(true)
    } finally {f.cleanup()}
  })
})
