import type {PlayerState,RoomState} from '../types'
import type {GameAction,GameEvent,ActionResult} from './types'
import {SPECS,gearById} from './content'
import {ZONES} from './catalog'
import {createPlayerProgress,createRoomProgress,roll} from './state'
import {accepted,award,checkQuests,friend,near,notAllowed,other} from './reward'
import {REST_ASSIST_MS,updatePower} from './formulas'
import {leftRest} from '../world/rest'

/** Prestige is an explicit two-person vote; disconnect and room reset clear the vote at the server. */
function prestige(room:RoomState,p:PlayerState,now:number) {
  const w=room.world
  if(!w.won||room.coop||room.players.length!==2||!room.players.every(v=>v.online))return notAllowed('Оба должны подтвердить после победы')
  if(!w.prestigeVote||w.prestigeVote===p.id){
    w.prestigeVote=p.id
    return accepted({type:'prestige',playerId:p.id,message:p.name+' предлагает начать новую игру+'})
  }
  const prestige=w.prestige+1
  const nextSeed=Math.floor(roll(w)*4294967296)
  Object.assign(w,createRoomProgress(nextSeed),{prestige,lastTick:now})
  for(const v of room.players){
    const inventory=v.inventory.filter(id=>['aura','trail','accessory'].includes(gearById.get(id)?.slot??''))
    const achievements=v.achievements
    Object.assign(v,createPlayerProgress(),{inventory,achievements,cardioMs:v.cardioMs??0,energy:Math.min(v.energy,100),zone:1,title:'Возвращение • '+prestige})
  }
  return accepted({type:'prestige',message:'Новая игра+ • круг '+prestige})
}

export function support(room:RoomState,p:PlayerState,action:GameAction,now:number):ActionResult {
  const v=other(room,p),w=room.world
  const events:GameEvent[]=[]
  if(action.type==='cancelPrestige'){
    w.prestigeVote=null
    return accepted({type:'prestige',message:'Прогресс сохранён • продолжаем игру'})
  }
  if(action.type==='prestige')return prestige(room,p,now)
  if(action.type==='ability'){
    const spec=SPECS.find(s=>s.id===p.spec)
    if(!spec)return notAllowed('Сначала выберите специализацию')
    if(p.abilityReady>now)return notAllowed('Способность восстанавливается')
    p.abilityUntil=now+20000; p.abilityReady=now+90000
    if(p.spec==='coach'){
      p.boostedUntil=p.abilityUntil
      if(v?.online)v.boostedUntil=p.abilityUntil
    }
    updatePower(p,w,now)
    return accepted({type:'ability',playerId:p.id,message:spec.ability})
  }
  if(!v?.online)return notAllowed('Напарник не в сети')
  if(action.type==='teleport'){
    if(room.coop||w.friendship<12)return notAllowed('Доступно с дружбы 12 вне испытания')
    p.zone=v.zone; p.pos={...v.pos,x:v.pos.x+(v.pos.x>0?-1:1),y:0}
    p.pendingSync=null;p.lastExercise=0;p.lastObject=0;p.combo=0
    return accepted({type:'travel',playerId:p.id,zone:p.zone,message:'Телепортация к другу'})
  }
  if(!near(p,v))return notAllowed('Подойдите друг к другу')
  if(action.type==='union'){
    if(w.friendship<30)return notAllowed('Нужен уровень дружбы 30')
    if(w.unionReady>now)return notAllowed('Объединение восстанавливается')
    w.unionUntil=now+30000;w.unionReady=now+120000
    return accepted({type:'ability',message:'Божественное объединение!'})
  }
  if(p.supportReady>now)return notAllowed('Помощь восстанавливается')
  if(action.type==='assist'){
    if(now-v.lastRep>4500||v.lastRep===0||!v.lastExercise)return notAllowed('Страхуйте во время подхода друга')
    if(p.energy<4)return notAllowed('Восстановите силы')
    p.energy-=4
    v.boostedUntil=now+(w.friendship>=5?15000:10000)
    p.totals.assists++; p.supportReady=now+18000
    const grant=ZONES[(p.zone||w.unlocked)-1].income*10
    for(const player of room.players)award(player,w,grant,12,events)
    friend(w,3,events)
    events.push({type:'coop',message:'Страховка • бонус к следующему подходу',money:grant})
    // The spotter may never touch the machine themselves. Grant their achievement here,
    // not on the next unrelated training session.
    for(const player of room.players)checkQuests(player,w,events)
  }else if(action.type==='boost'){
    if(w.friendship<18)return notAllowed('Нужен уровень дружбы 18')
    if(p.energy<20)return notAllowed('Нужно 20 энергии')
    p.energy-=20;v.boostedUntil=now+30000;p.supportReady=now+60000
    friend(w,3,events)
    events.push({type:'ability',message:'Передача силы • 30 секунд'})
  }else if(action.type==='share'){
    if(!v.resting||v.resting.interrupted||leftRest(v.pos,v.resting)||v.energy>=v.maxEnergy)
      return notAllowed('Напарник сначала должен начать отдых')
    if((v.restAssistUntil??0)>now)return notAllowed('Напарнику уже помогают отдохнуть')
    if(p.energy<4)return notAllowed('Для помощи нужно 4 энергии')
    p.energy-=4;v.restAssistFrom=now;v.restAssistUntil=now+REST_ASSIST_MS;p.supportReady=now+20000
    friend(w,2,events)
    events.push({type:'ability',message:p.name+' помогает отдохнуть • быстрее на 25% в течение 4 с'})
  }else return notAllowed('Неизвестная способность')
  return accepted(...events)
}
