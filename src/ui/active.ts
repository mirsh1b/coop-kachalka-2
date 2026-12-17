import type { Anchor, PlayerState, RoomState, GameAction } from '../../shared/types';
import { EXERCISES, LIFTABLES, BONUSES, CONTESTS, preview, liftPower, standings, objectPreview } from '../../shared/rpg';
import { syncWindow } from '../../shared/rpg/reward';
import { cursor, type MeterMode } from './timing';
import { invitation } from './coach';
import { btn, clamp, esc, kbd, meter, n } from './kit';

const moves = {
  timing:'Нажимайте в зелёной зоне',
  hold:'Удерживайте ЛКМ для повторов',
  rhythm:'Ловите ритм в зелёной зоне',
  move:'Удерживайте ЛКМ в движении',
  sync:'Нажимайте вместе с напарником'
};
const isKit=(a?:Anchor|null)=>a?.kind==='exercise'||a?.kind==='lift';
const same=(a?:Anchor|null,b?:Anchor|null)=>a?.kind===b?.kind&&a?.id===b?.id;
const bar='<div class="effort" aria-label="Шкала идеального усилия"><i></i><b></b></div>';
const hold=()=>btn('repeat','Повтор','gym','gold',false,'ЛКМ');

export class Activity {
  private anchor:Anchor|null=null;
  private baseline=0;
  private reps=0;
  private amount=0;
  private pointer:number|null=null;
  private repeatId?:number;
  private at=0;
  private serverAt=0;
  private lastTick=0;
  private lastPointer=-10000;
  private raf=0;
  private meter?:HTMLElement|null;
  private mode:MeterMode='timing';
  private ping=0;
  private markerBase=0;
  private moving=false;
  private pairedUntil=0;
  private load:1|2|3=1;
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
  sync(room:RoomState,p:PlayerState,lag=0){
    this.ping=clamp(lag,500);
    if(room.now!==this.lastTick){
      this.lastTick=room.now;
      this.at=performance.now();this.serverAt=room.now;
    }
    const nowCoop=!!room.coop&&room.coop.phase!=='invite'&&room.coop.kind!=='marathon';
    if(this.lastZone!==p.zone||nowCoop!==this.wasCoop||!room.started){
      this.stop(false);this.lastZone=p.zone;this.wasCoop=nowCoop;this.timerText=-1;
    }
    this.markerBase=nowCoop?room.coop!.startsAt:p.lastRep;
    this.moving=['walk','sprint','run'].includes(p.anim);
    const friend=room.players.find(v=>v.id!==p.id),queued=friend?.pendingSync;
    this.pairedUntil=friend&&queued&&queued.exerciseId===Number(this.anchor?.id)?
      queued.at+syncWindow(p,friend,room.world):0;
    if(this.anchor)this.reps=Math.max(0,p.totals.reps-this.baseline);
  }
  connectMeter(el:HTMLElement){
    this.meter=el.querySelector<HTMLElement>('.effort b');
    if(this.meter&&!this.raf){
      const update=()=>{
        if(!this.meter||!this.meter.isConnected){this.raf=0;return}
        // The next command reaches the server approximately one round trip after its snapshot.
        const arrival=this.serverNow+this.ping;
        const x=cursor(this.mode,arrival,this.markerBase,this.pairedUntil>=arrival,this.moving);
        this.meter.style.left=(x*100).toFixed(2)+'%';
        this.raf=requestAnimationFrame(update);
      }
      update();
    }
  }
  reward(value:number){this.amount+=value}
  start(a:Anchor,p:PlayerState){
    if(!isKit(a))return;
    if(same(a,this.anchor)){this.stop();return}
    this.stop(false);this.anchor=a;this.load=1;this.baseline=p.totals.reps;this.lastPointer=-10000;
    this.amount=this.reps=0;this.refresh();
  }
  setLoad(load:number){if(load===1||load===2||load===3){this.load=load;this.refresh()}}
  moved(a:Anchor|null){
    if(this.anchor&&!same(a,this.anchor))this.stop();
  }
  stop(send=true){
    this.release();
    if(this.anchor&&send)this.dispatch({type:'stop'});
    this.anchor=null;this.amount=0;this.reps=0;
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
      if(c.phase!=='active'&&c.phase!=='divine')return 0;
      if(me.energy<1)return 350;
      action={type:'rep'};cooldown=705;
    }else{
      const a=this.anchor;
      if(!a)return 0;
      if(a.kind==='exercise'){
        const exerciseId=Number(a.id);
        const info=preview(me,exerciseId,this.load,room.world);
        if(!info.available)return 0;
        if(me.energy<info.energy)return 350;
        action={type:'train',exerciseId,load:this.load,active};
        cooldown=info.cooldown+45;
      }else{
        const objectId=Number(a.id),item=LIFTABLES[objectId-1];
        if(!item||item.teamOnly||liftPower(me,item.id,room.world)<item.required)return 0;
        const obj=objectPreview(me,item.id,room.world);
        if(me.energy<obj.energy)return 350;
        cooldown=obj.cooldown+45;
        action={type:'lift',objectId,active};
      }
    }
    const dt=performance.now()-this.lastPointer;
    if(dt<cooldown-45)return Math.max(50,cooldown-dt);
    this.lastPointer=performance.now();
    this.dispatch(action);
    return cooldown;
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
  dispose(){this.stop(false);cancelAnimationFrame(this.raf);this.meter=null;this.raf=0}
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
      const correction='Жмите ЛКМ вместе или удерживайте';
      const task=c.contestId===1?'Лучшие подъёмы '+(c.bestAttempts?.length??0)+'/3 · Жмите вместе в зелёной зоне':
        c.contestId===3?(c.baton?(c.baton===p.id?'Ход напарника':'Ваш ход · ЛКМ'):'ЛКМ по очереди')+' · Смен: '+(c.handoffs??0):
        c.kind==='earth'&&c.phase==='active'?'В такт: '+Math.min(3,c.sync)+' / 3 · Нажимайте ЛКМ вместе':
        c.kind==='carry'||c.kind==='push'?'Зажмите W вдвоём и жмите ЛКМ':correction;
      const summary=`<div class="line"><b>${esc(title)}</b><strong>${result?'Готово!':(c.contestId&&!count?'Итоги через ':'')+left+' с'}</strong></div>
        ${meter(c.progress,'violet')}<div class="line"><span>Вы: ${my} · Друг: ${other} · Цель: ${c.target} · Синхронно: ${c.sync}</span><b>${Math.round(clamp(c.progress)*100)}%</b></div>${ranking}`;
      if(c.kind!=='marathon'||count||result){
        this.mode=c.contestId===1?'timing':'coop';
        return `<section class="gu-work paired glass">${summary}
          ${count?'<p>'+(c.kind==='carry'||c.kind==='push'?'После старта вдвоём удерживайте W и ЛКМ':c.contestId===3?'После старта жмите ЛКМ по очереди':'После старта нажимайте ЛКМ вместе')+'</p>':result?'':bar+'<small>'+esc(task)+'</small>'}
          ${result?'':'<div class="row">'+(count?'':hold())+btn('do:cancel','Прервать','stop','plain')+'</div>'}</section>`;
      }
    }
    const tag=invite+(c?.kind==='marathon'&&!showInvite?`<section class="gu-invite glass"><b>Марафон · ${this.timerText} с</b>${meter(c.progress)}<small>Тренируйтесь на любом снаряде</small>${btn('do:cancel','Прервать','stop','plain')}</section>`:'');
    if(!a){
      if(!near)return tag+`<div class="gu-hint glass">${kbd('WASD')} Движение ${kbd('ПКМ')} Камера ${kbd('E')} Действие</div>`;
      if(near.kind==='coop'){
        const name=LIFTABLES[Number(near.id)-1]?.name||near.label;
        return tag+`<div class="gu-hint glass"><b>${esc(name)}</b>${btn('team','Вместе','people','slate',false,'Q')}</div>`;
      }
      const partner=near.kind==='lift';
      return tag+`<div class="gu-hint glass">${btn('interact',near.label,partner?'gym':'right','gold',false,'E')}${partner?btn('team','Вместе','people','slate',false,'Q'):''}</div>`;
    }
    const ex=a.kind==='exercise'?EXERCISES[Number(a.id)-1]:null;
    this.mode=ex?.mechanic||'timing';
    const item=a.kind==='lift'?LIFTABLES[Number(a.id)-1]:null;
    const info=ex?preview(p,ex.id,this.load,room.world):null;
    const terms=info??(item?objectPreview(p,item.id,room.world):null);
    const reason=info?.reason||((item&&liftPower(p,item.id,room.world)<item.required)?'Нужна мощь '+n(item.required):'');
    const muscles=(ex??item)?.muscles.map(k=>BONUSES[k]).join(' · ');
    const loads=ex?`<div class="row loads">${([1,2,3] as const).map((v,i)=>{
      const x=this.load===v&&info?info:preview(p,ex.id,v,room.world);
      return btn('load:'+v,['Легко','Средне','Тяжело'][i]+' · '+n(x.weight)+' кг',!x.available?'lock':'',this.load===v?'picked':'');
    }).join('')}</div>`:'';
    const cost=terms?`−${n(terms.energy)} энергии · `:'';
    const reward=terms&&'firstBonus' in terms?terms.reward+terms.firstBonus:terms?.reward||0;
    const pending=ex&&p.pendingSync?.exerciseId===ex.id&&room.now-p.pendingSync.at<1500;
    const late=ex?.mechanic==='rhythm'&&(!p.lastRep||room.now-p.lastRep>1450);
    const hint=reason||(late?'Начните ритм кликом, затем ловите зелёную зону':pending?'Ждём повтор напарника':(terms&&p.energy<terms.energy)?'Восстанавливаем энергию…':ex?moves[ex.mechanic]:'Нажимайте в зелёной зоне');
    return tag+`<section class="gu-work glass">
      <div class="line"><b>${esc(a.label)}</b><strong>${n(terms?.weight??0)} кг</strong></div>
      <div class="line"><small>${muscles}</small><small>Рекорд: ${n(ex?p.totals.personal[ex.id]||0:p.record)} кг</small></div>${loads}
      <div class="line"><small>${cost}+${n(Math.round(reward))} монет</small><span class="ok">Серия ×${p.combo} · ${this.reps} повт.</span></div>
      ${bar}<div class="line"><small class="${reason?'red':'sky'}">${esc(hint)}</small><strong>+${n(this.amount)}</strong></div>
      <div class="row">${reason?'':hold()}${item?btn('team','Вместе','people','slate',false,'Q'):''}${btn('stop','Завершить','stop','plain',false,'E')}</div></section>`;
  }
}
