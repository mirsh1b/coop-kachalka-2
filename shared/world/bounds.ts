/** Two late open arenas have a playable outer promenade. Older maps stay
 * exactly square; all stage rails and interaction anchors are unchanged. */
export function arenaWalkRadius(zone:number){
  return zone===11?15.8:zone===12?17.45:0
}

export function constrainArenaXZ<T extends {x:number;z:number}>(point:T,zone:number):T{
  const limit=arenaWalkRadius(zone)
  if(limit>0){
    const d2=point.x*point.x+point.z*point.z
    if(d2>limit*limit){
      const f=limit/Math.sqrt(d2);point.x*=f;point.z*=f
    }
  }else{
    point.x=Math.max(-11,Math.min(11,point.x))
    point.z=Math.max(-11,Math.min(11,point.z))
  }
  return point
}
