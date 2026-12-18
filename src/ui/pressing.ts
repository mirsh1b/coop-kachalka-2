import type {CoopActionState,PlayerState} from '../../shared/types';
import {clamp,esc,meter,n} from './kit';

/** Lines below are rendered from server metadata, never from a client click count. */
export type PressRule={target:number;windowMs:number;minGapMs:number;maxGapMs:number};
export type PressProgress={count:number;startedAt:number;expiresAt:number;lastTapAt:number;mustTapBy?:number;quality?:number};
type PressSnapshot={kind:'train'|'lift';id:number}&PressProgress&PressRule;
type CoopTapView={tapRule?:PressRule|null;taps?:Record<string,PressProgress|undefined>};

export const pressRuleOf=(terms:object|null|undefined):PressRule|null=>
  (terms as {pressRule?:PressRule|null}|undefined)?.pressRule??null;
export const pressSetOf=(player:object):PressSnapshot|undefined=>
  (player as {pressSet?:PressSnapshot}).pressSet;
export const coopTapOf=(coop:object):CoopTapView=>coop as CoopTapView;

export const pressClock=(ends:number,duration:number,label='',isGap=false)=>
  '<div class="risk-clock '+(isGap?'risk-gap':'')+'" data-risk-clock="'+ends+'" data-window="'+duration+'">'
  +'<i data-risk-fill></i>'+(label?'<small>'+esc(label)+'</small>':'')+'<b data-risk-seconds>'+n(duration/1000)+' с</b></div>';

const readableTime=(ms:number)=>Math.max(.1,Math.round(ms/100)/10);

export function pressRulesText(rule:PressRule){
  return 'Наберите '+n(rule.target)+' нажатий за '+n(readableTime(rule.windowMs))+' с. '
    +(rule.maxGapMs>0?'Пауза дольше '+n(readableTime(rule.maxGapMs))+' с сорвёт серию. ':'')
    +'Каждое нажатие отдельно; слишком частые не засчитываются.';
}

export function pressSeries(rule:PressRule,progress?:PressProgress,caption='Нажатия за повтор'){
  const target=Math.max(1,rule.target),count=Math.min(Math.max(0,progress?.count??0),target);
  const span=progress?Math.max(1,progress.expiresAt-progress.startedAt):rule.windowMs;
  const clocks=progress?'<div class="risk-clocks press-clocks">'
    +pressClock(progress.expiresAt,span,'Вся серия')
    +(progress.mustTapBy&&rule.maxGapMs>0?pressClock(progress.mustTapBy,rule.maxGapMs,'До срыва',true):'')
    +'</div>':'';
  return '<div class="press-series" data-press-count="'+count+'" data-press-target="'+target+'"'
    +' data-press-min-gap="'+rule.minGapMs+'" data-press-max-gap="'+rule.maxGapMs+'">'
    +'<div class="line press-counter"><small>'+esc(caption)+'</small><strong>'+n(count)+' <small>/ '+n(target)+'</small></strong></div>'
    +'<div role="progressbar" aria-label="'+esc(caption)+'" aria-valuemin="0" aria-valuemax="'+target+'" aria-valuenow="'+count+'">'
    +meter(clamp(count/target),'press-fill')+'</div>'+clocks+'</div>';
}


export type SpotState='ready'|'hold'|'setup'|'distance'|'tired'|'used'|'settling';
export const spotNote:Record<SpotState,string>={
  ready:'Можно помочь: до +0,25 с к паузе друга, один раз за испытание.',
  hold:'Страховка станет доступна, если друг замешкается после двух нажатий.',
  setup:'Завершите свой повтор, чтобы страховать друга.',
  distance:'Подойдите ближе к другу для страховки.',
  tired:'Для страховки нужно 4 вашей энергии.',
  used:'Страховка уже использована в этом испытании.',
  settling:'Подтверждаем страховку…',
};
export function spotState(c:CoopActionState,p:PlayerState,partner:PlayerState|undefined,now:number):SpotState{
  if(c.spottedBy?.[p.id])return 'used';
  if(!c.reps[p.id])return 'setup';
  if(p.energy<4)return 'tired';
  if(!partner?.online||partner.zone!==p.zone||Math.hypot(p.pos.x-partner.pos.x,p.pos.z-partner.pos.z)>=5.5)return 'distance';
  const t=c.taps?.[partner.id];
  return t&&t.count>=2&&now>=c.startsAt&&now-t.lastTapAt>=220&&now<t.mustTapBy&&
    t.mustTapBy<Math.min(t.expiresAt,c.expiresAt)?'ready':'hold';
}
