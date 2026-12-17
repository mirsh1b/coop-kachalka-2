import type {PlayerState,RoomState} from '../../shared/types';
import {CARDIO_MILESTONE_MS,EXERCISES,cardioSavings,personalTrainingProgress,teamPower,zoneById} from '../../shared/rpg';
import {btn,esc,meter,n} from './kit';

export type ProgressTab='team'|'personal';
const number=new Intl.NumberFormat('ru-RU',{maximumFractionDigits:0});
const time=(ms:number)=>{
  const s=Math.floor(Math.max(0,ms)/1000);
  return Math.floor(s/60)+':'+String(s%60).padStart(2,'0');
};
const row=(label:string,value:string)=>`<div class="line"><small>${esc(label)}</small><b>${esc(value)}</b></div>`;
const explain=(heading:string,body:string)=>`<div class="progress-explain"><small>${esc(heading)}</small><p>${esc(body)}</p></div>`;
const part=(key:string,name:string,current:string,body:string)=>`<article class="gcard progress-card" data-progress-stat="${key}">
  <h3>${esc(name)}</h3><div class="progress-current">${current}</div>${body}</article>`;
function tab(name:ProgressTab,label:string,selected:ProgressTab){
  const on=name===selected;
  return btn('progress:'+name,label,name==='team'?'people':'player',on?'picked':'slate')
    .replace('<button ',`<button aria-pressed="${on}" `);
}
function availableExercise(p:PlayerState,kind:'speed'|'stamina'){
  return (zoneById(p.zone)?.exercises??[]).map(id=>EXERCISES[id-1]).filter(x=>x?.muscles.includes(kind)).slice(0,2).map(x=>x.name).join(', ');
}
function team(p:PlayerState,r:RoomState){
  const w=r.world,paired=!!w.pairProgress;
  return `<p class="progress-intro">${paired?
    'У пары один уровень, сила для допуска и запас очков талантов. Рабочий вес и энергия остаются личными.':
    'Общие параметры пары появятся после совместного старта. Сейчас показаны ваши значения.'}</p>
    <div class="progress-grid">
      ${part('team','Сила и допуск',
        row(paired?'Общая сила для веса':'Текущая сила',n(p.power))+row('Для совместного подъёма',n(teamPower(r))),
        explain('Как развить','Тренируйте силовые группы. У каждого станка допустимые кг зависят от его мышц; ограничение видно рядом с весом.')+
        btn('nav:map','Карта залов','map','slate'))}
      ${part('talents','Уровень и таланты',
        row(paired?'Уровень пары':'Уровень',n(p.level))+row('Очки талантов',n(p.talentPoints))+row('Открыто залов',n(w.unlocked)),
        (p.xpNext>0?meter(p.xp/p.xpNext,'xp')+row('До уровня',n(Math.max(0,p.xpNext-p.xp))+' опыта'):row('Опыт','Максимальный уровень'))+
        explain('Следующий шаг','Зарабатывайте опыт тренировками и открывайте залы совместными испытаниями.')+
        btn('nav:talents',paired?'Общие таланты':'Таланты','star','slate'))}
    </div>`;
}
function personal(p:PlayerState,r:RoomState){
  const w=r.world,x=personalTrainingProgress(p,w,r.now);
  const a=availableExercise(p,'speed'),b=availableExercise(p,'stamina');
  const nextAt=x.nextApproachAtReps;
  const nextMs=nextAt===undefined?undefined:personalTrainingProgress({...p,totals:{...p.totals,reps:nextAt}},w,r.now).approachMs;
  const timeDone=Math.max(0,p.cardioMs??0);
  const first=timeDone<CARDIO_MILESTONE_MS;
  const saved=cardioSavings(p);
  const pct=(saved>0?'−':'')+n(saved*100)+'%';
  return `<p class="progress-intro">Бег, темп, отдых и кардио считаются для каждого отдельно.${w.pairProgress?' Эти эффекты не увеличивают общий допуск к весу.':''}</p>
    <div class="progress-grid">
      ${part('run','Бег',
        row('Бег / спринт',n(x.runMps)+' / '+n(x.sprintMps)+' м/с')+row('Показатель скорости',n(x.speedStat)),
        explain('Как развить','Засчитываются упражнения и предметы с параметром «Скорость», а не бег по залу.'+(a?' Здесь: '+a+'.':''))+
        explain('При +10% к скорости','Бег будет '+n(x.speedAtPlus10PctMps)+' м/с при тех же условиях.'))}
      ${part('tempo','Темп повторов',
        row('Базовый обычный повтор',number.format(x.approachMs)+' мс')+row('Личных повторов',number.format(x.reps)),
        explain('Как развить','Выполняйте засчитанные повторы. Личный темп не меняет окна совместных испытаний.')+
        explain('Следующее улучшение',nextAt===undefined?'Личный темп достиг расчётного предела при текущих эффектах.':
          'При '+number.format(nextAt)+' повторах: '+number.format(nextMs!)+' мс при тех же эффектах.'))}
      ${part('rest','Восстановление',
        row(p.resting?'Скорость отдыха':'В зоне отдыха','+'+n(p.resting?x.recoveryPerSecond:x.restBasePerSecond)+' энергии/с')+
        row('Показатель выносливости',n(x.staminaStat)),
        explain('Как развить','Снаряды и упражнения с параметром «Выносливость», вещи и выбранный стиль.'+(b?' Здесь: '+b+'.':''))+
        explain('При +10% к выносливости','Отдых: +'+n(x.restAtPlus10PctPerSecond)+' энергии/с без помощи напарника.')+
        '<small class="progress-note">Энергия возвращается только в зоне отдыха: E начать, E встать.</small>')}
      ${part('cardio','Кардио',
        row('Расход обычных подходов',pct)+row(first?'До отметки −1%':'Всего зачтено',
          first?time(timeDone)+' / '+time(CARDIO_MILESTONE_MS):time(timeDone))+
        (first?meter(timeDone/CARDIO_MILESTONE_MS,'blue'):''),
        explain('Как развить','Стойка «Кардио» в первом зале. Держите ровный темп; засчитываются только законченные подходы.')+
        explain('Что меняется','Небольшая экономия энергии растёт после каждого полного интервала. Кардио не ускоряет отдых или бег.'))}
    </div>`;
}

export function progression(p:PlayerState,r:RoomState,selected:ProgressTab,details:boolean){
  return `<div class="line progress-head">
    <div class="progress-tabs" role="group" aria-label="Вид прокачки">${tab('team','Командное',selected)}${tab('personal','Личное',selected)}</div>
    ${btn('back','Вернуться в зал','back','plain',false,'Esc')}
  </div>
  <section class="progress-pane" aria-label="${selected==='team'?'Командное':'Личное'}" data-progress-pane="${selected}">
    ${selected==='team'?team(p,r):personal(p,r)}
    <div class="row progress-footer">${btn('progressDetail',details?'Скрыть разбор бонусов':'Разбор бонусов','chart','plain')}</div>
  </section>`;
}
