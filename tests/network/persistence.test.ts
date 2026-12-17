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
})
