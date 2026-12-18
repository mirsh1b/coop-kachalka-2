import type { Anchor, PlayerState, RoomState, GameAction, GameEvent } from '../../shared/types';
import { EXERCISES, LIFTABLES, BONUSES, CONTESTS, preview, liftPower, standings, objectPreview, weightOptions, restRecoveryPerSecond } from '../../shared/rpg';
import { invitation, nextHallButton, restDestination } from './coach';
import { stationAdvice, type StationAdvice } from '../../shared/rpg/station-coach';
import { weightCoach } from './weight-advice';
import { WeightHistory, weightMemoryHTML } from './weight-memory';
import { btn, clamp, esc, kbd, kg, meter, n } from './kit';
import { coopTapOf, pressClock as riskClock, pressRuleOf, pressRulesText, pressSeries, pressSetOf, spotNote, spotState, type SpotState } from './pressing';

const isKit=(a?:Anchor|null)=>a?.kind==='exercise'||a?.kind==='lift';
const same=(a?:Anchor|null,b?:Anchor|null)=>a?.kind===b?.kind&&a?.id===b?.id;
type RepFeedback='plain'|'perfect'|'critical'|'sync'|'edge';
type RiskClock={el:HTMLElement;fill:HTMLElement|null;seconds:HTMLElement|null;ends:number;duration:number;isGap:boolean};
const repeatButton=(disabled=false,manual=false,label=manual?'Нажать':'Повтор')=>
  btn('repeat',label,'gym','gold'+(manual?' press-primary':''),disabled,'ЛКМ / Пробел');
const weightFrozen=(p:PlayerState,id:number)=>!!(p.weightStation===id&&p.weightLocked||p.pendingSync?.exerciseId===id);
const correctionSide=(stored:number,available:number)=>available<stored?-1:1;

// Rest ticks change numbers, not controls. Keep the focused/clicked button alive
// even when network snapshots outpace frames on a slower machine.
const restRate=(room:RoomState,p:PlayerState)=>'+'+n(restRecoveryPerSecond(p,room.world,room.now))+' энергии/с';
export function updateRest(view:HTMLElement,room:RoomState,p:PlayerState):boolean {
  const box=p.resting?view.querySelector<HTMLElement>('.gu-rest'):null;
  if(!box)return false;
  const level=Math.floor(p.energy),max=Math.floor(p.maxEnergy),ratio=clamp(p.energy/p.maxEnergy);
  const reading=box.querySelector<HTMLElement>('.rest-value')!;
  const bar=box.querySelector<HTMLElement>('[role="progressbar"]')!;
  const fill=bar.querySelector<HTMLElement>('.meter i')!;
  if(reading.dataset.energy!==String(level)){reading.dataset.energy=String(level);reading.querySelector('span')!.textContent=n(level)}
  if(bar.getAttribute('aria-valuemax')!==String(max)){bar.setAttribute('aria-valuemax',String(max));reading.querySelector('small')!.textContent='/ '+n(max)}
  bar.setAttribute('aria-valuenow',String(level));
  fill.style.width=ratio*100+'%';fill.style.setProperty('--fill',String(ratio));
  const rate=box.querySelector<HTMLElement>('[data-rest-rate]')!;
  const text=restRate(room,p);
  if(rate.textContent!==text)rate.textContent=text;
  box.querySelector<HTMLElement>('[data-rest-aid]')!.hidden=!(p.restAssistUntil&&p.restAssistUntil>room.now);
  return true;
}

