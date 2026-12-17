import {describe,it,expect} from 'vitest'
import type {GameAction,RoomState} from '../shared/types'
import {applyAction,breakdown,createPlayerProgress,createRoomProgress,effectiveStats,GEAR,EVENTS,liftPower,
  modifiers,objectPreview,PETS,petBonus,price,preview,questReward,QUESTS,restRecoveryPerSecond,salePrice,SPECS,TALENTS,tick,updatePower} from '../shared/rpg'
import {makePair} from '../scripts/balance/sim'
import {command,initialFilters,renderPage} from '../src/ui/panels'
import {n} from '../src/ui/kit'

/** Round-trip an actual serializable state before rendering cards and dispatching their actions. */
function restored(zone=12,eventId=0){
  const fresh=makePair()
  Object.assign(fresh.world,createRoomProgress(123456),{unlocked:zone,eventId,eventUntil:60000,lastTick:fresh.now})
  for(const p of fresh.players)Object.assign(p,createPlayerProgress(),{zone,level:100,xpNext:0,money:1e10,talentPoints:150})
  const room:RoomState=JSON.parse(JSON.stringify(fresh))
  const [a,b]=room.players, w=room.world
  const run=(input:GameAction|string,actor=a)=>{
    const action=typeof input==='string'?command(input.split(':')):input
    if(!action)throw new Error('Unbound input '+input)
    const result=applyAction(room,actor.id,action,room.now)
    if(!result.ok)throw new Error(JSON.stringify(action)+' • '+result.message)
    return result.events
  }
  const time=(ms:number)=>{room.now+=ms;return tick(room,room.now)}
  const page=(name:string,branch=initialFilters.branch)=>renderPage(name,a,room,{...initialFilters,branch})
  return {room,a,b,w,run,time,page}
}

describe('restored saves: UI-to-game economy parity',()=>{
  it('every item, displayed discounted price, slot bonus, buy/unequip/sell and net balance',()=>{
    for(const event of [0,11]){
      const {a,w,run,page}=restored(12,event)
      const shop=page('shop')
      for(const item of GEAR){
        const id='do:buy:'+item.id, cost=price(a,item,w)
        expect(shop.includes(id),id).toBe(true)
        expect(shop.includes(n(cost)),id+' price').toBe(true)
        expect(shop.includes(n(item.value*100)+'%'),id+' modifier').toBe(true)
        const net=a.money-a.totals.earned
        run(id)
        expect(a.money-a.totals.earned).toBe(net-cost)
        expect(a.equipment[item.slot]).toBe(item.id)
        const equipped=modifiers(a,w)(item.bonus)
        run('do:unequip:'+item.id)
        expect(equipped-modifiers(a,w)(item.bonus)).toBeCloseTo(item.value)
        run('do:sell:'+item.id)
        expect(a.money-a.totals.earned).toBe(net-cost+salePrice(item))
        expect(a.money-a.totals.earned).toBeLessThan(net)
      }
    }
  })
  it('set bonuses at 3/6/9, talents and reset merit exactly the displayed effects',()=>{
    const {w,a,run,page}=restored()
    for(const [i,item] of GEAR.slice(0,9).entries()){
      run('do:buy:'+item.id)
      if(i===2)expect(modifiers(a,w)('xp')).toBeCloseTo(.06)
      if(i===5)expect(modifiers(a,w)('training')).toBeCloseTo(.05)
      if(i===8)expect(modifiers(a,w)('power')).toBeCloseTo(.05)
    }
    const before=a.talentPoints
    for(const talent of TALENTS){
      const html=page('talents',talent.branch)
      expect(html.includes('do:talent:'+talent.id),talent.name).toBe(true)
      expect(html.includes(n(talent.value*100)+'%')).toBe(true)
      const prev=modifiers(a,w)(talent.bonus)
      run('do:talent:'+talent.id)
      expect(modifiers(a,w)(talent.bonus)-prev).toBeCloseTo(talent.value)
    }
    expect(a.talentPoints).toBe(before-TALENTS.reduce((s,t)=>s+t.cost,0))
    run('do:resetTalents')
    expect(a.talentPoints).toBe(before)
    expect(a.talents).toEqual({})
  })
  it('each pet can level up and leave; activated modifier agrees with its card',()=>{
    for(const pet of PETS){
      const {room,a,w,run,page}=restored()
      const net=a.money-a.totals.earned
      expect(page('pets')).toContain('pets:catalog')
      expect(renderPage('pets',a,room,{...initialFilters,pets:'catalog'})).toContain('do:pet:'+pet.id)
      run('do:pet:'+pet.id)
      expect(a.money-a.totals.earned).toBe(net-pet.price)
      a.pets[pet.id]=1000
      const value=petBonus(pet,a.pets[pet.id])
      expect(page('pets').includes(n(value*100)+'%')).toBe(true)
      const before=modifiers(a,w)(pet.bonus)
      run('do:pet:'+pet.id)
      expect(before-modifiers(a,w)(pet.bonus)).toBeCloseTo(value)
    }
  })
  it('class-specific active abilities, cooldown and exact profile totals',()=>{
    for(const spec of SPECS){
      const {a,w,run,room,time}=restored()
      run('do:specialize:'+spec.id)
      const boost={athlete:'tempo',lifter:'power',builder:'strength',runner:'endurance',lucky:'economy',coach:'coop'} as const
      const key=boost[spec.id],before=modifiers(a,w)(key)
      run('do:ability')
      time(200)
      expect(modifiers(a,w)(key)).toBeGreaterThan(before)
      const stats=effectiveStats(a,w)
      // The new menu keeps the old detail panel behind «Разбор бонусов»;
      // its visible recovery value is now the deliberate seated rate.
      const html=renderPage('profile',a,room,{...initialFilters,progressDetail:true})
      const rest=n(restRecoveryPerSecond(a,w,room.now))+' энергии/с'
      expect(html).toContain('progress-details')
      expect(html,spec.id+' seated recovery').toContain(rest)
      const personal=renderPage('profile',a,room,{...initialFilters,progress:'personal'})
      expect(personal,spec.id+' personal recovery').toContain(rest)
      for(const value of [a.power,stats.luck*100,stats.critChance*100,stats.critMultiplier,stats.multiplier])
        expect(html.includes(n(value)),spec.name+' '+value).toBe(true)
      expect(breakdown(a,w).find(r=>r.key==='power')?.total).toBe(a.power)
      for(let i=0;i<5;i++)time(4500)
      expect(modifiers(a,w)(key)).toBeCloseTo(before)
    }
  })
})

