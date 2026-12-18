import type {RoomState,PlayerState} from '../types'
import type {CoopActionState as Session, CoopKind, GameAction,GameEvent,ActionResult,TapRule} from './types'
import {ZONES,LIFTABLES} from './catalog'
import {CONTESTS,LEAGUES,leagueIndex} from './content'
import {accepted,award,checkQuests,friend,grow,near,notAllowed,other,syncWindow} from './reward'
import {clamp,fmt,powerGateReason,safeAmount} from './state'
import {addTap,expiredTap,playableTapRule,tapFeedback} from './minigames'
import {coopTapRule} from './hardcore-tuning'
import {liftPower,modifiers,teamPower,teamPrize} from './formulas'
import {playerTitle} from './quests'

export function cooperativeRequirement(room:RoomState,objectId:number):string {
  const item=LIFTABLES[objectId-1],w=room.world
  if(!item||item.zone>w.unlocked)return 'Этот зал ещё закрыт'
  const oldPair=w.pairProgress?.combinedLiftScores?.[item.muscles.join(',')]
  const combined=item.teamOnly?teamPower(room):oldPair!==undefined?oldPair*(w.eventId===9?1.22:1):room.players.reduce((n,p)=>n+liftPower(p,item.id,w),0)
  if(combined<item.required)return powerGateReason(combined,item.required)
  if(item.teamOnly&&room.players.some(p=>p.power<item.required*.15))
    return 'Каждому нужно хотя бы '+fmt(item.required*.15)+' мощи'
  if(item.id===29&&!w.championship)return 'Выиграйте «Чемпионат» в соревнованиях'
  if(item.id===60&&!w.mars)return 'Сначала поднимите Марс в Зале богов'
  return ''
}

function requiredRatio(room:RoomState,c:Session){
  const item=LIFTABLES[c.objectId-1],z=ZONES[(c.zone||room.world.unlocked)-1]
  return teamPower(room)/Math.max(1,item?.required??z.required)
}
function ruleFor(room:RoomState,c:Session):TapRule {
  return playableTapRule(coopTapRule(c.kind,c.contestId,c.zone||room.world.unlocked,requiredRatio(room,c),c.objectId))
}
const duration=(c:Session)=>c.contestId?(c.contestId===2?60000:25000):c.kind==='marathon'?60000:90000
const title=(c:Session)=>c.contestId?CONTESTS[c.contestId-1].name:c.objectId?LIFTABLES[c.objectId-1].name:
  c.kind==='marathon'?'Командный марафон':'Толкание платформы'
function invite(room:RoomState,p:PlayerState,action:GameAction,now:number) {
  if(room.coop)return notAllowed('Уже есть совместное действие')
  const partner=other(room,p),w=room.world
  if(!partner?.online||partner.zone!==p.zone)return notAllowed('Позовите друга в этот зал')
  const objectId=action.type==='invite'?action.objectId:0
  const contestId=action.type==='contest'?action.contestId:0
  const item=LIFTABLES[objectId-1]
  if(item){
    if(item.zone!==p.zone)return notAllowed('Предмет в другом зале')
    const reason=cooperativeRequirement(room,objectId)
    if(reason)return notAllowed(reason)
  }
  if(contestId&&w.unlocked<5)return notAllowed('Соревнования открываются на стадионе')
  if(action.type==='push'&&w.unlocked<2)return notAllowed('Сначала откройте двор')
  const kind:CoopKind=contestId===4?'carry':contestId===5?'push':contestId?'contest':
    action.type==='marathon'?'marathon':action.type==='push'?'push':
    objectId===60?'earth': [16,15,34].includes(objectId)?'carry':'lift'
  const target=contestId?[3,32,12,10,10,13][contestId-1]:kind==='earth'?18:kind==='push'?7:
    kind==='marathon'?32:kind==='carry'?4:objectId===25?12:item?.teamOnly?7:4
  const c:Session={
    kind,phase:'invite',objectId,hostId:p.id,zone:p.zone,startsAt:0,expiresAt:now+45000,
    progress:0,target,sync:0,reps:{[p.id]:0,[partner.id]:0},lastRep:{[p.id]:0,[partner.id]:0},
    contestId,scores:[],origins:{},taps:{},repQuality:{},syncConsumed:{}
  }
  if(kind!=='marathon')c.tapRule=ruleFor(room,c)
  if(contestId===1)c.bestAttempts=[]
  if(contestId===3)c.handoffs=0
  room.coop=c
  return accepted({type:'coop',playerId:p.id,message:p.name+' зовёт • '+title(c),objectId})
}

