import type {GameAction, InventoryItem, PlayerState, RoomState, Specialization} from '../../shared/types';
import {
  SLOTS, GEAR, BONUSES, RARITIES, RARITY_COLORS, TALENTS, PETS, SPECS, FRIENDSHIP_REWARDS,
  GYM_UPGRADES, LIFTABLES, LEAGUES, CONTESTS, ZONES, HOME, price, gearById, petLevel, teamPower,
  specCost, resetCost, breakdown, effectiveStats, leagueIndex, gymCost, friendshipRequired, challengeHint,
  QUESTS, ACHIEVEMENTS, questProgress, questReward, objectPreview, petBonus, salePrice, contestPrize, teamPrize, movement,
  restRecoveryPerSecond, REST_ASSIST_MS, REST_ASSIST_MULTIPLIER,
} from '../../shared/rpg';
import {near} from '../../shared/rpg/reward';
import {leftRest} from '../../shared/world/rest';
import {progression,type ProgressTab} from './progression';
import {btn,esc,n,meter,kbd,icon,strengthGoalPercent} from './kit';

export const NAV = [
  ['profile','Прокачка','chart','Tab'],['inventory','Инвентарь','bag','I'],['shop','Магазин','shop','B'],
  ['talents','Таланты','star','K'],['spec','Специализация','power'],['pets','Питомцы','pet','P'],
  ['map','Карта','map','M'],['quests','Задания','quest','J'],['achievements','Достижения','trophy'],
  ['book','Энциклопедия','book'],['team','Дружба','people'],['gym','Свой зал','gym'],
  ['contest','Соревнования','trophy'],['stats','Статистика','chart'],['help','Управление','info']
] as const;
export const shortcuts:Record<string,string> = {Tab:'profile',KeyI:'inventory',KeyB:'shop',KeyK:'talents',KeyM:'map',KeyJ:'quests',KeyP:'pets'};
export interface Filters {slot:string;order:string;branch:string;set:string;pets?:'my'|'catalog';progress?:ProgressTab;progressDetail?:boolean}
export const initialFilters:Filters={slot:'',order:'zone',branch:'Сила',set:''};
const pct=(v:number)=>n(v*100)+'%';
const sharedProgress=(r:RoomState)=>'pairProgress' in r.world&&!!r.world.pairProgress;
const personalWallet='Оплата и владение личные. Для общего допуска учитывается более сильная из двух сборок.';
const amount=(v:number)=>icon('coin')+' '+n(v);
const gearArt:Record<InventoryItem['slot'],[string,string,string]>={
  head:['M11 25q0-12 21-12t21 12v8q-8 7-21 7t-21-7Z','M11 25q7-7 21-7t21 7q-8 6-21 6t-21-6Z','M32 24l4 4-4 4-4-4z M14 32q17 7 36 0'],
  shirt:['M18 10l8-5h12l8 5 12 7-7 13-7-4v18H20V26l-7 4-7-13Z','M26 5q0 7 6 7t6-7l5 4-5 5q-5 4-12 0l-5-5Z','M27 16h10v13H27z M23 40h18 M12 24l5-3 M52 24l-5-3'],
  gloves:['M10 26 7 21q-2-5 2-6 2 0 4 3l1-8q0-3 3-3 2 0 2 3v2q1-5 4-4 2 0 2 3 2-3 4-2 2 1 2 4l1 7v9l-5 4v7H12v-8Z M39 27l-3-7q-1-5 2-6 2-1 5 3l1-7q1-3 3-2 3 0 2 4 3-3 5-1 3 2 3 12v12l-3 3v4H40v-8Z','M13 25q1-8 11-8l7 3v7q-10 1-13 6Z M44 24l7-4 5 2v3l-5 6-7-2Z','M13 35h13 M40 37h14 M16 20h10 M46 22l7-2'],
  belt:['M7 17q25-10 50 0v15q-27 10-50 0Z','M7 17q25-10 50 0v5q-28-3-50 4Z M26 17h15l4 5v9l-4 4H26l-4-5v-8Z','M28 22h12v8H28z M37 26h17 M49 27h.5 M52 29h.5'],
  shorts:['M12 9h40l7 31-20 4-7-16-7 16-20-4Z','M13 10h38l1 7H12Z M13 19h8l-5 21-8-2Z M51 19h-8l5 21 8-2Z','M24 13h16 M32 17l-3 6m3-6 4 6 M12 34l9 1 M43 35l9-1'],
  shoes:['M12 13h13l6 9 10 5 11 2q6 2 6 8v4H7v-8l5-6Z','M6 38h51v5H7Z M17 18h8l12 12 9 2-2 4H13l2-6Z','M22 22l4-2 M26 25l4-2 M30 28l4-2 M10 39h43'],
  accessory:['M23 3h18l-3 10H26Z M26 37h12l3 9H23Z M19 15l4-5h18l4 5v20l-4 5H23l-4-5Z','M23 18l4-4h10l4 4v13l-4 4H27l-4-4Z','M32 17v8h6 M45 21h5v7h-5 M29 7h6 M27 42h10'],
  aura:['M32 4l7 12 16 8-15 7-8 14-8-14L9 24l16-8Z','M32 10l4 12 11 2-11 5-4 10-4-10-10-5 10-3Z','M46 9v9 M42 13h8 M13 26v11 M8 31h10 M49 32v10 M45 37h8'],
  trail:['M52 5l4 6 6 3-6 3-4 7-4-7-7-3 7-3Z M43 19 9 39l7 4 35-20Z M33 20 3 30l6 3 34-12Z','M30 30l13-8-20 15-12 4Z','M11 13l25-5 M23 45l16-10 M43 40l12-10']
};
function gearIcon(x:InventoryItem) {
  const [silhouette,highlight,detail]=gearArt[x.slot];
  return `<svg aria-hidden="true" viewBox="0 0 64 48" class="gear-glyph">
    <path d="${silhouette}" fill="#03060c" stroke="#03060c" stroke-width="2.4" transform="translate(0 3)" opacity=".55"/>
    <path d="${silhouette}" fill="var(--dye)" stroke="#131722" stroke-width="1.85" stroke-linejoin="round"/>
    <path d="${highlight}" fill="#f1eee0" opacity=".27"/>
    <path d="${detail}" fill="none" stroke="#fff5df" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" opacity=".76"/>
  </svg>`;
}
const card=(title:string,body:string,cls='')=>`<article class="gcard ${cls}"><h3>${esc(title)}</h3>${body}</article>`;
const figure=(label:string,val:string|number,color='sun')=>`<div class="line"><span>${esc(label)}</span><b class="${color}">${typeof val==='number'?n(val):esc(val)}</b></div>`;
const tiles=(html:string,cls='')=>`<div class="tiles ${cls}">${html}</div>`;
const hint=(html:string)=>`<p class="note">${html}</p>`;
const action=(cmd:string,name:string,ic='right',locked=false,style='gold')=>btn('do:'+cmd,name,locked?'lock':ic,locked?'plain':style,locked);
const data=(name:string, label:string, selected:string, options:[string,string][])=>`<label class="picker">${esc(label)} <select data-filter="${name}">${options.map(([id,text])=>`<option value="${esc(id)}" ${id===selected?'selected':''}>${esc(text)}</option>`).join('')}</select></label>`;
const lines=(data:[string,string|number][])=>data.map(([label,val])=>figure(label,val)).join('');
const duration=(ms:number)=>Math.floor(ms/3600000)+' ч '+Math.floor(ms/60000%60)+' мин '+Math.floor(ms/1000%60)+' с';
function profileDetails(p:PlayerState,r:RoomState){
  const s=effectiveStats(p,r.world);
  const paired=sharedProgress(r);
  const power=paired?lines([
    ['Общая сила для веса',p.power],['Опыт пары',p.xpNext?n(p.xp)+' / '+n(p.xpNext):'Максимум'],
    ['Общие очки талантов',p.talentPoints],['Общие залы',r.world.unlocked]
  ]):lines([['Мощь',p.power],['Высший вес',n(p.record)+' кг'],['Масса',n(s.mass)+' кг'],['Энергия',n(p.energy)+' / '+n(p.maxEnergy)],['Отдых',n(restRecoveryPerSecond(p,r.world,r.now))+' энергии/с']]);
  const own=paired?lines([
    ['Энергия',n(p.energy)+' / '+n(p.maxEnergy)],['Восстановление в зоне отдыха',n(restRecoveryPerSecond(p,r.world,r.now))+' энергии/с'],
    ['Выносливость',s.stamina],['Скорость бега','×'+n(movement(p,r.world).speed)],['Личный рекорд',n(p.record)+' кг']
  ]):'';
  const luck=lines([['Удача',pct(s.luck)],['Шанс крита',pct(s.critChance)],['Сила крита','×'+n(s.critMultiplier)],['Тренировка','×'+n(s.multiplier)],['Очки талантов',p.talentPoints]]);
  const rows=breakdown(p,r.world).filter((d,i)=>i<6||d.total!==d.base).map(d=>`<tr><th>${esc(d.name)}</th>${[d.base,d.equipment,d.talents,d.team,d.temp,d.total].map(v=>'<td>'+n(v)+'</td>').join('')}</tr>`).join('');
  return tiles(paired?card('Команда · Ур. '+p.level,power)+card(p.name+' · Личное',own):card(p.name+' · Ур. '+p.level,power)+card(p.title,luck))+
    `<div class="bonus-table"><table><thead><tr>${['Параметр','База','Вещи','Навыки','Команда','Временно','Итог'].map(v=>'<th>'+v+'</th>').join('')}</tr></thead><tbody>${rows}</tbody></table></div>`+
    hint(paired?'Общий допуск к весу показан выше. Таблица раскладывает параметры текущего игрока, включая его личные эффекты.':
      'Вещи учитывают питомца, навыки включают специализацию. Временные усиления действуют до конца эффекта.');
}
const rarity=(i:number)=>`<span class="rarity r${i}" style="color:${RARITY_COLORS[i]}">${esc(RARITIES[i])}</span>`;
function shop(p:PlayerState,r:RoomState,f:Filters,inventory:boolean){
  const room=r.world;
  const sets=[...new Set(GEAR.filter(x=>x.zone<=room.unlocked||p.inventory.includes(x.id)).map(x=>x.set))];
  const set=sets.includes(f.set)?f.set:'';
  const controls=`<div class="line filters">
  ${data('slot','Слот',f.slot,[['','Все'],...Object.entries(SLOTS)])}
  ${sets.length>1?data('set','Комплект',set,[['','Все'],...sets.map((x):[string,string]=>[x,x])]):''}
  ${data('order','Порядок',f.order,[['zone','По залу'],['price','По цене'],['bonus','По бонусу'],['rarity','По редкости']])}
  ${btn('nav:'+(inventory?'shop':'inventory'),inventory?'В магазин':'Надеть вещи',inventory?'shop':'bag')}
  </div>`;
  const all=GEAR.filter(x=>(!f.slot||x.slot===f.slot)&&(!set||x.set===set)&&(inventory?p.inventory.includes(x.id):x.zone<=room.unlocked));
  const sorted=all.sort((a,b)=>(f.order==='price'?a.price-b.price:f.order==='bonus'?b.value-a.value:f.order==='rarity'?b.rarity-a.rarity:a.zone-b.zone));
  const equipment=Object.values(p.equipment).map(id=>gearById.get(id));
  const offer=(x:InventoryItem)=>{
    const equipped=gearById.get(p.equipment[x.slot]||''),active=equipped===x;
    const owned=p.inventory.includes(x.id);
    const cost=price(p,x,room), need=p.level<x.level;
    const enough=p.money>=cost;
    const pieces=equipment.filter(v=>v?.set===x.set).length;
    const sameBonus=equipped?.bonus===x.bonus;
    const diff=sameBonus?x.value-(equipped?.value||0):0;
    const compare=active?'На персонаже':!equipped?'Слот свободен':sameBonus?`Смена · ${diff>0?'+':''}${pct(diff)}`:'Другой эффект';
    const focus=`<div class="slot-head"><span class="gear-frame" style="--dye:${esc(x.color)}">${gearIcon(x)}</span>
      <div><small>${esc(SLOTS[x.slot])} · Ур. ${x.level}</small><h3>${esc(x.name)}</h3>
      <span class="item-rank">${rarity(x.rarity)}</span></div></div>`;
    const setMarks=Array.from({length:9},(_,i)=>i<pieces?'<i class="filled"></i>':'<i></i>').join('');
    const label=need?'С уровня '+x.level:enough?'Купить · '+n(cost):'Нужно '+n(cost);
    return `<article class="gcard gear ${active?'equipped':''}" style="--rank:${RARITY_COLORS[x.rarity]}">
      ${focus}
      <small class="gear-lore">${esc(x.description)}</small>
      <div class="line gear-stat"><b>${esc(BONUSES[x.bonus])}</b><b class="ok">+${pct(x.value)}</b></div>
      <div class="line gear-comparison"><small class="${active?'sun':diff>0?'ok':diff<0?'red':''}">${compare}</small>
        <small title="Комплект ${esc(x.set)}" class="set-score"><span class="set-marks" aria-hidden="true">${setMarks}</span>${pieces}/9</small></div>
      <div class="row">${!owned?action('buy:'+x.id,label,'coin',need||!enough):active?action('unequip:'+x.id,'Снять','tick',false,'picked'):action('equip:'+x.id,'Надеть','bag')}
      ${inventory&&!active?action('sell:'+x.id,x.zone>room.unlocked?'Зал '+x.zone:'Продать · '+n(salePrice(x)),'coin',x.zone>room.unlocked,'plain'):''}</div></article>`;
  };
  return controls+(sorted.length?tiles(sorted.map(offer).join(''),'shelves gear-grid'):hint(inventory?'В этом разделе пока пусто. Примерьте вещи в магазине.':'Вещи этого типа откроются позже.'))+
    hint((sharedProgress(r)?personalWallet+' ':'')+'Один комплект: 3 вещи дают +6% опыта, 6 вещей ещё +5% к тренировкам, 9 вещей ещё +5% к мощи.');
}
function talents(p:PlayerState,r:RoomState,f:Filters){
  const branches=[...new Set(TALENTS.map(t=>t.branch))];
  const cost=resetCost(r.world);
  const items=TALENTS.filter(t=>t.branch===f.branch).map(t=>{
    const rank=p.talents[t.id]||0,missing=t.requires&&!p.talents[t.requires],done=rank>=t.max;
    const label=done?'Максимум':missing?'Нужен предыдущий':'Улучшить · '+t.cost+' очк.';
    return `<article class="talent ${rank?'earned':''}"><span class="node">${icon('star')}</span>
      <div><h3>${esc(t.name)} · ${rank}/${t.max}</h3>
      <small>${esc(BONUSES[t.bonus])} +${pct(t.value)} за ранг</small></div>
      ${action('talent:'+t.id,label,done?'tick':'add',done||!!missing||p.talentPoints<t.cost)}</article>`;
  }).join('');
  return (sharedProgress(r)?hint('Таланты и очки общие. Купленный талант действует на обоих; сброс оплачивает тот, кто его запускает.'):'')+
    `<div class="line"><b class="sun">${sharedProgress(r)?'Общие очки талантов':'Очки талантов'}: ${p.talentPoints}</b>${action('resetTalents','Сбросить за '+n(cost),'back',p.money<cost||!Object.values(p.talents).some(Boolean),'plain')}</div>
  <div class="row branches">${branches.map(v=>btn('branch:'+v,v,'',v===f.branch?'picked':'')).join('')}</div>
  <div class="talents">${items}</div>`;
}
function specializations(p:PlayerState,r:RoomState){
  const w=r.world, paired=sharedProgress(r),ready=p.level>=15&&w.unlocked>=3;
  const intro=ready?
    (paired?'Доступ к стилям общий, но активный стиль у каждого свой. Первый стиль открывается бесплатно; уже открытые можно менять без оплаты.':
      p.spec?'Для смены стиля нужна оплата.':'Выберите свой стиль. Первый выбор бесплатный.'):
    'Для выбора нужны 15-й уровень и третий зал.';
  return hint(intro)+tiles(SPECS.map(x=>{
    const cost=specCost(p,w,x.id),active=p.spec===x.id,known=paired&&w.pairProgress?.specializations?.includes(x.id);
    const funds=p.money>=cost, label=active?'Выбрано':!ready?'Пока закрыто':
      !funds?'Нужно '+n(cost)+' монет':known?'Выбрать бесплатно':cost?'Открыть · '+n(cost)+' монет':'Выбрать';
    return card(x.name,`<p>${esc(x.description)}</p><small>${kbd('R')} ${esc(x.ability)}</small>
      ${known&&!active?'<small class="ok">Открыто командой</small>':''}
      ${action('specialize:'+x.id,label,'power',active||!ready||!funds)}`,active?'equipped':'');
  }).join(''));
}
function mapView(p:PlayerState,r:RoomState){
  const w=r.world,team=teamPower(r);
  return hint((sharedProgress(r)?'Открыто командой ':'Открыто ')+w.unlocked+' / '+ZONES.length+' · '+esc(challengeHint(r)))+
    tiles([...ZONES,HOME].map(z=>{
      const locked=z.id>w.unlocked,here=z.id===p.zone,done=w.completed.includes(z.id);
      const ratio=done||!z.id?1:Math.min(1,team/z.required);
      const title=z.id?(z.id<10?'0':'')+z.id+' / '+(locked?'Закрытый зал':z.name):z.name;
      return card(title,`<small>${locked?'Пройдите испытание зала '+(z.id-1):esc(z.goal)}</small>
      ${z.id?figure(done?'Пройдено':'Мощь к цели',strengthGoalPercent(ratio,true))+meter(ratio,locked?'violet':'')+figure('Порог команды',z.required):figure('Уровень',w.gymLevel)}
      ${action('travel:'+z.id,here?'Вы здесь':locked?'Закрыто':'Перейти','map',locked||here||!!r.coop)}`,here?'equipped':'');
    }).join(''));
}
function quests(p:PlayerState,r:RoomState,awards:boolean){
  const closed=awards?p.achievements:p.quests.completed;
  const list=(awards?ACHIEVEMENTS:QUESTS).filter(q=>q.zone<=r.world.unlocked).sort((a,b)=>Number(closed.includes(a.id))-Number(closed.includes(b.id))||b.zone-a.zone);
  return hint('Выполнено '+closed.length+' / '+(awards?ACHIEVEMENTS:QUESTS).length+'. Награды начисляются автоматически.')+
    tiles(list.map(q=>{
      const done=closed.includes(q.id);
      const count=done?q.goal:questProgress(q,p,r.world);
      return card(q.name,`<div class="line"><small>${done?'Выполнено':q.kind==='story'?'Сюжет':q.kind==='side'?'Дополнительно':'Достижение'}</small><strong>${amount(questReward(q,p,r.world))}</strong></div>${meter(count/q.goal)}${figure('Прогресс',n(count)+' / '+n(q.goal),'ok')}`,done?'equipped':'')
    }).join(''));
}

