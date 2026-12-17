import type {GameAction, InventoryItem, PlayerState, RoomState, Specialization} from '../../shared/types';
import {
  SLOTS, GEAR, BONUSES, RARITIES, RARITY_COLORS, TALENTS, PETS, SPECS, FRIENDSHIP_REWARDS,
  GYM_UPGRADES, LIFTABLES, LEAGUES, CONTESTS, ZONES, HOME, price, gearById, petLevel, teamPower,
  specCost, resetCost, breakdown, effectiveStats, leagueIndex, gymCost, friendshipRequired, challengeHint,
  QUESTS, ACHIEVEMENTS, questProgress, questReward, objectPreview, petBonus, salePrice, contestPrize, teamPrize,
} from '../../shared/rpg';
import {near} from '../../shared/rpg/reward';
import {btn,esc,n,meter,kbd,icon} from './kit';

export const NAV = [
  ['profile','Характеристики','chart','Tab'],['inventory','Инвентарь','bag','I'],['shop','Магазин','shop','B'],
  ['talents','Таланты','star','K'],['spec','Специализация','power'],['pets','Питомцы','pet','P'],
  ['map','Карта','map','M'],['quests','Задания','quest','J'],['achievements','Достижения','trophy'],
  ['book','Энциклопедия','book'],['team','Дружба','people'],['gym','Свой зал','gym'],
  ['contest','Соревнования','trophy'],['stats','Статистика','chart'],['help','Управление','info']
] as const;
export const shortcuts:Record<string,string> = {Tab:'profile',KeyI:'inventory',KeyB:'shop',KeyK:'talents',KeyM:'map',KeyJ:'quests',KeyP:'pets'};
export interface Filters {slot:string;order:string;branch:string;set:string}
export const initialFilters:Filters={slot:'',order:'zone',branch:'Сила',set:''};
const pct=(v:number)=>n(v*100)+'%';
const amount=(v:number)=>icon('coin')+' '+n(v);
const silhouettes:Record<string,string>={
  head:'M4 13 Q3 6 10 5 Q19 3 19 14 L23 17 Q18 18 13 15 L4 16 Z M5 13 L19 12 M11 5 Q9 8 10 13',
  shirt:'M8 3 Q12 8 16 3 L22 7 L19 12 L17 11 V21 H7 V11 L5 12 L2 7Z M9 6 Q12 10 15 6 M8 18 H16',
  gloves:'M6 13 V7 Q6 5 8 6 V4 Q9 2 11 4 Q12 1 14 4 L16 4 Q19 4 19 7 V13 L17 16 V21 H7 V17 L3 11 Q2 9 4 9 L6 11 M8 6 V9 M11 5 V9 M14 5 V9 M7 17 H17',
  belt:'M2 7 C6 4 18 4 22 7 V17 C18 20 6 20 2 17Z M2 7 Q12 12 22 7 M8 12 H15 V17 H8Z M15 14 H18',
  shorts:'M5 4 H19 L22 19 L14 21 L12 14 L10 21 L2 19 Z M5 8 H19 M12 8 L11 12 M12 8 L14 11',
  shoes:'M2 6 H8 L13 12 L21 14 Q23 15 22 19 H2 Z M3 16 H21 M10 9 L8 11 M12 11 L10 13',
  accessory:'M8 7 L9 2 H15 L16 7 M8 17 L9 22 H15 L16 17 M6 12 A6 6 0 1 1 18 12 A6 6 0 1 1 6 12Z M12 9 V12 L15 13',
  aura:'M12 2 L15 9 L22 12 L15 15 L12 22 L9 15 L2 12 L9 9Z M4 3 V7 M2 5 H6 M20 17 V21 M18 19 H22',
  trail:'M16 3 L18 6 L22 7 L19 10 L20 14 L16 12 L12 14 L13 10 L10 7 L14 6 Z M8 11 L2 17 M9 15 L3 21 M13 16 L9 20'
};
function gearIcon(x:InventoryItem){return `<svg aria-hidden="true" viewBox="0 0 24 24" class="gi" stroke="#fff" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"><path fill="${x.color}" d="${silhouettes[x.slot]}"/></svg>`}
const card=(title:string,body:string,cls='')=>`<article class="gcard ${cls}"><h3>${esc(title)}</h3>${body}</article>`;
const figure=(label:string,val:string|number,color='sun')=>`<div class="line"><span>${esc(label)}</span><b class="${color}">${typeof val==='number'?n(val):esc(val)}</b></div>`;
const tiles=(html:string,cls='')=>`<div class="tiles ${cls}">${html}</div>`;
const hint=(html:string)=>`<p class="note">${html}</p>`;
const action=(cmd:string,name:string,ic='right',locked=false,style='gold')=>btn('do:'+cmd,name,locked?'lock':ic,locked?'plain':style,locked);
const data=(name:string, label:string, selected:string, options:[string,string][])=>`<label class="picker">${esc(label)} <select data-filter="${name}">${options.map(([id,text])=>`<option value="${esc(id)}" ${id===selected?'selected':''}>${esc(text)}</option>`).join('')}</select></label>`;
const lines=(data:[string,string|number][])=>data.map(([label,val])=>figure(label,val)).join('');
const duration=(ms:number)=>Math.floor(ms/3600000)+' ч '+Math.floor(ms/60000%60)+' мин '+Math.floor(ms/1000%60)+' с';
function profile(p:PlayerState,r:RoomState){
  const s=effectiveStats(p,r.world);
  const power=lines([['Мощь',p.power],['Высший вес',n(p.record)+' кг'],['Масса',n(s.mass)+' кг'],['Энергия',n(p.energy)+' / '+n(p.maxEnergy)],['Регенерация',n(s.recovery)+'/с']]);
  const luck=lines([['Удача',pct(s.luck)],['Шанс крита',pct(s.critChance)],['Сила крита','×'+n(s.critMultiplier)],['Тренировка','×'+n(s.multiplier)],['Очки талантов',p.talentPoints]]);
  const rows=breakdown(p,r.world).filter((d,i)=>i<6||d.total!==d.base).map(d=>`<tr><th>${esc(d.name)}</th>${[d.base,d.equipment,d.talents,d.team,d.temp,d.total].map(v=>'<td>'+n(v)+'</td>').join('')}</tr>`).join('');
  return tiles(card(p.name+' · Ур. '+p.level,power)+card(p.title,luck))+
    `<div class="bonus-table"><table><thead><tr>${['Параметр','База','Вещи','Навыки','Команда','Временно','Итог'].map(v=>'<th>'+v+'</th>').join('')}</tr></thead><tbody>${rows}</tbody></table></div>`+
    hint('Вещи учитывают питомца, навыки включают специализацию. Временные усиления действуют до конца эффекта.');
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
    const diff=x.value-(equipped?.value||0);
    const compare=active?'На персонаже':!equipped?'Слот свободен':`Смена · ${diff>0?'+':''}${pct(diff)}`;
    const focus=`<div class="slot-head"><span class="slot-icon" style="--dye:${x.color}">${gearIcon(x)}</span>
    <div>${rarity(x.rarity)}<small>${esc(SLOTS[x.slot])} · Ур. ${x.level}</small></div></div>`;
    const label=need?'С уровня '+x.level:enough?'Купить · '+n(cost):'Нужно '+n(cost);
    return `<article class="gcard gear ${active?'equipped':''}">
      ${focus}<h3>${esc(x.name)}</h3>
      <small>${esc(x.description)}</small>
      <div class="line"><b>${esc(BONUSES[x.bonus])}</b><b class="ok">+${pct(x.value)}</b></div>
      <div class="line"><small class="${active?'sun':diff>0?'ok':diff<0?'red':''}">${compare}</small><small title="Комплект ${esc(x.set)}">Собрано ${pieces}/9</small></div>
      <div class="row">${!owned?action('buy:'+x.id,label,'coin',need||!enough):active?action('unequip:'+x.id,'Снять','tick',false,'picked'):action('equip:'+x.id,'Надеть','bag')}
      ${inventory&&!active?action('sell:'+x.id,x.zone>room.unlocked?'Зал '+x.zone:'Продать · '+n(salePrice(x)),'coin',x.zone>room.unlocked,'plain'):''}</div></article>`;
  };
  return controls+(sorted.length?tiles(sorted.map(offer).join(''),'shelves'):hint(inventory?'В этом разделе пока пусто. Примерьте вещи в магазине.':'Вещи этого типа откроются позже.'))+
    hint('Один комплект: 3 вещи дают +6% опыта, 6 вещей ещё +5% к тренировкам, 9 вещей ещё +5% к мощи.');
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
  return `<div class="line"><b class="sun">Очки талантов: ${p.talentPoints}</b>${action('resetTalents','Сбросить за '+n(cost),'back',p.money<cost||!Object.values(p.talents).some(Boolean),'plain')}</div>
  <div class="row branches">${branches.map(v=>btn('branch:'+v,v,'',v===f.branch?'picked':'')).join('')}</div>
  <div class="talents">${items}</div>`;
}
function specializations(p:PlayerState,r:RoomState){
  const cost=specCost(p,r.world);
  return hint(p.level<15||r.world.unlocked<3?'Для выбора нужны 15-й уровень и третий зал.':p.spec?'Смена специализации стоит '+n(cost)+' монет.':'Выберите свой стиль. Первый выбор бесплатный.')+
    tiles(SPECS.map(x=>card(x.name,`<p>${esc(x.description)}</p><small>${kbd('R')} ${esc(x.ability)}</small>
      ${action('specialize:'+x.id,p.spec===x.id?'Выбрано':'Выбрать','power',p.level<15||r.world.unlocked<3||p.spec===x.id||cost>p.money)}`,p.spec===x.id?'equipped':'')).join(''));
}
function mapView(p:PlayerState,r:RoomState){
  const w=r.world,team=teamPower(r);
  return hint('Открыто '+w.unlocked+' / '+ZONES.length+' · '+esc(challengeHint(r)))+
    tiles([...ZONES,HOME].map(z=>{
      const locked=z.id>w.unlocked,here=z.id===p.zone,done=w.completed.includes(z.id);
      const ratio=done||!z.id?1:Math.min(1,team/z.required);
      const title=z.id?(z.id<10?'0':'')+z.id+' / '+(locked?'Закрытый зал':z.name):z.name;
      return card(title,`<small>${locked?'Пройдите испытание зала '+(z.id-1):esc(z.goal)}</small>
      ${z.id?figure(done?'Пройдено':'Мощь к цели',n(ratio*100)+'%')+meter(ratio,locked?'violet':'')+figure('Порог команды',z.required):figure('Уровень',w.gymLevel)}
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
  const transfer=partner?Math.min(25,Math.floor(p.energy),Math.floor(partner.maxEnergy-partner.energy)):0;
  const awards=FRIENDSHIP_REWARDS.filter(([lvl])=>lvl<=w.friendship);
  const next=FRIENDSHIP_REWARDS[awards.length];
  const goal=friendshipRequired(w.friendship);
  return card('Ваша команда · Ур. '+w.friendship,
    figure('Напарник',partner?.name||'Ждём')+figure('Общая мощь',teamPower(r))+
    meter(goal?w.friendshipXp/goal:1,'violet')+figure('Опыт дружбы',goal?n(w.friendshipXp)+' / '+goal:'Максимум')+
    (next?hint('На '+next[0]+' уровне: '+esc(next[1])):''))+
    tiles(card('Помощь',hint(help)+
      action('assist','Страховать','people',notReady||p.energy<4||!partner?.lastExercise||r.now-partner.lastRep>4500)+
      action('share',transfer>=5?'Передать энергию · '+transfer:'Передать энергию','power',notReady||transfer<5)+
      action('boost',w.friendship<18?'Передать силу · Дружба 18':'Передать силу · 20 энергии','gym',notReady||w.friendship<18||p.energy<20)+
      action('teleport',w.friendship<12?'К напарнику · Дружба 12':'К напарнику','right',wait||!!r.coop||w.friendship<12))+
      card('Вместе',hint(unavailable?'Нужны два игрока в одном зале вне испытания':'Позовите друга, он подтвердит клавишей Q')+
      action('marathon','Марафон · +'+n(teamPrize(w,p.zone,'marathon')),'people',unavailable)+
      action('push',w.unlocked<2?'Толкание · Зал 2':'Толкать платформу · +'+n(teamPrize(w,p.zone,'lift')),'gym',unavailable||w.unlocked<2)+
      action('union',w.friendship<30?'Объединиться · Дружба 30':w.unionReady>r.now?'Ещё '+Math.ceil((w.unionReady-r.now)/1000)+' с':'Объединиться','star',!close||w.friendship<30||w.unionReady>r.now)+
      btn('nav:contest','Соревнования','trophy')))+
    hint(awards.map(([lvl,text])=>'Ур. '+lvl+' · '+esc(text)).join('<br>'));
}
function pets(p:PlayerState,r:RoomState){
  return tiles(PETS.map(x=>{
    const owned=Object.hasOwn(p.pets,x.id),xp=p.pets[x.id]||0,level=petLevel(xp),active=p.pet===x.id;
    const locked=x.zone>r.world.unlocked;
    return card(locked?'Питомец · Зал '+x.zone:x.name,rarity(x.rarity)+
      figure(BONUSES[x.bonus],'+'+pct(petBonus(x,xp)),'ok')+
      (owned?figure('Уровень',level+' / 10')+meter(level===10?1:(xp-12*(level-1)**2)/(12*(2*level-1))):'')+
      action('pet:'+x.id,locked?'Закрыто':active?'Отпустить отдыхать':owned?'Взять с собой':'Купить · '+n(x.price),'pet',locked||(!owned&&p.money<x.price)),active?'equipped':'')
  }).join(''));
}
function book(p:PlayerState,r:RoomState){
  return hint('Личные рекорды и командные подъёмы. Новые снаряды появятся вместе с залами.')+
    tiles(LIFTABLES.map(x=>{
      if(x.zone>r.world.unlocked)return card('№ '+x.id,icon('lock')+'<small>Откройте зал '+x.zone+'</small>','unknown');
      const preview=objectPreview(p,x.id,r.world);
      return card(x.name,figure('Вес',n(x.weight)+' кг')+figure(x.teamOnly?'Мощь команды':'Нужна мощь',x.required)+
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
  const keys=[['WASD','Движение'],['Shift','Спринт'],['Пробел','Прыжок'],['ПКМ','Вращать камеру'],['Колесо','Масштаб'],['E','Взаимодействовать'],['ЛКМ','Повтор · удерживайте для серии'],['Q','Приглашение или ответ'],['F','Показать мышцы'],['G','Танец'],['R','Способность'],['Esc','Меню']];
  return hint('Подойдите к снаряду, нажмите E и выполняйте повторения. Ловите зелёную зону вместе с другом.')+
    tiles(keys.map(([key,label])=>`<div class="line">${label}${kbd(key)}</div>`).join(''));
}
export function renderPage(id:string,p:PlayerState,r:RoomState,f:Filters){
  switch(id){
    case 'profile':return profile(p,r);
    case 'shop':case 'inventory':return shop(p,r,f,id==='inventory');
    case 'talents':return talents(p,r,f);
    case 'team':return friends(p,r);
    case 'spec':return specializations(p,r);
    case 'map':return mapView(p,r);
    case 'quests':case 'achievements':return quests(p,r,id==='achievements');
    case 'book':return book(p,r);
    case 'gym':return gym(p,r);
    case 'pets':return pets(p,r);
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