function accept(room:RoomState,p:PlayerState,now:number){
  const c=room.coop
  if(!c||c.phase!=='invite'||c.hostId===p.id||now>=c.expiresAt)return notAllowed('Нет действующего приглашения')
  if(room.players.length!==2||!room.players.every(v=>v.online&&v.zone===c.zone))return notAllowed('Оба должны быть в одном зале')
  if(c.objectId){
    const reason=cooperativeRequirement(room,c.objectId)
    if(reason)return notAllowed(reason)
  }
  for(const v of room.players)c.origins[v.id]={x:v.pos.x,z:v.pos.z}
  c.phase='countdown'; c.startsAt=now+3000; c.expiresAt=c.startsAt+duration(c)
  if(c.kind!=='marathon')c.tapRule=ruleFor(room,c)
  return accepted({type:'coop',message:title(c)+' • приготовьтесь!',objectId:c.objectId})
}

function finish(room:RoomState,c:Session,now:number,events:GameEvent[]){
  if(c.phase==='won'||room.players.length!==2||!room.players.every(v=>v.online&&c.reps[v.id]>0))return
  const w=room.world,item=LIFTABLES[c.objectId-1],z=ZONES[(c.zone||w.unlocked)-1]
  const first=!!item?.teamOnly&&!w.completed.includes(z.id)
  c.phase='won';c.progress=1;c.expiresAt=now+(c.kind==='earth'?8000:3200);c.taps={}
  if(first){
    w.completed.push(z.id)
    if(z.id<12){
      w.unlocked=Math.max(w.unlocked,z.id+1)
      events.push({type:'unlock',zone:z.id+1,message:'Открыт зал • '+ZONES[z.id].name})
    }else{
      w.won=true;w.wonAt=w.playTime
      events.push({type:'victory',message:'ВЫ ПОДНЯЛИ ЗЕМЛЮ! Теперь вы официально БОГИ КАЧАЛКИ'})
    }
  }
  if(item){
    w.coopLifts++
    w.teamRecords[item.id]=Math.max(w.teamRecords[item.id]||0,Math.min(...room.players.map(v=>c.reps[v.id])))
    if(item.id===59)w.mars=true
  }
  if(c.contestId){
    if(c.contestId===6)w.championship=true
    w.bestScores[c.contestId]=Math.max(w.bestScores[c.contestId]||0,c.scores[0])
  }
  const purse=teamPrize(w,z.id,first?'gate':c.contestId?'contest':c.kind==='marathon'?'marathon':'lift')
  w.fund=safeAmount(w.fund+Math.round(purse*.65))
  friend(w,(first?60:8)+c.sync,events)
  for(const p of room.players){
    const t=p.totals,n=c.reps[p.id]
    if(item){
      t.objects[item.id]=(t.objects[item.id]||0)+1;t.coopLifts++
      t.lifted=clamp(t.lifted+item.weight,0,1e36)
      if(item.weight>p.record){p.record=item.weight;t.records++}
      grow(p,w,z.id,item.muscles,first?4.2:1.55,now)
    }
    if(c.contestId)t.contests++
    if(c.kind!=='marathon'){t.workouts++;t.reps+=n;w.teamReps+=n}
    const cash=purse+((item&&t.objects[item.id]===1)?item.firstBonus:0)
    award(p,w,cash,first&&c.kind==='earth'?100000:first?240:48,events)
    checkQuests(p,w,events)
    if(first&&c.kind==='earth')p.title=playerTitle(p)
    events.push({type:'reward',playerId:p.id,message:'Вместе • '+title(c),money:cash})
  }
  if(first&&c.kind==='earth'&&room.players[0].title===room.players[1].title)room.players[1].title='Главный романтик гравитации'
}

