import {describe,it,expect} from 'vitest'
import type {GameAction,PlayerState} from '../shared/types'
import {applyAction,createPlayerProgress,createRoomProgress,isGameAction,tick,preview,fmt,growth,movement,
  ZONES,HOME,LIFTABLES,EXERCISES,GEAR,PETS,QUESTS,TALENTS,ACHIEVEMENTS,SPECS,CONTESTS,EVENTS,
  price,gymCost,resetCost,specCost,teamPower,cooperativeRequirement,modifiers,updatePower,breakdown,
  effectiveStats,standings,leagueIndex,catchUp,petLevel} from '../shared/rpg'
import {makePair} from '../scripts/balance/sim'
import {applyRoomFixture} from './game/fixture'

function fixture(zone=0){
  const room=makePair()
  if(zone)applyRoomFixture(room,zone)
  const [a,b]=room.players, w=room.world
  const act=(p:PlayerState,action:GameAction)=>applyAction(room,p.id,action,room.now)
  const run=(p:PlayerState,action:GameAction)=>{
    const reply=act(p,action)
    expect(reply.ok,JSON.stringify(action)+': '+reply.message).toBe(true)
    return reply.events
  }
  tick(room,room.now)
  const step=(ms:number)=>{
    const events=[]
    while(ms>0){
      const dt=Math.min(3000,ms);room.now+=dt;ms-=dt;events.push(...tick(room,room.now))
    }
    return events
  }
  const start=(action:GameAction)=>{
    run(a,action);expect(act(a,{type:'accept'}).ok).toBe(false)
    run(b,{type:'accept'})
    expect(room.coop?.phase).toBe('countdown')
    expect(act(a,{type:'rep'}).ok).toBe(false)
    step(3000)
    expect(room.coop?.phase).toBe('active')
  }
  const together=()=>{
    run(a,{type:'rep'})
    if(room.coop?.phase!=='won'){step(80);run(b,{type:'rep'})}
    step(800)
  }
  return {a,b,w,room,act,run,step,start,together}
}

describe('one canonical catalogue',()=>{
  it('enumerates all gameplay data with unique stable IDs and names',()=>{
    for(const [items,count] of [[ZONES,12],[LIFTABLES,60],[EXERCISES,18],[GEAR,108],[PETS,12],[SPECS,6],
      [TALENTS,40],[QUESTS,80],[ACHIEVEMENTS,60],[EVENTS,15],[CONTESTS,6]] as const){
      expect(items.length).toBe(count)
      expect(new Set(items.map(x=>x.id)).size).toBe(count)
      expect(new Set(items.map(x=>x.name)).size).toBe(count)
    }
    expect(QUESTS.filter(q=>q.kind==='story')).toHaveLength(36)
    expect(QUESTS.filter(q=>q.kind==='side')).toHaveLength(44)
    expect(ZONES.flatMap(z=>z.objects).sort((a,b)=>a-b)).toEqual(LIFTABLES.map(x=>x.id))
    expect(ZONES.map(z=>z.challenge)).toEqual([16,15,22,25,29,34,39,41,46,49,56,60])
    expect(new Set(ZONES.flatMap(z=>z.exercises)).size).toBe(18)
    expect(new Set(EXERCISES.map(e=>e.mechanic)).size).toBe(5)
    expect(HOME.id).toBe(0)
    for(const z of ZONES){
      expect(z.objects.length).toBeLessThanOrEqual(7)
      expect(z.exercises.length).toBeLessThanOrEqual(8)
      for(const id of z.objects){
        const object=LIFTABLES[id-1]
        expect(object.zone).toBe(z.id)
        expect(object.teamOnly).toBe(id===z.challenge)
        expect(object.weight).toBeGreaterThan(0)
        expect(object.required).toBeLessThanOrEqual(z.required)
      }
    }
  })
  it('protects against malformed requests, invalid money, unearned progression and unknown IDs',()=>{
    const {room,a,b,act}=fixture()
    for(const bad of [null,undefined,[],false,'train',{type:'train',exerciseId:0},{type:'train',exerciseId:1,load:4},
      {type:'buy',itemId:'__proto__'},{type:'train',exerciseId:1,points:1e6},{type:'lift',objectId:60.5},
      {type:'donate',amount:Infinity},{type:'donate',amount:-20},{type:'travel',zone:NaN},{type:'train',exerciseId:2,active:1}]){
      expect(isGameAction(bad)).toBe(false)
    }
    for(const bad of [{type:'travel',zone:2},{type:'invite',objectId:16},{type:'lift',objectId:60},{type:'lift',objectId:16},
      {type:'train',exerciseId:18},{type:'buy',itemId:GEAR[0].id},{type:'donate',amount:1},
      {type:'talent',talentId:TALENTS[0].id},{type:'specialize',spec:'coach'},{type:'prestige'}] as const){
      const before=JSON.stringify(room)
      expect(act(a,bad).ok).toBe(false)
      expect(JSON.stringify(room)).toBe(before)
    }
    room.started=false
    expect(act(a,{type:'train',exerciseId:1}).ok).toBe(false)
    expect(a.money+b.money).toBe(0)
  })
  it('formats large values without Infinity and maintains bounded silhouette',()=>{
    expect(fmt(Infinity)).toBe('0')
    expect(fmt(1e24)).toBe('1Sp')
    expect(fmt(.5)).toBe('0,5')
    expect(fmt(999999)).toBe('1M')
    const p=createPlayerProgress()
    expect(growth(p).arms).toBe(0)
    p.stats.arms=1e30
    expect(growth(p).arms).toBe(1)
    expect(growth(p).legs).toBe(0)
    expect(movement(p).speed).toBe(1)
    expect(createRoomProgress().unlocked).toBe(1)
  })
})

