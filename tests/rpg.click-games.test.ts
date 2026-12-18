import {describe,expect,it} from 'vitest'
import type {GameAction,GameEvent,PlayerState} from '../shared/types'
import {applyAction,objectPreview,preview,tick,weightOptions} from '../shared/rpg'
import {addTap,expiredTap,playableTapRule} from '../shared/rpg/minigames'
import {makePair} from '../scripts/balance/sim'
import {applyRoomFixture} from './game/fixture'

function game(zone=1){
  const room=makePair(),[a,b]=room.players,w=room.world
  applyRoomFixture(room,zone)
  const act=(p:PlayerState,action:GameAction)=>applyAction(room,p.id,action,room.now)
  const events:GameEvent[]=[]
  const go=(p:PlayerState,action:GameAction)=>{
    const out=act(p,action)
    expect(out.ok,out.message).toBe(true)
    events.push(...out.events)
    return out
  }
  const step=(ms:number)=>{
    room.now+=ms
    const out=tick(room,room.now)
    events.push(...out)
    return out
  }
  const open=(action:GameAction)=>{
    go(a,action)
    go(b,{type:'accept'})
    const c=room.coop!
    expect(c.phase).toBe('countdown')
    expect(act(a,{type:'rep',startsAt:c.startsAt}).ok).toBe(false)
    step(3000)
    expect(c.phase).toBe('active')
    return c
  }
  const coop=(p:PlayerState)=>go(p,{type:'rep',startsAt:room.coop?.startsAt})
  const soloSeries=(p:PlayerState,d:Extract<GameAction,{type:'train'|'lift'}>)=>{
    const rule=(d.type==='train'?preview(p,d.exerciseId,d.load??1,w):objectPreview(p,d.objectId,w)).pressRule
    const n=rule?.target??1
    let earned:GameEvent[]=[]
    for(let i=0;i<n;i++){
      earned=go(p,{...d,active:true}).events
      if(i+1<n)step((rule?.minGapMs??100)+88)
    }
    return earned
  }
  const set=(p:PlayerState)=>{
    const c=room.coop!,rule=c.tapRule!
    for(let i=0;i<rule.target;i++){
      coop(p)
      if(i+1<rule.target)step(rule.minGapMs+77)
    }
  }
  const together=(first:PlayerState=a,second:PlayerState=b)=>{
    const c=room.coop!,rule=c.tapRule!
    for(let i=0;i<rule.target;i++){
      coop(first)
      if(room.coop!==c||(c.phase as string)==='won')return
      coop(second)
      if(room.coop!==c||(c.phase as string)==='won')return
      if(i+1<rule.target)step(rule.minGapMs+77)
    }
  }
  return {room,a,b,w,act,go,step,open,coop,set,together,soloSeries,events}
}

describe('authoritative tap series (server clock; one receipt per distinct command)',()=>{
  it('has independent total and pause time limits and counts at most two briefly bunched inputs',()=>{
    const rule=playableTapRule({target:5,windowMs:1600,minGapMs:110,maxGapMs:620})
    const first=addTap(undefined,rule,10_000)
    if(first.state!=='partial')throw Error('first input is not a completed set')
    expect(first.progress.count).toBe(1)
    expect(addTap(first.progress,rule,10_076).state).toBe('fast')
    expect(expiredTap(first.progress,10_620)).toBe('tapGap')
    const a=addTap(first.progress,rule,10_400)
    if(a.state!=='partial')throw Error('valid input not counted')
    const b=addTap(a.progress,rule,10_400)
    if(b.state!=='partial')throw Error('jitter allowance lost')
    expect(b.progress.count).toBe(3)
    expect(addTap(b.progress,rule,10_400).state).toBe('fast')
    expect(b.progress.expiresAt).toBe(first.progress.expiresAt)
    const next={...b.progress,mustTapBy:11_700}
    expect(expiredTap(next,11_600)).toBe('tapWindow')
    expect(addTap(b.progress,rule,11_300)).toEqual({state:'failed',reason:'tapGap'})
  })

  it('pays an ordinary light hold but never pays a heavy hold or a well-timed isolated click',()=>{
    const {room,a,b,w,act,go,step,soloSeries}=game()
    expect(preview(a,1,1,w).pressRule).toBeNull()
    expect(go(a,{type:'train',exerciseId:1,active:false}).events.find(e=>e.type==='train')).toBeTruthy()
    go(a,{type:'stop'})
    step(1300)
    const selected=weightOptions(a,1,w).maxSelectableKg
    go(a,{type:'setWeight',exerciseId:1,weight:selected})
    const rule=preview(a,1,1,w).pressRule
    expect(rule).not.toBeNull()
    const baseline={own:a.totals.reps,balance:a.money,energy:a.energy,other:b.energy,team:w.teamReps}
    go(a,{type:'train',exerciseId:1,active:false})
    expect(a.pressSet).toBeFalsy()
    // The old green window is irrelevant, even with a perfect phase.
    step((525-(room.now%2100)+2100)%2100)
    go(a,{type:'train',exerciseId:1,active:true})
    expect(a.pressSet?.count).toBe(1)
    go(a,{type:'train',exerciseId:1,active:true})
    expect(a.pressSet?.count).toBe(1)
    for(let i=0;i<6;i++){step(151);go(a,{type:'train',exerciseId:1,active:false})}
    expect(a.pressSet).toBeNull()
    expect([a.totals.reps,a.money,a.energy,b.energy,w.teamReps]).toEqual(
      [baseline.own,baseline.balance,baseline.energy,baseline.other,baseline.team])
    const sure=soloSeries(a,{type:'train',exerciseId:1,active:true})
    expect(sure.filter(e=>e.type==='train')).toHaveLength(1)
    expect(a.totals.reps).toBe(baseline.own+1)
    expect(a.energy).toBeLessThan(baseline.energy)
    expect(b.energy).toBe(baseline.other)
    expect(w.teamReps).toBe(baseline.team+1)
    expect(a.pressSet).toBeNull()
    expect(act(a,{type:'train',exerciseId:1,active:true}).events).toEqual([])
  })

  it('rejects an untagged or previous attempt even though the current room belongs to the same player',()=>{
    const {room,a,b,act,go,open,coop,step}=game()
    const stale=open({type:'invite',objectId:16}).startsAt
    expect(act(a,{type:'rep'}).ok).toBe(false)
    go(a,{type:'cancel'})
    step(160)
    const c=open({type:'invite',objectId:16})
    expect(c.startsAt).not.toBe(stale)
    for(const id of [stale,c.startsAt+20_000])
      expect(act(a,{type:'rep',startsAt:id}).ok).toBe(false)
    expect(c.taps).toEqual({})
    coop(a)
    expect(c.taps?.[a.id]?.count).toBe(1)
    expect(c.reps[a.id]).toBe(0)
    b.online=false
    step(270)
    expect(room.coop).toBeNull()
    expect(act(a,{type:'rep',startsAt:c.startsAt}).ok).toBe(false)
    expect(a.totals.coopLifts).toBe(0)
  })
})

