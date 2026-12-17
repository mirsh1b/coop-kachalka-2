/** Metres to a bare skull on a level floor; equipment is not part of stature.
 * This module is presentation-only and is never imported by the server. */
export const BARE_START=1.874
export const BARE_FIVE=2.150
export const BARE_END=3
export const FINAL_VISUAL_LEVEL=92
const knee=5
const joinSlope=.003
const clamp=(n:number,lo:number,hi:number)=>Math.min(hi,Math.max(lo,n))
export const levelFraction=(level:number,xp:number,next:number)=>
  clamp(Number.isFinite(level)?level:1,1,100)+
    (next>0&&Number.isFinite(xp)?clamp(xp/next,0,.999999):0)
export function targetStature(progress:number){
  const level=clamp(Number.isFinite(progress)?progress:1,1,FINAL_VISUAL_LEVEL)
  if(level<=knee){
    const t=(level-1)/(knee-1)
    return BARE_START+(BARE_FIVE-BARE_START)*(2*t-t*t)+joinSlope*(knee-1)*t*t*(t-1)
  }
  const span=FINAL_VISUAL_LEVEL-knee,t=(level-knee)/span
  return BARE_FIVE+joinSlope*span*t+(BARE_END-BARE_FIVE-joinSlope*span)*Math.pow(t,2.24)
}
export type Physique={progress:number;sportTop?:boolean}
export function physiqueProportions(extra:number,legs:number,chest:number){
  const factor=clamp(extra/(BARE_END-BARE_START),0,1)
  const headScale=1+factor*.22
  const headRise=(headScale-1)*.236
  const legRise=(extra-headRise)*(.522+.055*(legs-chest))
  return {factor,headScale,legRise,torsoRise:extra-legRise-headRise}
}
