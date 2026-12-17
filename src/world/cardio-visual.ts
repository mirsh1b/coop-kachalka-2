import type {Anchor} from '../../shared/types'

// The belt faces and the running poses share the same static transform.
// This staggers the athletes and keeps the original authoritative anchor.
export const cardioBeltX=(slot:number)=>slot===0?-.55:.55
export const cardioBeltZ=(slot:number)=>slot===0?.56:-.56
export const cardioBeltYaw=(slot:number)=>slot===0?0:Math.PI
export const cardioBeltHeight=.148
export function cardioLane(a:Pick<Anchor,'x'|'z'|'yaw'>,slot:number){
  const x=cardioBeltX(slot),z=cardioBeltZ(slot),c=Math.cos(a.yaw),s=Math.sin(a.yaw)
  return {x:a.x+x*c+z*s,y:cardioBeltHeight,z:a.z-x*s+z*c,yaw:a.yaw+cardioBeltYaw(slot)}
}
