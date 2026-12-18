import { Euler, Vector3 } from 'three'
import type { Pose } from './pose'

const rotation=new Euler(0,0,0,'YXZ'), shoulder=new Vector3()

/** The joined bar must use the same world-space height for both athletes.
 * Fit the pelvis to the common grip instead of moving either hand or bar. */
export function fitSharedBarPose(p:Pose, shoulderX:number, shoulderY:number, reach:number) {
  const limit=reach*.992
  rotation.set(p.pitch,p.twist,p.roll)
  let min=-Infinity,max=Infinity
  for(let i=0;i<2;i++){
    shoulder.set(i?shoulderX:-shoulderX,shoulderY,0).applyEuler(rotation).add(p.hip)
    const palm=p.hands[i], x=shoulder.x-palm.x,z=shoulder.z-palm.z
    const vertical=Math.sqrt(Math.max(.0001,limit*limit-x*x-z*z))
    const y=palm.y-shoulder.y
    min=Math.max(min,y-vertical);max=Math.min(max,y+vertical)
  }
  p.hip.y+=min>max?(min+max)*.5:Math.max(min,Math.min(max,0))
}