describe('training and rewards',()=>{
  it('changes only the target muscle; rejects cooldown replay, handles energy and recovery',()=>{
    const {a,b,w,run,act,step}=fixture()
    const before={...a.stats}
    const events=run(a,{type:'train',exerciseId:1})
    expect(events.some(e=>e.type==='train')).toBe(true)
    expect(a.stats.arms).toBeGreaterThan(before.arms)
    expect(a.stats.legs).toEqual(before.legs)
    expect(a.energy).toBeLessThan(100);expect(a.money).toBeGreaterThan(0);expect(a.xp).toBeGreaterThan(0)
    expect(act(a,{type:'train',exerciseId:1}).ok).toBe(false)
    expect(w.teamReps).toBe(1)
    expect(b.money).toBe(0)
    run(b,{type:'train',exerciseId:2})
    expect(a.totals.sync).toBe(1);expect(b.totals.sync).toBe(1)
    step(1000)
    a.energy=0
    expect(act(a,{type:'train',exerciseId:2}).ok).toBe(false)
    step(2100)
    run(a,{type:'train',exerciseId:2})
    const after=a.achievements.slice()
    step(1000);run(a,{type:'train',exerciseId:2})
    expect(a.achievements).toEqual(after)
  })
  it('all 18 exercises and all 48 individual objects are actually usable at their location',()=>{
    for(const ex of EXERCISES){
      const {a,b,w,run}=fixture(ex.zone)
      const info=preview(a,ex.id,3,w)
      expect(info.available).toBe(true)
      expect(info.energy).toBeGreaterThan(0)
      run(a,{type:'train',exerciseId:ex.id,load:3,active:true})
      if(ex.mechanic==='sync'){
        expect(a.totals.exercises[ex.id]).toBeUndefined()
        expect(a.money).toBe(30000*ZONES[ex.zone-1].income)
        run(b,{type:'train',exerciseId:ex.id,load:2})
        expect(b.totals.exercises[ex.id]).toBe(1)
      }
      expect(a.totals.exercises[ex.id]).toBe(1)
    }
    for(const item of LIFTABLES.filter(i=>!i.teamOnly)){
      const {a,run}=fixture(item.zone)
      run(a,{type:'lift',objectId:item.id})
      expect(a.totals.objects[item.id]).toBe(1)
      expect(a.record).toBe(item.weight)
    }
  })
  it('generates events only on active server time and restores a finite next deadline',()=>{
    const {w,a,b,step}=fixture()
    a.online=false;b.online=false
    step(420000)
    expect(w.playTime).toBe(0)
    a.online=true
    const events=step(360000)
    expect(events.filter(e=>e.type==='event')).toHaveLength(1)
    expect(w.eventId).toBeGreaterThan(0)
    expect(w.nextEvent-w.playTime).toBeGreaterThanOrEqual(300000)
    step(61000)
    expect(w.eventId).toBe(0)
  })
})

