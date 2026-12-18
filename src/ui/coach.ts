import type {Anchor, PlayerState, RoomState} from '../../shared/types';
import { LIFTABLES, QUESTS, challengeHint, questProgress, requirement, teamPower, zoneById } from '../../shared/rpg';
import { btn, clamp, esc, icon, kbd, meter, n, strengthGoalPercent } from './kit';
import { layout } from '../../shared/world/layout';

// The invite is accepted only when both players are close to its station.
// Explain where to meet without moving the camera or interrupting the first workout.
export function rendezvous(room:RoomState,p:PlayerState,near:Anchor|null,tip:string):string {
  const w=room.world,goal=zoneById(w.unlocked).goal;
  if(w.won)return 'Нажмите Esc, чтобы открыть меню';
  if(p.zone!==w.unlocked)return 'Карта · M → зал '+w.unlocked;
  if(w.unlocked===1&&w.teamReps<3){
    if(near?.kind==='exercise')return 'Жмите ЛКМ или Пробел. В серии считайте отдельные нажатия';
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
  const ratio=clamp(teamPower(room)/requirement(room));
  return `<button type="button" class="cap" data-do="nav:quests" title="Открыть задания">${icon('quest')}<span>Задача команды</span>${kbd('J')}</button>
    <b class="goal-title">${esc(title)}</b>
    <div class="line goal-meter">${meter(ratio,'violet')}<strong>${strengthGoalPercent(ratio)}</strong></div>
    <small class="goal-hint">${esc(hint)}</small>${detail}`;
}

const knownRestAnchors=new Map<number,Anchor[]>();
export function restDestination(p:PlayerState,near?:Anchor|null):string{
  if(near?.kind==='rest')return 'Зона отдыха рядом · E';
  let seats=knownRestAnchors.get(p.zone);
  if(!seats){seats=layout(p.zone).filter(a=>a.kind==='rest');knownRestAnchors.set(p.zone,seats)}
  if(!seats.length)return 'Найдите зону отдыха · E';
  const distance=Math.ceil(Math.min(...seats.map(a=>Math.hypot(p.pos.x-a.x,p.pos.z-a.z))));
  return 'Зона отдыха · '+distance+' м по прямой';
}

export function powers(room:RoomState,p:PlayerState,near?:Anchor|null){
  const now=room.now,w=room.world;
  const time=(until:number)=>Math.ceil((until-now)/1000)+' с';
  const abilityRunning=p.abilityUntil>now;
  const action=abilityRunning?'Способность · '+time(p.abilityUntil):
    p.spec?'R · '+(p.abilityReady<=now?'Способность готова':time(p.abilityReady)):'Tab · Прокачка';
  const buffs=[
    p.boostedUntil>now?'Помощь друга '+time(p.boostedUntil):'',
    w.unionUntil>now?'Объединение '+time(w.unionUntil):''
  ].filter(Boolean);
  const ratio=clamp(p.energy/p.maxEnergy);
  const ownEnergy='pairProgress' in w&&!!w.pairProgress;
  const note=p.resting?'<small class="energy-resting">Восстановление · отдых</small>':p.cardio?.startedAt?
    '<small class="energy-resting">Кардио тратит энергию</small>':ratio<.2?
    `<small class="energy-rest-guide" title="Энергия возвращается только в зоне отдыха. Подойдите к ней и нажмите E.">${esc(restDestination(p,near))}${p.energy<=0?'<span>Идти можно и без энергии</span>':''}</small>`:
    ratio<1?'<small class="energy-rest-rule">Восстанавливается только в зоне отдыха</small>':'';
  return `<div class="line energy-meta" data-warning="${ratio<.2}"><b>${icon('power')} ${ownEnergy?'Моя энергия':'Энергия'}</b><strong>${n(Math.floor(p.energy))} <small>/ ${n(Math.floor(p.maxEnergy))}</small></strong></div>
    ${meter(ratio,'blue')}${note}<small class="energy-action" data-ability-running="${abilityRunning}">${action}</small>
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
  return `<section class="gu-invite glass" data-stable-work="invite:${esc(c.hostId)}:${c.expiresAt}"><div class="cap">Вдвоём <span>${seconds} с</span></div><b>${esc(title)}</b>
    <p>${mine?'Ждём ответа напарника':esc(host)+' приглашает вас'}</p>
    ${place?'<small>'+esc(place)+'</small>':''}<div class="row" data-stable-work="invite-actions">
    ${mine?'':btn('do:accept','Принять','tick','gold',false,'Q')}${btn('do:cancel','Отмена','close')}</div></section>`;
}

/** Only a completed ordinary hall offers this shortcut. The real server travel
 * action still checks access, and each player chooses it independently. */
export function nextHallButton(room:RoomState,p:PlayerState){
  const zone=p.zone,next=zone+1;
  if(!room.started||room.coop||p.resting||p.cardio||p.pressSet||p.liftAttempt||p.pendingSync||
    !Number.isInteger(zone)||zone<1||!zoneById(next)||next>room.world.unlocked||
    !room.world.completed.includes(zone))return '';
  return btn('do:travel:'+next,'В следующий зал','map','slate hall-forward');
}