/** A pair carries one shared load. Neither player can cross the line for the other. */
function route(room:RoomState,c:Session) {
  const [a,b]=room.players
  const distance=Math.min(...room.players.map(v=>clamp((v.pos.z-c.origins[v.id].z)/5.7,0,1)))
  const close=Math.abs(a.pos.z-b.pos.z)<3 && Math.abs(a.pos.x-b.pos.x)<4.5
  return {distance,close}
}

/** The relay alternates completed sets, not packets. The weight contest banks
 * three real paired efforts; a steadily faster set can add weight, never replace a partner. */
function recordAttempt(room:RoomState,c:Session,p:PlayerState,partner:PlayerState,synced:boolean){
  if(c.contestId===3){
    if(c.baton===partner.id)c.handoffs=(c.handoffs??0)+1
    c.baton=p.id
  }
  if(c.contestId!==1||c.reps[p.id]>c.reps[partner.id])return
  const z=ZONES[(c.zone||room.world.unlocked)-1]
  const strength=clamp(teamPower(room)/z.required,.5,1.3)
  const quality=((c.repQuality?.[p.id]??0)+(c.repQuality?.[partner.id]??0))*.5
  const weight=.72+.28*strength+(synced?.10:0)+quality*.12
  c.bestAttempts=[...(c.bestAttempts??[]),Math.round(100*weight)].sort((a,b)=>b-a).slice(0,3)
}

/** Different contest scores, same compact co-op input: no bot can fill a human slot. */
function contestProgress(room:RoomState,c:Session,now:number,events:GameEvent[]) {
  const [a,b]=room.players,aa=c.reps[a.id],bb=c.reps[b.id]
  const both=Math.min(aa,bb), shared=both+c.sync*.22
  const z=ZONES[(c.zone||room.world.unlocked)-1]
  const power=clamp(teamPower(room)/z.required,.5,1.3)
  const fraction=clamp((now-c.startsAt)/duration(c),0,1)
  const moving=c.kind==='carry'||c.kind==='push'
  const {distance,close}=moving?route(room,c):{distance:1,close:true}
  const score=[
    (c.bestAttempts??[]).reduce((sum,n)=>sum+n,0)/100,
    (aa+bb)/2,
    (c.handoffs??0)+Math.min(c.handoffs??0,c.sync)*.05,
    shared*(1+clamp((a.stats.stamina+b.stats.stamina)/z.required,0,.2)),
    (both+.25*c.sync)*Math.sqrt(power),
    shared*(.67+.33*power)
  ][c.contestId-1]*distance
  const league=leagueIndex(room.world.unlocked)
  const rivals=[.74,.81,.9].map((rate,i)=>Math.round(c.target*100*(rate+league*.012)*fraction*(1+Math.sin(fraction*Math.PI*2+i)*.04)))
  c.scores=[Math.round(100*Math.max(0,score)),...rivals]
  c.progress=clamp(score/c.target,0,distance)
  if(fraction<1)return
  const arrived=distance>=1&&close
  const complete=c.contestId!==1||c.bestAttempts?.length===3
  const each=c.contestId===1?3:c.contestId===3?Math.floor(c.target*.5):Math.ceil(c.target*.60)
  if(arrived&&complete&&both>=each&&c.scores[0]>Math.max(...rivals))finish(room,c,now,events)
  else{
    const reason=!arrived?'вдвоём доведите груз до финиша':
      both<each?'каждому не хватило повторов ('+Math.min(both,each)+' / '+each+')':'не хватило очков, попробуйте ещё раз'
    events.push({type:'coop',message:LEAGUES[league]+' лига • '+reason,
      retryContest:{id:c.contestId,zone:c.zone,attempt:c.startsAt}})
    room.coop=null
  }
}

