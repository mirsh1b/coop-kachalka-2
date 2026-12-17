import * as T from 'three'
import {createWorld} from '../../src/world'
import {gameContext} from '../../src/core/graphics'
import {makeLift} from '../../src/world/lift'
import {disposeObject} from '../../src/world/art'
import {layout} from '../../shared/world/layout'
import {createRoomProgress} from '../../shared/rpg'
import type {RoomState} from '../../shared/types'

interface Frame {zone?:number;level?:number;start?:number;phase?:'countdown'|'divine'|'won'|'carry'|'push'}
const canvas=document.createElement('canvas')
const context=gameContext(canvas)
if(!context)throw new Error('Включите WebGL 2')
const renderer=new T.WebGLRenderer({canvas,context})
document.body.appendChild(renderer.domElement)
renderer.setSize(1280,720)
renderer.shadowMap.enabled=true
renderer.shadowMap.type=T.PCFSoftShadowMap
const scene=new T.Scene()
const camera=new T.PerspectiveCamera(54,16/9,.05,160)
function snapshot({zone=1,level=1,start,phase}:Frame) {
  let world:ReturnType<typeof createWorld>|undefined
  if(start){
    const hemi=new T.HemisphereLight(0xfffafa,0x9092a3,1.98)
    const light=new T.DirectionalLight(0xfff8dd,2.1)
    light.position.set(-5,12,9)
    scene.add(hemi,light)
    scene.background=new T.Color(0x29354a)
    for(let i=0;i<15;i++){
      const item=makeLift(start+i,1.73)
      item.position.set(2.16*(i%5-2),2*(1-Math.floor(i/5)),0)
      item.rotation.set(.21,-.37,.02)
      scene.add(item)
    }
    camera.position.set(0,0,6.34);camera.lookAt(0,0,0)
  }else{
    const state:RoomState={world:createRoomProgress(),players:[],coop:null,code:'QA',tick:0,now:0,started:false}
    state.world.gymLevel=level
    world=createWorld(scene,zone,layout(zone),state)
    if(phase){
      const moving=phase==='carry'||phase==='push'
      state.coop={
        zone,kind:moving?phase:'earth',phase:moving?'active':phase,objectId:moving?0:60,hostId:'a',
        startsAt:10,expiresAt:31000,progress:moving?.45:phase==='countdown'?0:phase==='divine'?.65:1,
        target:5,sync:4,reps:{a:4,b:4},lastRep:{a:20,b:20},contestId:moving?phase==='carry'?4:5:0,
        scores:[],origins:{}
      }
      if(moving){camera.position.set(-2.2,3,-4.7);camera.lookAt(0,1.08,1.2)}
      else {camera.position.set(-.33,.95,8.35);camera.lookAt(0,2.033,-2)}
    }else{
      camera.position.set(-2.39,3.29,8.49)
      camera.lookAt(0,1.44,-2)
    }
    world.update(1,2.15,state)
  }
  renderer.render(scene,camera)
  const image=renderer.domElement.toDataURL('image/png').split(',')[1]
  const {calls:draws,triangles}=renderer.info.render
  if(world)world.dispose()
  else{
    for(const node of [...scene.children])disposeObject(node)
    scene.background=null
  }
  renderer.renderLists.dispose()
  const error=renderer.getContext().getError()
  if(error)throw new Error('WebGL '+error)
  return {image,draws,triangles,after:{children:scene.children.length,...renderer.info.memory}}
}

Object.assign(window,{worldShot:snapshot})
