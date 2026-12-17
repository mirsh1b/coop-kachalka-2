import type {Group} from 'three'
import type {Anchor} from '../../shared/types'
import {lettering} from './architecture'
import {Form} from './art'

/** One shared shelter marker. Both feet are on the central seat divider, inside
 * its collider footprint. No new interaction or obstacle in the aisle. */
export function restSign(art:Form,root:Group,a:Anchor){
  const signY=2.908
  const postHeight=signY-.339
  art.at(a.x,0,a.z,b=>{
    for(const d of [-1,1]){
      const x=d*.548
      b.box(x,.13,0,.116,.26,.136,0x35444a)
      b.box(x,(postHeight+.208)/2,0,.046,postHeight-.208,.061,0x35444a)
      b.box(x,signY-.255,0,.081,.224,.098,0x607a76)
    }
    b.box(0,signY,0,1.419,.446,.113,0x203b39)
    for(const d of [-1,1])b.box(d*.695,signY,0,.049,.452,.121,0x8cad95)
    b.box(0,signY-.205,0,1.391,.029,.128,0x78ae9b)
  },a.yaw)
  lettering(root,'ОТДЫХ',a.x,signY,a.z,1.355,.379,
    0xd7f0db,0x244742,a.yaw,.126)
}