function friends(p:PlayerState,r:RoomState){
  const w=r.world, partner=r.players.find(v=>v.id!==p.id),wait=!partner?.online;
  const unavailable=!!r.coop||wait||partner?.zone!==p.zone;
  const close=near(p,partner);
  const cooldown=Math.max(0,Math.ceil((p.supportReady-r.now)/1000));
  const help=wait?'Ждём напарника':!close?'Подойдите друг к другу':cooldown?'Помощь через '+cooldown+' с':'Страхуйте друга во время подхода';
  const notReady=!close||cooldown>0;
  const receiving=!!(partner?.resting&&!partner.resting.interrupted&&!leftRest(partner.pos,partner.resting)&&partner.energy<partner.maxEnergy);
  const alreadyHelped=!!partner&&(partner.restAssistUntil??0)>r.now;
  const assistCost=4;
  const restAssist=alreadyHelped?'Напарнику уже помогают.':!receiving?'Помочь можно, когда напарник отдыхает.':
    p.energy<assistCost?'Для помощи нужно '+assistCost+' энергии.':
    'Отдых ускорится на '+n((REST_ASSIST_MULTIPLIER-1)*100)+'% на '+n(REST_ASSIST_MS/1000)+' с. Энергия не передаётся напрямую.';
  const awards=FRIENDSHIP_REWARDS.filter(([lvl])=>lvl<=w.friendship);
  const next=FRIENDSHIP_REWARDS[awards.length];
  const goal=friendshipRequired(w.friendship);
  return card('Ваша команда · Ур. '+w.friendship,
    figure('Напарник',partner?.name||'Ждём')+
    (sharedProgress(r)?figure('Общий допуск к весу',p.power)+figure('Суммарная мощь для совместных задач',teamPower(r)):figure('Общая мощь',teamPower(r)))+
    meter(goal?w.friendshipXp/goal:1,'violet')+figure('Опыт дружбы',goal?n(w.friendshipXp)+' / '+goal:'Максимум')+
    (next?hint('На '+next[0]+' уровне: '+esc(next[1])):''))+
    tiles(card('Помощь',hint(help)+
      action('assist','Страховать','people',notReady||p.energy<4||!partner?.lastExercise||r.now-partner.lastRep>4500)+
      action('share',alreadyHelped?'Помощь уже действует':'Ускорить отдых · '+assistCost+' энергии','power',notReady||!receiving||alreadyHelped||p.energy<assistCost)+hint(restAssist)+
      action('boost',w.friendship<18?'Передать силу · Дружба 18':'Передать силу · 20 энергии','gym',notReady||w.friendship<18||p.energy<20)+
      action('teleport',w.friendship<12?'К напарнику · Дружба 12':'К напарнику','right',wait||!!r.coop||w.friendship<12))+
      card('Вместе',hint(unavailable?'Нужны два игрока в одном зале вне испытания':'Позовите друга, он подтвердит клавишей Q')+
      action('marathon','Марафон · +'+n(teamPrize(w,p.zone,'marathon')),'people',unavailable)+
      action('push',w.unlocked<2?'Толкание · Зал 2':'Толкать платформу · +'+n(teamPrize(w,p.zone,'lift')),'gym',unavailable||w.unlocked<2)+
      action('union',w.friendship<30?'Объединиться · Дружба 30':w.unionReady>r.now?'Ещё '+Math.ceil((w.unionReady-r.now)/1000)+' с':'Объединиться','star',!close||w.friendship<30||w.unionReady>r.now)+
      btn('nav:contest','Соревнования','trophy')))+
    hint(awards.map(([lvl,text])=>'Ур. '+lvl+' · '+esc(text)).join('<br>'));
}
function pets(p:PlayerState,r:RoomState,f:Filters){
  const first=PETS[0], w=r.world, neededLevel=15; // Same gate as the first automatic pet reward.
  const owned=PETS.filter(x=>Object.hasOwn(p.pets,x.id));
  const open=first.zone<=w.unlocked, ready=p.level>=neededLevel&&open;
  const catalog=f.pets==='catalog', choice=PETS.filter(x=>x.zone<=w.unlocked);
  const next=PETS.find(x=>x.zone>w.unlocked);
  const who=owned.find(x=>x.id===p.pet);
  const title=catalog?'Каталог питомцев':'Мои питомцы';
  const pageHead=`<div class="pet-header line"><div><small class="cap">Напарники в зале</small><h3 tabindex="-1" data-pets-heading>${title}</h3></div>
    ${btn(catalog?'pets:my':'pets:catalog',catalog?'К моим питомцам':'Открыть каталог',catalog?'back':'book',catalog?'plain':'slate')}</div>`;
  const step=(done:boolean,label:string)=>`<span class="pet-step ${done?'complete':''}">${icon(done?'tick':'lock')} ${esc(label)}</span>`;
  const walletNotice=sharedProgress(r)?'Питомцы, их экипировка и оплата личные. Бонус к силе может помочь общей сборке.':'Питомец даёт бонус, пока он с вами. Одновременно можно взять только одного.';
  const intro=!owned.length?`<section class="pet-intro" aria-label="Как получить первого питомца">
    <div class="pet-intro-mark" aria-hidden="true">${icon('pet')}</div><div>
      <small class="cap">Первый спутник</small><h3>Как получить питомца</h3>
      <p>${ready?'Условия выполнены. Сделайте успешный повтор, и первый питомец придёт бесплатно.':
        'Откройте '+first.zone+'-й зал и достигните '+neededLevel+'-го уровня. Затем сделайте успешный повтор, и первый питомец будет вашим бесплатно.'}</p>
      <div class="pet-steps">${step(open,'Зал '+Math.min(w.unlocked,first.zone)+' / '+first.zone)}${step(p.level>=neededLevel,'Уровень '+Math.min(neededLevel,p.level)+' / '+neededLevel)}</div>
      <p class="pet-alternative">${open?'Можно купить питомца из каталога, не дожидаясь нужного уровня.':
        'После открытия зала '+first.zone+' можно также купить питомца за монеты.'}</p>
      <div class="row">${!open?btn('nav:map','Карта залов','map','gold'):ready?btn('back','К тренировке','gym','gold'):
        (catalog?'':btn('pets:catalog','Посмотреть доступных','right','gold'))}</div>
    </div></section>`:`<p class="pet-summary">${who?icon('tick')+' С вами: <b>'+esc(who.name)+'</b>':'Сейчас все питомцы отдыхают.'} <span>${esc(walletNotice)}</span></p>`;
  const petCard=(x:typeof first)=>{
    const has=Object.hasOwn(p.pets,x.id),xp=p.pets[x.id]||0,level=petLevel(xp),active=p.pet===x.id;
    const locked=x.zone>w.unlocked, short=Math.max(0,x.price-p.money);
    const label=locked?'Нужен зал '+x.zone:active?'Оставить отдыхать':has?'Взять с собой':short?'Купить · '+n(x.price):'Купить и взять · '+n(x.price);
    const state=locked?'Пока недоступен':active?'С вами':has?'Отдыхает':'Можно купить';
    const reason=locked?'Сначала откройте зал '+x.zone+'.':!has&&short?'Не хватает '+n(short)+' монет.':!has?'Стоимость: '+n(x.price)+' монет.':'';
    return `<article class="gcard pet-card ${active?'equipped':''}">
      <div class="line"><small class="pet-tag ${active?'ok':''}">${icon(active?'tick':'pet')} ${esc(state)}</small>${rarity(x.rarity)}</div>
      <h3>${esc(x.name)}</h3>${figure(BONUSES[x.bonus],'+'+pct(petBonus(x,xp)),'ok')}
      ${has?figure('Уровень питомца',level+' / 10')+meter(level===10?1:(xp-12*(level-1)**2)/(12*(2*level-1))):''}
      ${reason?'<small class="pet-reason">'+esc(reason)+'</small>':''}
      ${action('pet:'+x.id,label,'pet',locked||(!has&&short>0),active?'plain':'gold')}</article>`;
  };
  if(!catalog)return pageHead+intro+(owned.length?tiles(owned.map(petCard).join(''),'pet-grid'):'');
  return pageHead+(!open?`<section class="gcard pet-catalog-locked"><h3>Каталог пока закрыт</h3><p>Чтобы увидеть питомцев и цену, сначала откройте зал ${first.zone}.</p>${btn('nav:map','Карта залов','map','gold')}</section>`:'')+(choice.length?tiles(choice.map(petCard).join(''),'pet-grid'):'')+
    (open&&next?`<p class="pet-later">${icon('lock')} Следующие питомцы откроются с залом ${next.zone}.</p>`:'');
}
function book(p:PlayerState,r:RoomState){
  return hint('Личные рекорды и командные подъёмы. Новые снаряды появятся вместе с залами.')+
    tiles(LIFTABLES.map(x=>{
      if(x.zone>r.world.unlocked)return card('№ '+x.id,icon('lock')+'<small>Откройте зал '+x.zone+'</small>','unknown');
      const preview=objectPreview(p,x.id,r.world);
      return card(x.name,figure('Вес',n(x.weight)+' кг')+figure(x.teamOnly?'Мощь команды':'Норма силы',x.required)+
        (!x.teamOnly&&preview.risk?figure('Рискованный подход',preview.risk.target+' нажатий / '+n(preview.risk.windowMs/1000)+' с','lav'):'')+
        (x.teamOnly?'':figure('В одиночку',preview.reward))+figure('Вместе · каждому',preview.teamReward)+
        figure('Бонус впервые',preview.firstBonus)+figure('Подъёмов',p.totals.objects[x.id]||0)+figure('Рекорд · парные повторы',r.world.teamRecords[x.id]||0)+
        '<small>'+x.muscles.map(k=>BONUSES[k]).join(' · ')+'</small>');
    }).join(''),'shelves')
}
function gym(p:PlayerState,r:RoomState){
  const w=r.world,cost=gymCost(w);
  return card('Уровень '+w.gymLevel+' · '+GYM_UPGRADES[w.gymLevel-1],
    figure('Общий фонд',w.fund)+meter(cost?w.fund/cost:1)+
    (cost?action('upgradeGym',GYM_UPGRADES[w.gymLevel]+' · '+n(cost),'gym',w.fund<cost):'<b>Максимальный уровень</b>')+
    action('travel:0',p.zone===0?'Вы здесь':'Перейти в свой зал','map',p.zone===0||!!r.coop,'slate'))+
    card('Пополнить из своих денег',`<div class="row">${[100,500,1000,Math.min(1e12,Math.max(1,Math.floor(p.money/10)))].map((v,i)=>action('donate:'+v,i===3?(p.money>=10&&p.money<=1e13?'10% · '+n(v):n(v)):n(v),'coin',!v||p.money<v,'plain')).join('')}</div>`)+
    hint('Улучшения действуют на обоих игроков: быстрее восстанавливается энергия, растут опыт и эффективность тренировок.');
}
function contest(p:PlayerState,r:RoomState){
  const w=r.world;
  if(w.unlocked<5)return hint('Выступления откроются в пятом зале. А пока тренируйтесь вместе и попробуйте командный марафон.')+btn('nav:team','К командным действиям','people','slate');
  return hint(LEAGUES[leagueIndex(w.unlocked)]+' лига. Соберитесь в одном зале. Начните с приглашения напарнику и обгоните три команды.')+
    tiles(CONTESTS.map(x=>card(x.name,'<small>'+x.description+'</small>'+
      figure('Приз каждому',contestPrize(w,p.zone))+figure('Рекорд команды',w.bestScores[x.id]||0)+
      action('contest:'+x.id,'Пригласить','people',!!r.coop||!r.players.some(v=>v.id!==p.id&&v.online&&v.zone===p.zone)))).join(''));
}
export function summary(r:RoomState){
  return hint('Вместе: '+duration(r.world.playTime)+' · Мощь '+n(teamPower(r))+' · Дружба '+r.world.friendship+' · Совместных подъёмов '+r.world.coopLifts)+tiles(
    r.players.map(p=>{
      const t=p.totals;
      return card(p.name+' · Ур. '+p.level,'<b class="lav">'+esc(p.title)+'</b>'+
        lines([['Мощь',p.power],['Максимальный вес',n(p.record)+' кг'],['Тренировки',t.workouts],['Повторения',t.reps],['Поднято всего',n(t.lifted)+' кг'],['Заработано',t.earned],['Вещи',p.inventory.length],['Достижения',p.achievements.length],['Личные рекорды',t.records],['Лучшая серия',t.bestCombo],['Критические',t.crits],['Идеальные',t.perfect],['Синхронные',t.sync],['Страховки',t.assists]]))
    }).join(''));
}
function controls(){
  const keys=[['WASD','Движение'],['Shift','Спринт'],['Пробел','Прыжок · в подходе — нажатие'],['ПКМ','Вращать камеру'],['Колесо','Масштаб'],['E','Взаимодействовать / завершить подход'],['+ / −','Увеличить или уменьшить вес'],['P','Питомцы'],['ЛКМ','Нажатие · можно удерживать только в лёгком подходе'],['Q','Приглашение или ответ'],['F','Показать мышцы'],['G','Танец'],['R','Способность'],['Esc','Меню']];
  return hint('Подойдите к снаряду и нажмите E. Выберите вес до первого повтора. Тяжёлые и командные серии требуют отдельных нажатий, а не удержания. Пауза может сорвать серию. Если выдохлись, нажмите E у зоны отдыха, затем E, чтобы встать. На телефоне двигайтесь экранными стрелками, для усилия нажимайте отдельную кнопку. Личное кардио в первом зале: E у стойки «Кардио», отдельный шаг на ЛКМ или Пробел.')+
    tiles(keys.map(([key,label])=>`<div class="line">${label}${kbd(key)}</div>`).join(''));
}
export function renderPage(id:string,p:PlayerState,r:RoomState,f:Filters){
  switch(id){
    case 'profile':return progression(p,r,f.progress??'team',!!f.progressDetail)+(f.progressDetail?'<div class="progress-details">'+profileDetails(p,r)+'</div>':'');
    case 'shop':case 'inventory':return shop(p,r,f,id==='inventory');
    case 'talents':return talents(p,r,f);
    case 'team':return friends(p,r);
    case 'spec':return specializations(p,r);
    case 'map':return mapView(p,r);
    case 'quests':case 'achievements':return quests(p,r,id==='achievements');
    case 'book':return book(p,r);
    case 'gym':return gym(p,r);
    case 'pets':return pets(p,r,f);
    case 'contest':return contest(p,r);
    case 'stats':return summary(r)+(r.world.won?card('Новая игра+',
      hint('Новый круг начнётся только после согласия обоих игроков. Уровень, зал, деньги и прогресс сбросятся. Достижения, аксессуары, ауры и следы сохранятся.')+
      (r.world.prestigeVote===p.id?action('cancelPrestige','Отменить запрос','back',false,'plain'):action('prestige',r.world.prestigeVote?'Подтвердить новый круг':'Предложить новый круг','star',!!r.coop||!r.players.every(v=>v.online),'slate'))+
      btn('panel:victory','Посмотреть итоги','trophy')):'');
    case 'help':return controls();
    default:return '';
  }
}
export function command(args:string[]):GameAction|null{
  const [,type,key]=args;
  switch(type){
    case 'buy':case 'equip':case 'sell':case 'unequip':return {type,itemId:key};
    case 'talent':return {type,talentId:key};
    case 'travel':return {type,zone:Number(key)};
    case 'contest':return {type,contestId:Number(key)};
    case 'donate':return {type,amount:Number(key)};
    case 'pet':return {type,petId:key};
    case 'specialize':return {type,spec:key as Specialization};
    case 'accept':case 'cancel':case 'marathon':case 'push':case 'rest':case 'ability':
    case 'assist':case 'boost':case 'teleport':case 'share':case 'union':case 'resetTalents':
    case 'upgradeGym':case 'prestige':case 'cancelPrestige':return {type};
    default:return null;
  }
}
