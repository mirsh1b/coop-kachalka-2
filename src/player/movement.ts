import { Vector3 } from 'three'
import type { Controls } from './controls'
import { pushSpeed } from '../../shared/rpg'
import type { RoomState } from '../../shared/types'

interface Circle {x:number; z:number; radius:number}
export const ease = (rate:number,dt:number) => -Math.expm1(-rate*dt)
export const deltaAngle = (target:number,current:number) => Math.atan2(Math.sin(target-current),Math.cos(target-current))
const clamp = (n:number) => Math.min(11, Math.max(-11,n))
/** A small fixed footprint lets a god still use novice equipment. */
export function slide(position:Vector3, anchors:readonly Circle[]){
  for(let i=0;i<2;i++){
    for (const a of anchors){
      if(a.radius<=0) continue
      const x = position.x - a.x, z = position.z - a.z
      const d2=x*x+z*z, radius=a.radius+.34
      if(d2>=radius*radius) continue
      if(d2<1e-8){position.z=a.z+radius; continue}
      const penetration=radius/Math.sqrt(d2)-1
      position.x+=x*penetration
      position.z+=z*penetration
    }
    position.x=clamp(position.x)
    position.z=clamp(position.z)
  }
}
export function nearest<T extends Circle>(position:Vector3, anchors:readonly T[]){
  let found:T|null=null, range=2.2
  for(const a of anchors){
    const dist=Math.hypot(position.x-a.x,position.z-a.z)-a.radius
    if(dist<=range){found=a;range=dist}
  }
  return found
}
/** Pushing is one team effort in metres per second. A carry still tests
 * each runner's pace separately, so a faster partner can outrun the other. */
export function railSpeed(room:RoomState,personal:number) {
  return room.coop?.kind==='push'?pushSpeed(room):4.2*personal
}
export class Movement {
  readonly pos=new Vector3()
  readonly velocity=new Vector3()
  yaw=Math.PI
  anim='idle'
  private until=0
  private gesture=''
  private buffer=0
  private land=0
  reset(x:number,y:number,z:number,yaw:number){
    this.pos.set(x,y,z)
    this.velocity.set(0,0,0)
    this.yaw=yaw
    this.gesture=''
    this.anim='idle'
    this.buffer=this.land=this.until=0
  }
  /** Both players face inward on a shared rail. W or Up follows the lane
   * regardless of the free camera heading retained before the challenge. */
  onRail(dt:number,input:Controls,slot:number,start:number,end:number,metersPerSecond:number){
    const forward=input.blocked?0:Math.min(1,Math.max(-1,input.z))
    this.pos.z=Math.max(start,Math.min(end,this.pos.z+dt*metersPerSecond*forward))
    this.pos.x=slot===0?-1.2:1.2
    this.pos.y=0
    this.yaw=slot===0?Math.PI/2:-Math.PI/2
    this.anim=forward?'walk':'idle'
    input.jump=false
    input.gesture=''
    this.velocity.set(0,0,0)
  }
  update(dt:number,input:Controls,anchors:readonly Circle[],locked:boolean,speedScale:number,jumpScale=1){
    const disabled=input.blocked || locked
    let x=disabled?0:input.x, z=disabled?0:input.z
    const magnitude=Math.hypot(x,z), norm=Math.max(1,magnitude)
    const sprint=input.sprint, speed=speedScale*(sprint?6.8:4.2)/norm
    const c=Math.cos(input.yaw),s=Math.sin(input.yaw)
    const vx=(x*c-z*s)*speed, vz=(-x*s-z*c)*speed
    this.buffer = input.jump&&!disabled?.13:this.buffer-dt
    if(disabled) this.buffer=0
    input.jump=false
    if(!disabled && input.gesture){
      this.gesture=input.gesture
      this.until=this.gesture==='dance'?3:1.75
    }
    input.gesture=''
    this.until-=dt
    this.land-=dt
    if(this.buffer>0 && this.pos.y<=0){
      this.velocity.y=6.9*jumpScale
      this.buffer=0
    }
    if(disabled || this.until<=0 || magnitude>.08 || this.velocity.y>0) this.gesture=''
    if(magnitude>.08) this.yaw+=deltaAngle(Math.atan2(vx,vz),this.yaw)*ease(18,dt)
    // 60 Hz substeps avoid tunnelling at low rendering frequencies.
    const steps=Math.max(1,Math.ceil(dt*60)),h=dt/steps
    for(let i=0;i<steps;i++){
      const blend=disabled?1:ease(magnitude>0?17:24,h)
      this.velocity.x+=(vx-this.velocity.x)*blend
      this.velocity.z+=(vz-this.velocity.z)*blend
      this.velocity.y-=21*h
      this.pos.addScaledVector(this.velocity,h)
      if(this.pos.y<=0){
        if(this.velocity.y<-2) this.land=.145
        this.pos.y=this.velocity.y=0
      }
      slide(this.pos,anchors)
    }
    const pace = Math.hypot(this.velocity.x,this.velocity.z)
    // Once idle has been announced to the peer the next heartbeat must carry
    // precisely the same location, even when a menu opened while braking.
    if(magnitude===0&&pace<.15)this.velocity.x=this.velocity.z=0
    this.anim=this.pos.y>0?'jump':this.land>0?'land':this.gesture || (pace<.15?'idle':pace<2?'walk':sprint?'sprint':'run')
  }
}
