import type { Appearance, Anchor, GameAction, GameEvent, GameSettings, PlayerState, RoomState } from '../../shared/types';
import { btn, esc, icon, kbd, kg, logo, meter, n } from './kit';
import { Rewards } from './fx';
import { GymScore } from './audio';
import { Activity, updateRest } from './active';
import { confirmedPressAt, contestRetry, keepContestRetry, retryContestReady, type ContestRetry } from './attempt-feedback';
import { TouchMovement, touchMovementHTML } from './touch';
import { keepWorkActions } from './work-dom';
import { renderReadout } from './render-readout';
import { cardioPanel, cardioPrompt, updateCardio } from './cardio';
import { NAV, shortcuts, renderPage, initialFilters, command, summary } from './panels';
import { objective, powers } from './coach';
import { zoneById, EVENTS, EXERCISES, CONTESTS } from '../../shared/rpg';
import { guestLook, defaultLook, readLook, readSettings } from './preferences';
import './style.css';
import './visual.css';
import './pressing.css';
import manropeLicenseURL from './fonts/Manrope-OFL.txt?url';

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
const navigationGroups=[
  ['Персонаж',['profile','inventory','talents','spec','pets']],
  ['Зал и мир',['map','shop','gym','contest','team']],
  ['Прогресс',['quests','achievements','book','stats']],
  ['Игра',['help']]
] as const;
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
  let lookView:'before'|'after'='after',lookExpanded=false;
  const previewLook=()=>lookView==='before'?appearance:draft;
  const loopback=['127.0.0.1','localhost','[::1]'].includes(location.hostname);
  type ShareLink={origin:string,name:string,radmin?:boolean};
  let lan:ShareLink[]|null=null, chosenOrigin='', loadingShare=loopback;

  const score=new GymScore(settings,signal);
  root.innerHTML=`<div class="gu-home"></div><div class="gu-hud"></div><div class="gu-overlay"></div><div class="gu-notice" role="status" aria-live="polite"></div><div class="gu-gains"></div>`;
  const get=(cls:string)=>root.querySelector<HTMLElement>('.gu-'+cls)!;
  const start=get('home'),hud=get('hud'), overlay=get('overlay'), notices=get('notice');
  const gameCanvas=document.getElementById('game');
  const refreshRenderReadout=gameCanvas instanceof HTMLCanvasElement?
    renderReadout(gameCanvas,()=>page==='settings'?overlay.querySelector<HTMLElement>('[data-render-size]'):null,signal):()=>{};
  const gains=new Rewards(get('gains'),settings);
  root.classList.toggle('subtle',!settings.effects);
  const previous=new WeakMap<HTMLElement,string>();
  let focusReturn:HTMLElement|null=null;
  let focusReturnAction='';
  const paint=(el:HTMLElement,html:string)=>{
    if(previous.get(el)===html)return;
    const active=document.activeElement;
    const focused=active instanceof HTMLElement&&el.contains(active)?active.dataset:null;
    const shareFocus=el.contains(active) && active instanceof HTMLInputElement && active.id==='gym-invite-url'
      ? [active.selectionStart,active.selectionEnd] as const : null;
    const shareStatus=el.querySelector<HTMLElement>('.invite-status')?.textContent;
    // Keep only the handful of live HUD gauges across snapshots. Recreating them
    // drops their transition state; item grids and modal DOM do not use this path.
    const gauges=el.matches('.gu-profile,.gu-goal,.gu-energy,.gu-active')?
      Array.from(el.querySelectorAll<HTMLElement>('.meter')):[];
    if(!el.matches('.gu-active')||!keepWorkActions(el,html))el.innerHTML=html;
    if(gauges.length){
      for(const gauge of Array.from(el.querySelectorAll<HTMLElement>('.meter'))){
        const index=gauges.findIndex(v=>v.className===gauge.className);
        if(index<0)continue;
        const old=gauges.splice(index,1)[0]!;
        const gaugeFill=gauge.firstElementChild as HTMLElement|null,oldFill=old.firstElementChild as HTMLElement|null;
        if(!gaugeFill||!oldFill)continue;
        oldFill.style.cssText=gaugeFill.style.cssText;
        gauge.replaceWith(old);
      }
    }
    if(shareFocus){
      const field=el.querySelector<HTMLInputElement>('#gym-invite-url');
      field?.focus({preventScroll:true});
      field?.setSelectionRange(...shareFocus);
    }
    const status=el.querySelector<HTMLElement>('.invite-status');
    if(status&&shareStatus)status.textContent=shareStatus;
    previous.set(el,html);
    if(focused&&Object.hasOwn(focused,'petsHeading'))el.querySelector<HTMLElement>('[data-pets-heading]')?.focus({preventScroll:true});
    if((focused?.do||focused?.filter)&&document.activeElement!==active){
      const items=el.querySelectorAll<HTMLElement>('[data-do]:not(:disabled),[data-filter]');
      for(const item of Array.from(items)){
        if(focused.do===item.dataset.do&&focused.filter===item.dataset.filter){
          item.focus({preventScroll:true});break;
        }
      }
    }
  };
  let filters={...initialFilters};
  let retry:ContestRetry|undefined;
  const activity=new Activity(a=>hooks.action(a),display,()=>({room,me,near,blocked:blocked()||lag<0}));
  const pointerPresses=new Set<number>();
  const touch=new TouchMovement(root,(x,z)=>hooks.input?.(x,z),
    ()=>!!room?.started&&!blocked()&&lag>=0&&hud.dataset.touchMove==='yes',signal);
  const clearInputs=()=>{pointerPresses.clear();activity.release();touch.reset()};
  function put(cls:string,html:string){paint(hud.querySelector<HTMLElement>('.gu-'+cls)!,html)}
  function hideJoinOriginHelp(){
    const hint=start.querySelector<HTMLElement>('.join-origin-help');
    if(hint)hint.hidden=true;
  }
  function notify(message:string,error=false,validation=false,tap=false){
    if(!message)return;
    if(!room&&home==='join'&&message==='Оба места в комнате заняты'){
      const hint=start.querySelector<HTMLElement>('.join-origin-help');
      if(hint)hint.hidden=false;
    }
    if(error)score.cue('error');
    const cached=notices.lastElementChild;
    if(cached?.textContent===message){
      if(tap&&cached instanceof HTMLElement)cached.dataset.tapFailure=String(room?.now??0);
      return;
    }
    while(notices.childElementCount>=3) notices.firstElementChild?.remove();
    const d=document.createElement('div'); d.className='toast'+(error?' warning':'');d.textContent=message;
    if(validation)d.dataset.validation='true';
    if(tap)d.dataset.tapFailure=String(room?.now??0);
    notices.append(d);setTimeout(()=>d.remove(),error?4800:3300);
  }
  function characterOf(p?:PlayerState):'Влад'|'Юля'|undefined{
    const slot=p?room?.players.findIndex(v=>v.id===p.id):undefined;
    return slot===0?'Влад':slot===1?'Юля':undefined;
  }
  function menu(join=false){
    home=join?'join':'main';
    appearance=readLook(load('look'),join?guestLook:defaultLook);
    hooks.preview(appearance);
    const art=`<div class="gu-brand">${icon('gym')}<b>КООПЕРАТИВ</b><i></i><span>2 ИГРОКА</span></div>`;
    const prompt=join?'Вход к напарнику':'Старт тренировки';
    start.innerHTML=`<section class="gu-start"><div class="gu-linkstate">${titleStatus(lag)}</div>
      <form class="gu-entry" autocomplete="off">${art}${logo}
        <p class="gu-tagline">Два напарника. Один зал.</p>
        <div class="entry-deck" data-entry="${join?'join':'create'}">
        <div class="entry-intro"><span class="cap">${prompt}</span></div>
        <p class="entry-role-note">${join?'Второй игрок: Юля. Образ можно настроить в лобби.':'Создатель: Влад · Гость: Юля'}</p>
        <label class="gfield"><span>Никнейм</span><div>${icon('player')}<input maxlength="18" name="name" aria-label="Никнейм" placeholder="Введите никнейм" value="${esc(nick)}" required></div></label>
        ${join?`<label class="gfield"><span>Код комнаты</span><div>${icon('key')}<input aria-label="Код комнаты" name="code" maxlength="6" placeholder="ABC234" value="${esc(code)}" autocapitalize="characters" required></div></label>
          <p class="join-origin-help" hidden>Уже играли здесь? Откройте прежнее приглашение (тот же IP и порт) в том же профиле браузера.</p>
          ${btn('join','Войти в комнату','right','gold')+btn('home','Назад','back','plain')}`:
          `${btn('create','Создать комнату','add','gold')}${btn('openJoin','Войти по коду','key','slate')}
           ${hooks.hasSave()?btn('resume','Продолжить игру','play','mint'):''}
           <div class="row entry-prefs">${btn('panel:look','Персонаж','player','plain')+btn('panel:settings','Настройки','setting','plain')}</div>`}
        </div>
      </form></section>`;
  }
  function sharePanel(){
    if(!room)return '';
    if(loadingShare)return '<div class="invite-panel"><small>Проверяем способ приглашения…</small></div>';
    const usable=lan?.find(v=>v.origin===chosenOrigin)??lan?.[0];
    const url=usable ? new URL('/?room='+encodeURIComponent(room.code), usable.origin).href : lan ? '' : hooks.inviteURL();
    const hint=usable?(usable.radmin?'Для друга в вашей сети Radmin VPN.':'Для друга в той же локальной сети.'):lan ?
      'Сетевой режим включён, но частный IPv4 не найден. Подключитесь к общей сети и обновите страницу.' : loopback ?
      'Эта ссылка только для второго окна на этом ПК. Для друга в той же сети откройте «Играть по сети.exe» и вернитесь в комнату.' :
      'В ссылку уже включён код комнаты.';
    const adapters=lan&&lan.length>1 ? '<label class="invite-adapter">Сеть<select aria-label="Сеть для приглашения" data-invite-adapter>'+
      lan.map(v=>'<option value="'+esc(v.origin)+'"'+(v===usable?' selected':'')+'>'+esc(v.name+' · '+new URL(v.origin).hostname)+'</option>').join('')+
      '</select></label>' : '';
    return '<div class="invite-panel"><small>'+hint+'</small>'+adapters+(url?
      '<label class="invite-field" for="gym-invite-url">Ссылка в комнату</label>'+
      '<input id="gym-invite-url" aria-label="Ссылка в комнату" type="text" readonly value="'+esc(url)+'">'+
      btn('link','Скопировать приглашение','link','slate')+
      '<small class="invite-status" role="status" aria-live="polite"></small>':'')+'</div>';
  }
  if(loopback && location.protocol==='http:')void fetch('/_gym/portable-lobby',{signal,cache:'no-store',credentials:'same-origin',redirect:'error'})
    .then(async r=>r.ok&&r.headers.get('content-type')?.includes('application/json') ? await r.json() : null)
    .then(value=>{
      if(value?.mode==='lan'&&Array.isArray(value.links)){
        const valid=(v:unknown):v is ShareLink=>{
          if(!v||typeof v!=='object'||!('name' in v)||!('origin' in v)||typeof v.name!=='string'||typeof v.origin!=='string')return false;
          try {
            const u=new URL(v.origin), parts=u.hostname.split('.').map(Number), [a,b]=parts;
            return u.origin===v.origin&&u.protocol==='http:'&&u.port===location.port&&parts.length===4
              && parts.every(n=>Number.isInteger(n)&&n>=0&&n<=255)
              && ((a===26&&'radmin' in v&&v.radmin===true&&v.name==='Radmin VPN')||a===10||(a===172&&b!>=16&&b!<=31)||(a===192&&b===168));
          } catch {return false}
        };
        lan=value.links.filter(valid).slice(0,16);
      }
    }).catch(()=>{}).finally(()=>{if(!signal.aborted){loadingShare=false;display()}});
  else loadingShare=false;
  function lobby(){
    if(!room||!me)return '';
    const role=characterOf(me);
    const member=(p?:PlayerState)=>{
      if(!p)return `<div class="member waiting">${icon('people')}Ждём напарника…</div>`;
      const who=characterOf(p);
      const state=!p.online?'Не в сети':p.ready?(who==='Юля'?'Готова':'Готов'):'В зале';
      return `<div class="member">${mini(p)}<div class="member-identity">
        <b>${esc(p.name)}</b><div class="member-meta">${who?'<span class="member-character">'+who+'</span>':''}
        <small class="${p.online&&p.ready?'is-ready':''}">${state}</small></div></div>${p.online&&p.ready?icon('tick'):''}</div>`;
    };
    return `<section class="gu-lobby glass"><div class="cap">${icon('people')} <span>КОМНАТА ТРЕНИРОВКИ</span><small class="gu-linkstate">${titleStatus(lag)}</small></div>
    <div class="code">${esc(room.code)}${btn('copy','Код','copy','square')}</div>
    ${sharePanel()}
    ${member(me)}${member(mate)}
    ${btn('ready',me.ready?'Отменить готовность':role==='Юля'?'Я готова':'Я готов','tick',me.ready?'mint':'gold')}
    <div class="row">${btn('panel:look',role==='Юля'?'Настроить Юлю':role==='Влад'?'Настроить Влада':'Персонаж','player','plain')+btn('panel:settings','Настройки','setting','plain')}</div>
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
      hud.innerHTML=`<div class="gu-profile glass"></div>
        <aside class="gu-rail"><div class="gu-friend glass"></div><div class="gu-goal glass"></div></aside>
        <div class="gu-zone glass"></div><div class="gu-energy glass"></div>
        <section class="gu-active"></section><section class="gu-retry-host" aria-live="polite"></section>
        <div class="gu-quick"></div>${touchMovementHTML()}`;
    }
    hud.classList.toggle('cooperating',!!room.coop&&room.coop.phase!=='invite'&&room.coop.kind!=='marathon');
    const working=activity.active||!!p.cardio||p.resting||!!room.coop&&room.coop.phase!=='invite'&&room.coop.kind!=='marathon';
    const movingWork=!!room.coop&&(room.coop.kind==='carry'||room.coop.kind==='push')&&room.coop.phase!=='invite'&&room.coop.phase!=='won'||
      activity.target?.kind==='exercise'&&EXERCISES[Number(activity.target.id)-1]?.mechanic==='move';
    const moveVisible=!working||Boolean(movingWork)&&!p.cardio&&!p.resting;
    hud.dataset.touchMove=moveVisible?'yes':'no';
    hud.classList.toggle('touch-moving-work',Boolean(working&&moveVisible));
    hud.querySelector<HTMLElement>('.gu-touch')!.hidden=!moveVisible;
    if(!moveVisible)touch.reset();
    const paired='pairProgress' in w&&!!w.pairProgress;
    const xp=p.xpNext?n(p.xp)+' / '+n(p.xpNext)+(paired?' опыта команды':' опыта'):'Макс. уровень';
    put('profile',`<button type="button" class="hud-profile-link" data-do="nav:profile" aria-label="Открыть прокачку" title="Прокачка · Tab">${mini(p)}</button><div class="hud-identity">
      <div class="line"><b class="hud-name">${esc(p.name)}</b><strong class="level-chip">${paired?'Пара · ':''}Ур. ${p.level}</strong></div>
      ${meter(p.xpNext?p.xp/p.xpNext:1,'xp')}<small class="xp-note">${esc(p.title)} <span>·</span> ${xp}</small>
      <div class="hud-values badge"><b class="stat-coin" title="${paired?'Личные монеты':'Монеты'}">${icon('coin')}${n(p.money)}</b><b class="stat-power" title="${paired?'Общий допуск к весу':'Мощь'}">${icon('gym')}${paired?'<small>Общая сила</small>':''}${n(p.power)}</b></div></div>`);
    const partnerState=b?.online?b.zone!==p.zone?'В другом зале':b.resting?'Отдыхает':b.cardio?'На кардио':b.lastRep&&now-b.lastRep<1600?'Тренируется':'В сети':'Не в сети';
    const station=b?.online&&b.weightStation?EXERCISES[b.weightStation-1]:null;
    const selected=station&&b?(b.weightLocked&&b.lastExercise===station.id?b.lastWeight:undefined)??b.stationWeights?.[station.id]:undefined;
    const partnerWeight=station&&selected!==undefined?
      `<small class="partner-weight" data-kg="${selected}" data-station="${station.id}" title="${esc(station.name)} · ${kg(selected)} кг">${icon('gym')} <b>${kg(selected)} кг</b> <span>${b?.weightLocked?'в подходе':'выбрано'}</span></small>`:'';
    put('friend',`<div class="line"><span class="cap">Напарник</span><span class="gu-linkstate">${titleStatus(lag)}</span></div>
      <div class="line partner-name"><b class="hud-name">${esc(b?.name||'Напарник')}</b>${paired?'':`<strong class="level-chip">Ур. ${b?.level||1}</strong>`}</div>
      <small class="partner-data"><span class="partner-status ${b?.online?'online':''}">${partnerState}</span>${paired?
        (b?.online?`<span class="partner-energy" title="Личная энергия напарника">Энергия ${n(Math.floor(b.energy))} / ${n(Math.floor(b.maxEnergy))}</span>`:''):
        `<span>Мощь ${n(b?.power||0)}</span>`}</small>
      ${partnerWeight}<div class="hud-values badge">${icon('people')}<small>Дружба</small><b>${w.friendship}</b></div>`);
    put('energy',powers(room,p,near));
    const event=EVENTS[w.eventId-1];
    put('zone',`${icon('map')} <b class="zone-name">${esc(z.name)}</b> ${event?`<small title="${esc(event.description)}">${esc(event.name)} · ${Math.ceil(Math.max(0,w.eventUntil-w.playTime)/1000)} с</small>`:''}`);
    put('goal',objective(room,p,near));
    put('quick',btn('nav:shop','Магазин','shop','square')+btn('nav:inventory','Инвентарь','bag','square')+btn('nav:map','Карта','map','square')+btn('nav:pets','Питомцы','pet','square')+btn('nav:team','Дружба','people','square')+btn('nav:help','Меню','menu','square'));
    const activeView=hud.querySelector<HTMLElement>('.gu-active')!;
    if(p.cardio){
      if(!updateCardio(activeView,room,p))put('active',cardioPanel(room,p));
    }else if(near?.kind==='cardio'&&!room.coop&&!activity.active&&!p.resting)put('active',cardioPrompt(p));
    else if(room.coop||!updateRest(activeView,room,p))put('active',activity.html(room,p,near));
    const showRetry=lag>=0&&!activity.active&&retryContestReady(retry,room,p);
    put('retry-host',showRetry&&retry?`<section class="gu-invite gu-retry glass" aria-label="Повтор турнира">
      <b>${esc(CONTESTS[retry.id-1].name)}</b><p>${esc(retry.message)}</p>
      <div class="row">${btn('retryContest','Позвать ещё раз','people','gold')}${btn('dismissRetry','Закрыть','stop','plain')}</div></section>`:'');
    activity.connectMeter(activeView);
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
    const previousPage=page;
    if(!previousPage&&dest){
      const a=document.activeElement;
      focusReturn=a instanceof HTMLElement&&(start.contains(a)||hud.contains(a))?a:null;
      focusReturnAction=focusReturn?.dataset.do??'';
    }
    const navSwap=NAV.some(v=>v[0]===previousPage)&&NAV.some(v=>v[0]===dest);
    if(dest==='look'&&previousPage!=='look'){draft={...appearance};lookView='after';lookExpanded=false;}
    if(page==='look'&&dest!=='look')hooks.preview(appearance);
    page=dest;
    start.inert=hud.inert=!!page;
    if(!page){
      overlay.innerHTML='';
      const fallback=focusReturnAction?Array.from(root.querySelectorAll<HTMLElement>('[data-do]')).find(el=>el.dataset.do===focusReturnAction):null;
      (focusReturn?.isConnected?focusReturn:fallback)?.focus({preventScroll:true});
      focusReturn=null;focusReturnAction='';return;
    }
    clearInputs();score.cue('open');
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
    const nav=item?`<nav class="gnav" aria-label="Разделы меню">${navigationGroups.map(([group,ids])=>
      `<section class="nav-group" aria-label="${group}"><p class="nav-group-title" aria-hidden="true">${group}</p>${ids.map(id=>{
        const entry=NAV.find(v=>v[0]===id)!;
        return btn('nav:'+id,entry[1],entry[2],id===dest?'picked':'plain',false,entry[3]);
      }).join('')}${group==='Игра'?btn('panel:look','Внешность','player','plain')+btn('panel:settings','Настройки','setting','plain')+btn('leave','Выйти в меню','exit','plain'):''}</section>`
    ).join('')}</nav>`:'';
    const role=characterOf(me);
    const title=item?.[1]||(page==='look'?(role==='Юля'?'Образ Юли':role==='Влад'?'Образ Влада':'Персонаж'):'Настройки');
    const oldTop=overlay.querySelector('nav')?.scrollTop||0;
    overlay.innerHTML=`<div class="shade ${dest==='look'?'side':''} ${navSwap?'nav-swap':''}" data-do="dismiss">
    <section class="modal glass ${item?'wide':page==='look'?'look-panel':''}" role="dialog" aria-modal="true" aria-labelledby="modal-heading">
    <div class="line panel-head"><div class="panel-title"><span class="panel-emblem">${icon(item?.[2]||(page==='look'?'player':'setting'))}</span>
      <div><small class="cap">${item?'Меню зала':page==='look'?'Редактор':'Параметры игры'}</small><h2 id="modal-heading">${title}</h2></div></div>
      ${item?'<span class="badge panel-wallet">'+icon('coin')+'<span class="wallet"></span><small>монет</small></span>':''}
      ${btn('back','Закрыть','close','square')}</div>
    ${page==='look'?lookToolbar():''}<div class="body">${nav}<div class="scroll">${item?'':page==='look'?customize():preferences()}</div></div></section></div>`;
    if(page==='look')showLook();
    const menu=overlay.querySelector('nav');
    if(menu){menu.scrollTop=oldTop;menu.querySelector('.picked')?.scrollIntoView({block:'nearest'})}
    refreshPanel();
    refreshRenderReadout();
    const focus=overlay.querySelector<HTMLElement>('.look-choice[aria-pressed="true"], .gnav .picked, .levels .picked, .setting input, .setting select');
    focus?.focus({preventScroll:true});
  }
  function back(){setPage(panelOrigin);panelOrigin=''}
  function preferences(){
    const choices=['low','medium','high'];
    const slider=(k:'sensitivity'|'music'|'sfx',label:string,max:number,min=0)=>`<label class="setting"><div class="line">${label}<b>${Math.round(settings[k]*100)}%</b></div><input type="range" min="${min}" max="${max}" step="1" value="${Math.round(settings[k]*100)}" data-set="${k}"></label>`;
    const toggle=(k:'effects'|'shake'|'sharp',label:string)=>`<label class="setting line">${label}<input type="checkbox" data-set="${k}" ${settings[k]?'checked':''}></label>`;
    return `<div class="setting">Графика<div class="row levels">${choices.map((v,i)=>btn('quality:'+v,['Низкая','Средняя','Высокая'][i]!,'',v===settings.quality?'picked':'')).join('')}</div></div>
      ${toggle('sharp','Чёткий 3D без адаптивного снижения')}<small data-render-size></small><small>Выше чёткость и нагрузка на видеокарту. Этот размер не влияет на интерфейс.</small>
      ${slider('sensitivity','Чувствительность мыши',250,25)}${toggle('shake','Тряска камеры')}${toggle('effects','Дополнительные эффекты')}
      ${slider('sfx','Громкость звуков',100)}${slider('music','Музыка',100)}${btn('back','Готово','tick','gold')}
      <a class="font-credits" href="${esc(manropeLicenseURL)}" target="_blank" rel="noopener">Шрифт Manrope · лицензия</a>`;
  }
  function lookToolbar(){
    return `<div class="look-compare" aria-label="Сравнение внешности" role="group">
      <div class="look-compare-buttons"><button type="button" class="gb plain look-choice" data-do="lookView:before"
          aria-pressed="false" aria-label="До: сохранённый образ">До</button>
        <button type="button" class="gb plain look-choice" data-do="lookView:after"
          aria-pressed="true" aria-label="После: черновик">После</button>
        <button type="button" class="gb plain look-expand" data-do="lookExpand" aria-pressed="false">Развернуть модель</button></div>
      <small data-look-status role="status">Сейчас: черновик</small></div>`;
  }
  function showLook(){
    if(page!=='look')return;
    hooks.preview(previewLook());
    const panel=overlay.querySelector<HTMLElement>('.look-panel');
    if(!panel)return;
    panel.closest('.shade')?.classList.toggle('look-focus',lookExpanded);
    const body=panel.querySelector<HTMLElement>(':scope > .body');
    if(body)body.hidden=body.inert=lookExpanded;
    for(const button of panel.querySelectorAll<HTMLButtonElement>('.look-choice'))
      button.setAttribute('aria-pressed',String(button.dataset.do==='lookView:'+lookView));
    const expand=panel.querySelector<HTMLButtonElement>('.look-expand');
    if(expand){
      expand.setAttribute('aria-pressed',String(lookExpanded));
      expand.textContent=lookExpanded?'К настройкам':'Развернуть модель';
    }
    const saveDraft=panel.querySelector<HTMLButtonElement>('[data-do="saveLook"]');
    if(saveDraft)saveDraft.title='Сохранить черновик образа';
    const status=panel.querySelector<HTMLElement>('[data-look-status]');
    const label=lookView==='before'?'Сейчас: сохранённый образ':'Сейчас: черновик';
    if(status&&status.textContent!==label)status.textContent=label;
  }
  function customize(){
    const color=(k:'skin'|'hair'|'shirt'|'shoes',label:string)=>`<label class="setting line">${label}<input type="color" data-color="${k}" value="${esc(draft[k])}"></label>`;
    const select=(k:'style'|'face'|'accessory',label:string,options:string[])=>`<label class="setting line">${label}<select data-option="${k}">${options.map((v,i)=>`<option value="${i}" ${draft[k]===i?'selected':''}>${v}</option>`).join('')}</select></label>`;
    const role=characterOf(me);
    const hair=role==='Юля'?['Низкий хвост с пробором','Высокий хвост','Кудрявый пучок','Короткая стрижка','Бритая голова']:
      ['Квифф','Ирокез','Кудри','Ёжик','Бритая голова'];
    const note=role?'Сравните сохранённый образ с черновиком. Напарник увидит изменения только после сохранения.':
      'Это пример. В комнате можно настроить образ своего персонажа.';
    return `<p class="look-preview-note">${note}</p>`+
      color('skin','Тон кожи')+color('hair','Цвет волос')+select('style','Причёска',hair)+
      select('face','Лицо',['Улыбка','Суровое','Удивление'])+select('accessory','Аксессуар',['Нет','Очки','Повязка','Наушники'])+
      color('shirt','Акцент формы')+color('shoes','Кроссовки')+
      `<div class="row look-actions">${btn('saveLook','Сохранить образ','tick','gold')}${btn('back','Отмена','back','plain')}</div>`;
  }
  function prefChanged(){root.classList.toggle('subtle',!settings.effects);score.settings(settings);gains.settings(settings);hooks.settings({...settings});save('settings',JSON.stringify(settings))}
  function submit(){
    hideJoinOriginHelp();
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
  async function copyInvite(){
    const field=hud.querySelector<HTMLInputElement>('#gym-invite-url');
    if(!field)return;
    const status=(text:string)=>{const target=hud.querySelector<HTMLElement>('.invite-status');if(target)target.textContent=text};
    if(navigator.clipboard?.writeText){
      try{await navigator.clipboard.writeText(field.value);status('Приглашение скопировано.');return}catch{/* select for manual copy */}
    }
    const live=hud.querySelector<HTMLInputElement>('#gym-invite-url');
    if(!live||live.value!==field.value)return;
    live.focus({preventScroll:true});
    live.select();
    let copied=false;
    try{copied=document.execCommand('copy')}catch{/* manual fallback */}
    status(copied?'Приглашение скопировано.':'Ссылка выделена. Нажмите Ctrl+C или выберите «Копировать».');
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
      case 'link':void copyInvite();return;
      case 'leave':return hooks.leave();
      case 'interact':return interact();
      case 'weight':if(arg==='up'||arg==='down')activity.changeWeight(arg==='up'?1:-1);return;
      case 'weightAdvice':return activity.suggestedWeight(Number(arg));
      case 'weightRecall':return activity.recallWeight();
      case 'spot':if(activity.spot())score.cue('click');return;
      case 'retryContest':{
        if(!room||!me||blocked()||lag<0||!retry||activity.active||!retryContestReady(retry,room,me))return;
        const contestId=retry.id;
        retry=undefined;
        hooks.action({type:'contest',contestId});display();return;
      }
      case 'dismissRetry':retry=undefined;display();return;
      case 'stop':score.cue('rack');return activity.stop();
      case 'rest':if(me?.resting)hooks.action({type:'stop'});return;
      case 'cardio':if(arg==='step'||arg==='stop')cardioAction(arg==='step'?'cardioStep':'cardioStop');return;
      case 'team':return team();
      case 'branch':filters.branch=arg;return refreshPanel();
      case 'progress':{
        if(page!=='profile'||arg!=='team'&&arg!=='personal')return;
        filters.progress=arg;refreshPanel();
        overlay.querySelector<HTMLElement>('.scroll')!.scrollTop=0;
        overlay.querySelector<HTMLElement>('[data-do="progress:'+arg+'"]')?.focus({preventScroll:true});
        return;
      }
      case 'progressDetail':{
        if(page!=='profile')return;
        filters.progressDetail=!filters.progressDetail;refreshPanel();
        if(filters.progressDetail)overlay.querySelector('.progress-details')?.scrollIntoView({block:'nearest'});
        return;
      }
      case 'pets':{
        filters.pets=arg==='catalog'?'catalog':'my';refreshPanel();
        const heading=overlay.querySelector<HTMLElement>('[data-pets-heading]');
        if(heading){overlay.querySelector('.scroll')!.scrollTop=0;heading.focus({preventScroll:true});}
        return;
      }
      case 'nav':panelOrigin='';return setPage(arg);
      case 'panel':panelOrigin=page;return setPage(arg);
      case 'dismiss':if(page==='look'&&lookExpanded)return;return back();
      case 'back':return back();
      case 'quality':settings.quality=arg as GameSettings['quality'];prefChanged();return setPage('settings');
      case 'lookView':if(page==='look'&&(arg==='before'||arg==='after')){lookView=arg;showLook()}return;
      case 'lookExpand':if(page==='look'){lookExpanded=!lookExpanded;showLook()}return;
      case 'saveLook':appearance={...draft};save('look',JSON.stringify(appearance));if(room)hooks.look(appearance);return back();
    }
  }
  root.addEventListener('submit',e=>{e.preventDefault();submit()},{signal});
  root.addEventListener('keydown',e=>{
    if(e.code!=='Space'&&e.code!=='Enter'&&e.code!=='NumpadEnter')return;
    if(e.altKey||e.ctrlKey||e.metaKey)return;
    const target=e.target instanceof HTMLElement?e.target.closest<HTMLButtonElement>('[data-do="repeat"],[data-do="cardio:step"],[data-do="spot"]'):null;
    if(!target||target.disabled||blocked())return;
    e.preventDefault();
    if(!e.repeat){
      if(target.dataset.do==='repeat')activity.tap();
      else if(target.dataset.do==='spot')click('spot');
      else cardioAction('cardioStep');
    }
  },{signal});
  root.addEventListener('click',e=>{
    const target=e.target as HTMLElement, b=target.closest<HTMLElement>('[data-do]');
    if(!b||b.matches(':disabled')||(b.dataset.do==='dismiss'&&b!==target))return;
    if(b.dataset.do!=='repeat'&&b.dataset.do!=='cardio:step'&&b.dataset.do!=='spot')score.cue('click');
    if(b.dataset.do==='repeat'&&e.detail===0&&!('pointerType' in e&&e.pointerType))activity.tap();
    click(b.dataset.do!);
  },{signal});
  root.addEventListener('change',e=>{
    const t=e.target;
    if(t instanceof HTMLSelectElement&&t.hasAttribute('data-invite-adapter')){
      chosenOrigin=t.value;display();
      const adapter=hud.querySelector<HTMLSelectElement>('[data-invite-adapter]');
      adapter?.focus({preventScroll:true});
      const status=hud.querySelector<HTMLElement>('.invite-status');
      if(status)status.textContent='';
    }
  },{signal});
  root.addEventListener('input',e=>{
    const t=e.target as HTMLInputElement;
    if(t.dataset.filter){filters={...filters,[t.dataset.filter]:t.value};refreshPanel();return}
    if(t.name==='name'||t.name==='code')hideJoinOriginHelp();
    if(t.name==='name')nick=t.value;
    if(t.name==='code')code=t.value=inputCode(t.value);
    const k=t.dataset.set;
    if(k){
      if(k==='shake'||k==='effects')settings[k]=t.checked;
      if(k==='sharp'){if(t.checked)settings.sharp=true;else delete settings.sharp;}
      if(k==='sfx'||k==='music'||k==='sensitivity'){settings[k]=Number(t.value)/100;t.parentElement!.querySelector('b')!.textContent=t.value+'%'}
      prefChanged();
    }
    if(t.dataset.color||t.dataset.option){
      draft={...draft,[t.dataset.color||t.dataset.option!]:t.dataset.color?t.value:Number(t.value)};
      lookView='after';showLook();
    }
  },{signal});
  // The canvas also binds Space to jump. Own that key only while an exercise
  // or cardio is active and never inside a dialog or another focusable control.
  window.addEventListener('keydown',e=>{
    if(e.code!=='Space'||e.ctrlKey||e.altKey||e.metaKey||e.defaultPrevented||blocked()||lag<0)return;
    if(e.target instanceof Element&&e.target.closest('button,input,select,textarea,a[href],[contenteditable]'))return;
    if(!me?.cardio&&!activity.tapEnabled)return;
    e.preventDefault();
    if(e.repeat)return;
    if(me?.cardio)cardioAction('cardioStep');else activity.tap();
  },{capture:true,signal});
  window.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.altKey||e.metaKey||e.defaultPrevented)return;
    if(page&&e.code==='Tab'){
      const items=Array.from(overlay.querySelectorAll<HTMLElement>('button:not(:disabled),input,select,a[href]'))
        .filter(el=>el.getClientRects().length>0&&!el.closest('[inert]'));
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
      if(page==='look'&&lookExpanded){lookExpanded=false;showLook();return}
      if(page)back();
      else if(room){if(me?.cardio)cardioAction('cardioStop');else if(me?.resting)hooks.action({type:'stop'});else if(activity.active)activity.stop();else setPage(room.started?'help':'settings')}
      else if(home==='join')menu();
      return;
    }
    if(!room?.started||blocked())return;
    if(activity.target?.kind==='exercise'&&['Equal','Minus','NumpadAdd','NumpadSubtract'].includes(e.code)){
      e.preventDefault();activity.changeWeight(e.code==='Equal'||e.code==='NumpadAdd'?1:-1);return;
    }
    if(activity.target?.kind==='exercise'&&(e.code==='Home'||e.code==='End')&&e.target instanceof Element&&e.target.closest('.weight-select')){
      e.preventDefault();activity.changeWeight(e.code==='Home'?'min':'max');return;
    }
    const next=shortcuts[e.code];
    if(next){e.preventDefault();setPage(next)}
    else if(e.code==='KeyQ')team();
    else if(e.code==='KeyR')hooks.action({type:'ability'});
  },{signal});
  const blocked=()=>!room||!!page||root.inert||document.hidden||document.activeElement?.matches('input,textarea,select,[contenteditable="true"]')===true;
  function team(){
    if(!room?.started||!me)return;
    if(room.coop&&room.coop.phase!=='invite')return;
    if(room.coop?.phase==='invite'){if(room.coop.hostId!==me.id)hooks.action({type:'accept'});else notify('Ждём ответ напарника');return}
    if(near&&(near.kind==='coop'||near.kind==='lift'))hooks.action({type:'invite',objectId:Number(near.id)});
    else setPage('team');
  }
  function cardioAction(type:'cardioStart'|'cardioStep'|'cardioStop'){
    if(!room?.started||!me||blocked())return;
    if(type!=='cardioStart'&&!me.cardio||type==='cardioStep'&&me.cardio?.interrupted)return;
    if(lag<0)return notify('Нет связи. Подождите переподключения.',true);
    hooks.action({type});
  }
  function interact(){
    if(blocked()||!room||!me)return;
    if(!room.started)return notify('Подтвердите готовность вдвоём');
    if(me.cardio)return cardioAction('cardioStop');
    if(me.resting)return hooks.action({type:'rest'});
    if(room.coop&&room.coop.kind!=='marathon'&&room.coop.phase!=='invite')return;
    if(activity.active){score.cue('rack');activity.stop();return}
    if(!near)return notify('Подойдите ближе к снаряду');
    switch(near.kind){
      case 'exercise':case 'lift':activity.start(near,me);return;
      case 'coop':return team();
      case 'rest':return hooks.action({type:'rest'});
      case 'cardio':return cardioAction('cardioStart');
      default:setPage(({portal:'map',shop:'shop',gym:'gym',contest:'contest',pet:'pets',quest:'quests'} as const)[near.kind])
    }
  }
  window.addEventListener('pointerdown',e=>{
    if(!room?.started||blocked()||lag<0||e.button!==0||e.defaultPrevented||
      pointerPresses.has(e.pointerId))return;
    const t=e.target instanceof Element?e.target:null;
    if(!t)return;
    const canvas=t.id==='game'&&e.pointerType!=='touch';
    if(me?.cardio){
      if(canvas){pointerPresses.add(e.pointerId);cardioAction('cardioStep')}
      return;
    }
    const rep=t.closest<HTMLButtonElement>('[data-do="repeat"]');
    if(canvas||rep&&!rep.disabled&&root.contains(rep)){
      pointerPresses.add(e.pointerId);
      activity.press(e.pointerId);
    }
  },{signal});
  for(const key of ['pointerup','pointercancel'] as const)window.addEventListener(key,e=>{
    pointerPresses.delete(e.pointerId);
    activity.release(e.pointerId);
  },{signal});
  window.addEventListener('blur',clearInputs,{signal});
  document.getElementById('game')?.addEventListener('webglcontextlost',clearInputs,{signal});
  document.addEventListener('visibilitychange',clearInputs,{signal});
  let endAt=0;
  function leave(){clearInputs();retry=undefined;endAt=0;notices.replaceChildren();filters={...initialFilters};root.classList.remove('playing');hud.classList.remove('cooperating');gains.clear();score.reset();activity.stop(false);activity.resetWeightHistory();room=null;me=mate=undefined;near=null;panelOrigin='';setPage();paint(hud,'');menu();hooks.preview(appearance)}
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
    if(retry&&!keepContestRetry(retry,room,me))retry=undefined;
    if(me){
      const acknowledged=confirmedPressAt(room,me);
      for(const toast of notices.querySelectorAll<HTMLElement>('[data-tap-failure]')){
        if(acknowledged>Number(toast.dataset.tapFailure))toast.remove();
      }
    }
    if(first||started){start.innerHTML='';setPage();if(me)appearance={...me.look}}
    if(me){activity.sync(next,me);score.update(next,me)}
    display();
    if(page&&next.now-lastPanelRefresh>=600){lastPanelRefresh=next.now;refreshPanel()}
  }
  function ping(ms:number){
    if(ms<0&&lag>=0&&room){clearInputs();retry=undefined;hud.querySelector('.gu-retry-host')?.replaceChildren();notify('Связь прервалась. Восстанавливаем…',true)}
    if(ms>=0&&lag<0&&room)notify('Соединение восстановлено');
    lag=Math.round(ms);root.querySelectorAll('.gu-linkstate').forEach(el=>{el.innerHTML=titleStatus(lag)})}
  function events(list:GameEvent[]){
    for(const e of list){
      if(e.playerId&&e.playerId!==me?.id)continue;
      score.event(e);gains.event(e);
      if(e.type==='train')activity.rememberTraining(e);
      if(e.type==='train'||e.type==='lift')activity.reward(e.money||0,e.message.startsWith('На пределе!')?'edge':e.critical?'critical':e.perfect?'perfect':e.message==='Синхронно!'?'sync':'plain');
      else if(e.type!=='level'&&e.type!=='unlock'&&e.type!=='victory'){
        const offer=room&&me&&lag>=0?contestRetry(e,room,me):undefined;
        if(offer){retry=offer;display();continue}
        if(e.type==='error')activity.failed(e.objectId,e.message,e.exerciseId,e.reason);
        notify(e.message,e.type==='error',false,!!e.reason);
      }
    }
  }
  function nearby(anchor:Anchor|null){if(anchor?.id===near?.id&&anchor?.kind===near?.kind)return;near=anchor;activity.moved(near);display()}
  function dispose(){clearInputs();abort.abort();gains.clear();activity.dispose();root.classList.remove('playing','subtle');root.replaceChildren()}
  menu(!!code);hooks.settings({...settings});hooks.preview(appearance);
  return {update,nearby,interact,status:notify,events,ping,blocked,dispose,leave,training:()=>activity.target,editing:()=>page==='look'?previewLook():null};
}
