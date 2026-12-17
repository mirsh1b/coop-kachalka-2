import type {PlayerState,RoomState} from '../../shared/types';
import {CARDIO_CYCLE_MS,CARDIO_GAP_MS,CARDIO_MILESTONE_MS,CARDIO_MIN_ENERGY,cardioSavings} from '../../shared/rpg';
import {btn,clamp,esc,icon,meter,n} from './kit';

const clock=(ms:number)=>{
  const sec=Math.floor(Math.max(0,ms)/1000);
  return Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0');
};
const seconds=(ms:number)=>Math.ceil(Math.max(0,ms)/1000)+' с';
const steps=(count:number)=>n(count)+' '+(count%100>=11&&count%100<=14?'шагов':count%10===1?'шаг':count%10>=2&&count%10<=4?'шага':'шагов');

function reading(p:PlayerState,now:number) {
  const c=p.cardio!;
  const active=c.startedAt>0;
  const phase=c.interrupted?'interrupted':active?'active':'ready';
  const elapsed=active?Math.max(0,Math.min(CARDIO_CYCLE_MS,Math.min(now,c.activeUntil)-c.startedAt)):0;
  const credited=Math.max(0,p.cardioMs??0);
  const first=credited<CARDIO_MILESTONE_MS;
  const savings=cardioSavings(p);
  return {phase,elapsed,credited,first,savings,
    timer:c.interrupted?'Подход прерван':active?'Осталось '+seconds(c.expiresAt-now):'Первый шаг за '+seconds(c.activeUntil-now),
    taps:steps(c.taps),
    creditLabel:first?'До отметки −1% расхода':'Всего зачтено',
    creditValue:first?clock(credited)+' / '+clock(CARDIO_MILESTONE_MS):clock(credited),
    effect:savings?'Обычные подходы: −'+n(savings*100)+'% энергии':'Тратит энергию. Не повышает силу.',
  };
}

export function cardioPrompt(p:PlayerState){
  const tired=p.energy<CARDIO_MIN_ENERGY;
  return `<div class="gu-hint glass cardio-entry">${btn('interact','Кардио','power','gold',tired,'E')}
    <small>${tired?'Нужно '+n(CARDIO_MIN_ENERGY)+' энергии':'Личная выносливость · ровный темп'}</small></div>`;
}

const inviteState=(room:RoomState,p:PlayerState)=>{
  const invite=room.coop?.phase==='invite'?room.coop:null;
  return {visible:!!invite,incoming:!!invite&&invite.hostId!==p.id};
};

export function cardioPanel(room:RoomState,p:PlayerState){
  const data=reading(p,room.now),invite=inviteState(room,p);
  return `<section class="gu-work gu-cardio glass" aria-label="Личное кардио" data-cardio-state="${data.phase}">
    <div class="line work-head">
      <div class="work-title"><small class="cap">Личная выносливость</small><b class="work-name">${icon('power')} Кардио</b></div>
      <b class="cardio-clock" data-cardio-text="timer">${esc(data.timer)}</b>
    </div>
    <div class="line cardio-time"><span>Подход · ${CARDIO_CYCLE_MS/1000} с</span><strong data-cardio-text="taps">${data.taps}</strong></div>
    <div data-cardio-bar="cycle" data-ms="${data.elapsed}" role="progressbar" aria-label="Текущий подход"
      aria-valuemin="0" aria-valuemax="${CARDIO_CYCLE_MS/1000}" aria-valuenow="${Math.floor(data.elapsed/1000)}">${meter(data.elapsed/CARDIO_CYCLE_MS,'blue')}</div>
    <small class="cardio-rhythm">Примерно один шаг в секунду. Удержание не считается, пауза дольше ${n(CARDIO_GAP_MS/1000)} с срывает подход.</small>
    <div class="cardio-credit" title="Эффект растёт понемногу после каждого законченного подхода">
      <div class="line"><small data-cardio-text="creditLabel">${data.creditLabel}</small><b data-cardio-text="creditValue">${data.creditValue}</b></div>
      <div data-cardio-bar="credit" data-ms="${data.credited}" role="progressbar" aria-label="Зачтённое кардио к отметке один процент"
        aria-valuemin="0" aria-valuemax="${CARDIO_MILESTONE_MS/1000}" aria-valuenow="${Math.min(CARDIO_MILESTONE_MS,data.credited)/1000}">${meter(data.credited/CARDIO_MILESTONE_MS,'')}</div>
      <small><span data-cardio-text="effect">${data.effect}</span> <span>Эффект копится с законченных подходов.</span></small>
    </div>
    <div class="row work-action">
      ${btn('cardio:step','Шаг','right','gold',data.phase==='interrupted','ЛКМ / Пробел')}
      ${btn('cardio:stop','Завершить','stop','plain',false,'E')}
    </div>
    <div class="line cardio-invite" data-cardio-invite ${invite.visible?'':'hidden'}>
      <small>Принятие прервёт кардио</small>
      <div class="row"><span data-cardio-accept ${invite.incoming?'':'hidden'}>${btn('team','Принять','people','slate',false,'Q')}</span>
        ${btn('do:cancel','Отменить','close','plain')}</div>
    </div>
  </section>`;
}

// Server snapshots update the readout without replacing the input controls.
export function updateCardio(view:HTMLElement,room:RoomState,p:PlayerState):boolean{
  const box=p.cardio?view.querySelector<HTMLElement>('.gu-cardio'):null;
  if(!box)return false;
  const data=reading(p,room.now);
  box.dataset.cardioState=data.phase;
  for(const name of ['timer','taps','creditLabel','creditValue','effect'] as const){
    const el=box.querySelector<HTMLElement>('[data-cardio-text="'+name+'"]')!;
    if(el.textContent!==data[name])el.textContent=data[name];
  }
  for(const [name,ms,max] of [['cycle',data.elapsed,CARDIO_CYCLE_MS],['credit',data.credited,CARDIO_MILESTONE_MS]] as const){
    const el=box.querySelector<HTMLElement>('[data-cardio-bar="'+name+'"]')!;
    const ratio=clamp(ms/max);
    const fill=el.querySelector<HTMLElement>('.meter i')!;
    el.dataset.ms=String(ms);
    el.setAttribute('aria-valuenow',String(Math.floor(Math.min(ms,max)/1000)));
    fill.style.width=ratio*100+'%';fill.style.setProperty('--fill',String(ratio));
  }
  box.querySelector<HTMLButtonElement>('[data-do="cardio:step"]')!.disabled=data.phase==='interrupted';
  const invite=inviteState(room,p);
  box.querySelector<HTMLElement>('[data-cardio-invite]')!.hidden=!invite.visible;
  box.querySelector<HTMLElement>('[data-cardio-accept]')!.hidden=!invite.incoming;
  return true;
}