export class Activity {
  private anchor:Anchor|null=null;
  private weightHistory=new WeightHistory();
  private baseline=0;
  private reps=0;
  private amount=0;
  private feedback:RepFeedback='plain';
  private feedbackUntil=0;
  private attemptError='';
  private pressMiss?:{message:string;since:number;until:number};
  private riskClocks:RiskClock[]=[];
  private spotControl?:HTMLButtonElement;
  private spotHint?:HTMLElement;
  private spotRequest?:{startsAt:number;until:number};
  private adviceCache?:{key:string;until:number;advice:StationAdvice};
  private pointer:number|null=null;
  private repeatId?:number;
  private at=0;
  private serverAt=0;
  private lastTick=0;
  private lastPointer=-10000;
  private raf=0;
  private compactClock=0;
  private weightPending?:{exercise:number;kg:number;until:number;changesValue:boolean};
  private wasCoop=false;
  private timerText=-1;
  private lastZone=-1;
  private dispatch:(a:GameAction)=>void;
  private refresh:()=>void;
  private latest:()=>{room:RoomState|null;me?:PlayerState;near:Anchor|null;blocked:boolean};
  constructor(dispatch:(a:GameAction)=>void,refresh:()=>void, latest:()=>{room:RoomState|null;me?:PlayerState;near:Anchor|null;blocked:boolean}){
    this.dispatch=dispatch;this.refresh=refresh;this.latest=latest;
  }
  get active(){return !!this.anchor}
  get target(){return this.anchor}
  get serverNow(){return this.serverAt+performance.now()-this.at}
  get countdown(){return this.timerText}
  sync(room:RoomState,p:PlayerState){
    this.weightHistory.sync(room,p.id);
    if(room.now!==this.lastTick){
      this.lastTick=room.now;
      this.at=performance.now();this.serverAt=room.now;
    }
    const nowCoop=!!room.coop&&room.coop.phase!=='invite'&&room.coop.kind!=='marathon';
    if(this.lastZone!==p.zone||nowCoop!==this.wasCoop||!room.started){
      this.stop(false);this.lastZone=p.zone;this.wasCoop=nowCoop;this.timerText=-1;
    }
    if(this.weightPending){
      const a=this.weightPending;
      if(room.now>=a.until||p.weightStation===a.exercise&&p.stationWeights?.[a.exercise]===a.kg)this.weightPending=undefined;
    }
    if(this.anchor)this.reps=Math.max(0,p.totals.reps-this.baseline);
    const start=room.coop?.taps?.[p.id]?.startedAt??p.pressSet?.startedAt??p.liftAttempt?.startedAt;
    if(this.pressMiss&&start!==undefined&&start>=this.pressMiss.since)this.pressMiss=undefined;
  }
  connectMeter(el:HTMLElement){
    this.riskClocks=Array.from(el.querySelectorAll<HTMLElement>('[data-risk-clock]'),clock=>({
      el:clock, fill:clock.querySelector<HTMLElement>('[data-risk-fill]'), seconds:clock.querySelector<HTMLElement>('[data-risk-seconds]'),
      ends:Number(clock.dataset.riskClock),duration:Number(clock.dataset.window),isGap:clock.classList.contains('risk-gap')
    }));
    const firstClock=this.riskClocks[0];
    if(!firstClock)this.compactClock=0;
    else if(this.compactClock!==firstClock.ends){
      this.compactClock=firstClock.ends;
      const compactBody=el.querySelector<HTMLElement>('.work-body');
      if(compactBody&&compactBody.clientHeight>0&&compactBody.scrollHeight>compactBody.clientHeight){
        const progress=firstClock.el.closest('.press-series')??firstClock.el.closest('.risk-clocks')??firstClock.el;
        const excess=progress.getBoundingClientRect().bottom-compactBody.getBoundingClientRect().bottom;
        if(excess>0)compactBody.scrollTop+=excess+3;
      }
    }
    this.spotControl=el.querySelector<HTMLButtonElement>('[data-do="spot"]')??undefined;
    this.spotHint=el.querySelector<HTMLElement>('[data-spot-hint]')??undefined;
    if((this.riskClocks.length||this.spotControl)&&!this.raf){
      const update=()=>{
        const clocks=this.riskClocks;
        if(!clocks.some(v=>v.el.isConnected)&&!this.spotControl?.isConnected){this.raf=0;return}
        const now=this.serverNow;
        if(this.spotControl?.isConnected){
          const {room,me}=this.latest(),c=room?.coop;
          if(c&&me){
            const state=this.currentSpot(c,me,room?.players.find(v=>v.id!==me.id),now);
            if(this.spotControl.dataset.spotState!==state){
              this.spotControl.dataset.spotState=state;
              this.spotControl.setAttribute('aria-disabled',String(state!=='ready'));
              this.spotControl.title=spotNote[state];
            }
            if(this.spotHint&&this.spotHint.textContent!==spotNote[state])this.spotHint.textContent=spotNote[state];
          }
        }
        for(const clock of clocks){
          if(!clock.el.isConnected)continue;
          const left=Math.max(0,clock.ends-now);
          const ratio=clamp(left/clock.duration);
          if(clock.fill)clock.fill.style.transform='scaleX('+ratio.toFixed(4)+')';
          if(clock.isGap)clock.el.classList.toggle('is-urgent',ratio<.34);
          if(clock.seconds){
            const label=n(Math.ceil(left/100)/10)+' с';
            if(clock.seconds.textContent!==label)clock.seconds.textContent=label;
          }
        }
        this.raf=requestAnimationFrame(update);
      }
      update();
    }
  }
  private currentSpot(c:NonNullable<RoomState['coop']>,p:PlayerState,partner:PlayerState|undefined,now=this.serverNow):SpotState{
    const state=spotState(c,p,partner,now);
    const pending=this.spotRequest;
    return state!=='used'&&pending?.startsAt===c.startsAt&&now<pending.until?'settling':state;
  }
  spot():boolean{
    const {room,me,blocked}=this.latest(),c=room?.coop;
    if(!me||!room?.started||blocked||!c||c.kind==='marathon'||c.phase!=='active'&&c.phase!=='divine'||
      this.currentSpot(c,me,room.players.find(v=>v.id!==me.id))!=='ready')return false;
    this.spotRequest={startsAt:c.startsAt,until:this.serverNow+800};
    this.dispatch({type:'spotTap',startsAt:c.startsAt});
    this.refresh();return true;
  }
  reward(value:number,feedback:RepFeedback='plain'){
    this.amount+=value;
    this.pressMiss=undefined;
    if(!this.anchor)return;
    // The label follows the authoritative result, never the predicted meter location.
    this.feedback=feedback;
    this.feedbackUntil=this.serverNow+(feedback==='edge'?2350:960);
    this.attemptError='';
  }
  failed(objectId:number|undefined,message:string,exerciseId?:number,reason?:string){
    const {room}=this.latest();
    const soloMatch=this.anchor?.kind==='lift'&&Number(this.anchor.id)===objectId||
      this.anchor?.kind==='exercise'&&Number(this.anchor.id)===exerciseId;
    const tapFailure=reason==='tapGap'||reason==='tapWindow'||reason==='tapEnergy';
    if(soloMatch&&this.anchor?.kind==='lift')this.attemptError=message;
    if(soloMatch||tapFailure&&!!room?.coop){
      this.release();
      this.pressMiss={message,since:room?.now??this.serverNow,until:this.serverNow+3800};
    }
  }
  get tapEnabled(){
    const {room,blocked}=this.latest();
    const c=room?.coop;
    return Boolean(room?.started&&!blocked&&(this.anchor||c&&c.kind!=='marathon'&&(c.phase==='active'||c.phase==='divine')));
  }
  tap(){
    this.release();this.one(true);
  }
  start(a:Anchor,p:PlayerState){
    if(!isKit(a))return;
    if(same(a,this.anchor)){this.stop();return}
    this.stop(false);this.anchor=a;this.baseline=p.totals.reps;this.lastPointer=-10000;
    this.amount=this.reps=0;
    const {room}=this.latest();
    if(room&&a.kind==='exercise'){
      const id=Number(a.id),plan=weightOptions(p,id,room.world);
      const base=plan.selected??preview(p,id,1,room.world).weight;
      // Announce the existing selection to the partner. The server already uses this
      // exact mass for a rep, so the first click does not have to wait for an echo.
      if(!plan.savedWeightIssue&&p.weightStation!==id&&plan.options.some(x=>x.kg===base&&x.available))this.sendWeight(id,base,false);
    }
    this.refresh();
  }
  private sendWeight(id:number,weight:number,changesValue=true){
    this.release();this.weightPending={exercise:id,kg:weight,until:this.serverNow+1600,changesValue};
    this.dispatch({type:'setWeight',exerciseId:id,weight});
  }
  changeWeight(dir:-1|1|'min'|'max'){
    const {room,me,blocked}=this.latest();
    if(!room||!me||blocked||this.anchor?.kind!=='exercise'||this.weightPending?.changesValue)return;
    const id=Number(this.anchor.id);
    if(weightFrozen(me,id))return;
    const plan=weightOptions(me,id,room.world), current=preview(me,id,1,room.world).weight;
    const choices=plan.options.filter(x=>x.available),issue=plan.savedWeightIssue;
    const correction=issue&&correctionSide(issue.storedKg,issue.availableKg)===dir?issue.availableKg:null;
    const next=correction??(dir==='min'?plan.minKg:dir==='max'?plan.maxSelectableKg:
      dir===1?choices.find(x=>x.kg>current)?.kg:current>plan.maxSelectableKg&&plan.maxSelectableKg>0?
      plan.maxSelectableKg:choices.reverse().find(x=>x.kg<current)?.kg);
    if(next===undefined||next<=0||next===current)return;
    this.sendWeight(id,next);this.refresh();
  }
  private fitting(p:PlayerState,id:number,room:RoomState,plan:ReturnType<typeof weightOptions>){
    const key=[id,plan.selected,plan.maxSelectableKg,p.energy,p.totals.reps,room.world.eventId].join(':');
    const current=this.adviceCache, now=this.serverNow;
    if(current?.key===key&&now<current.until)return current.advice;
    const advice=stationAdvice(p,id,room.world,plan);
    this.adviceCache={key,advice,until:now+450};
    return advice;
  }
  rememberTraining(event:GameEvent){
    const {room,me}=this.latest();
    if(room&&me)this.weightHistory.record(room,me.id,event);
  }
  resetWeightHistory(){this.weightHistory.clear()}
  recallWeight(){
    const {room,me,blocked}=this.latest();
    if(!room||!me||blocked||this.anchor?.kind!=='exercise'||this.weightPending?.changesValue||
       room.coop&&room.coop.kind!=='marathon')return;
    const id=Number(this.anchor.id);
    if(weightFrozen(me,id))return;
    const current=preview(me,id,1,room.world).weight;
    const previous=this.weightHistory.get(id,current)?.lastKg;
    if(previous===undefined||previous===current||
       !weightOptions(me,id,room.world,previous).options.some(v=>v.kg===previous&&v.available))return;
    this.sendWeight(id,previous);this.refresh();
  }
  suggestedWeight(weight:number){
    const {room,me,blocked}=this.latest();
    if(!room||!me||blocked||this.anchor?.kind!=='exercise'||this.weightPending?.changesValue||
      !Number.isFinite(weight)||weight<=0)return;
    const id=Number(this.anchor.id);
    if(weightFrozen(me,id)||pressSetOf(me)?.kind==='train'&&pressSetOf(me)?.id===id)return;
    const planned=weightOptions(me,id,room.world);
    const advice=stationAdvice(me,id,room.world,planned);
    if(![advice.control?.kg,advice.challenge?.kg].includes(weight)||
      preview(me,id,1,room.world).weight===weight)return;
    this.sendWeight(id,weight);this.refresh();
  }
  moved(a:Anchor|null){
    if(this.anchor&&!same(a,this.anchor))this.stop();
  }
  stop(send=true){
    this.release();
    if(this.anchor&&send)this.dispatch({type:'stop'});
    this.anchor=null;this.weightPending=undefined;this.adviceCache=undefined;this.spotRequest=undefined;this.amount=0;this.reps=0;this.feedbackUntil=0;this.attemptError='';this.pressMiss=undefined;
    if(send)this.refresh();
  }
  private one(active:boolean):number {
    const {room,me,blocked}=this.latest();
    if(!room?.started||blocked||!me)return 0;
    let cooldown=990;
    let action:GameAction;
    const c=room.coop;
    if(c?.phase==='invite'||c?.phase==='countdown'||c?.phase==='won')return 0;
    if(c&&c.kind!=='marathon'){
      if(!active||c.phase!=='active'&&c.phase!=='divine'||c.contestId===3&&c.baton===me.id)return 0;
      const tap={type:'rep' as const,startsAt:c.startsAt};
      this.dispatch(tap);
      return 0;
    }else{
      const a=this.anchor;
      if(!a)return 0;
      if(a.kind==='exercise'){
        const exerciseId=Number(a.id);
        if(this.weightPending?.changesValue)return 0;
        const info=preview(me,exerciseId,1,room.world,!room.coop);
        if(!info.available||me.pendingSync?.exerciseId===exerciseId)return 0;
        const pending=pressSetOf(me);
        if(pressRuleOf(info)||pending?.kind==='train'&&pending.id===exerciseId){
          if(active&&(pending?.kind==='train'&&pending.id===exerciseId||me.energy>=info.energy))
            this.dispatch({type:'train',exerciseId,active:true});
          return 0;
        }
        if(!active&&c?.kind==='marathon'||me.energy<info.energy)return 0;
        action={type:'train',exerciseId,active};
        cooldown=info.cooldown+45;
      }else{
        const objectId=Number(a.id),item=LIFTABLES[objectId-1];
        if(!item||item.teamOnly)return 0;
        const obj=objectPreview(me,item.id,room.world);
        const pending=me.liftAttempt?.objectId===objectId;
        if(pending||obj.risk){
          // Only a new physical press can contribute. Retrying the timer or holding
          // the mouse must never produce a second tap on the server.
          const ready=Math.max(me.liftRetryAt??0,me.lastRep?me.lastRep+obj.cooldown:0)<=this.serverNow;
          if(active&&(pending||ready&&me.energy>=obj.energy))this.dispatch({type:'strain',objectId});
          return 0;
        }
        if(liftPower(me,item.id,room.world)<item.required)return 0;
        const press=pressSetOf(me);
        if(pressRuleOf(obj)||press?.kind==='lift'&&press.id===objectId){
          if(active&&(press?.kind==='lift'&&press.id===objectId||me.energy>=obj.energy))
            this.dispatch({type:'lift',objectId,active:true});
          return 0;
        }
        if(!active&&c?.kind==='marathon'||me.energy<obj.energy)return 0;
        cooldown=obj.cooldown+45;
        action={type:'lift',objectId,active};
      }
    }
    const dt=performance.now()-this.lastPointer;
    if(dt<cooldown-45)return Math.max(50,cooldown-dt);
    this.lastPointer=performance.now();
    this.dispatch(action);
    return c?.kind==='marathon'?0:cooldown;
  }
  press(id:number){
    this.release();
    this.pointer=id;
    const repeat=(active:boolean)=>{
      const ms=this.one(active);
      if(ms&&this.pointer===id)this.repeatId=window.setTimeout(()=>repeat(false),ms);
      else this.release()
    };
    repeat(true);
  }
  release(id?:number){
    if(id!==undefined&&this.pointer!==id)return;
    this.pointer=null;clearTimeout(this.repeatId);
  }
  dispose(){this.stop(false);this.resetWeightHistory();cancelAnimationFrame(this.raf);this.riskClocks=[];this.raf=0}
  html(room:RoomState,p:PlayerState,near:Anchor|null){
    const c=room.coop,a=this.anchor;
    const showInvite=c?.phase==='invite';
    const title=c&&(c.contestId>0?CONTESTS[c.contestId-1]?.name:
      c.kind==='push'?'Толкание платформы':c.kind==='marathon'?'Командный марафон':LIFTABLES[c.objectId-1]?.name);
    const invite=invitation(room,p,title||undefined);
    if(c&&!showInvite){
      const left=Math.max(0,Math.ceil(((c.phase==='countdown'?c.startsAt:c.expiresAt)-this.serverNow)/1000));
      this.timerText=left;
      const result=c.phase==='won';
      const count=c.phase==='countdown';
      const my=c.reps[p.id]||0,other=c.reps[room.players.find(v=>v.id!==p.id)?.id||'']||0;
      const ranks=c.scores.length?standings(c):[];
      const ranking=ranks.length?'<div class="standings">'+ranks.map(row=>`<div class="line ${row.own?'sun':''}"><span>${row.place}. ${esc(row.name)}</span><b>${n(row.score)}</b></div>`).join('')+'</div>':'';

      const moving=c.kind==='carry'||c.kind==='push';
      const waitingTurn=c.contestId===3&&c.baton===p.id;
      const task=c.contestId===1?'Лучшие подъёмы '+(c.bestAttempts?.length??0)+'/3. Собирайте серии вдвоём.':
        c.contestId===3?(waitingTurn?'Ход напарника':'Ваш ход')+' · Смен: '+(c.handoffs??0):
        c.kind==='earth'?'Завершайте свои серии. Синхронность даёт бонус, но не обязательна.':
        moving?'Двигайтесь вдвоём. Нажимайте отдельно от движения.':'Набирайте серию своих нажатий. Вместе получается больше.';
      const tap=coopTapOf(c), ownTap=tap.taps?.[p.id], partner=room.players.find(v=>v.id!==p.id);
      const friendTap=tap.taps?.[partner?.id??''];
      const miss=this.pressMiss&&this.pressMiss.until>this.serverNow?this.pressMiss.message:'';
      const summary=`<div class="line work-head"><div class="work-title"><small class="cap">${c.contestId?'Турнир':'Командный подход'}</small><b class="work-name">${esc(title)}</b></div>
        <strong class="timer-chip">${result?'Готово!':(c.contestId&&!count?'Итоги через ':'')+left+' с'}</strong></div>
        ${meter(c.progress,'violet')}<div class="line work-info"><span>Повторы: вы ${my} · друг ${other} · цель ${c.target}</span><b>${Math.round(clamp(c.progress)*100)}%</b></div>${ranking}`;
      if(c.kind!=='marathon'||count||result){
        const press=tap.tapRule?pressSeries(tap.tapRule,ownTap,'Ваши нажатия'):
          '<small>Кликайте отдельно. Удержание не засчитывается.</small>';
        const others=tap.tapRule?'<div class="press-team-meta"><small class="press-partner">Серия напарника: '+n(friendTap?.count??0)+' / '+n(tap.tapRule.target)+'</small><small class="press-keys">'+kbd('ЛКМ / Пробел')+'</small></div>':'';
        const guidance=miss?'<small class="press-message red" role="status">'+esc(miss)+'</small>':
          tap.tapRule&&!ownTap&&!waitingTurn?'<small class="press-message">'+esc(pressRulesText(tap.tapRule))+'</small>':'';
        const spot=!count&&!result?this.currentSpot(c,p,partner):null;
        const help=spot?`<small id="team-spot-hint" class="press-spot-note" data-spot-hint>${esc(spotNote[spot])}</small>`:'';
        const spotButton=spot?`<button type="button" class="gb plain spot-action" data-do="spot" data-spot-state="${spot}"
          aria-label="Страховка · 4 энергии" aria-describedby="team-spot-hint" aria-disabled="${spot!=='ready'}" title="${esc(spotNote[spot])}"><span>Страховка · 4</span></button>`:'';
        return `<section data-work-key="coop:${c.startsAt}" class="gu-work paired glass ${result?'is-won':count?'is-countdown':'series-work'}">${summary}
          ${count?'<p>'+(moving?'После старта двигайтесь вдвоём; нажатия делайте отдельно.':c.contestId===3?'После старта набирайте серии по очереди.':'После старта собирайте серии отдельных нажатий.')+'</p>':result?'':press+others+'<small>'+esc(task)+'</small>'+guidance+help}
          ${result?'':'<div class="row work-action">'+(count?'':repeatButton(waitingTurn,true,waitingTurn?'Ход друга':'Нажать'))+spotButton+btn('do:cancel','Прервать','stop','plain')+'</div>'}</section>`;
      }
    }
    const tag=invite+(c?.kind==='marathon'&&!showInvite?`<section class="gu-invite glass"><b>Марафон · ${this.timerText} с</b>${meter(c.progress)}<small>Тренируйтесь на любом снаряде</small>${btn('do:cancel','Прервать','stop','plain')}</section>`:'');
    if(p.resting){
      const level=Math.floor(p.energy), max=Math.floor(p.maxEnergy);
      return tag+`<section class="gu-work glass gu-rest" aria-label="Отдых">
        <div class="line work-head"><div class="work-title"><small class="cap">Личное восстановление</small><b class="work-name">Отдыхаете</b></div><b class="rest-value" data-energy="${level}"><span>${n(level)}</span> <small>/ ${n(max)}</small></b></div>
        <div role="progressbar" aria-label="Энергия" aria-valuemin="0" aria-valuemax="${max}" aria-valuenow="${level}">${meter(p.energy/p.maxEnergy,'blue')}</div>
        <div class="line rest-rate-row"><b data-rest-rate>${restRate(room,p)}</b><small data-rest-aid ${(p.restAssistUntil??0)>room.now?'':'hidden'}>Помощь напарника</small></div>
        <small>Энергия возвращается только здесь. Можно встать раньше.</small>
        <div class="row work-action">${btn('rest:stop','Встать','right','gold',false,'E')}</div></section>`;
    }
    if(!a){
      const forward=nextHallButton(room,p);
      const hint=(html:string)=>tag+`<div class="gu-hint glass${forward?' hall-forward-available':''}">${html}${forward}</div>`;
      if(!near)return hint(forward?'<small>Новый зал открыт</small>':`${kbd('WASD')} Движение ${kbd('ПКМ')} Камера ${kbd('E')} Действие`);
      if(near.kind==='coop'){
        const name=LIFTABLES[Number(near.id)-1]?.name||near.label;
        return hint(`<b>${esc(name)}</b>${btn('team','Вместе','people','slate',false,'Q')}`);
      }
      if(near.kind==='rest')return hint(`${btn('interact','Отдохнуть','power','gold',false,'E')}<small>Здесь возвращается энергия</small>`);
      const partner=near.kind==='lift';
      return hint(`${btn('interact',near.label,partner?'gym':'right','gold',false,'E')}${partner?btn('team','Вместе','people','slate',false,'Q'):''}`);
    }
    const ex=a.kind==='exercise'?EXERCISES[Number(a.id)-1]:null;
    const item=a.kind==='lift'?LIFTABLES[Number(a.id)-1]:null;
    const info=ex?preview(p,ex.id,1,room.world,!room.coop):null;
    const object=item?objectPreview(p,item.id,room.world):null;
    const terms=info??object;
    const ownTempo='pairProgress' in room.world&&!!room.world.pairProgress;
    const frozen=!!ex&&weightFrozen(p,ex.id);
    const spent=!!terms&&p.energy<terms.energy;
    const breathHint='Не хватает энергии. '+restDestination(p,near);
    const heavy=!!terms&&terms.intensity>=.91;
    const running=item&&p.liftAttempt?.objectId===item.id?p.liftAttempt:null;
    const risk=object?.risk;
    if(item&&object&&(risk||running)){
      const target=running?.target??risk!.target;
      const window=running?running.expiresAt-running.startedAt:risk!.windowMs;
      const gap=running?.mustTapBy;
      const gapWindow=running?.maxGapMs??risk?.maxGapMs??(running&&gap?Math.max(1,gap-running.lastTapAt):0);
      const clocks=running?(gapWindow>0&&gap?
        `<div class="risk-clocks">${riskClock(running.expiresAt,window,'Вся серия')}${riskClock(gap,gapWindow,'До срыва',true)}</div>`:
        riskClock(running.expiresAt,window)):'';
      const retry=Math.max(0,(p.liftRetryAt??0)-this.serverNow);
      const rest=Math.max(0,p.lastRep?p.lastRep+object.cooldown-this.serverNow:0);
      const insufficient=p.energy<object.energy;
      const failed=!running&&retry>0;
      const locked=!running&&(insufficient||retry>0||rest>0);
      const success=!running&&this.feedback==='edge'&&this.feedbackUntil>this.serverNow;
      const left=running?Math.max(0,running.expiresAt-this.serverNow):failed?retry:rest>0?rest:window;
      const hint=running?(gapWindow?'Продолжайте нажимать без долгих пауз':'Нажимайте быстро, не удерживайте кнопку'):failed?
        (this.attemptError||'Вес не пошёл. Дождитесь следующей попытки.') :success?
        'Снаряд поднят! Награда начислена.' :insufficient?
        breathHint :rest>0?'Передышка после предыдущего подъёма.':'Начните, когда готовы. Удержание не засчитывается.';
      const seconds=n(Math.ceil(left/100)/10)+' с';
      const tap=`<button type="button" class="gb gold risk-press" data-do="repeat" data-risk-tap ${locked?'disabled':''}>
        <span>${running?'Усилие':failed?'Передышка':rest>0?'Подождите':'Пробовать'}</span>${kbd('ЛКМ / Пробел')}</button>`;
      return tag+`<section data-work-key="risk:${item.id}" class="gu-work glass risky ${running?'is-straining':''} ${failed?'is-failed':''} ${success?'is-lifted':''}">
        <div class="line work-head"><div class="work-title"><small class="cap">Рискованный подход</small><b class="work-name">${esc(item.name)}</b></div>
          <span class="work-weight"><strong>${n(object.weight)}</strong> кг</span></div>
        <div class="work-body"><div class="line risk-facts"><small>Норма силы: ${n(item.required)} · ${n(object.energy)} энергии за успех</small></div>
        <div class="line risk-count-row"><b>${running?.taps??0} <small>/ ${target} нажатий</small></b><small>${running?'Время на усилие':(failed||rest>0?'До попытки':'Окно')+' · '+seconds}</small></div>
        ${meter((running?.taps??0)/target,'risk-meter')}
        ${clocks}
        ${gapWindow&&!running&&!failed&&!success?`<small class="risk-tempo">Пауза дольше ${n(gapWindow/1000)} с сорвёт подход.</small>`:''}
        <small class="risk-hint ${failed||insufficient?'red':success?'ok':''}">${esc(hint)}</small></div>
        <div class="row work-action">${tap}${running?'':btn('team','Вместе','people','slate',false,'Q')}${btn('stop','Завершить','stop','plain',false,'E')}</div></section>`;
    }
    const reason=info?.reason||(item?.teamOnly?'Этот снаряд поднимают вдвоём':(item&&liftPower(p,item.id,room.world)<item.required)?'Нужна мощь '+n(item.required):'');
    const muscles=(ex??item)?.muscles.map(k=>BONUSES[k]).join(' · ');
    const picking=!!ex&&!!this.weightPending?.changesValue&&this.weightPending.exercise===ex.id;
    const weights=ex?weightOptions(p,ex.id,room.world):null;
    const current=info?.weight??0, issue=weights?.savedWeightIssue;
    const side=issue?correctionSide(issue.storedKg,issue.availableKg):0;
    const candidates=weights?.options.filter(x=>x.available)??[];
    const hasLess=side===-1||candidates.some(x=>x.kg<current)||!!weights&&weights.maxSelectableKg>0&&current>weights.maxSelectableKg;
    const hasMore=side===1||candidates.some(x=>x.kg>current);
    const limiting=weights?.limitingMuscle;
    const limitation=limiting?esc(BONUSES[limiting]):'';
    const develop=limiting?({arms:'силу рук',legs:'силу ног',chest:'силу груди',back:'силу спины',
      stamina:'выносливость',speed:'скорость'} as const)[limiting]:'';
    // Compact the captions, not the actual bracket values or selected mass.
    const shortKg=(mass:number)=>mass>=1_000_000?n(mass):kg(mass);
    const whyText=(massText:(mass:number)=>string)=>issue?
      (issue.reason==='above'?'Сохранённый вес выше допуска по силе.':'Сохранённый вес не совпадает с текущим шагом.')+
      (' «'+(side<0?'−':'+')+'» выберет '+massText(issue.availableKg)+' кг.'):
      !hasMore&&weights?.nextLockedKg&&develop?
      'Следующий вес: '+massText(weights.nextLockedKg)+' кг. Нужно развить '+develop+'.':
      limitation?'Ограничивает: '+limitation:'Выберите доступный вес';
    const rangeText=(massText:(mass:number)=>string)=>weights?(weights.maxSelectableKg<=0?'Вес сейчас недоступен':
      weights.minKg===weights.maxSelectableKg?'Доступно сейчас: '+massText(weights.maxSelectableKg)+' кг':
      massText(weights.minKg)+'–'+massText(weights.maxSelectableKg)+' кг доступно · Шаг '+massText(weights.step)+' кг'):'';
    const why=whyText(shortKg),fullWhy=whyText(kg),range=rangeText(shortKg),fullRange=rangeText(kg);
    const currentText=kg(current);
    const stepper=(up:boolean,disabled:boolean)=>{
      const correction=issue?.availableKg!=null&&side===(up?1:-1)?'Выбрать доступный вес: '+kg(issue.availableKg)+' кг':'';
      const label=correction||(up?'Увеличить вес':'Уменьшить вес');
      const title=correction||(up?'Увеличить вес (+)':'Уменьшить вес (−)');
      return `<button type="button" class="gb ${correction?'gold':'slate'} weight-step" data-do="weight:${up?'up':'down'}"
        aria-label="${esc(label)}" title="${esc(title)}" ${disabled?'disabled':''}>${up?'+':'−'}</button>`;
    };
    const loads=weights&&info?`<div class="weight-select ${frozen?'fixed':''}" role="group" aria-label="Рабочий вес" title="Когда кнопка веса в фокусе: Home: минимум, End: максимум">
      <div class="row weight-controls">${stepper(false,frozen||picking||!hasLess)}
        <b class="weight-value ${currentText.length>12?'long':''}" data-kg="${current}" aria-label="${issue?'Сохранённый вес':'Рабочий вес'}: ${currentText} кг">${currentText} <small>кг</small></b>
        ${stepper(true,frozen||picking||!hasMore)}</div>
      <div class="weight-details"><small${range===fullRange?'':' title="'+esc(fullRange)+'"'}>${range}</small>
        <small${issue?' data-saved-weight-issue="'+issue.reason+'"':''}${frozen||picking||why===fullWhy?'':' title="'+esc(fullWhy)+'"'}>${frozen?'<span class="weight-lock">Вес зафиксирован · E завершить</span>':picking?'<span class="weight-pending">Подтверждаем вес…</span>':
          issue?'<span class="weight-lock">'+esc(why)+'</span>':why}</small></div>
    </div>`:'';
    const cost=terms?`−${n(terms.energy)} энергии · `:'';
    const reward=terms&&'firstBonus' in terms?terms.reward+terms.firstBonus:terms?.reward||0;
    const pending=ex&&p.pendingSync?.exerciseId===ex.id;
    const serverSet=pressSetOf(p);
    const activeSet=(ex&&serverSet?.kind==='train'&&serverSet.id===ex.id||
      item&&serverSet?.kind==='lift'&&serverSet.id===item.id)?serverSet:undefined;
    const rule=activeSet??pressRuleOf(terms);
    const advice=ex&&weights&&!issue&&!room.coop&&!activeSet&&!pending&&!frozen?
      weightCoach(this.fitting(p,ex.id,room,weights),current,picking,restDestination(p,near),spent):'';

    const memory=ex&&weights&&!issue&&!activeSet&&!pending&&!frozen?this.weightHistory.get(ex.id,current):undefined;
    const canRecall=!!((!c||c.kind==='marathon')&&ex&&weights&&memory&&memory.lastKg!==current&&memory.lastKg>=weights.minKg&&
      memory.lastKg<=weights.maxSelectableKg&&weightOptions(p,ex.id,room.world,memory.lastKg).options
        .some(v=>v.kg===memory.lastKg&&v.available));
    const history=weightMemoryHTML(memory,canRecall,picking);
    const manual=Boolean(rule||c?.kind==='marathon');
    const miss=this.pressMiss&&this.pressMiss.until>this.serverNow?this.pressMiss.message:'';
    const hint=reason||(pending?'Ваша серия готова. Ждём напарника.':spent&&!activeSet?breathHint:miss?miss:
      activeSet?'Продолжайте отдельные нажатия.':
      rule?pressRulesText(rule):manual?'Для марафона делайте отдельные нажатия.':
      ex?.mechanic==='move'?'Двигайтесь и нажимайте для повтора.':'Жмите для повтора; лёгкий подход можно удерживать.');
    const pace=ownTempo&&terms&&!rule?`<small class="personal-pace" title="Личный минимальный интервал между повторами">Темп · ${n(terms.cooldown/1000)} с</small>`:'';
    const loadNote=heavy?'<small class="effort-heavy">Тяжёлая нагрузка</small>':'';
    const feedback=this.feedbackUntil>this.serverNow?this.feedback:'plain';
    const note=feedback==='edge'?'На пределе! ':feedback==='critical'?'Крит! ':feedback==='perfect'?'Идеально! ':feedback==='sync'?'Вместе! ':'';
    return tag+`<section data-work-key="${a.kind}:${esc(a.id)}" class="gu-work glass ${spent&&!reason?'is-tired':''} ${rule?'series-work':''}">
      <div class="line work-head"><div class="work-title"><small class="cap">Подход</small><b class="work-name">${esc(a.label)}</b></div>
        ${ex?'':`<span class="work-weight"><strong>${n(terms?.weight??0)}</strong> кг</span>`}</div>
      <div class="work-body"><div class="line work-meta"><small>${muscles}</small>${pace}<small>Рекорд: ${n(ex?p.totals.personal[ex.id]||0:p.record)} кг</small></div>${loads}${history}${advice}
      <div class="line work-info"><small class="work-price">${cost}+${n(Math.round(reward))} монет ${loadNote}</small><span class="work-count">Серия ×${p.combo} · ${this.reps} повт.</span></div>

      ${rule&&!pending?pressSeries(rule,activeSet):''}<div class="line work-status"><small ${miss?'role="status"':''} class="${reason||spent||miss?'red':'sky'}">${esc(hint)}</small><strong class="earn-total ${feedback}">${note}+${n(this.amount)}</strong></div></div>
      <div class="row work-action">${reason?'':repeatButton(picking||Boolean(pending)||spent&&!activeSet,manual,pending?'Ждём друга':rule?(activeSet?'Нажать':'Начать нажатием'):manual?'Нажать':'Повтор')}${item?btn('team','Вместе','people','slate',false,'Q'):''}${btn('stop','Завершить','stop','plain',false,'E')}</div></section>`;
  }
}
