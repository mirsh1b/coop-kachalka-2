import {MUSCLES} from './catalog'
import type {Muscle} from './types'

type Body=Record<Muscle,number>
const physical=['arms','legs','chest','back'] as const
const total=(v:Body)=>MUSCLES.reduce((s,k)=>s+v[k],0)

/** Old, asymmetric body profiles are alternative baselines, never add their limbs.
 * Post-migration training belongs to both. Reconstruct the one earned increment
 * from the original leading profile; repeated reads/rejoins do not mint progress. */
export function trainedLegacy(base:Body,profiles:readonly Body[]):Body[]{
  if(!profiles.length)return []
  const seed=profiles.reduce((a,b)=>total(a)>=total(b)?a:b)
  const delta=physical.map(k=>Math.max(0,base[k]-seed[k]))
  return profiles.map(profile=>{
    const out={...profile};physical.forEach((k,i)=>{out[k]=Math.min(1e30,out[k]+delta[i])});return out
  })
}
