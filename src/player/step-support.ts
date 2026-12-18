import type { Vector3 } from 'three'

const smooth=(x:number)=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)}
export class StepSupport {
  private side=-1
  private x=0
  private z=0
  private turn=0
  private yaw?:number
  private rendered=-1
  private rawX=0
  private rawZ=0
  clear(){this.side=-1;this.turn=0;this.yaw=undefined}

  // Keep the ordinary blended pose intact across display frames.
  restore(feet:readonly Vector3[]){
    if(this.rendered<0)return
    const foot=feet[this.rendered];foot.x=this.rawX;foot.z=this.rawZ;this.rendered=-1
  }

  /** Stabilise only the grounded heel during a quick facing change. Straight
   * walking, running and braking keep the existing gait and its exact phase. */
  update(feet:readonly Vector3[],root:Vector3,yaw:number,anim:string,phase:number,dt:number,stature:number,
    hips?:readonly Vector3[],legReach=0){
    const moving=anim==='walk'||anim==='run'||anim==='sprint'
    if(root.y>.025||dt>.14||(!moving&&anim!=='idle'&&anim!=='tired')){this.clear();return}
    const delta=this.yaw===undefined?0:yaw-this.yaw
    this.yaw=yaw
    const velocity=Math.abs(Math.atan2(Math.sin(delta),Math.cos(delta)))/Math.max(.008,dt)
    const turn=moving?smooth((velocity-2.8)/7.2):0
    this.turn=Math.max(turn,this.turn-dt*7)
    const side=moving?(Math.cos(phase)>=0?0:1):this.side
    if(side<0){this.turn=0;return}
    const foot=feet[side]
    if(foot.y>.152){this.side=-1;return}
    const c=Math.cos(yaw),s=Math.sin(yaw)
    if(this.side!==side||this.turn===0){
      if(!moving)return
      this.side=side
      this.x=root.x+c*foot.x+s*foot.z
      this.z=root.z-s*foot.x+c*foot.z
      return
    }
    const lx=this.x-root.x,lz=this.z-root.z
    const dx=lx*c-lz*s-foot.x,dz=lx*s+lz*c-foot.z
    const max=.31+.10*Math.min(1.126,stature)
    const force=this.turn*Math.min(1,max/Math.max(.0001,Math.hypot(dx,dz)))
    const signed=side?1:-1
    let x=signed*Math.max(.026,signed*(foot.x+dx*force)),z=foot.z+dz*force
    const hip=hips?.[side]
    if(hip&&legReach>0){
      // The visibly planted leg never gains reach beyond ordinary gait.
      const dy=foot.y-hip.y,reach=Math.max(legReach,foot.distanceTo(hip))
      const ux=x-hip.x,uz=z-hip.z
      const room=Math.min(1,Math.sqrt(Math.max(.0001,reach*reach-dy*dy))/Math.max(.0001,Math.hypot(ux,uz)))
      x=hip.x+ux*room;z=hip.z+uz*room
    }
    this.rendered=side;this.rawX=foot.x;this.rawZ=foot.z
    foot.x=x;foot.z=z
  }
}
