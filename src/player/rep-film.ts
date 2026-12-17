/** Visual phase only. Bind kg at the confirmed repetition so an inventory
 * update can never accelerate, resize or change a load midway through a rep. */
const clamp=(x:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,x))
export function repLength(weight:number,base:number,cooldown=.95){
  const ratio=clamp(weight/Math.max(.01,base),.1,10)
  return Math.min(cooldown*1.08,clamp(.73+.15*Math.log(1+ratio),.67,1.12))
}
export class RepFilm {
  station=0;kg=0;phase=0;active=false;private elapsed=0;private duration=.80;private stamp=0
  private queued?:{kg:number;base:number;cooldown:number}
  private begin(kg:number,base:number,cooldown:number){
    this.kg=kg;this.duration=repLength(kg,base,cooldown);this.elapsed=this.phase=0;this.active=true
  }
  update(dt:number,id:number,selected:number,base:number,rep:number,recorded:number,kg:number,recent:boolean,cooldown:number){
    if(id!==this.station){this.active=false;this.queued=undefined;this.phase=0;this.station=id}
    const confirmed=rep>this.stamp&&recorded===id&&id>0&&recent
    this.stamp=Math.max(this.stamp,rep)
    if(!id){this.kg=0;return}
    if(confirmed){
      const locked=Number.isFinite(kg)&&kg>0?kg:selected
      if(this.active)this.queued={kg:locked,base,cooldown};else this.begin(locked,base,cooldown)
    }
    if(this.active){
      this.elapsed+=dt;this.phase=clamp(this.elapsed/this.duration,0,1)
      if(this.phase>=1){
        if(this.queued){const q=this.queued;this.queued=undefined;this.begin(q.kg,q.base,q.cooldown)}
        else this.active=false
      }
    }else this.kg=selected
  }
}
