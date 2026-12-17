import type {Anchor} from '../../shared/types'
import {Form,PI,graphite,ink,chrome,type Tint} from './art'
import {bottle} from './lift'

const seatDistance=.47
/** Separate shoulder space without extending the interaction circle. Both sit
 * along the original axis and look away from the narrow central backrest. */
export function restSeat(a:Pick<Anchor,'x'|'z'|'yaw'>,slot:number){
  const offset=(slot===0?1:-1)*seatDistance
  return {x:a.x+Math.sin(a.yaw)*offset,z:a.z+Math.cos(a.yaw)*offset,yaw:a.yaw+(slot===0?0:PI)}
}

/** A two-sided club bench inside the existing scenery footprint, shared by
 * the old timber hall and the upholstered architectural variants. */
export function restBench(m:Form,shell:Tint,trim:Tint,wood=false){
  for(const z of [-.40,.40]) for(const x of [-.58,.58]) {
    m.box(x,.193,z,.091,.368,.087,graphite)
    m.box(x,.043,z,.205,.086,.146,ink)
  }
  m.box(0,.333,0,1.52,.123,.87,shell)
  m.box(0,.546,0,1.555,.613,.086,shell)
  for(const dir of [-1,1]){
    const z=dir*(seatDistance-.046)
    if(wood){
      // Oiled slats with bright cut edges, the familiar old basement bench.
      for(let i=-1;i<=1;i++){
        const p=z+i*.132
        m.box(0,.432,p,1.632,.056,.124,i===0?trim:shell)
        m.box(0,.462,p+dir*.054,1.574,.005,.009,0xb87c51)
      }
      for(const y of [.629,.766])m.box(0,y,dir*.061,1.555,.108,.059,y>.7?trim:shell)
      for(const x of [-.61,.61])m.cyl(x,.767,dir*.091,.025,.018,chrome,undefined,8,PI/2)
    }else{
      m.cushion(0,.407,z,1.62,.152,.398,trim)
      m.cushion(0,.683,dir*.065,1.53,.37,.11,trim)
      for(const x of [-.649,.649])m.box(x,.679,dir*.124,.011,.273,.008,shell)
    }
  }
  m.box(-.622,.892,0,.298,.05,.195,wood?0x865640:shell)
  m.at(-.672,.917,0,b=>bottle(b,.25))
}
