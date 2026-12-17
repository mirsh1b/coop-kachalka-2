import type {RoomState,PlayerState} from '../types'
import type {GameAction,GameEvent,ActionResult} from './types'
import {PETS,SPECS,TALENTS,gearById} from './content'
import {safeAmount} from './state'
import {gymCost,price,resetCost,salePrice,specCost,updatePower} from './formulas'
import {accepted,checkQuests,notAllowed} from './reward'

export function purchase(room:RoomState,p:PlayerState,action:GameAction,now:number):ActionResult {
  const w=room.world,events:GameEvent[]=[]
  let message='', itemId:string|undefined
  if(room.coop && room.coop.phase!=='invite'&&room.coop.phase!=='won')return notAllowed('Закончите командное действие')
  switch(action.type){
    case 'buy':case 'equip':case 'unequip':case 'sell':{
      const item=gearById.get(action.itemId)
      if(!item)return notAllowed('Нет такого предмета')
      itemId=item.id
      const slot=item.slot
      if(action.type==='buy'){
        if(p.inventory.includes(item.id))return notAllowed('Уже в инвентаре')
        const cost=price(p,item,w)
        if(w.unlocked<item.zone||p.level<item.level)return notAllowed('Сначала повысьте уровень и откройте нужный зал')
        if(p.money<cost)return notAllowed('Не хватает денег')
        p.money-=cost; p.totals.purchases++; p.inventory.push(item.id)
        if(!p.equipment[slot])p.equipment[slot]=item.id
        message='Куплено • '+item.name
      } else {
        if(!p.inventory.includes(item.id))return notAllowed('У вас нет такого предмета')
        if(action.type==='sell'&&item.zone>w.unlocked)return notAllowed('После престижа продажа откроется в прежнем зале')
        if(action.type==='equip'){
          if(p.equipment[slot]===item.id)return notAllowed('Уже надето')
          p.equipment[slot]=item.id;message='Надето • '+item.name
        }else if(action.type==='unequip'){
          if(p.equipment[slot]!==item.id)return notAllowed('Не надето')
          delete p.equipment[slot];message='Снято • '+item.name
        }else{
          if(p.equipment[slot]===item.id)delete p.equipment[slot]
          p.inventory.splice(p.inventory.indexOf(item.id),1)
          // Maximum discount is 55%; a sale may never become a buy/sell arbitrage.
          p.money=safeAmount(p.money+salePrice(item))
          message='Продано • '+item.name
        }
      }
      break
    }
    case 'talent':{
      const t=TALENTS.find(v=>v.id===action.talentId)
      if(!t)return notAllowed('Нет такого таланта')
      if(t.requires&&!p.talents[t.requires])return notAllowed('Откройте предыдущий талант')
      if((p.talents[t.id]||0)>=t.max)return notAllowed('Талант уже максимального уровня')
      if(p.talentPoints<t.cost)return notAllowed('Не хватает очков талантов')
      p.talents[t.id]=(p.talents[t.id]||0)+1; p.talentPoints-=t.cost
      message=t.name+' • '+p.talents[t.id];break
    }
    case 'resetTalents':{
      const refund=TALENTS.reduce((n,t)=>n+(p.talents[t.id]||0)*t.cost,0)
      if(!refund)return notAllowed('Сбрасывать пока нечего')
      if(p.money<resetCost(w))return notAllowed('Не хватает денег')
      p.money-=resetCost(w);p.talentPoints+=refund;p.talents={}
      message='Возвращено очков: '+refund;break
    }
    case 'specialize':{
      const spec=SPECS.find(v=>v.id===action.spec)
      if(!spec||w.unlocked<3||p.level<15)return notAllowed('Доступно с 15 уровня в фитнес-клубе')
      if(p.spec===spec.id)return notAllowed('Специализация уже выбрана')
      const cost=specCost(p,w,spec.id)
      if(p.money<cost)return notAllowed('Не хватает денег')
      p.money-=cost;p.spec=spec.id;p.abilityUntil=0
      if(w.pairProgress){const known=w.pairProgress.specializations??=[];if(!known.includes(spec.id))known.push(spec.id)}
      message='Специализация • '+spec.name;break
    }
    case 'pet':{
      const pet=PETS.find(v=>v.id===action.petId)
      if(!pet||pet.zone>w.unlocked)return notAllowed('Сначала откройте нужный зал')
      if(!Object.hasOwn(p.pets,pet.id)){
        if(p.money<pet.price)return notAllowed('Не хватает денег')
        p.money-=pet.price; p.pets[pet.id]=0; p.totals.purchases++
      }
      p.pet=p.pet===pet.id?null:pet.id
      message=p.pet?'Рядом • '+pet.name:'Питомец отдыхает';break
    }
    case 'donate':
      if(p.money<action.amount || action.amount>Number.MAX_SAFE_INTEGER-w.fund)return notAllowed('Недопустимая сумма')
      p.money-=action.amount; w.fund+=action.amount;message='Командный фонд пополнен';break
    case 'upgradeGym':{
      const cost=gymCost(w)
      if(!cost)return notAllowed('Зал уже улучшен до максимума')
      if(w.fund<cost)return notAllowed('Не хватает денег в командном фонде')
      w.fund-=cost; w.gymLevel++; message='Наша качалка • уровень '+w.gymLevel
      for(const player of room.players)updatePower(player,w,now)
      break
    }
    default:return notAllowed('Неизвестный выбор')
  }
  updatePower(p,w,now)
  events.push({type:action.type==='buy'?'buy':'equip',message,playerId:p.id,itemId})
  checkQuests(p,w,events)
  return accepted(...events)
}
