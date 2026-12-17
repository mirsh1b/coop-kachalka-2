import type {RoomState,PlayerState} from '../types'
import type {CoopActionState as Session, CoopKind, GameAction,GameEvent,ActionResult} from './types'
import {ZONES,LIFTABLES} from './catalog'
import {CONTESTS,LEAGUES,leagueIndex} from './content'
import {accepted,award,checkQuests,friend,grow,notAllowed,other,syncWindow} from './reward'
import {clamp,fmt,safeAmount,effort} from './state'
import {liftPower,modifiers,teamPower,teamPrize} from './formulas'
import {playerTitle} from './quests'

export function cooperativeRequirement(room:RoomState,objectId:number):string {
  const item=LIFTABLES[objectId-1],w=room.world
  if(!item||item.zone>w.unlocked)return 'Этот зал ещё закрыт'
  const oldPair=w.pairProgress?.combinedLiftScores?.[item.muscles.join(',')]
  const combined=item.teamOnly?teamPower(room):oldPair!==undefined?oldPair*(w.eventId===9?1.22:1):room.players.reduce((n,p)=>n+liftPower(p,item.id,w),0)
  if(combined<item.required)return 'Мощь команды '+fmt(combined)+' / '+fmt(item.required)
  if(item.teamOnly&&room.players.some(p=>p.power<item.required*.15))
    return 'Каждому нужно хотя бы '+fmt(item.required*.15)+' мощи'
  if(item.id===29&&!w.championship)return 'Выиграйте «Чемпионат» в соревнованиях'
  if(item.id===60&&!w.mars)return 'Сначала поднимите Марс в Зале богов'
  return ''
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
    contestId,scores:[],origins:{}
  }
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
  return accepted({type:'coop',message:title(c)+' • приготовьтесь!',objectId:c.objectId})
}

function finish(room:RoomState,c:Session,now:number,events:GameEvent[]){
  if(c.phase==='won'||room.players.length!==2||!room.players.every(v=>v.online&&c.reps[v.id]>0))return
  const w=room.world,item=LIFTABLES[c.objectId-1],z=ZONES[(c.zone||w.unlocked)-1]
  const first=!!item?.teamOnly&&!w.completed.includes(z.id)
  c.phase='won';c.progress=1;c.expiresAt=now+(c.kind==='earth'?8000:3200)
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

/** A relay needs alternating inputs, not merely two large totals. The weight contest retains
 * only the three heaviest paired attempts, so spamming a button cannot replace good timing. */
function recordAttempt(room:RoomState,c:Session,p:PlayerState,partner:PlayerState,now:number,synced:boolean){
  if(c.contestId===3){
    if(c.baton===partner.id)c.handoffs=(c.handoffs??0)+1
    c.baton=p.id
  }
  if(c.contestId!==1||c.reps[p.id]>c.reps[partner.id])return
  const z=ZONES[(c.zone||room.world.unlocked)-1]
  const strength=clamp(teamPower(room)/z.required,.5,1.3)
  const timing=effort(now)
  const weight=.65+.35*strength+(synced?.19:0)+(timing>=.35&&timing<=.65?.06:0)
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
  if(arrived&&complete&&both>0&&c.scores[0]>Math.max(...rivals))finish(room,c,now,events)
  else{
    const reason=arrived?'не хватило очков, попробуйте ещё раз':'вдвоём доведите груз до финиша'
    events.push({type:'coop',message:LEAGUES[league]+' лига • '+reason})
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
  if(c.contestId&&c.phase==='active'){contestProgress(room,c,now,events);return}
  if(now>=c.expiresAt){room.coop=null;events.push({type:'coop',message:'Время вышло • попробуйте ещё раз'});return}
  if(c.phase==='invite'||c.phase==='countdown')return
  const [a,b]=room.players, left=c.reps[a.id],right=c.reps[b.id]
  const ratio=room.world.friendship>=28?.15:.1
  const paired=Math.min(left,right)
  const groupBonus=(modifiers(a,room.world,now)('coop')+modifiers(b,room.world,now)('coop'))*.25
  const strength=clamp(teamPower(room)/Math.max(1,LIFTABLES[c.objectId-1]?.required??ZONES[(c.zone||room.world.unlocked)-1].required),1,1.6)
  const reps=(paired+c.sync*ratio)*(1+groupBonus+.18*(strength-1))/c.target
  if(c.kind==='carry'||c.kind==='push'){
    const {distance,close}=route(room,c)
    c.progress=.5*Math.min(1,reps)+.5*distance
    if(reps>=1&&distance>=1&&close)finish(room,c,now,events)
    return
  }
  if(c.kind==='earth'&&c.phase==='active'){
    if(reps<.5||c.sync<3){c.progress=Math.min(.49,reps);return}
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
  if(c.progress>=1&&paired>0)finish(room,c,now,events)
}

export function coopRep(room:RoomState,p:PlayerState,now:number,fromExercise=false):ActionResult {
  const c=room.coop,partner=other(room,p)
  if(!c||!partner?.online||partner.zone!==p.zone||c.phase==='won'||c.phase==='invite')return notAllowed('Сначала подтвердите совместное действие')
  if(now<c.startsAt||now>=c.expiresAt)return notAllowed('Подождите отсчёта')
  if(c.kind==='marathon'&&!fromExercise)return notAllowed('Повторяйте на любом тренажёре')
  if(c.lastRep[p.id]&&now-c.lastRep[p.id]<650)return notAllowed('Дождитесь следующего повторения')
  const cost=fromExercise?0:Math.max(0,2*(1-modifiers(p,room.world,now)('endurance')))
  if(p.energy<cost)return notAllowed('Восстановите энергию')
  if(c.phase==='countdown')c.phase='active'
  const events:GameEvent[]=[]
  const beforeSync=c.sync
  c.reps[p.id]++; c.lastRep[p.id]=now
  // Match by unused timestamps, not equal packet counts. A dropped or delayed input must not
  // permanently block the final transformation while two players are still lifting together.
  if(c.lastRep[partner.id]>partner.lastSync && now-c.lastRep[partner.id]<=syncWindow(p,partner,room.world)){
    c.sync++
    p.lastSync=now
    partner.lastSync=c.lastRep[partner.id]
    if(!fromExercise){p.totals.sync++;partner.totals.sync++}
  }
  if(c.contestId)recordAttempt(room,c,p,partner,now,c.sync>beforeSync)
  if(!fromExercise){
    p.energy-=cost; p.lastRep=now; p.lastActivity=now; p.lastObject=c.objectId; p.lastExercise=0
  }
  advanceCoop(room,now,events)
  return accepted(...events)
}
export function cooperate(room:RoomState,p:PlayerState,action:GameAction,now:number):ActionResult {
  switch(action.type){
    case 'cancel':
      if(!room.coop || room.coop.phase==='won')return notAllowed('Нет активного испытания')
      room.coop=null
      return accepted({type:'coop',message:'Совместное действие отменено'})
    case 'accept':return accept(room,p,now)
    case 'rep':return coopRep(room,p,now)
    default:return invite(room,p,action,now)
  }
}