export function advanceCoop(room:RoomState,now:number,events:GameEvent[]){
  const c=room.coop
  if(!c)return
  if(c.phase==='won'){if(now>=c.expiresAt)room.coop=null;return}
  if(room.players.length!==2||room.players.some(p=>!p.online||p.zone!==c.zone)){
    room.coop=null;return
  }
  if(c.phase==='countdown'&&now>=c.startsAt)c.phase='active'
  if((c.phase==='active'||c.phase==='divine')&&now<c.expiresAt&&c.taps){
    for(const p of room.players){
      const pending=c.taps[p.id],reason=pending&&expiredTap(pending,now)
      if(!reason)continue
      delete c.taps[p.id]
      events.push(tapFeedback(reason,p.id,c.objectId?{objectId:c.objectId}:{}))
    }
  }
  if(c.contestId&&c.phase==='active'){contestProgress(room,c,now,events);return}
  if(now>=c.expiresAt){room.coop=null;events.push({type:'coop',message:'Время вышло • попробуйте ещё раз'});return}
  if(c.phase==='invite'||c.phase==='countdown')return
  const [a,b]=room.players, left=c.reps[a.id],right=c.reps[b.id]
  const ratio=room.world.friendship>=28?.15:.1
  const paired=Math.min(left,right)
  const groupBonus=(modifiers(a,room.world,now)('coop')+modifiers(b,room.world,now)('coop'))*.25
  const strength=clamp(teamPower(room)/Math.max(1,LIFTABLES[c.objectId-1]?.required??ZONES[(c.zone||room.world.unlocked)-1].required),1,1.6)
  const reps=(paired+Math.min(c.sync,paired)*ratio)*(1+groupBonus+.18*(strength-1))/c.target
  const minimum=Math.max(1,Math.ceil(c.target*.74))
  if(c.kind==='carry'||c.kind==='push'){
    const {distance,close}=route(room,c)
    c.progress=.62*Math.min(1,reps)+.38*distance*Math.min(1,reps*2)
    if(reps>=1&&paired>=minimum&&distance>=1&&close)finish(room,c,now,events)
    else c.progress=Math.min(.99,c.progress)
    return
  }
  if(c.kind==='earth'&&c.phase==='active'){
    if(reps<.5||paired<Math.ceil(c.target*.5)){c.progress=Math.min(.49,reps);return}
    c.phase='divine';room.world.divineSync=true; room.world.unionUntil=now+24000
    // A long off-beat start must not consume the transformation and victory in one tick.
    // Count fresh pairs rather than waiting on an artificial animation timer.
    c.divineStartPairs=paired
    c.expiresAt=Math.max(c.expiresAt,now+10000)
    events.push({type:'ability',message:'Божественное объединение! Вместе до конца!'})
  }
  if(c.phase==='divine'){
    const fresh=paired-(c.divineStartPairs??0)
    c.progress=clamp(.5+(reps-.5)*1.3,.5,Math.min(1,.5+.125*fresh))
  }else c.progress=Math.min(1,reps)
  if(c.progress>=1&&paired>=minimum)finish(room,c,now,events)
  else c.progress=Math.min(.99,c.progress)
}

