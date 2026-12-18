import {MathUtils, type BufferAttribute, type Vector3} from 'three'
import { Pose, neutral } from './pose'

/** Actual centre of the first bench's upholstery and idle bar, in station space.
 * Geometric fitting is presentation-only; the server's repetition remains authoritative. */
export const pressBench={
  seatTop:.4635,backTop:.464,rackY:.94,rackZ:-.306
} as const
export type BenchTarget={x:number;y:number;z:number;yaw:number;primary:boolean}
export type BenchExit={time:number;y:number;z:number;held:boolean}
export const benchExitLength=(e:BenchExit)=>(e.held?.225:0)+.33
export const benchApproach={x:.64,z:.57} as const
const clamp=(t:number)=>MathUtils.clamp(t,0,1)
const ease=(t:number)=>{const u=clamp(t);return u*u*(3-2*u)}
const lerp=MathUtils.lerp
const idle=neutral()
type Body={width:number,length:number,depth:number,hipsY:number,hipsZ:number,torsoRise:number}
type Fit={y:number;z:number;pitch:number;bottom:number;top:number;barZ:number;rackY:number}
/** One bounded geometry fit for each meaningful physique change. Find the
 * posterior contact on the actual jersey mesh above the back cushion while
 * the independent pelvis stays on the seat, not at a fixed arbitrary elevation. */
export class PressFit {
  private cached?:Fit
  private last:number[]=[]
  locate(mesh:BufferAttribute,g:Body){
    const dimensions=[mesh.version,g.width,g.length,g.depth,g.hipsY,g.hipsZ,g.torsoRise]
    if(this.cached&&dimensions.every((v,i)=>Math.abs(v-this.last[i])<(i===0?1:.0025)))return this.cached
    this.last=dimensions
    const z=.342+g.torsoRise*.27
    const points:number[][]=[]
    for(let i=0;i<mesh.count;i++){
      const xx=mesh.getX(i)*g.width, yy=mesh.getY(i),zz=mesh.getZ(i)*g.depth
      if(Math.abs(xx)<=.184 && zz<0 && yy>.31 && yy<.95)points.push([.053+yy*g.length,zz])
    }
    const candidate=(angle:number)=>{
      const sine=Math.sin(angle),cosine=Math.cos(angle)
      const pelvis=Math.hypot(sine*g.hipsY,cosine*g.hipsZ)
      const y=pressBench.seatTop+pelvis-.006
      let nearest=Infinity
      for(const [dy,dz] of points){
        const backZ=z-dy*cosine+dz*sine
        if(backZ>-.874&&backZ<.178)nearest=Math.min(nearest,y+dy*sine+dz*cosine)
      }
      return {y,nearest}
    }
    let lo=-.062,hi=.52
    for(let i=0;i<15;i++){
      const middle=(lo+hi)*.5
      if(candidate(middle).nearest<pressBench.backTop-.006)lo=middle
      else hi=middle
    }
    const fit=candidate(hi)
    const angle=hi,pitch=-Math.PI*.5+angle
    const y=fit.y+Math.max(0,pressBench.backTop-.008-fit.nearest)
    const chestHeight=.053+g.length*.73, sine=Math.sin(angle),cosine=Math.cos(angle)
    const chestTop=y+chestHeight*sine+g.depth*1.065*cosine
    const barZ=MathUtils.clamp(z-chestHeight*cosine+g.depth*.80*sine,-.44,.15)
    let rackTop=0
    for(let i=0;i<mesh.count;i++){
      const dz=mesh.getZ(i)*g.depth
      const dy=.053+mesh.getY(i)*g.length
      if(Math.abs(z-dy*cosine+dz*sine-pressBench.rackZ)<.063)
        rackTop=Math.max(rackTop,y+dy*sine+dz*cosine)
    }
    const rackY=Math.max(pressBench.rackY,Math.ceil((rackTop+.062)*1000)/1000)
    const tallClearance=.025*ease((g.torsoRise-.15)/.33)
    const bottom=Math.max(.831,chestTop+.078+tallClearance)
    const top=Math.max(bottom+.235,1.215,rackY+.141)
    return this.cached={y,z,pitch,bottom,top,barZ,rackY}
  }
}

/** A plant-then-recline clip. Only the rendered body travels to the bench:
 * waiting/turning never starts a bar animation or commits a game rep. */
