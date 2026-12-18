import {describe,expect,it} from 'vitest'
import {makePair} from '../scripts/balance/sim'
import {applyAction,challengeHint,cooperativeRequirement,teamPower,ZONES} from '../shared/rpg'
import {settlePair} from '../shared/rpg/pair'

function goal(zone:number,missing:number){
  const r=makePair(),z=ZONES[zone-1]
  r.world.unlocked=zone;r.world.teamReps=8
  const physical=((z.required-missing)/2-2)/4
  for(const p of r.players){p.zone=zone;Object.assign(p.stats,{arms:physical,legs:physical,chest:physical,back:physical,stamina:1,speed:1})}
  settlePair({version:1,room:r,slots:{}})
  const read=()=>cooperativeRequirement(r,z.challenge)
  const invite=()=>applyAction(r,r.players[0].id,{type:'invite',objectId:z.challenge},r.now)
  return {r,z,read,invite}
}

describe('co-op strength hints never round a locked threshold into apparent completion',()=>{
  it('explains the genuine missing 0.04, using the same wording on the goal and denied invitation',()=>{
    const {r,read,invite}=goal(1,.04)
    expect(teamPower(r)).toBeCloseTo(179.96,9)
    const text='Мощь команды • не хватает 0,04 до 180'
    expect(read()).toBe(text);expect(challengeHint(r)).toBe(text)
    expect(invite()).toMatchObject({ok:false,message:text,events:[]})
    expect(r.coop).toBeNull()
  })
  it('prints a nonzero deficit when two compact lower-gym or large-unit labels would coincide',()=>{
    const near=goal(1,.0001), high=goal(2,.2)
    expect(near.read()).toBe('Мощь команды • чуть не хватает до 180')
    expect(near.invite().ok).toBe(false)
    expect(high.read()).toBe('Мощь команды • не хватает 0,2 до 1,3K')
    expect(high.invite().ok).toBe(false)
  })
  it('does not alter ordinary far-away copy or the exact admission threshold',()=>{
    const far=goal(1,102),exact=goal(1,0)
    expect(far.read()).toBe('Мощь команды 78 / 180')
    expect(far.invite().ok).toBe(false)
    expect(teamPower(exact.r)).toBe(180)
    expect(challengeHint(exact.r)).toBe(exact.z.goal)
    expect(exact.read()).toBe('');expect(exact.invite().ok).toBe(true)
  })
})