describe('multiplayer activity, not shared automation',()=>{
  it('walking both sides, tapping too slowly, or one active partner cannot pay',()=>{
    const {a,b,w,open,coop,set,step}=game()
    a.pos.z=b.pos.z=-2
    const c=open({type:'invite',objectId:16})
    a.pos.z=b.pos.z=4
    step(200)
    expect(c.progress).toBe(0)
    for(let i=0;i<3;i++){
      coop(a);coop(b);step(c.tapRule!.maxGapMs+25)
    }
    expect(c.reps).toEqual({[a.id]:0,[b.id]:0})
    const energyB=b.energy
    for(let i=0;i<6;i++){set(a);step(690)}
    expect(c.reps[a.id]).toBe(6)
    expect(c.reps[b.id]).toBe(0)
    expect(c.progress).toBe(0)
    expect(w.coopLifts).toBe(0)
    expect(b.energy).toBe(energyB)
  })

  it('two genuine fast players pay exactly once; a late command after win changes nothing',()=>{
    const {room,a,b,w,open,together,step,act,events}=game()
    const base={a:a.energy,b:b.energy,unlocked:w.unlocked}
    a.pos.z=b.pos.z=-2
    const c=open({type:'invite',objectId:16})
    a.pos.z=b.pos.z=4
    for(let i=0;i<12&&c.phase!=='won';i++){together();step(675)}
    expect(c.phase).toBe('won')
    expect(a.energy).toBeLessThan(base.a)
    expect(b.energy).toBeLessThan(base.b)
    expect(w.unlocked).toBe(base.unlocked+1)
    expect(w.coopLifts).toBe(1)
    expect(a.totals.coopLifts).toBe(1)
    expect(b.totals.coopLifts).toBe(1)
    expect(events.filter(e=>e.type==='reward'&&e.message.startsWith('Вместе'))).toHaveLength(2)
    const before=[w.fund,a.money,b.money,a.energy,b.energy]
    expect(act(a,{type:'rep',startsAt:c.startsAt}).ok).toBe(false)
    step(4000)
    expect(room.coop).toBeNull()
    expect([w.fund,a.money,b.money,a.energy,b.energy]).toEqual(before)
  })

  it('emits exactly one retry offer after a true contest loss; it is not a payout or an automatic restart',()=>{
    const {room,a,b,w,go,open,set,step}=game(5)
    const score=w.bestScores[6],money=[a.money,b.money],contests=[a.totals.contests,b.totals.contests]
    const c=open({type:'contest',contestId:6})
    set(a)
    const end=step(c.expiresAt-room.now)
    expect(room.coop).toBeNull()
    expect(end.filter(e=>e.retryContest).map(e=>e.retryContest)).toEqual([{id:6,zone:5,attempt:c.startsAt}])
    expect(end.filter(e=>e.type==='reward'&&e.message.startsWith('Вместе'))).toHaveLength(0)
    expect([a.money,b.money]).toEqual(money)
    expect([a.totals.contests,b.totals.contests]).toEqual(contests)
    expect(w.bestScores[6]).toBe(score)
    expect(step(600).every(e=>!e.retryContest)).toBe(true)
    const retry=go(a,{type:'contest',contestId:6})
    expect(retry.events.every(e=>!e.retryContest)).toBe(true)
    expect(room.coop?.phase).toBe('invite')
    expect(room.coop?.startsAt).toBe(0)
    expect(room.coop?.reps).toEqual({[a.id]:0,[b.id]:0})
    expect(go(a,{type:'cancel'}).events.every(e=>!e.retryContest)).toBe(true)
  })

  it('relay cannot bank out-of-turn taps and only counts a handoff after another full set',()=>{
    const {a,b,open,coop,set,step}=game(5)
    const c=open({type:'contest',contestId:3})
    set(a)
    const now=a.energy
    expect(c.baton).toBe(a.id)
    expect(c.handoffs).toBe(0)
    for(let n=0;n<7;n++){coop(a);step(160)}
    expect(c.taps?.[a.id]).toBeUndefined()
    expect(c.reps[a.id]).toBe(1)
    expect(a.energy).toBe(now)
    for(let i=0;i<c.tapRule!.target-1;i++){coop(b);step(165)}
    expect(c.handoffs).toBe(0)
    coop(b)
    expect(c.baton).toBe(b.id)
    expect(c.handoffs).toBe(1)
  })

  it('both lifters can transform and complete off-rhythm; a fresh series after the phase is mandatory',()=>{
    const {a,b,w,open,set,step}=game(12)
    a.pingMs=b.pingMs=0
    const c=open({type:'invite',objectId:60})
    let enteredAt=0
    for(let n=0;n<24&&c.phase!=='won';n++){
      set(a);step(1050)
      set(b);step(1050)
      if(!enteredAt&&c.phase==='divine'){
        enteredAt=Math.min(c.reps[a.id],c.reps[b.id])
        expect(w.won).toBe(false)
        expect(c.progress).toBeLessThan(1)
        expect(c.divineStartPairs).toBe(enteredAt)
      }
    }
    expect(enteredAt).toBeGreaterThan(0)
    expect(c.sync).toBe(0)
    expect(Math.min(c.reps[a.id],c.reps[b.id])-enteredAt).toBeGreaterThanOrEqual(4)
    expect(w.won).toBe(true)
    expect(w.coopLifts).toBe(1)
  })

  it('the marathon uses fully completed deliberate training, not its hold timer or a direct tap',()=>{
    const {a,b,w,act,open,go,soloSeries}=game(1)
    const c=open({type:'marathon'})
    expect(act(a,{type:'rep',startsAt:c.startsAt}).ok).toBe(false)
    go(a,{type:'train',exerciseId:1,active:false})
    expect(a.totals.reps).toBe(0)
    soloSeries(a,{type:'train',exerciseId:1,active:true})
    soloSeries(b,{type:'train',exerciseId:2,active:true})
    expect(c.reps).toEqual({[a.id]:1,[b.id]:1})
    expect(w.teamReps).toBe(2)
  })
})