describe('progression systems',()=>{
  it('cannot resell at a gain, double equip, spend twice, or buy a locked item',()=>{
    const {a,w,run,act}=fixture(1)
    const item=GEAR[0]
    const before=a.money-a.totals.earned
    run(a,{type:'buy',itemId:item.id})
    expect(a.equipment.gloves).toBe(item.id)
    expect(act(a,{type:'buy',itemId:item.id}).ok).toBe(false)
    expect(act(a,{type:'buy',itemId:GEAR.at(-1)!.id}).ok).toBe(false)
    run(a,{type:'unequip',itemId:item.id})
    run(a,{type:'equip',itemId:item.id})
    run(a,{type:'sell',itemId:item.id})
    expect(a.money-a.totals.earned).toEqual(before-price(a,item,w)+Math.floor(item.price*.35))
    expect(a.equipment.gloves).toBeUndefined()
    expect(act(a,{type:'sell',itemId:item.id}).ok).toBe(false)
  })
  it('all talents have costs, prerequisites, numerical effects and reversible allocation',()=>{
    const {a,w,run,act}=fixture(12)
    a.talentPoints=200;const before=a.money
    expect(act(a,{type:'talent',talentId:TALENTS[1].id}).ok).toBe(false)
    for(const t of TALENTS){
      run(a,{type:'talent',talentId:t.id})
      expect(modifiers(a,w)(t.bonus)).toBeGreaterThan(0)
    }
    expect(breakdown(a,w).every(row=>Number.isFinite(row.total))).toBe(true)
    run(a,{type:'resetTalents'})
    expect(a.money).toBe(before-resetCost(w)+a.totals.earned);expect(a.talentPoints).toBe(200)
  })
  it('six specializations, ability cooldown, pets, donation, ten gym levels',()=>{
    const {a,w,run,act,step}=fixture(3)
    a.money=1e9
    for(const s of SPECS){
      const cost=specCost(a,w), before=a.money-a.totals.earned
      run(a,{type:'specialize',spec:s.id})
      expect(a.money-a.totals.earned).toBe(before-cost)
      run(a,{type:'ability'})
      expect(act(a,{type:'ability'}).ok).toBe(false)
      step(91000)
    }
    run(a,{type:'pet',petId:'pet2'})
    run(a,{type:'train',exerciseId:2})
    expect(a.pets.pet2).toBeGreaterThan(0)
    run(a,{type:'donate',amount:50000000})
    while(w.gymLevel<10){
      const before=w.fund,cost=gymCost(w)
      run(a,{type:'upgradeGym'});expect(w.fund).toBe(before-cost)
    }
    expect(act(a,{type:'upgradeGym'}).ok).toBe(false)
  })
})

describe('co-op requires two online humans',()=>{
  it('never clears a lift by input from one player, disconnect or timeout',()=>{
    const {a,b,room,w,start,step,run}=fixture(1)
    start({type:'invite',objectId:16})
    for(let i=0;i<15;i++){run(a,{type:'rep'});step(700)}
    expect(room.coop?.progress).toBe(0)
    expect(w.unlocked).toBe(1)
    b.online=false;step(100)
    expect(room.coop).toBeNull()
    b.online=true;start({type:'invite',objectId:16});step(91000)
    expect(room.coop).toBeNull();expect(w.completed).toEqual([])
  })
  it('completes all twelve different gates, including the Earth transformation and persisted victory',()=>{
    for(const z of ZONES){
      const {a,b,w,room,act,start,together,step}=fixture(z.id)
      expect(teamPower(room)).toBeGreaterThanOrEqual(z.required)
      expect(cooperativeRequirement(room,z.challenge)).toBe('')
      a.pos.z=b.pos.z=-2
      start({type:'invite',objectId:z.challenge})
      if(room.coop?.kind==='carry')a.pos.z=b.pos.z=4
      let divine=false
      for(let i=0;i<30&&room.coop?.phase!=='won';i++){together();divine||=room.coop?.phase==='divine'}
      expect(room.coop?.phase).toBe('won')
      expect(w.completed).toContain(z.id)
      expect(a.totals.objects[z.challenge]).toBe(1)
      const before=a.money
      expect(act(a,{type:'rep'}).ok).toBe(false)
      step(8500);expect(a.money).toBe(before)
      if(z.id===12){
        expect(divine).toBe(true)
        expect(w.won).toBe(true)
        expect(JSON.parse(JSON.stringify(w)).won).toBe(true)
        expect(w.divineSync).toBe(true)
        expect(a.level).toBe(100)
      }else expect(w.unlocked).toBe(z.id+1)
    }
  })
  it('requires the championship and Mars before final gates',()=>{
    const {room,w,a,act}=fixture(5)
    w.championship=false; expect(act(a,{type:'invite',objectId:29}).ok).toBe(false)
    applyRoomFixture(room,12)
    w.mars=false; expect(act(a,{type:'invite',objectId:60}).ok).toBe(false)
  })
  it('requires both explicit votes for prestige and preserves completed achievements',()=>{
    const {room,w,a,b,run}=fixture(12)
    w.won=true;a.achievements=['achievement0']
    run(a,{type:'prestige'});run(a,{type:'prestige'})
    expect(w.unlocked).toBe(12)
    run(b,{type:'cancelPrestige'})
    expect(w.won).toBe(true)
    run(a,{type:'prestige'});run(b,{type:'prestige'})
    expect(w.prestige).toBe(1);expect(w.unlocked).toBe(1);expect(room.players[0].zone).toBe(1)
    expect(a.achievements).toEqual(['achievement0']);expect(a.money).toBe(0)
  })
})