describe('server time and all 15 positive events',()=>{
  it('applies each advertised effect without changing unrelated base values',()=>{
    const baseline=restored(1)
    const ordinary=baseline.run({type:'train',exerciseId:1})[0]
    const base=restored(1)
    expect(EVENTS).toHaveLength(15)
    for(const {id} of EVENTS){
      const {a,b,w,run,time,room}=restored(1,id)
      updatePower(a,w)
      const stats=effectiveStats(a,w)
      switch(id){
        case 1:
          expect(run({type:'train',exerciseId:1})[0].money).toBe(ordinary.money!*2)
          expect(objectPreview(a,1,w).reward).toBe(2*objectPreview(base.a,1,base.w).reward)
          break
        case 2:expect(run({type:'train',exerciseId:1})[0].xp).toBe(ordinary.xp!*2);break
        case 3:expect(stats.multiplier).toBeCloseTo(1.3);break
        case 4:expect(stats.legs).toBeCloseTo(1.5);break
        case 5:expect(stats.arms).toBeCloseTo(1.5);break
        case 6:
          expect(preview(a,1,1,w).energy).toBe(0)
          a.energy=0;run({type:'train',exerciseId:1})
          expect(a.energy).toBe(0)
          break
        case 7:expect(stats.critChance).toBeGreaterThan(effectiveStats(base.a,base.w).critChance);break
        case 8:
          run({type:'train',exerciseId:1});run({type:'train',exerciseId:1},b)
          expect(w.friendshipXp).toBe(2);break
        case 9:expect(liftPower(a,1,w)).toBeCloseTo(1.22*liftPower(base.a,1,base.w));break
        case 10:expect(run({type:'train',exerciseId:1})[0].money).toBe(ordinary.money!+2*preview(a,1,1,w).reward);break
        case 11:expect(price(a,GEAR[0],w)).toBe(GEAR[0].price*.75);break
        case 12:
          a.energy=10;time(1000)
          expect(a.energy).toBe(10)
          a.pos={x:-3.1,y:0,z:0};run({type:'rest'});time(500)
          expect(a.energy).toBeCloseTo(10+a.stats.recovery*7.5)
          break
        case 13:
          a.pet='pet1';a.pets.pet1=0
          run({type:'train',exerciseId:1})
          expect(a.pets.pet1).toBe(3)
          break
        case 14:
          run({type:'train',exerciseId:1})
          expect(a.stats.arms).toBeGreaterThan(baseline.a.stats.arms)
          break
        case 15:expect(a.power).toBeCloseTo(6*1.15);break
      }
      w.eventUntil=w.playTime+100
      time(150)
      expect(w.eventId).toBe(0)
      expect(room.players.every(p=>Number.isFinite(p.power))).toBe(true)
    }
  })
  it('pays first-quest talent bonus exactly once, including after reload',()=>{
    const {a,w,run,room}=restored(1)
    for(const talent of TALENTS.filter(t=>t.branch==='Богатство').slice(0,4))run('do:talent:'+talent.id)
    const first=QUESTS.find(q=>q.metric==='object:1')!
    const events=run({type:'lift',objectId:1})
    expect(events.find(e=>e.message===first.name)?.money).toBe(questReward(first,a,w))
    const saved:RoomState=JSON.parse(JSON.stringify(room))
    const again=applyAction(saved,a.id,{type:'lift',objectId:1},room.now+2200)
    expect(again.ok).toBe(true)
    expect(again.events.some(e=>e.message===first.name)).toBe(false)
  })
})
