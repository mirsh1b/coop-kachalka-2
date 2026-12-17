import type { GameEvent, GameSettings } from '../../shared/types';
import { n } from './kit';

const colors=['#ffe162','#56f2c0','#9e8cff','#65dafa','#ff9562'];
type Dot={node:HTMLElement;animation?:Animation};

/** Pools are deliberately small: consecutive events recycle old flecks and labels in place. */
export class Rewards{
  private drops:Dot[]=[];
  private labels:Dot[]=[];
  private next=0;
  private label=0;
  private prefs:GameSettings;
  private reduced=matchMedia('(prefers-reduced-motion: reduce)');
  constructor(private root:HTMLElement,prefs:GameSettings){
    this.prefs=prefs;
  }
  private use(pool:Dot[],index:number,cls:string){
    const entry=pool[index]??={node:document.createElement('span')};
    entry.animation?.cancel();
    entry.node.className=cls;
    if(!entry.node.isConnected)this.root.append(entry.node);
    return entry;
  }
  private fly(text:string,accent:string,big=false,rep?:{rank:string;cash:string;xp:string}){
    const idx=this.label++%4;
    const d=this.use(this.labels,idx,'gain '+accent+(big?' big':''));
    if(rep){
      const label=(css:string,copy:string)=>{const el=document.createElement('span');el.className=css;el.textContent=copy;return el};
      d.node.replaceChildren(...(rep.rank?[label('gain-rank',rep.rank)]:[]),label('gain-cash',rep.cash),label('gain-xp',rep.xp));
    }else d.node.textContent=text;
    d.node.style.left=(big?50:idx%2?65:34)+'%';
    d.node.style.top=(big?25:44+(idx%2)*6)+'%';
    const drift=this.reduced.matches||!this.prefs.effects?0:29;
    d.animation=d.node.animate([
      {opacity:0,transform:'translate(-50%,0)'},
      {opacity:1,transform:'translate(-50%,-'+drift*.25+'px)',offset:.13},
      {opacity:1,offset:.77},
      {opacity:0,transform:'translate(-50%,-'+drift+'px)'}
    ],{duration:big?2000:1300,easing:'ease-out'});
  }
  burst(big=false){
    if(this.reduced.matches||this.prefs.quality==='low'||!this.prefs.effects)return;
    const count=big?36:14;
    for(let i=0;i<count;i++){
      const d=this.use(this.drops,this.next++%42,'fleck');
      const tilt=(Math.random()-.5)*760;
      const x=(Math.random()-.5)*(big?95:44),y=-(6+Math.random()*25);
      d.node.style.background=colors[i%colors.length];
      d.animation=d.node.animate([
        {opacity:0,transform:'translate(0,0)'},
        {opacity:1,offset:.08},
        {opacity:1,transform:`translate(${x*.75}vw,${y}vh) rotate(${tilt}deg)`,offset:.4},
        {opacity:0,transform:`translate(${x}vw,${Math.abs(y)}vh) rotate(${2*tilt}deg)`}
      ],{duration:950+Math.random()*700,delay:Math.random()*130,easing:'ease-out'});
    }
  }
  event(e:GameEvent){
    if(document.hidden)return;
    if(e.type==='train'||e.type==='lift'){
      const edge=e.type==='lift'&&e.message.startsWith('На пределе!');
      const rank=edge?'На пределе!':e.critical?'Крит!':e.perfect?'Идеально!':e.message==='Синхронно!'?'Вместе!':'';
      this.fly('',edge||e.critical?'sun':rank?'ok':'',false,{rank,cash:'+'+n(e.money||0)+' монет',xp:'+'+n(e.xp||0)+' опыта'});
      return;
    }
    if(e.type==='level'||e.type==='unlock'||e.type==='victory'){
      this.burst(e.type==='victory');
      if(e.type!=='victory')this.fly(e.message,'sun',true);
    }else if(e.money&&e.money>0)this.fly('+'+n(e.money)+' монет','sun')
    if(e.type==='reward'&&e.message.startsWith('Вместе'))this.burst();
  }
  settings(next:GameSettings){
    this.prefs=next;
    if(!next.effects||next.quality==='low')this.clear();
  }
  clear(){
    for(const pool of [this.labels,this.drops])for(const entry of pool)entry.animation?.cancel();
  }
}
