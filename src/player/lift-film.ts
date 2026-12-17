/** Display only: a full lift requires a confirmed server repetition. */
const unit=(x:number)=>Math.max(0,Math.min(1,x))
const smooth=(x:number)=>{const t=unit(x);return t*t*(3-2*t)}
const fifth=(x:number)=>{const t=unit(x);return t*t*t*(t*(t*6-15)+10)}
const lerp=(a:number,b:number,t:number)=>a+(b-a)*t
export type LiftBeat='ready'|'drawing'|'straining'|'returning'
export class LiftFilm {
  id=0; height=0; contact=0; effort=0; phase=0; beat:LiftBeat='ready'
  private clock=0;private duration=1.6;private start=0;private accepted=0
  private next=0;private resting=0
  reset(){this.id=0;this.height=this.contact=this.effort=this.phase=0;this.beat='ready';this.clock=this.start=this.next=this.resting=0}
  private draw(id:number,factor:number){
    this.id=id;this.start=this.height;this.phase=this.clock=0;this.beat='drawing';this.duration=1.43+.75*unit(factor)
  }
  release(){if(this.beat==='drawing'||this.beat==='straining')this.fall()}
  private fall(){
    if(this.beat==='returning')return
    this.beat='returning';this.clock=0;this.start=this.height;this.duration=.39+.46*Math.sqrt(this.start);this.next=0
  }
  update(dt:number,station:number,riskId:number,grit:number,repId:number,stamp:number,heavy:number){
    dt=Math.min(.1,Math.max(0,dt))
    const hit=stamp>this.accepted&&repId>0
    this.accepted=Math.max(this.accepted,stamp)
    const request=riskId||(hit?repId:0)||station
    if(request&&this.id&&request!==this.id)this.reset()
    if(!this.id&&request)this.id=request
    if(!this.id)return
    if(hit&&repId===this.id){
      if(this.beat==='drawing'){this.next=repId}
      else this.draw(repId,heavy)
    }else if(riskId===this.id && this.beat!=='drawing'){
      this.beat='straining';this.effort+= (unit(grit)-this.effort)*(1-Math.exp(-7*dt))
      this.height+=(.112*smooth(this.effort)-this.height)*(1-Math.exp(-6*dt))
      this.contact+=(1-this.contact)*(1-Math.exp(-9*dt));this.resting=0
    }else if(this.beat==='straining'){this.fall()}
    if(this.beat==='drawing'){
      this.clock+=dt;this.phase=unit(this.clock/this.duration)
      const u=this.phase
      if(u<.115)this.height=this.start
      else if(u<.275)this.height=lerp(this.start,Math.max(this.start,.123),fifth((u-.115)/.16))
      else if(u<.565)this.height=lerp(Math.max(this.start,.123),1,fifth((u-.275)/.29))
      else if(u<.665)this.height=1
      else this.height=1-fifth((u-.665)/.335)
      this.effort=unit(.28+this.height*.68)
      this.contact+=(1-this.contact)*(1-Math.exp(-12*dt));this.resting=0
      if(u>=1){this.height=0;if(this.next&&station===this.next){this.next=0;this.draw(this.id,heavy)}else{this.next=0;this.beat='ready'}}
    }
    if(this.beat==='returning'){
      this.clock+=dt;const v=unit(this.clock/this.duration)
      this.height=this.start*(1-fifth(v));this.effort*=Math.exp(-4*dt)
      if(v===1){this.height=0;this.beat='ready'}
    }
    if(this.beat==='ready'){
      this.height=0;this.contact=0;this.effort*=Math.exp(-7*dt);this.resting+=dt
      if(!station && this.resting>.13)this.reset()
    }
  }
}