describe('live pair challenges, timing tolerance and support',()=>{
  it('countdown, same-side carry and a missing mover cannot clear the stage',()=>{
    const {w,a,b,room,start,together,step}=fixture(1)
    a.pos.z=b.pos.z=-2
    start({type:'invite',objectId:16})
    a.pos.z=4
    for(let i=0;i<6;i++)together()
    expect(w.unlocked).toBe(1)
    expect(room.coop?.progress).toBeLessThan(1)
    b.pos.z=4;step(100)
    expect(w.unlocked).toBe(2)
    expect(w.teamRecords[16]).toBeGreaterThan(0)
  })
  it('the Earth ceremony still synchronizes after an unmatched extra packet and measured RTT',()=>{
    const {room,w,a,b,start,run,step}=fixture(12)
    start({type:'invite',objectId:60})
    run(a,{type:'rep'});step(1400)
    a.pingMs=b.pingMs=300
    for(let i=0;i<22&&room.coop?.phase!=='won';i++){
      run(a,{type:'rep'})
      if(w.won)break
      step(810);run(b,{type:'rep'});step(1000)
    }
    expect(w.won).toBe(true)
    expect(w.divineSync).toBe(true)
  })
  it('all six competition scoring modes and rival rankings award only once',()=>{
    for(const contest of CONTESTS){
      const {room,w,a,start,together,step,act}=fixture(5)
      w.championship=false
      start({type:'contest',contestId:contest.id})
      const c=room.coop!
      for(let i=0;i<80&&room.coop===c&&c.phase==='active';i++)together()
      expect(c.phase,contest.name).toBe('won')
      expect(c.scores).toHaveLength(4)
      expect(standings(c)[0]).toMatchObject({own:true,place:1})
      expect(c.scores[0]).toBeGreaterThan(Math.max(...c.scores.slice(1)))
      expect(w.bestScores[contest.id]).toBe(c.scores[0])
      expect(w.championship).toBe(contest.id===6)
      const n=a.totals.contests
      expect(act(a,{type:'rep'}).ok).toBe(false)
      step(4000);expect(a.totals.contests).toBe(n)
    }
  })
  it('push requires the full route and marathon counts two different exercises',()=>{
    const {room,a,b,start,run,together,step}=fixture(2)
    a.pos.z=b.pos.z=-2
    start({type:'push'})
    a.pos.z=b.pos.z=4
    for(let i=0;i<10&&room.coop?.phase!=='won';i++)together()
    expect(room.coop?.phase).toBe('won')
    step(4000)
    start({type:'marathon'})
    for(let i=0;i<40&&room.coop?.phase!=='won';i++){
      run(a,{type:'train',exerciseId:2})
      if(room.coop?.phase as string==='won')break
      run(b,{type:'train',exerciseId:7})
      step(1100)
    }
    expect(room.coop?.phase).toBe('won')
    expect(a.totals.exercises[2]).toBeGreaterThan(0)
    expect(b.totals.exercises[7]).toBeGreaterThan(0)
  })
  it('assists, transfer cooldown, joint power and teleport respect friendship',()=>{
    const {room,a,b,w,act,run,step}=fixture(1)
    expect(act(a,{type:'assist'}).ok).toBe(false)
    run(b,{type:'train',exerciseId:1})
    run(a,{type:'assist'})
    expect(a.totals.assists).toBe(1)
    expect(act(a,{type:'assist'}).ok).toBe(false)
    step(19000)
    b.energy=0
    run(a,{type:'share'})
    expect(b.energy).toBe(25);expect(a.energy).toBeLessThan(a.maxEnergy)
    expect(act(a,{type:'teleport'}).ok).toBe(false)
    expect(act(a,{type:'boost'}).ok).toBe(false)
    expect(act(a,{type:'union'}).ok).toBe(false)
    w.friendship=30;step(20000)
    run(a,{type:'boost'})
    const before=teamPower(room);run(a,{type:'union'})
    expect(teamPower(room)).toBeGreaterThan(before)
    run(b,{type:'travel',zone:0})
    run(a,{type:'teleport'});expect(a.zone).toBe(0)
  })
})