export function coopRep(room:RoomState,p:PlayerState,now:number,fromExercise=false,attemptStart?:number):ActionResult {
  const c=room.coop,partner=other(room,p)
  if(!c||!partner?.online||partner.zone!==p.zone||c.phase==='won'||c.phase==='invite')return notAllowed('Сначала подтвердите совместное действие')
  if(!fromExercise&&attemptStart!==c.startsAt)return notAllowed('Попытка уже сменилась. Начните новую серию')
  if(now<c.startsAt||now>=c.expiresAt)return notAllowed('Подождите отсчёта')
  if(c.kind==='marathon'&&!fromExercise)return notAllowed('Повторяйте на любом тренажёре')
  if(c.contestId===3&&c.baton===p.id)return accepted()
  if(c.lastRep[p.id]&&now-c.lastRep[p.id]<650)return accepted()
  const cost=fromExercise||room.world.eventId===6?0:Math.max(0,2*(1-modifiers(p,room.world,now)('endurance')))
  const taps=c.taps??(c.taps={})
  if(p.energy<cost){
    if(taps[p.id]){
      delete taps[p.id]
      return accepted(tapFeedback('tapEnergy',p.id,c.objectId?{objectId:c.objectId}:{}))
    }
    return notAllowed('Восстановите энергию')
  }
  if(c.phase==='countdown')c.phase='active'
  let quality=0
  if(!fromExercise){
    const rule=c.tapRule??(c.tapRule=ruleFor(room,c))
    const next=addTap(taps[p.id],rule,now)
    if(next.state==='fast')return accepted()
    if(next.state==='failed'){
      delete taps[p.id]
      return accepted(tapFeedback(next.reason,p.id,c.objectId?{objectId:c.objectId}:{}))
    }
    if(next.state==='partial'){taps[p.id]=next.progress;return accepted()}
    quality=next.quality
    delete taps[p.id]
  }
  const events:GameEvent[]=[]
  const beforeSync=c.sync
  const consumed=c.syncConsumed??(c.syncConsumed={})
  const qualities=c.repQuality??(c.repQuality={})
  qualities[p.id]=quality
  c.reps[p.id]++; c.lastRep[p.id]=now
  // Completed reps can line up for a bonus. No event/phase requires exact timing,
  // and a partner's already-consumed rep cannot be reused.
  if(c.lastRep[partner.id]>(consumed[partner.id]??0) && now-c.lastRep[partner.id]<=syncWindow(p,partner,room.world)){
    c.sync++
    consumed[p.id]=now;consumed[partner.id]=c.lastRep[partner.id]
    p.lastSync=now;partner.lastSync=c.lastRep[partner.id]
    if(!fromExercise){p.totals.sync++;partner.totals.sync++}
  }
  if(c.contestId)recordAttempt(room,c,p,partner,c.sync>beforeSync)
  if(!fromExercise){
    p.energy-=cost; p.lastRep=now; p.lastActivity=now; p.lastObject=c.objectId; p.lastExercise=0
  }
  advanceCoop(room,now,events)
  return accepted(...events)
}
/** One deliberate spot per athlete. It protects an ongoing, already active
 * teammate's pause deadline, never earns a click or extends the whole round. */
function spotPartnerTap(room:RoomState,p:PlayerState,expected:number,now:number):ActionResult {
  const c=room.coop,v=other(room,p)
  if(!c||!v||!near(p,v)||c.startsAt!==expected||c.kind==='marathon'||
      (c.phase!=='active'&&c.phase!=='divine')||now<c.startsAt||now>=c.expiresAt)
    return notAllowed('Страховка доступна только рядом с другом в текущей попытке')
  if(c.spottedBy?.[p.id])return notAllowed('Вы уже страховали друга в этой попытке')
  if(!c.reps[p.id])return notAllowed('Сначала завершите свой повтор')
  const tap=c.taps?.[v.id]
  if(!tap||tap.count<2||expiredTap(tap,now)||now-tap.lastTapAt<220)
    return notAllowed('Страховка доступна во время паузы в начатой серии друга')
  const grace=Math.min(250,tap.expiresAt-tap.mustTapBy,c.expiresAt-tap.mustTapBy)
  if(grace<=0)return notAllowed('Общий срок серии не продлевается')
  if(p.energy<4)return notAllowed('Для страховки нужно 4 энергии')
  p.energy-=4
  ;(c.spottedBy??(c.spottedBy={}))[p.id]=true
  tap.mustTapBy+=grace
  return accepted({type:'coop',message:'Страховка • ещё '+grace+' мс до срыва серии'})
}

export function cooperate(room:RoomState,p:PlayerState,action:GameAction,now:number):ActionResult {
  switch(action.type){
    case 'cancel':
      if(!room.coop || room.coop.phase==='won')return notAllowed('Нет активного испытания')
      room.coop=null
      return accepted({type:'coop',message:'Совместное действие отменено'})
    case 'accept':return accept(room,p,now)
    case 'rep':return coopRep(room,p,now,false,action.startsAt)
    case 'spotTap':return spotPartnerTap(room,p,action.startsAt,now)
    default:return invite(room,p,action,now)
  }
}