describe('optional one-shot teammate spot',()=>{
  it('requires participation, pays once personally, prevents one pause but adds no tap or reward',()=>{
    const {room,a,b,w,act,go,step,open,coop,set}=game()
    const c=open({type:'invite',objectId:16})
    const spot={type:'spotTap',startsAt:c.startsAt} as const
    expect(act(a,spot).ok).toBe(false)
    set(a);step(690)
    const energy=a.energy
    coop(b);step(230)
    expect(act(a,spot).ok).toBe(false) // only one contribution, not enough
    coop(b)
    expect(act(a,spot).ok).toBe(false) // a newly received click is not a pause
    step(243)
    const pending=c.taps![b.id]
    const old=pending.mustTapBy
    const whole=c.expiresAt
    const total=pending.expiresAt
    const teammateEnergy=b.energy
    const money=w.fund
    expect(act(a,{...spot,startsAt:spot.startsAt-1}).ok).toBe(false)
    expect(a.energy).toBe(energy)
    const out=go(a,spot)
    expect(out.events).toHaveLength(1)
    expect(out.events[0].type).toBe('coop')
    expect(c.spottedBy?.[a.id]).toBe(true)
    expect(pending.mustTapBy).toBe(Math.min(old+250,total,whole))
    expect(pending.mustTapBy).toBeGreaterThan(old)
    expect(pending.count).toBe(2)
    expect(pending.expiresAt).toBe(total)
    expect(c.expiresAt).toBe(whole)
    expect(c.reps).toEqual({[a.id]:1,[b.id]:0})
    expect(w.fund).toBe(money)
    expect(a.energy).toBe(energy-4)
    expect(b.energy).toBe(teammateEnergy)
    expect(act(a,spot).ok).toBe(false)
    expect(a.energy).toBe(energy-4)
    step(old-room.now+10)
    expect(c.taps?.[b.id]?.count).toBe(2)
    coop(b)
    expect(c.reps[b.id]).toBe(1) // only the third physical input succeeds
    expect(b.energy).toBeLessThan(teammateEnergy)
    expect(a.totals.coopLifts+b.totals.coopLifts).toBe(0)
  })
})