describe('edge cases and progression integrity',()=>{
  it('explains every effective stat by additive contributions including temporary bonuses, caps and armor',()=>{
    const {a,w,run,room,step}=fixture(12)
    run(a,{type:'specialize',spec:'lifter'})
    const before=a.power
    run(a,{type:'ability'})
    expect(a.power).toBeGreaterThan(before)
    const actual=effectiveStats(a,w)
    for(const row of breakdown(a,w)){
      const rebuilt=row.base+row.equipment+row.talents+row.team+row.temp
      expect(Math.abs(row.total-rebuilt)).toBeLessThanOrEqual(Math.max(1,row.total)*1e-12)
      if(row.key==='critical')expect(row.total/100).toBeCloseTo(actual.critChance)
      if(row.key==='power')expect(row.total).toBe(a.power)
      if(row.key==='energy')expect(row.total).toBe(a.maxEnergy)
    }
    step(20100)
    expect(a.power).toBe(before)
    w.eventId=15;w.eventUntil=w.playTime+150
    updatePower(a,w,room.now)
    expect(a.power).toBeGreaterThan(before)
    step(151)
    expect(a.power).toBe(before)
  })
  it('synchronized stations reject an AFK partner, stale intent and attempts to bank a free repeat',()=>{
    const {a,b,w,run,act,step}=fixture(3)
    const original=a.money
    run(a,{type:'train',exerciseId:17})
    expect(a.energy).toBe(a.maxEnergy)
    expect(a.money).toBe(original)
    step(1450)
    expect(a.pendingSync).toBeNull()
    run(b,{type:'train',exerciseId:17})
    expect(w.teamReps).toBe(0)
    run(a,{type:'train',exerciseId:17})
    expect(w.teamReps).toBe(2)
    expect(act(a,{type:'train',exerciseId:17}).ok).toBe(false)
    step(1800)
    run(b,{type:'train',exerciseId:17});run(b,{type:'stop'})
    run(a,{type:'train',exerciseId:17})
    expect(w.teamReps).toBe(2)
  })
  it('prevents one participant from using the marathon as a free reward button',()=>{
    const {a,b,start,w,act,step}=fixture(1)
    start({type:'marathon'})
    for(let i=0;i<5;i++){
      expect(act(a,{type:'rep'}).ok).toBe(false)
      expect(act(b,{type:'rep'}).ok).toBe(false)
      step(800)
    }
    expect(w.teamReps).toBe(0)
  })
  it('all six leagues unlock during the campaign, not before competition access',()=>{
    expect([5,6,7,9,10,12].map(leagueIndex)).toEqual([0,1,2,3,4,5])
  })
  it('catch-up is one-way, bounded and cannot carry an inactive partner through a gate',()=>{
    const {a,b,room,act}=fixture(2)
    b.power=1e24
    expect(catchUp(a,b)).toBe(.25)
    expect(catchUp(b,a)).toBe(0)
    a.power=6
    expect(teamPower(room)).toBeGreaterThan(ZONES[1].required)
    expect(act(a,{type:'invite',objectId:15}).ok).toBe(false)
    b.online=false
    expect(catchUp(a,b)).toBe(0)
  })
  it('all 108 gear pieces and 12 pets can be bought and worn with bounded bonuses',()=>{
    const {a,w,run}=fixture(12)
    a.inventory=[];a.equipment={};a.money=1e10
    for(const item of GEAR){
      run(a,{type:'buy',itemId:item.id})
      if(a.equipment[item.slot]!==item.id)run(a,{type:'equip',itemId:item.id})
      expect(a.equipment[item.slot]).toBe(item.id)
      expect(modifiers(a,w)(item.bonus)).toBeGreaterThan(0)
    }
    expect(a.inventory).toHaveLength(108)
    for(const pet of PETS){
      if(a.pet!==pet.id)run(a,{type:'pet',petId:pet.id})
      expect(a.pet).toBe(pet.id)
      const before=modifiers(a,w)(pet.bonus)
      a.pets[pet.id]=50000
      expect(petLevel(a.pets[pet.id])).toBe(10)
      expect(modifiers(a,w)(pet.bonus)).toBeGreaterThan(before)
    }
  })
})
