import type { Pose } from './pose'

const ordinary=new Set(['jump','land','walk','run','sprint','idle','tired'])
const soleDatum=.105

/** Presentation-only touchdown: a confirmed landing can reach the view
 * before its interpolated root and feet have reached the floor. */
export class VisualTouchdown {
  private airborne=false
  private descending=false
  private previous=0
  private recovery=0
  extend=0
  planted=false

  reset(){
    this.airborne=this.descending=this.planted=false
    this.previous=this.recovery=this.extend=0
  }

  update(anim:string,y:number,dt:number){
    if(dt>.14||!Number.isFinite(y)||!ordinary.has(anim)){
      this.reset();return anim
    }
    const falling=y<this.previous-.001,rising=y>this.previous+.004
    this.previous=y
    if(anim==='jump'){
      if(!this.airborne||rising)this.descending=false
      else if(falling)this.descending=true
      this.airborne=true;this.recovery=0;this.planted=false
      this.extend=this.descending?extendAt(y):0
      return 'jump'
    }
    if(this.airborne){
      if(y>.039){this.extend=extendAt(y);return 'jump'}
      this.airborne=this.descending=false
      this.recovery=.135
    }else this.recovery=Math.max(0,this.recovery-dt)
    this.extend=0
    this.planted=this.recovery>0&&y<=.043
    return this.planted?'land':anim
  }
}
function extendAt(y:number){
  const a=Math.max(0,Math.min(1,(.44-y)/.399))
  return a*a*(3-2*a)
}

export function lowerTouchdownFeet(p:Pose,t:number){
  for(const foot of p.feet){
    foot.y+=(soleDatum-foot.y)*t
    foot.z*=1-.35*t
  }
}

export function plantTouchdown(p:Pose,y:number,stance:number,reach:number){
  const floor=soleDatum-Math.max(0,y)
  let hipY=p.hip.y
  for(let i=0;i<2;i++){
    const foot=p.feet[i]
    foot.y=floor
    const dx=foot.x-p.hip.x-(i?stance:-stance),dz=foot.z-p.hip.z
    hipY=Math.min(hipY,floor+Math.sqrt(Math.max(.04,reach*reach-dx*dx-dz*dz))-.006)
  }
  p.hip.y=hipY
}
