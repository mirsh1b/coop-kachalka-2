import type {Vector3} from 'three'

/** The loose bar follows the same hand centres as its drawable. Only the
 * surplus extension of a tall skeleton is corrected: do not change the rack
 * height or the pose if both wrists already fit the real arm lengths. */
export function fitDeadliftBar(shoulders:readonly Vector3[], palms:readonly Vector3[], armSpan:number){
  const limit=armSpan*.992
  let y=Math.max(palms[0].y,palms[1].y)
  for(let i=0;i<2;i++){
    const dx=shoulders[i].x-palms[i].x,dz=shoulders[i].z-palms[i].z
    const vertical=Math.sqrt(Math.max(.0001,limit*limit-dx*dx-dz*dz))
    y=Math.max(y,shoulders[i].y-vertical)
  }
  palms[0].y=palms[1].y=y
}
