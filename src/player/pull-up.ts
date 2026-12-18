import {Vector3} from 'three'

/** Same local datum as the authored pull-up rail. The bare steel is Ø84 mm;
 * the two red grip sleeves are Ø96 mm and extend .152 m about ±.41. */
export const pullupRail = {height:2.24, sleeveRadius:.048, gripCenter:.41, sleeveHalf:.152} as const
export type PullupRailTarget={x:number;y:number;z:number;yaw:number}
export type PullupReach={
  shoulderX:number; torsoRise:number; headScale:number; chinBase:number
  armLength:number; legLength:number; stance:number; statureFactor:number
}
type Position=Pick<PullupRailTarget,'x'|'y'|'z'>
type PullupPose={
  hip:Vector3; pitch:number; head:number; twist:number; roll:number; heel:number
  hands:Vector3[]; feet:Vector3[]; toe:number[]
}
const clamp01=(x:number)=>Math.min(1,Math.max(0,x))
const smooth=(x:number)=>{x=clamp01(x);return x*x*(3-2*x)}
export function pullupEffort(phase:number){
  const p=clamp01(Number.isFinite(phase)?phase:0)
  // Establish the hang, pull, pause with chin above the rail, lower.
  return p<=.43?smooth((p-.055)/.375):1-smooth((p-.62)/.36)
}
export const pullupGripSpan=(statureFactor:number)=>pullupRail.gripCenter+.087*clamp01(statureFactor)
export const pullupMountApproach=(distance:number,angle:number)=>
  smooth((.40-distance)/.31)*smooth((.97-Math.abs(angle))/.81)

export function pullupRailInActor(out:Vector3, rail:PullupRailTarget, origin:Position, yaw:number){
  const x=rail.x-origin.x,z=rail.z-origin.z,co=Math.cos(yaw),si=Math.sin(yaw)
  return out.set(x*co-z*si,rail.y+pullupRail.height-origin.y,x*si+z*co)
}

const neutralRail=new Vector3(0,pullupRail.height,0)

/** Reach is measured on the actual avatar skeleton, not an overall player scale.
 * A long athlete bends at the knees below the same physical bar. Grip centres
 * stay on the sleeves, and the hip travel adapts to reach and actual chin height. */
export function posePullup(out:PullupPose,r:PullupReach,phase:number,rail:Vector3=neutralRail,relativeYaw=0){
  const u=pullupEffort(phase),f=clamp01(r.statureFactor),span=pullupGripSpan(f)
  const pitchLow=-.077,pitchHigh=.075,headTop=-.089
  const backLow=-.249-.019*f,backHigh=-.352-.023*f
  const shoulderY=.506+r.torsoRise*.855
  // Nearly full extension in the bottom pose; leave a small, natural elbow softening.
  const shoulderZ=backLow+Math.sin(pitchLow)*shoulderY
  const dx=span-r.shoulderX
  const length=r.armLength*.983
  const vertical=Math.sqrt(Math.max(.038,length*length-dx*dx-shoulderZ*shoulderZ))
  const bottom=rail.y-vertical-Math.cos(pitchLow)*shoulderY
  // The base of the skull is the chin datum, not the centre of the head or its hair.
  const chinOffset=Math.cos(pitchHigh)*(.789+r.torsoRise)-Math.cos(pitchHigh+headTop)*r.chinBase*r.headScale
  const chinTarget=rail.y+.063-chinOffset
  const shouldersStayUnder=rail.y-.014-Math.cos(pitchHigh)*shoulderY
  const top=Math.max(bottom+.12,Math.min(chinTarget,shouldersStayUnder))
  const lift=top-bottom
  const lowFoot=Math.max(.195,bottom-.78*r.legLength)
  const legTuck=clamp01((.78*r.legLength-bottom+.195)/.97)
  out.hip.set(rail.x,bottom+lift*u,rail.z+backLow+(backHigh-backLow)*u)
  out.pitch=pitchLow+(pitchHigh-pitchLow)*u
  out.head=-.118+(headTop+.118)*u
  out.twist=out.roll=0;out.heel=.10+.09*legTuck
  const co=Math.cos(relativeYaw),si=Math.sin(relativeYaw)
  for(let i=0;i<2;i++){
    const sign=i?1:-1
    out.hands[i].set(rail.x+sign*span*co,rail.y,rail.z-sign*span*si)
    // Soft knees and weighted heels. The deeper tuck is only needed on a short
    // rail with long legs; even the lowest sneaker silhouette clears the floor.
    out.feet[i].set(rail.x+sign*r.stance*(.89-.12*legTuck),
      lowFoot+lift*u*(.85-.15*legTuck)+sign*.013,
      out.hip.z-.211-.375*legTuck-.035*u+sign*.027)
    out.toe[i]=sign*.035
  }
}