export class PressEntry {
  private elapsed=0
  private started=false
  private previous:BenchTarget|null=null
  ready=false
  carrying=false
  placement=0
  rackHeight:number=pressBench.rackY
  private readonly approach=new Pose()
  private readonly chair=new Pose()
  reset(){this.ready=this.carrying=this.started=false;this.elapsed=0;this.placement=0;this.rackHeight=pressBench.rackY;this.previous=null}
  apply(goal:Pose,actual:Pose,dt:number,time:number,target:BenchTarget|undefined,root:Vector3,yaw:number,reach:number,stance:number,
    legRise:number,torsoRise:number,hipsY:number,fit:Fit,phase:number,active:boolean,exit?:BenchExit){
    this.carrying=false
    const step=Math.min(.05,Math.max(0,dt))
    if(target&&(!this.previous||Math.hypot(target.x-this.previous.x,target.z-this.previous.z)>.30)){
      this.started=this.ready=false;this.elapsed=0
      this.previous={...target}
    }
    let distance=0,turn=0,ox=0,oy=0,oz=0
    // A tall torso passes higher than its settled dorsal support during
    // the recline. Let the unlocked telescopic cradle lead the descent.
    // Once the real back angle has settled, the entry-only rise is zero.
    const reclining=target&&!exit&&this.started&&!this.ready
      ?.146*ease((fit.rackY-1.064)/.26)*ease((Math.abs(actual.pitch)-.11)/.34)*
        ease((Math.abs(actual.pitch-fit.pitch)-.012)/.125)
      :0
    const side=target&&target.x>=0?-1:1
    if(target){
      const dx=target.x-root.x,dz=target.z-root.z
      ox=dx*Math.cos(yaw)-dz*Math.sin(yaw)
      oz=dx*Math.sin(yaw)+dz*Math.cos(yaw)
      oy=target.y-root.y
      distance=Math.hypot(dx+side*benchApproach.x,dz+benchApproach.z)
      const delta=yaw-target.yaw
      turn=Math.abs(Math.atan2(Math.sin(delta),Math.cos(delta)))
      this.started ||= distance<.085&&turn<.115&&Math.abs(root.y-target.y)<.06
      if(this.started)this.elapsed=Math.min(.48,this.elapsed+step)
      this.ready ||= this.elapsed>=.48 && reclining<.004 && Math.abs(actual.pitch-fit.pitch)<.047 &&
        Math.hypot(actual.hip.x-ox,actual.hip.y-fit.y-oy,actual.hip.z-fit.z-oz)<.031
    }else this.ready=true // Direct visual rigs can ask for the supported static pose.
    const setDown=exit?.held?.225:0
    const blend=exit?1-ease((exit.time-setDown)/.33):target?this.elapsed/.48:1
    this.placement=ease((blend-.16)/.68)
    this.rackHeight=lerp(pressBench.rackY,fit.rackY,ease(blend/(fit.rackY>.95?.58:.71)))+reclining
    goal.hip.set(ox,fit.y+oy,fit.z+oz)
    goal.pitch=fit.pitch;goal.twist=0;goal.roll=0
    goal.head=.080-.17*Math.max(0,fit.pitch+Math.PI*.5)
    let y:number=this.rackHeight,z:number=pressBench.rackZ
    const t=clamp(phase)
    if(exit&&exit.held&&exit.time<setDown){
      this.carrying=true
      z=lerp(exit.z,pressBench.rackZ,ease(exit.time/(setDown*.83)))
      y=lerp(exit.y,this.rackHeight,ease((exit.time-.035)/(setDown-.035)))
    }else if(!exit&&this.ready&&active&&t<1){
      this.carrying=true
      if(t<.17){
        const raised=ease(t/.17)
        y=lerp(this.rackHeight,fit.top,raised)
        z=lerp(pressBench.rackZ,fit.barZ-.06,ease((t-.05)/.12))
      }else if(t<.47){
        const u=ease((t-.17)/.30)
        y=lerp(fit.top,fit.bottom,u);z=lerp(fit.barZ-.06,fit.barZ,u)
      }else if(t<.76){
        const u=ease((t-.47)/.29)
        y=lerp(fit.bottom,fit.top,u);z=lerp(fit.barZ,fit.barZ-.06,u)
      }else {
        y=lerp(fit.top,this.rackHeight,ease((t-.82)/.18))
        z=lerp(fit.barZ-.06,pressBench.rackZ,ease((t-.76)/.19))
      }
    }
    for(let i=0;i<2;i++){
      const sign=i?1:-1
      goal.feet[i].set(ox+sign*(.366+.063*Math.min(1,legRise)),oy+.105,oz+.802+legRise*.42)
      goal.hands[i].set(ox+sign*.406,oy+y,oz+z)
      goal.toe[i]=0
    }
    goal.heel=0
    if(blend>=1)return
    const seat=this.chair
    seat.set(time,idle,reach,stance)
    seat.hip.set(ox+side*.059,oy+pressBench.seatTop+hipsY-.005,oz+Math.min(.63,fit.z+.105))
    seat.pitch=-.11;seat.twist=0;seat.roll=0;seat.head=.075
    for(let i=0;i<2;i++){
      const sign=i?1:-1
      // Put both shoes and shins ahead of the bench before moving the pelvis in.
      seat.feet[i].set(ox+side*(i?.69:.47),oy+.105,oz+(i?1.01:.923)+legRise*.38)
      seat.hands[i].set(seat.hip.x+sign*(reach+.038),seat.hip.y-.05,seat.hip.z+.225)
      seat.toe[i]=0
    }
    if(blend<.47){
      const standing=this.approach
      standing.set(time,distance>.095?{...idle,anim:'walk',stride:time*8.6}:idle,reach,stance)
      standing.hip.y+=legRise
      for(const hand of standing.hands)hand.y+=legRise+torsoRise*.60
      const feet=standing.feet.map(f=>f.clone())
      standing.mix(seat,ease(blend/.47))
      const plant=ease(blend/.215)
      for(let i=0;i<2;i++)standing.feet[i].lerpVectors(feet[i],seat.feet[i],plant)
      goal.mix(standing,1)
    }else{
      const swing=clamp((blend-.47)/.53)
      goal.mix(seat,1-ease(swing))
      // Swing around the front of the pad before crossing its centreline.
      // Straight lerping would put the far shoe through the upholstery.
      const front=oz+Math.max(.945,.855+legRise*.42)
      for(let i=0;i<2;i++){
        const sign=i?1:-1,from=seat.feet[i],foot=goal.feet[i]
        foot.x=lerp(from.x,ox+sign*(.366+.063*Math.min(1,legRise)),ease((swing-.36)/.39))
        foot.z=swing<.40?lerp(from.z,front,ease(swing/.40)):
          lerp(front,oz+.802+legRise*.42,ease((swing-.70)/.30))
        foot.y=oy+.105+.045*Math.sin(swing*Math.PI)
      }
    }
  }
}
