import type {GameEvent, GameSettings, PlayerState, RoomState} from '../../shared/types';

type Cue='click'|'open'|'lift'|'rack'|'step'|'jump'|'land'|'coin'|'crit'|'level'|'buy'|'record'
 |'start'|'tick'|'win'|'rare'|'zone'|'ability'|'final'|'error';
const hz=(semitone:number)=>440*Math.pow(2,(semitone-69)/12);

/** One context per session; a short scheduling horizon means a suspended tab never plays a backlog. */
export class GymScore {
  private context?:AudioContext;
  private music?:GainNode;
  private sfx?:GainNode;
  private noise?:AudioBuffer;
  private active=0;
  private nextBeat=0;
  private index=0;
  private poll?:number;
  private last=new Map<Cue,number>();
  private jumping=false;
  private final=false;
  private team='';
  private movingAt=0;
  private countdown=-1;
  private prefs:GameSettings;
  constructor(settings:GameSettings,signal:AbortSignal){
    this.prefs=settings;
    const init=(event:Event)=>{
      if(!event.isTrusted)return;
      const ctx=this.context;
      if(ctx){
        if(ctx.state==='suspended'&&!document.hidden)void ctx.resume().catch(()=>{});
        return;
      }
      if(typeof AudioContext==='undefined')return;
      try{
        const audio=this.context=new AudioContext({latencyHint:'interactive'});
        this.sfx=audio.createGain();this.music=audio.createGain();
        this.sfx.connect(audio.destination);this.music.connect(audio.destination);
        this.noise=audio.createBuffer(1,Math.floor(audio.sampleRate*.25),audio.sampleRate);
        const d=this.noise.getChannelData(0);
        let x=0;
        for(let i=0;i<d.length;i++){x=x*.53+(Math.random()-.5)*.8;d[i]=x}
        this.settings(this.prefs);
        void audio.resume().catch(()=>{});
        this.poll=window.setInterval(()=>this.schedule(),100);
      }catch{/* browsers may disable audio; never block gameplay */}
    };
    window.addEventListener('keydown',init,{signal,capture:true});
    window.addEventListener('pointerdown',init,{signal,capture:true});
    document.addEventListener('visibilitychange',()=>{
      const ctx=this.context;
      if(!ctx)return;
      if(document.hidden)void ctx.suspend().catch(()=>{});
      else void ctx.resume().catch(()=>{});
    },{signal});
    signal.addEventListener('abort',()=>{
      clearInterval(this.poll);
      if(this.context)void this.context.close().catch(()=>{});
      this.context=undefined;
    },{once:true});
  }
  settings(prefs:GameSettings){
    this.prefs=prefs;
    if(!this.context)return;
    const t=this.context.currentTime;
    this.sfx?.gain.setTargetAtTime(prefs.sfx,t,.016);
    this.music?.gain.setTargetAtTime(prefs.music,t,.05);
  }
  private tone(h:number,d:number,level:number,t:number,wave:OscillatorType|'noise'='sine',to=h,music=false){
    const c=this.context,out=music?this.music:this.sfx;
    if(!c||!out||this.active>=42)return;
    const g=c.createGain(),noise=wave==='noise';
    const voice=noise?c.createBufferSource():c.createOscillator();
    if('buffer'in voice)voice.buffer=this.noise!;
    else{
      voice.type=wave as OscillatorType;
      voice.frequency.setValueAtTime(h,t);
      if(to!==h)voice.frequency.exponentialRampToValueAtTime(to,t+d*.72);
    }
    const attack=Math.min(.01,d*.12);
    g.gain.setValueAtTime(.0001,t);
    g.gain.linearRampToValueAtTime(level,t+attack);
    g.gain.exponentialRampToValueAtTime(.0001,t+d);
    voice.connect(g);g.connect(out);
    this.active++;
    voice.onended=()=>{voice.disconnect();g.disconnect();this.active--};
    voice.start(t);voice.stop(t+d+.02);
  }
  private schedule(){
    const c=this.context;
    if(!c||document.hidden||c.state!=='running'||this.prefs.music<.001)return;
    const t=c.currentTime,dt=30/(this.final?123:94);
    if(this.nextBeat<t)this.nextBeat=t+.02;
    while(this.nextBeat<t+.145){
      const at=this.nextBeat,step=this.index%16;
      const bass=(this.final?[38,41,46,48]:[38,34,41,36])[Math.floor(this.index/8)%4];
      if(!(step%4)){
        this.tone(hz(bass),dt*4,.125,at,'triangle',hz(bass),true);
        this.tone(88,.18,.11,at,'sine',44,true);
      }
      if(step%4===2)this.tone(50,.09,.033,at,'noise',50,true);
      const note=[12,19,24,0,15,0,22,19,12,0,19,24,0,27,24,19][step];
      if(note){
        const freq=hz(bass+note+(this.final?12:0));
        this.tone(freq,dt*2.6,.062,at,'sine',freq,true);
        this.tone(freq*2,dt,.014,at,'triangle',freq*2,true);
      }
      this.nextBeat+=dt;this.index++;
    }
  }
  cue(key:Cue){
    const c=this.context;
    if(!c||c.state==='closed'||document.hidden||this.prefs.sfx<.001)return;
    const t=c.currentTime;
    if(t-(this.last.get(key)??-1)<(key==='lift'?.32:key==='step'?.175:.075))return;
    this.last.set(key,t);
    const chord=(notes:number[],gap=.075,d=.38)=>{
      notes.forEach((v,i)=>this.tone(hz(v),d,.115,t+i*gap,'triangle'));
    };
    switch(key){
      case 'click':this.tone(660,.065,.09,t,'sine',470);break;
      case 'open':chord([57,64],.045,.17);break;
      case 'step':this.tone(100,.08,.08,t,'sine',40);this.tone(100,.055,.04,t,'noise');break;
      case 'jump':this.tone(110,.2,.08,t,'triangle',340);break;
      case 'land':this.tone(130,.15,.13,t,'sine',30);this.tone(110,.1,.05,t,'noise');break;
      case 'lift':this.tone(120,.23,.115,t,'sine',218);this.tone(1318,.14,.026,t+.18);this.tone(1903,.19,.015,t+.2);break;
      case 'rack':this.tone(89,.21,.115,t,'sine',34);this.tone(288,.19,.075,t+.04,'triangle');this.tone(1140,.36,.025,t+.055);break;
      case 'coin':chord([79,86],.04,.15);break;
      case 'crit':chord([74,81,86],.055,.3);break;
      case 'level':chord([62,69,74,78,81],.084,.51);break;
      case 'buy':chord([76,74,81],.058,.22);break;
      case 'record':chord([71,74,78,83],.063);break;
      case 'start':chord([50,62,69],.033,.63);break;
      case 'tick':this.tone(670,.14,.12,t);break;
      case 'win':chord([62,66,69,74,74,81],.096,.47);break;
      case 'rare':chord([74,78,81,86,90],.068,.66);break;
      case 'zone':chord([50,57,62,66,69],.094,.63);break;
      case 'ability':this.tone(98,.52,.1,t,'triangle',390);chord([62,69,74]);break;
      case 'final':chord([50,57,62,66,69,74,78,81,86],.132,.96);break;
      case 'error':this.tone(270,.18,.07,t,'triangle',134);break;
    }
  }
  event(e:GameEvent){
    switch(e.type){
      case 'lift':case 'train':this.cue(e.critical?'crit':'lift');if(e.perfect)this.cue('coin');break;
      case 'achievement':case 'record':this.cue('record');break;
      case 'buy':case 'equip':this.cue('buy');break;
      case 'level':this.cue('level');break;
      case 'ability':this.cue('ability');break;
      case 'quest':case 'reward':this.cue(e.itemId?'rare':'coin');break;
      case 'unlock':case 'travel':this.cue('zone');break;
      case 'victory':this.cue('final');break;
    }
  }
  update(r:RoomState,p:PlayerState){
    const c=r.coop,now=r.now;
    if(this.jumping&&p.anim!=='jump')this.cue('land');
    if(!this.jumping&&p.anim==='jump')this.cue('jump');
    this.jumping=p.anim==='jump';
    if(['walk','run','sprint'].includes(p.anim)&&now-this.movingAt>(p.anim==='sprint'?208:330)){
      this.cue('step');this.movingAt=now;
    }
    this.final=c?.kind==='earth'&&c.phase!=='invite'&&c.phase!=='won';
    if(c?.phase==='countdown'){
      const second=Math.ceil((c.startsAt-now)/1000);
      if(second!==this.countdown){this.cue('tick');this.countdown=second}
    }else this.countdown=-1;
    if(c?.phase==='active'&&this.team==='countdown')this.cue('start');
    if(c?.phase==='won'&&this.team!=='won'&&c.kind!=='earth')this.cue('win');
    this.team=c?.phase||'';
  }
  reset(){this.final=false;this.team='';this.jumping=false;this.countdown=-1}
}

