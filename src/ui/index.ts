import type { Appearance, Anchor, GameAction, GameEvent, GameSettings, PlayerState, RoomState } from '../../shared/types';
import { btn, esc, icon, kbd, logo, meter, n } from './kit';
import { Rewards } from './fx';
import { GymScore } from './audio';
import { Activity } from './active';
import { NAV, shortcuts, renderPage, initialFilters, command, summary } from './panels';
import { objective, powers } from './coach';
import { zoneById, EVENTS } from '../../shared/rpg';
import { guestLook, defaultLook, readLook, readSettings } from './preferences';
import './style.css';

export interface UIHooks {
  create(name:string, look?:Appearance):void;
  join(name:string,code:string,look?:Appearance):void;
  resume():void;
  hasSave():boolean;
  inviteCode():string;
  inviteURL():string;
  ready(value:boolean):void;
  leave():void;
  action(action:GameAction):void;
  settings(value:GameSettings):void;
  preview(look:Appearance):void;
  look(look:Appearance):void;
  input?(x:number,z:number,jump?:boolean):void;
}
const load=(key:string):string=>{try{return localStorage.getItem('gog.ui.'+key)||''}catch{return ''}};
const save=(key:string,text:string)=>{try{localStorage.setItem('gog.ui.'+key,text)}catch{/* private mode */}};
const inputCode=(v:string)=>v.toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,6);
const titleStatus=(ms:number)=>icon('net')+(ms<0?'<span class="red">Восстановление…</span>':ms===0?'В сети':ms+' мс');
function mini(p:PlayerState){
  const a=p.look;
  const hair=['M8 16 6 8 14 2 28 1 36 7 28 12 16 11 10 18Z','M16 11 17 2 24 6 27 1 29 11Z',
    'M8 15Q1 8 10 6Q10 1 17 3Q22 -1 26 3Q35 1 35 8Q41 15 33 18L29 12H13L10 17Z','M8 14 7 7 12 8 14 4 19 6 21 3 26 6 31 4 33 9 37 8 34 15Z',''][a.style]||'';
  const extra=a.accessory===1?'<path fill="#161c33" d="M10 15h24v4h-1v3h-9v-5h-3v5h-9v-3h-2Z"/>':
    a.accessory===2?'<path fill="#ffe473" d="M8 10h28v5H8Z"/>':a.accessory===3?'<path fill="none" stroke="#1b253f" stroke-width="4" d="M8 22V14Q10-4 32 7L36 14V22"/><path stroke="#bcaaff" stroke-width="6" d="M8 14v10M36 14v10"/>':'';
  return `<span aria-hidden="true" class="portrait" style="--jersey:${esc(a.shirt)}"><svg viewBox="0 0 44 44">
    <path d="M0 37Q8 31 17 31H27Q37 31 44 37V44H0Z" fill="${esc(a.shirt)}"/>
    <path d="M10 13 Q13 3 22 4Q33 4 34 14V24L28 30H26V33L22 36L18 33V30H16L10 24Z" fill="${esc(a.skin)}"/>
    <path d="${hair}" fill="${esc(a.hair)}"/>
    <path d="M17 17v2M27 17v2" stroke="#191d2c" stroke-width="3" stroke-linecap="round"/>
    <path d="${a.face===1?'M18 25h8':a.face===2?'M20 24a2 2 0 1 1 0 .1':'M18 23q4 5 8 0'}" fill="none" stroke="#723830" stroke-width="1.8" stroke-linecap="round"/>
    ${extra}</svg></span>`;
}
export function createUI(root:HTMLElement,hooks:UIHooks){
  const abort=new AbortController(), signal=abort.signal;
  let room:RoomState|null=null, me:PlayerState|undefined, mate:PlayerState|undefined;
  let near:Anchor|null=null, page='', lag=0, home='', panelOrigin='', code=inputCode(hooks.inviteCode()), nick=load('name').slice(0,18);
  let appearance=readLook(load('look')), settings=readSettings(load('settings'));
  let draft={...appearance};
  const score=new GymScore(settings,signal);
  root.innerHTML=`<div class="gu-home"></div><div class="gu-hud"></div><div class="gu-overlay"></div><div class="gu-notice" role="status" aria-live="polite"></div><div class="gu-gains"></div>`;
  const get=(cls:string)=>root.querySelector<HTMLElement>('.gu-'+cls)!;
  const start=get('home'),hud=get('hud'), overlay=get('overlay'), notices=get('notice');
  const gains=new Rewards(get('gains'),settings);
  root.classList.toggle('subtle',!settings.effects);
  const previous=new WeakMap<HTMLElement,string>();
  const paint=(el:HTMLElement,html:string)=>{
    if(previous.get(el)===html)return;
    const active=document.activeElement;
    const focused=active instanceof HTMLElement&&el.contains(active)?active.dataset:null;
    el.innerHTML=html;
    previous.set(el,html);
    if(focused?.do||focused?.filter){
      const items=el.querySelectorAll<HTMLElement>('[data-do]:not(:disabled),[data-filter]');
      for(const item of Array.from(items)){
        if(focused.do===item.dataset.do&&focused.filter===item.dataset.filter){
          item.focus({preventScroll:true});break;
        }
      }
    }
  };
  let filters={...initialFilters};
  const activity=new Activity(a=>hooks.action(a),display,()=>({room,me,near,blocked:blocked()||lag<0}));
  function put(cls:string,html:string){paint(hud.querySelector<HTMLElement>('.gu-'+cls)!,html)}
  function notify(message:string,error=false,validation=false){
    if(!message)return;
    if(error)score.cue('error');
    const cached=notices.lastElementChild;
    if(cached?.textContent===message)return;
    while(notices.childElementCount>=3) notices.firstElementChild?.remove();
    const d=document.createElement('div'); d.className='toast'+(error?' warning':'');d.textContent=message;
    if(validation)d.dataset.validation='true';
    notices.append(d);setTimeout(()=>d.remove(),error?4800:3300);
  }
  function menu(join=false){
    home=join?'join':'main';
    appearance=readLook(load('look'),join?guestLook:defaultLook);
    hooks.preview(appearance);
    const art=`<div class="gu-brand">${icon('gym')}<b>КООПЕРАТИВ</b><i></i>2 ИГРОКА</div>`;
    start.innerHTML=`<section class="gu-start"><div class="gu-linkstate">${titleStatus(lag)}</div>
      <form class="gu-entry" autocomplete="off">${art}${logo}
        <label class="gfield"><span>Никнейм</span><div>${icon('player')}<input maxlength="18" name="name" aria-label="Никнейм" placeholder="Введите никнейм" value="${esc(nick)}" required></div></label>
        ${join?`<label class="gfield"><span>Код комнаты</span><div>${icon('key')}<input aria-label="Код комнаты" name="code" maxlength="6" placeholder="ABC234" value="${esc(code)}" autocapitalize="characters" required></div></label>
          ${btn('join','Войти в комнату','right','gold')+btn('home','Назад','back','plain')}`:
          `${btn('create','Создать комнату','add','gold')}${btn('openJoin','Войти по коду','key','slate')}
           ${hooks.hasSave()?btn('resume','Продолжить игру','play','mint'):''}
           <div class="row">${btn('panel:look','Персонаж','player','plain')+btn('panel:settings','Настройки','setting','plain')}</div>`}
      </form></section>`;
  }
  function lobby(){
    if(!room||!me)return '';
    const member=(p?:PlayerState)=>p?`<div class="member">${mini(p)}<div><b>${esc(p.name)}</b><small>${!p.online?'Не в сети':p.ready?'Готов':'В зале'}</small></div>${p.online&&p.ready?icon('tick'):''}</div>`:
      `<div class="member waiting">${icon('people')}Ждём напарника…</div>`;
    return `<section class="gu-lobby glass"><div class="cap">ЛОББИ <small class="gu-linkstate">${titleStatus(lag)}</small></div>
    <div class="code">${esc(room.code)}${btn('copy','Код','copy','square')}</div>
    ${btn('link','Скопировать приглашение','link','slate')}
    ${member(me)}${member(mate)}
    ${btn('ready',me.ready?'Отменить готовность':'Я готов','tick',me.ready?'mint':'gold')}
    <div class="row">${btn('panel:look','Персонаж','player','plain')+btn('panel:settings','Настройки','setting','plain')}</div>
    ${btn('leave','Выйти из комнаты','exit','plain')}</section>
    <div class="gu-hint glass">${kbd('WASD')} Размяться до старта</div>`;
  }
  function display(){
    if(!room||!me)return;
    if(!room.started){paint(hud,lobby());return}
    if(!root.classList.contains('playing'))root.classList.add('playing');
    const p=me,b=mate,w=room.world,z=zoneById(p.zone),now=room.now;
    if(!hud.querySelector('.gu-profile')){
      previous.delete(hud);
      hud.innerHTML=`<div class="gu-profile glass"></div><div class="gu-friend glass"></div>
        <div class="gu-goal glass"></div><div class="gu-zone glass"></div><div class="gu-energy glass"></div>
        <section class="gu-active"></section><div class="gu-quick"></div>`;
    }
    hud.classList.toggle('cooperating',!!room.coop&&room.coop.phase!=='invite'&&room.coop.kind!=='marathon');
    put('profile',`${mini(p)}<div><div class="line"><b>${esc(p.name)}</b><strong>Ур. ${p.level}</strong></div>
      ${meter(p.xpNext?p.xp/p.xpNext:1)}<small>${esc(p.title)} · ${p.xpNext?n(p.xp)+' / '+n(p.xpNext)+' опыта':'Макс. уровень'}</small>
      <div class="badge">${icon('coin')}${n(p.money)} ${icon('gym')}${n(p.power)}</div></div>`);
    put('friend',`<div class="line"><b>${esc(b?.name||'Напарник')}</b><span class="gu-linkstate">${titleStatus(lag)}</span></div>
      <small>${b?.online?b.zone!==p.zone?'В другом зале':b.lastRep&&now-b.lastRep<1600?'Тренируется':'В сети':'Не в сети'} · Ур. ${b?.level||1} · Мощь ${n(b?.power||0)}</small>
      <div class="badge">${icon('people')}Дружба · ${w.friendship}</div>`);
    put('energy',powers(room,p));
    const event=EVENTS[w.eventId-1];
    put('zone',`${icon('map')} ${esc(z.name)} ${event?`<small title="${esc(event.description)}">${esc(event.name)} · ${Math.ceil(Math.max(0,w.eventUntil-w.playTime)/1000)} с</small>`:''}`);
    put('goal',objective(room,p,near));
    put('quick',btn('nav:shop','Магазин','shop','square')+btn('nav:inventory','Инвентарь','bag','square')+btn('nav:map','Карта','map','square')+btn('nav:team','Дружба','people','square')+btn('nav:help','Меню','menu','square'));
    put('active',activity.html(room,p,near));activity.connectMeter(hud.querySelector('.gu-active')!);
  }
  function refreshPanel(){
    if(!room||!me||!NAV.some(v=>v[0]===page))return;
    const sc=overlay.querySelector<HTMLElement>('.scroll');
    if(!sc)return;
    const top=sc.scrollTop;
    paint(sc,renderPage(page,me,room,filters)); sc.scrollTop=top;
    const wallet=overlay.querySelector<HTMLElement>('.wallet');if(wallet)wallet.textContent=n(me.money);
  }
  function setPage(dest=''){
    if(dest==='look')draft={...appearance};
    if(page==='look'&&dest!=='look')hooks.preview(appearance);
    page=dest;
    start.inert=hud.inert=!!page;
    if(!page){overlay.innerHTML='';return}
    activity.release();score.cue('open');
    if(document.pointerLockElement)document.exitPointerLock();
    if(page==='victory'&&room){
      overlay.innerHTML=`<div class="shade" data-do="dismiss"><section class="modal glass finale" role="dialog" aria-modal="true" aria-labelledby="modal-heading">
      <div class="line"><h2 id="modal-heading">ВЫ ПОДНЯЛИ ЗЕМЛЮ!</h2>${btn('back','Закрыть','close','square')}</div>
      <div class="scroll"><p class="sun">Теперь вы официально БОГИ КАЧАЛКИ</p>${summary(room)}</div>
      ${btn('back','Продолжить игру','play','gold')}</section></div>`;
      overlay.querySelector<HTMLElement>('.finale>.gb')?.focus({preventScroll:true});
      return;
    }
    const item=NAV.find(v=>v[0]===page);
    const nav=item?`<nav class="gnav">${NAV.map(([id,label,ic,key])=>btn('nav:'+id,label,ic,id===dest?'picked':'plain',false,key)).join('')}
      ${btn('panel:look','Персонаж','player','plain')+btn('panel:settings','Настройки','setting','plain')+btn('leave','Выйти в меню','exit','plain')}</nav>`:'';
    const title=item?.[1]||(page==='look'?'Персонаж':'Настройки');
    const oldTop=overlay.querySelector('nav')?.scrollTop||0;
    overlay.innerHTML=`<div class="shade ${dest==='look'?'side':''}" data-do="dismiss">
    <section class="modal glass ${item?'wide':''}" role="dialog" aria-modal="true" aria-labelledby="modal-heading">
    <div class="line"><h2 id="modal-heading">${title}</h2>${item?'<span class="badge">'+icon('coin')+'<span class="wallet"></span></span>':''}
    ${btn('back','Закрыть','close','square')}</div>
    <div class="body">${nav}<div class="scroll">${item?'':page==='look'?customize():preferences()}</div></div></section></div>`;
    const menu=overlay.querySelector('nav');
    if(menu){menu.scrollTop=oldTop;menu.querySelector('.picked')?.scrollIntoView({block:'nearest'})}
    refreshPanel();
    const focus=overlay.querySelector<HTMLElement>('.gnav .picked, .levels .picked, .setting input, .setting select');
    focus?.focus({preventScroll:true});
  }
  function back(){setPage(panelOrigin);panelOrigin=''}
  function preferences(){
    const choices=['low','medium','high'];
    const slider=(k:'sensitivity'|'music'|'sfx',label:string,max:number,min=0)=>`<label class="setting"><div class="line">${label}<b>${Math.round(settings[k]*100)}%</b></div><input type="range" min="${min}" max="${max}" step="1" value="${Math.round(settings[k]*100)}" data-set="${k}"></label>`;
    const toggle=(k:'effects'|'shake',label:string)=>`<label class="setting line">${label}<input type="checkbox" data-set="${k}" ${settings[k]?'checked':''}></label>`;
    return `<div class="setting">Графика<div class="row levels">${choices.map((v,i)=>btn('quality:'+v,['Низкая','Средняя','Высокая'][i]!,'',v===settings.quality?'picked':'')).join('')}</div></div>
      ${slider('sensitivity','Чувствительность мыши',250,25)}${toggle('shake','Тряска камеры')}${toggle('effects','Дополнительные эффекты')}
      ${slider('sfx','Громкость звуков',100)}${slider('music','Музыка',100)}${btn('back','Готово','tick','gold')}`;
  }
  function customize(){
    const color=(k:'skin'|'hair'|'shirt'|'shoes',label:string)=>`<label class="setting line">${label}<input type="color" data-color="${k}" value="${esc(draft[k])}"></label>`;
    const select=(k:'style'|'face'|'accessory',label:string,options:string[])=>`<label class="setting line">${label}<select data-option="${k}">${options.map((v,i)=>`<option value="${i}" ${draft[k]===i?'selected':''}>${v}</option>`).join('')}</select></label>`;
    return color('skin','Тон кожи')+color('hair','Цвет волос')+select('style','Причёска',['Квифф','Ирокез','Кудри','Ёжик','Бритая голова'])+select('face','Лицо',['Улыбка','Суровое','Удивление'])+select('accessory','Аксессуар',['Нет','Очки','Повязка','Наушники'])+color('shirt','Футболка')+color('shoes','Кроссовки')+btn('saveLook','Сохранить','tick','gold');
  }
  function prefChanged(){root.classList.toggle('subtle',!settings.effects);score.settings(settings);gains.settings(settings);hooks.settings({...settings});save('settings',JSON.stringify(settings))}
  function submit(){
    notices.querySelector('[data-validation]')?.remove();
    nick=nick.trim();
    if(!nick||[...nick].length>18||!/^[\p{L}\p{M}\p{N} _.\-]+$/u.test(nick)){start.querySelector<HTMLInputElement>('[name=name]')?.focus(); notify('Для ника подходят буквы, цифры, пробел и знаки . _ -',true,true);return}
    save('name',nick);
    if(home==='join'){if(code.length!==6)return notify('Нужно шесть латинских букв или цифр',true,true);hooks.join(nick,code,appearance)}
    else hooks.create(nick,appearance);
  }
  async function copy(value:string){
    try{await navigator.clipboard.writeText(value);notify('Скопировано')}
    catch{window.prompt('Скопируйте текст: Ctrl+C',value)}
  }
  function click(act:string){
    const [cmd,arg='']=act.split(':');
    if(cmd==='do'){
      if(lag<0)return notify('Нет связи. Подождите переподключения.',true);
      const input=command(act.split(':'));
      if(input){
        if(['travel','accept','contest','marathon','push','teleport'].includes(input.type)){panelOrigin='';setPage()}
        hooks.action(input);
      }
      return;
    }
    switch(cmd){
      case 'create':case 'join':return submit();
      case 'openJoin':return menu(true);
      case 'home':return menu();
      case 'resume':return hooks.resume();
      case 'ready':if(me)hooks.ready(!me.ready);return;
      case 'copy':if(room)void copy(room.code);return;
      case 'link':void copy(hooks.inviteURL());return;
      case 'leave':return hooks.leave();
      case 'interact':return interact();
      case 'load':return activity.setLoad(Number(arg));
      case 'stop':score.cue('rack');return activity.stop();
      case 'team':return team();
      case 'branch':filters.branch=arg;return refreshPanel();
      case 'nav':panelOrigin='';return setPage(arg);
      case 'panel':panelOrigin=page;return setPage(arg);
      case 'dismiss':case 'back':return back();
      case 'quality':settings.quality=arg as GameSettings['quality'];prefChanged();return setPage('settings');
      case 'saveLook':appearance={...draft};save('look',JSON.stringify(appearance));if(room)hooks.look(appearance);return back();
    }
  }
  root.addEventListener('submit',e=>{e.preventDefault();submit()},{signal});
  root.addEventListener('click',e=>{
    const target=e.target as HTMLElement, b=target.closest<HTMLElement>('[data-do]');
    if(!b||b.matches(':disabled')||(b.dataset.do==='dismiss'&&b!==target))return;
    if(b.dataset.do!=='repeat')score.cue('click');
    if(b.dataset.do==='repeat'&&e.detail===0){activity.press(-1);activity.release(-1)}
    click(b.dataset.do!);
  },{signal});
  root.addEventListener('input',e=>{
    const t=e.target as HTMLInputElement;
    if(t.dataset.filter){filters={...filters,[t.dataset.filter]:t.value};refreshPanel();return}
    if(t.name==='name')nick=t.value;
    if(t.name==='code')code=t.value=inputCode(t.value);
    const k=t.dataset.set;
    if(k){
      if(k==='shake'||k==='effects')settings[k]=t.checked;
      if(k==='sfx'||k==='music'||k==='sensitivity'){settings[k]=Number(t.value)/100;t.parentElement!.querySelector('b')!.textContent=t.value+'%'}
      prefChanged();
    }
    if(t.dataset.color||t.dataset.option){
      draft={...draft,[t.dataset.color||t.dataset.option!]:t.dataset.color?t.value:Number(t.value)};
      hooks.preview(draft);
    }
  },{signal});
  window.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.altKey||e.metaKey)return;
    if(page&&e.code==='Tab'){
      const items=Array.from(overlay.querySelectorAll<HTMLElement>('button:not(:disabled),input,select'));
      const i=items.findIndex(v=>v===document.activeElement);
      if(i<0||(!e.shiftKey&&i===items.length-1)||(e.shiftKey&&i===0)){
        e.preventDefault();
        items[e.shiftKey?items.length-1:0]?.focus();
      }
      return;
    }
    if(e.repeat)return;
    if(e.code==='Enter'&&!room&&!page&&e.target instanceof HTMLInputElement){e.preventDefault();submit();return}
    if(e.code==='Escape'){
      if(page)back();
      else if(room){if(activity.active)activity.stop();else setPage(room.started?'help':'settings')}
      else if(home==='join')menu();
      return;
    }
    if(!room?.started||blocked())return;
    const next=shortcuts[e.code];
    if(next){e.preventDefault();setPage(next)}
    else if(e.code==='KeyQ')team();
    else if(e.code==='KeyR')hooks.action({type:'ability'});
  },{signal});
  const blocked=()=>!room||!!page||document.activeElement?.matches('input,textarea,select')===true;
  function team(){
    if(!room?.started||!me)return;
    if(room.coop&&room.coop.phase!=='invite')return;
    if(room.coop?.phase==='invite'){if(room.coop.hostId!==me.id)hooks.action({type:'accept'});else notify('Ждём ответ напарника');return}
    if(near&&(near.kind==='coop'||near.kind==='lift'))hooks.action({type:'invite',objectId:Number(near.id)});
    else setPage('team');
  }
  function interact(){
    if(blocked()||!room||!me)return;
    if(!room.started)return notify('Подтвердите готовность вдвоём');
    if(room.coop&&room.coop.kind!=='marathon'&&room.coop.phase!=='invite')return;
    if(activity.active){score.cue('rack');activity.stop();return}
    if(!near)return notify('Подойдите ближе к снаряду');
    switch(near.kind){
      case 'exercise':case 'lift':activity.start(near,me);return;
      case 'coop':return team();
      case 'rest':return hooks.action({type:'rest'});
      default:setPage(({portal:'map',shop:'shop',gym:'gym',contest:'contest',pet:'pets',quest:'quests'} as const)[near.kind])
    }
  }
  window.addEventListener('pointerdown',e=>{
    if(!room?.started||blocked()||e.button!==0)return;
    const t=e.target as HTMLElement;
    if(t.closest('[data-do="repeat"]')||t.id==='game'&&e.pointerType!=='touch')activity.press(e.pointerId)
  },{signal});
  for(const key of ['pointerup','pointercancel'] as const)window.addEventListener(key,e=>activity.release(e.pointerId),{signal});
  window.addEventListener('blur',()=>activity.release(),{signal});
  document.getElementById('game')?.addEventListener('webglcontextlost',()=>activity.release(),{signal});
  document.addEventListener('visibilitychange',()=>activity.release(),{signal});
  let endAt=0;
  function leave(){endAt=0;notices.replaceChildren();filters={...initialFilters};root.classList.remove('playing');hud.classList.remove('cooperating');gains.clear();score.reset();activity.stop(false);room=null;me=mate=undefined;near=null;panelOrigin='';setPage();paint(hud,'');menu();hooks.preview(appearance)}
  let lastPanelRefresh=0;
  function update(next:RoomState,id:string){
    if(next.coop?.phase==='invite'&&next.coop.hostId!==id&&room?.coop?.phase!=='invite'&&page)notify('Вас зовут! Закройте меню и нажмите Q');
    if(next.world.prestigeVote&&next.world.prestigeVote!==id&&!room?.world.prestigeVote)notify('Напарник предлагает новый круг. Откройте статистику.');
    if(room&&!room.world.won&&next.world.won)endAt=next.now+6200;
    if(endAt&&next.now>=endAt&&next.world.won){endAt=0;panelOrigin='';setPage('victory')}
    if(room&&room.world.prestige!==next.world.prestige){endAt=0;panelOrigin='';filters={...initialFilters};activity.stop(false);setPage()}
    if(room&&me&&!me.spec&&next.world.unlocked>=3){
      const updated=next.players.find(p=>p.id===id);
      if((updated?.level??0)>=15&&(me.level<15||room.world.unlocked<3))notify('Специализация доступна! Выберите её в меню.');
    }
    const first=!room,started=!room?.started&&next.started;
    room=next;me=room.players.find(p=>p.id===id);mate=room.players.find(p=>p.id!==id);
    if(first||started){start.innerHTML='';setPage();if(me)appearance={...me.look}}
    if(me){activity.sync(next,me,lag);score.update(next,me)}
    display();
    if(page&&next.now-lastPanelRefresh>=600){lastPanelRefresh=next.now;refreshPanel()}
  }
  function ping(ms:number){
    if(ms<0&&lag>=0&&room){activity.release();notify('Связь прервалась. Восстанавливаем…',true)}
    if(ms>=0&&lag<0&&room)notify('Соединение восстановлено');
    lag=Math.round(ms);root.querySelectorAll('.gu-linkstate').forEach(el=>{el.innerHTML=titleStatus(lag)})}
  function events(list:GameEvent[]){
    for(const e of list){
      if(e.playerId&&e.playerId!==me?.id)continue;
      score.event(e);gains.event(e);
      if(e.type==='train'||e.type==='lift')activity.reward(e.money||0);
      else if(e.type!=='level'&&e.type!=='unlock'&&e.type!=='victory')notify(e.message,e.type==='error');
    }
  }
  function nearby(anchor:Anchor|null){if(anchor?.id===near?.id&&anchor?.kind===near?.kind)return;near=anchor;activity.moved(near);display()}
  function dispose(){abort.abort();gains.clear();activity.dispose();root.classList.remove('playing','subtle');root.replaceChildren()}
  menu(!!code);hooks.settings({...settings});hooks.preview(appearance);
  return {update,nearby,interact,status:notify,events,ping,blocked,dispose,leave,training:()=>activity.target,editing:()=>page==='look'?draft:null};
}
