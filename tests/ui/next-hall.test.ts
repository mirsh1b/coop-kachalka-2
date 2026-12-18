import {describe,expect,it} from 'vitest'
import {makePair} from '../../scripts/balance/sim'
import {nextHallButton} from '../../src/ui/coach'

describe('next hall shortcut, not a new allowance',()=>{
  it('waits for the current hall completion and the opened next hall',()=>{
    const room=makePair(),[a]=room.players
    expect(nextHallButton(room,a)).toBe('')
    room.world.unlocked=2
    expect(nextHallButton(room,a)).toBe('')
    room.world.completed=[1]
    expect(nextHallButton(room,a)).toContain('data-do="do:travel:2"')
    room.world.unlocked=1
    expect(nextHallButton(room,a)).toBe('')
  })
  it('never skips an intervening hall and is chosen separately by each player',()=>{
    const room=makePair(),[a,b]=room.players
    room.world.unlocked=3;room.world.completed=[1,2]
    expect(nextHallButton(room,a)).toContain('data-do="do:travel:2"')
    a.zone=3
    expect(nextHallButton(room,a)).toBe('')
    expect(nextHallButton(room,b)).toContain('data-do="do:travel:2"')
    b.zone=0
    expect(nextHallButton(room,b)).toBe('')
  })
  it('does not interrupt a shared result or an ongoing personal set or rest',()=>{
    const room=makePair(),[a]=room.players
    room.world.unlocked=2;room.world.completed=[1]
    room.coop={phase:'won'} as typeof room.coop
    expect(nextHallButton(room,a)).toBe('')
    room.coop=null
    a.resting={startedAt:room.now,x:a.pos.x,z:a.pos.z}
    expect(nextHallButton(room,a)).toBe('')
    a.resting=null
    a.pendingSync={exerciseId:17,load:1,active:true,at:room.now,x:a.pos.x,z:a.pos.z}
    expect(nextHallButton(room,a)).toBe('')
    a.pendingSync=null
    expect(nextHallButton(room,a)).toContain('В следующий зал')
  })
})
