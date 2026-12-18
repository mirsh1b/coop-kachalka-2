import {Form, ink} from './art'
import {shelfOffset,type LiftContact} from './lift-scale'
import type {Anchor} from '../../shared/types'

/** One reusable floor guide: it lights up only at the local player's current
 * pickup prompt. The marks are the real start point of the existing pose,
 * not another collider or a second interaction. */
export function createCargoGuide(){
  const geometry=new Form()
  const rubber=0x29383c, light=0xffd98b, edge=0x5c632e
  for(const side of [-1,1]){
    const x=side*.156
    geometry.at(x,0,0,m=>{
      m.cushion(0,.017,.021,.125,.012,.337,ink)
      m.cushion(0,.023,.029,.109,.012,.270,rubber)
      for(const z of [-.097,.113])m.box(0,.031,z,.088,.006,.027,light)
      m.box(side*.055,.031,.024,.018,.006,.144,edge)
    },-.112*side)
    geometry.box(side*.076,.025,.299,.173,.011,.034,light,side*.70)
  }
  const object=geometry.mesh(false,false)
  object.name='Подсказка положения для хвата'
  object.visible=false
  return {
    object,
    sync(anchor:Anchor|undefined,contact:LiftContact|undefined,busy:boolean){
      object.visible=!!anchor&&!!contact&&!busy
      if(!anchor||!contact||busy)return
      object.position.set(anchor.x,.014,anchor.z+shelfOffset(+anchor.id)-contact.lip-contact.reach)
      object.rotation.y=anchor.yaw
    }
  }
}
