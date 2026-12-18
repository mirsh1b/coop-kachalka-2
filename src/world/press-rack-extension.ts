import {Group} from 'three'
import {Form,chrome,graphite,gold} from './art'

/** Adjustable upper rack collars, only visible when the support is extended.
 * Both support towers remain on the existing bench footprint. */
export function createPressRackExtension(){
  const root=new Group()
  const stems:Group[]=[],hooks:Group[]=[]
  for(const x of [-.646,.646]){
    const stem=new Group(),hook=new Group()
    const base=new Form(),head=new Form()
    base.box(0,.5,0,.053,1,.038,chrome)
    for(let i=1;i<=5;i++)base.box(0,i/6,.020,.013,.024,.004,graphite)
    head.box(0,-.070,0,.077,.118,.074,graphite)
    head.box(0,-.054,.111,.114,.036,.235,chrome)
    head.box(0,-.015,.207,.110,.062,.025,gold)
    stem.add(base.mesh());hook.add(head.mesh())
    stem.position.set(x,.828,-.443);hook.position.set(x,.94,-.443)
    root.add(stem,hook);stems.push(stem);hooks.push(hook)
  }
  root.name='Регулировка упоров жима'
  root.visible=false
  return {root,update(y:number){
    root.visible=y>.949
    if(!root.visible)return
    for(let i=0;i<2;i++){stems[i].scale.y=y-.828;hooks[i].position.y=y}
  }}
}
