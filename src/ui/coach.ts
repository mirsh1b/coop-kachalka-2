import type {Anchor, PlayerState, RoomState} from '../../shared/types';
import { LIFTABLES, QUESTS, challengeHint, questProgress, requirement, teamPower, zoneById } from '../../shared/rpg';
import { btn, esc, icon, kbd, meter, n } from './kit';

// The invite is accepted only when both players are close to its station.
// Explain where to meet without moving the camera or interrupting the first workout.
export function rendezvous(room:RoomState,p:PlayerState,near:Anchor|null,tip:string):string {
  const w=room.world,goal=zoneById(w.unlocked).goal;
  if(w.won)return 'Нажмите Esc, чтобы открыть меню';
  if(p.zone!==w.unlocked)return 'Карта · M → зал '+w.unlocked;
  if(w.unlocked===1&&w.teamReps<3){
    if(near?.kind==='exercise')return 'Жмите сами в зелёной зоне для бонуса';
    return 'Бутылки на стойке слева от входа';
  }
  if(tip!==goal)return goal;
  const friend=room.players.find(v=>v.id!==p.id);
  if(!friend?.online)return 'Позовите напарника обратно в зал';
  if(friend.zone!==p.zone)return 'Встретьтесь в одном зале · Карта M';
  if(near?.kind!=='coop')return 'Встретьтесь в золотом круге в центре зала';
  return 'Нажмите Q. Напарник тоже нажимает Q у снаряда';
}

export function objective(room:RoomState,p:PlayerState,near:Anchor|null){
  const w=room.world,z=zoneById(w.unlocked);
  const title=w.unlocked===1&&!w.teamReps&&near?.kind!=='exercise'?
    'Подойдите к бутылкам · E':challengeHint(room);
  const hint=rendezvous(room,p,near,title);
  const q=QUESTS.find(v=>v.zone===(p.zone||w.unlocked)&&v.kind==='side'&&!p.quests.completed.includes(v.id));
  const detail=q&&!w.won&&w.teamReps>=3&&title!==z.goal?
    `<small class="microgoal">${icon('quest')}<span>${esc(q.name)}</span><b>${n(questProgress(q,p,w))}/${n(q.goal)}</b></small>`:'';
  return `<button type="button" class="cap" data-do="nav:quests" title="Открыть задания">Задача команды ${kbd('J')}</button>
    <b>${esc(title)}</b>${meter(teamPower(room)/requirement(room),'violet')}
    <small>${esc(hint)}</small>${detail}`;
}

export function powers(room:RoomState,p:PlayerState){
  const now=room.now,w=room.world;
  const time=(until:number)=>Math.ceil((until-now)/1000)+' с';
  const action=p.abilityUntil>now?'Способность · '+time(p.abilityUntil):
    p.spec?'R · '+(p.abilityReady<=now?'Способность готова':time(p.abilityReady)):'Tab · Характеристики';
  const buffs=[
    p.boostedUntil>now?'Помощь друга '+time(p.boostedUntil):'',
    w.unionUntil>now?'Объединение '+time(w.unionUntil):''
  ].filter(Boolean);
  return `<div class="line"><b>Энергия</b><strong>${n(Math.floor(p.energy))} / ${n(Math.floor(p.maxEnergy))}</strong></div>
    ${meter(p.energy/p.maxEnergy,'blue')}<small>${action}</small>
    ${buffs.length?'<small class="ok buffs">'+buffs.join(' · ')+'</small>':''}`;
}

export function invitation(room:RoomState,p:PlayerState,title:string|undefined){
  const c=room.coop;
  if(!c||c.phase!=='invite')return '';
  const mine=c.hostId===p.id;
  const host=room.players.find(v=>v.id===c.hostId)?.name||'Напарник';
  const item=c.objectId?LIFTABLES[c.objectId-1]:null;
  const place=item?(item.teamOnly?'Золотой круг в центре зала':'Стойка с предметом справа от входа'):'';
  const seconds=Math.max(0,Math.ceil((c.expiresAt-room.now)/1000));
  return `<section class="gu-invite glass"><div class="cap">Вдвоём <span>${seconds} с</span></div><b>${esc(title)}</b>
    <p>${mine?'Ждём ответа напарника':esc(host)+' приглашает вас'}</p>
    ${place?'<small>'+esc(place)+'</small>':''}<div class="row">
    ${mine?'':btn('do:accept','Принять','tick','gold',false,'Q')}${btn('do:cancel','Отмена','close')}</div></section>`;
}

