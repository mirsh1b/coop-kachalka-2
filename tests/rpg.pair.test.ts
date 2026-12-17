import {describe,it,expect} from 'vitest'
import {createFixture} from './network/fixture'
import {RoomStore} from '../server/persistence'
import {createPlayerProgress,createRoomProgress,LIFTABLES,liftPower,updatePower,teamPower,weightOptions,TALENTS,movement,applyAction} from '../shared/rpg'
import {settlePair} from '../shared/rpg/pair'
import type {SaveData} from '../shared/types'
function fresh(){
 const f=createFixture(),s=new RoomStore(f.saveDir).load(f.code)!; f.cleanup()
 s.room.world=createRoomProgress()
 s.room.players.forEach(p=>{Object.assign(p,createPlayerProgress(),{online:true,ready:true})})
 return s
}
const act=(d:SaveData,id:number,action:Parameters<typeof applyAction>[2])=>{
 const r=d.room,b=structuredClone(r),p=r.players[id];r.now+=1100
 const result=applyAction(r,p.id,action,r.now)
 if(result.ok)settlePair(d,b,action,p.id)
 return result
}
describe('one cooperative progression, personal physiology and real save upgrade',()=>{
 it('migrates the best real load without adding asymmetric profiles, preserves identity, data and thresholds',()=>{
   const s=fresh(),r=s.room,[a,b]=r.players
   a.stats.arms=63;b.stats.legs=38;b.stats.back=45;b.stats.stamina=20
   a.level=19;a.xp=70;a.talentPoints=9;b.level=21;b.xp=12;b.money=333
   a.talents={[TALENTS[0].id]:1};b.talents={[TALENTS[10].id]:1}
   r.players.forEach(p=>updatePower(p,r.world));const prev=structuredClone(r)
   const past=LIFTABLES.map(o=>Math.max(...r.players.map(p=>liftPower(p,o.id,r.world))))
   settlePair(s);expect(a.power).toBe(b.power);expect(a.power).toBeGreaterThanOrEqual(Math.max(...prev.players.map(p=>p.power)))
   expect(a.power).toBeLessThan(prev.players.reduce((n,p)=>p.power+n,0))
   LIFTABLES.forEach((o,j)=>{expect(liftPower(a,o.id,r.world)+1e-8).toBeGreaterThanOrEqual(past[j]);expect(liftPower(a,o.id,r.world)).toBe(liftPower(b,o.id,r.world))})
   expect(a.level).toBe(21);expect(a.xp).toBe(12);expect(a.talents).toEqual(b.talents)
   expect(s.pairLegacy![a.id]).toMatchObject({level:19,xp:70,talentPoints:9})
   expect('pairLegacy' in s.room).toBe(false)
   expect(r.players.map(p=>p.stats)).toEqual(prev.players.map(p=>p.stats));expect(a.money).toBe(0);expect(b.money).toBe(333)
   const cut=structuredClone(s);settlePair(s);expect(s).toEqual(cut)
 })
 it('one rep raises strength and XP for both, not the idle player’s wallet, anatomy, stamina or diary',()=>{
   const s=fresh(),r=s.room,[a,b]=r.players;settlePair(s);const original=a.power
   expect(act(s,0,{type:'train',exerciseId:1,load:1}).ok).toBe(true)
   expect(a.power).toBeGreaterThan(original);expect(b.power).toBe(a.power);expect(a.xp).toBeGreaterThan(0);expect(a.xp).toBe(b.xp)
   expect(a.stats.arms).toBeGreaterThan(b.stats.arms);expect(b.stats.arms).toBe(1);expect(b.totals.reps).toBe(0)
   expect(a.money).toBeGreaterThan(0);expect(b.money).toBe(0);expect(a.energy).toBeLessThan(b.energy)
   // Physiology cannot silently push one teammate over a solo or risky equipment threshold.
   const before=structuredClone(r);b.stats.speed=1e12;b.stats.stamina=1e10
   settlePair(s,before);expect(movement(b,r.world).speed).toBeGreaterThan(movement(a,r.world).speed)
   expect(a.power).toBe(before.players[0].power);expect(a.power).toBe(b.power)
   expect(liftPower(a,2,r.world)).toBe(liftPower(b,2,r.world))
   const onlyOne=structuredClone(r);b.online=false;settlePair(s,onlyOne);expect(a.power).toBe(b.power)
 })
 it('future shared work also raises the gate earned by the other whole legacy body without overwriting it',()=>{
   const s=fresh(),r=s.room,[a,b]=r.players
   a.stats.legs=200;b.stats.arms=b.stats.back=b.stats.chest=16
   settlePair(s);const kg=weightOptions(a,4,r.world).maxKg,raw=structuredClone(r.world.pairProgress!.legacy)
   const before=structuredClone(r);for(const k of ['arms','back','chest'] as const)a.stats[k]+=4
   settlePair(s,before,{type:'train',exerciseId:4},a.id)
   const next=weightOptions(a,4,r.world).maxKg;expect(next).toBeGreaterThan(kg)
   expect(weightOptions(b,4,r.world).maxKg).toBe(next)
   expect(r.world.pairProgress!.legacy).toEqual(raw);expect(b.stats.chest).toBe(16)
   settlePair(s);expect(weightOptions(a,4,r.world).maxKg).toBe(next)
 })
 it('a migrated veteran shares a solo gate but does not become two veterans for team thresholds',()=>{
   const s=fresh(),r=s.room,[a,b]=r.players;a.stats.arms=90
   for(const p of r.players)updatePower(p,r.world)
   const sum=teamPower(r),solo=Math.max(a.power,b.power),o=LIFTABLES[0]
   const duoLift=r.players.reduce((n,p)=>n+liftPower(p,o.id,r.world),0)
   settlePair(s);expect(a.power).toBe(solo);expect(b.power).toBe(solo)
   expect(teamPower(r)).toBeCloseTo(sum);expect(teamPower(r)).toBeLessThan(2*solo)
   expect(r.world.pairProgress!.combinedLiftScores?.[o.muscles.join(',')]).toBeCloseTo(duoLift)
   const cut=structuredClone(s);settlePair(cut);expect(teamPower(cut.room)).toBeCloseTo(sum)
   const old=structuredClone(cut.room);cut.room.players[1].stats.arms+=4
   settlePair(cut,old,{type:'train',exerciseId:1},b.id);expect(teamPower(cut.room)).toBeCloseTo(sum+4)
 })
 it('grants each XP milestone only once and a talent purchase/reset is a single shared expenditure',()=>{
   const s=fresh(),r=s.room,[a,b]=r.players;a.level=b.level=10;a.talentPoints=4;b.talentPoints=2
   a.money=b.money=10000;settlePair(s);const talent=TALENTS.find(t=>!t.requires)!
   expect(act(s,1,{type:'talent',talentId:talent.id}).ok).toBe(true)
   expect(a.talents[talent.id]).toBe(1);expect(b.talents[talent.id]).toBe(1)
   expect(a.talentPoints).toBe(4-talent.cost);expect(b.talentPoints).toBe(a.talentPoints)
   const walletBefore=b.money
   expect(act(s,0,{type:'resetTalents'}).ok).toBe(true)
   expect(a.talents).toEqual({});expect(b.talents).toEqual({});expect(a.talentPoints).toBe(4);expect(b.talentPoints).toBe(4)
   expect(a.money).toBeLessThan(10000);expect(b.money).toBe(walletBefore)
   const prior=structuredClone(r);a.level=b.level=11;a.xp=b.xp=9
   settlePair(s,prior);expect(a.talentPoints).toBe(5);expect(b.talentPoints).toBe(5)
 })
 it('shares each specialization unlock once without changing the other active style',()=>{
   const s=fresh(),r=s.room,[a,b]=r.players;r.world.unlocked=3
   a.level=b.level=15;a.spec='runner';b.spec='builder';a.money=b.money=100000
   settlePair(s);expect(r.world.pairProgress?.specializations?.sort()).toEqual(['builder','runner'])
   expect(act(s,0,{type:'specialize',spec:'builder'}).ok).toBe(true)
   expect(a.money).toBeGreaterThanOrEqual(100000);expect(b.spec).toBe('builder')
   const aBefore=a.money;expect(act(s,0,{type:'specialize',spec:'lifter'}).ok).toBe(true)
   expect(a.money).toBeLessThan(aBefore);expect(b.spec).toBe('builder')
   const bBefore=b.money;expect(act(s,1,{type:'specialize',spec:'lifter'}).ok).toBe(true)
   expect(b.money).toBeGreaterThanOrEqual(bBefore);expect(a.power).toBe(b.power)
 })
 it('legacy refund is capped to one account and a lone profile is unchanged',()=>{
   const s=fresh(),[a,b]=s.room.players,t=TALENTS.filter(x=>!x.requires)
   a.talents={[t[0].id]:1};b.talents={[t[1].id]:1};a.money=1e5
   const earned=Math.max(t[0].cost,t[1].cost);settlePair(s)
   expect(act(s,0,{type:'resetTalents'}).ok).toBe(true)
   expect(a.talentPoints).toBe(earned);expect(b.talentPoints).toBe(earned)
   const single=fresh();single.room.players.pop();const raw=structuredClone(single)
   settlePair(single);expect(single).toEqual(raw)
 })
})
