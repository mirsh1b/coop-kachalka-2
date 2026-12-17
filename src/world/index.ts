import * as T from 'three'
import type {Anchor,GameSettings,RoomState} from '../../shared/types/index'
import {Form, TAU, disposeObject, chrome, gold, ink, white} from './art'
import {arena, lettering, type Stage} from './architecture'
import {dumbbell,makeLift} from './lift'
import {station,deliveryCrate} from './stations'
import {createRoomProgress,unlockedExercises} from '../../shared/rpg'
import {climate} from './sky'
import {createChallenge} from './challenge'
import {paintGround} from './shading'

function setup(scene:T.Scene,zone:number,anchors:Anchor[],level:number,available?:number[]) {
  const root=new T.Group()
  root.name='Арена '+zone
  const s:Stage={structure:new Form(),floor:new Form(),light:new Form(),decor:root,animate:[]}
  const interior=[0,1,3,4].includes(zone)
  const style=climate(zone)
  const sky=style.horizon
  scene.background=new T.Color(sky)
  scene.fog=new T.Fog(sky,zone===1?18:zone>=11?39:19,zone===1?56:zone>=11?116:72)
  const hemi=new T.HemisphereLight(style.top,style.ground,style.shaft)
  const sun=new T.DirectionalLight(style.key,style.power)
  sun.position.set(...style.angle)
  sun.castShadow=true
  sun.shadow.mapSize.set(1024,1024)
  Object.assign(sun.shadow.camera,{left:-16,right:16,top:16,bottom:-16,near:.25,far:48})
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.bias=-.00038
  sun.shadow.normalBias=.018
  sun.shadow.radius=2
  const rim=new T.DirectionalLight(style.rim,.84)
  rim.position.set(6,5,-12)
  root.add(hemi,sun,rim)
  const accent=new T.PointLight(style.point,27,10,2)
  accent.position.set(0,4.7,-2)
  if(interior||zone>=10)root.add(accent)

  const shelf: {model:T.Group,anchor:Anchor,y:number}[]=[]
  const restingBars:{id:number,mesh:T.Mesh}[]=[]
  const gate=anchors.find(a=>a.kind==='coop')
  const updateStage=createChallenge(root,zone,gate)
  arena(s,zone,level)
  for(const a of anchors){
    if(zone===0&&a.kind==='exercise'&&!(available??[]).includes(+a.id)){
      deliveryCrate(s.structure,a)
      continue
    }
    station(s.structure,s.light,a,zone)
    if(a.kind==='exercise'&&[4,5,6,12,13,17].includes(+a.id)){
      const b=new Form()
      if(+a.id===12)b.box(0,.68,.682,.665,.517,.059,0x343b57,0,-.183)
      else if(+a.id===13) b.rod([0,2,.341],[0,1.644,.341],.025,ink).rod([-.532,1.644,.341],[.532,1.644,.341],.043,chrome)
      else dumbbell(b,+a.id===17?1.38:1,true,0xb53f45)
      const mesh=b.mesh()
      if(+a.id===12||+a.id===13) mesh.position.set(a.x,0,a.z)
      else mesh.position.set(a.x,+a.id===5?1.46:+a.id===6?.26:.94,a.z-.306)
      mesh.name='Снаряд на стойке '+a.id
      restingBars.push({id:+a.id,mesh})
      root.add(mesh)
    }
    if(a.kind==='lift') {
      const id=+a.id
      const model=makeLift(id,id<=8?.68:1.27)
      const y=.576+model.userData.halfHeight
      model.position.set(a.x,y,a.z)
      root.add(model)
      shelf.push({anchor:a,model,y})
    }
    if(a.kind==='shop')lettering(root,'МАГАЗИН',a.x,2.435,a.z,1.908,.433,white,0xa43831)
    if(a.kind==='portal')lettering(root,'КАРТА МИРА',a.x,2.575,a.z+.27,2.16,.504,white,ink)
    if(a.kind==='contest')lettering(root,'ТУРНИР',a.x,2.315,a.z,1.9,.452,gold,ink)
  }
  const rotor=new Form()
  for(let i=0;i<6;i++) {
    const a=TAU*i/6
    rotor.box(.722*Math.sin(a),.722*Math.cos(a),0,.085,.112,.085,0x82fadb,0,0,-a)
  }
  const portal=anchors.find(a=>a.kind==='portal')
  if(portal){
    const ring=rotor.mesh(false,false)
    ring.position.set(portal.x,1.202,portal.z+.103)
    root.add(ring)
    s.animate.push(t=>ring.rotation.z=t*.49)
  }
  const floor=s.floor.mesh(false)
  const body=s.structure.mesh()
  const luminous=s.light.mesh(false,false)
  root.add(floor,body,luminous,paintGround(zone,anchors))
  scene.add(root)
  let effects=true
  return {
    settings(settings:GameSettings) {
      sun.castShadow=settings.quality!=='low'
      accent.visible=settings.quality!=='low'
      effects=settings.effects&&settings.quality!=='low'
    },
    update(dt:number,time:number,room:RoomState,training?:Anchor|null) {
      if(effects)for(const step of s.animate)step(time)
      const action=room.coop?.zone===zone?room.coop:null
      const engaged=action&&action.phase!=='invite'
      updateStage(dt,time,room,effects)
      for(const bar of restingBars) {
        bar.mesh.visible=!(training?.kind==='exercise'&&+training.id===bar.id)
          && !room.players.some(p=>p.zone===zone && p.lastExercise===bar.id && room.now-p.lastRep<1350)
      }
      for(const row of shelf){
        row.model.visible=!(training?.kind==='lift' && training.id===row.anchor.id)
          && !(engaged && action.objectId===+row.anchor.id)
          && !room.players.some(p=>p.zone===zone && p.lastObject===+row.anchor.id && room.now-p.lastRep<1120)
        if(effects){
          row.model.position.y=row.y+.046*Math.sin(time*1.94+row.anchor.x)
          row.model.rotation.y=-.49+Math.sin(time*.743+row.anchor.z)*.35
        }
      }
    },
    dispose() {
      disposeObject(root)
      s.animate.length=0
      scene.fog=null
      scene.background=null
    }
  }
}

export function createWorld(scene:T.Scene,zone:number,anchors:Anchor[]) {
  let level=1
  let config:GameSettings|undefined
  let current=setup(scene,zone,anchors,level,zone===0?unlockedExercises(0,createRoomProgress()):undefined)
  return {
    settings(settings:GameSettings) {config=settings;current.settings(settings)},
    update(dt:number,time:number,room:RoomState,training?:Anchor|null) {
      if(zone===0&&room.world.gymLevel!==level){
        level=room.world.gymLevel
        current.dispose()
        current=setup(scene,zone,anchors,level,unlockedExercises(zone,room.world))
        if(config)current.settings(config)
      }
      current.update(dt,time,room,training)
    },
    dispose(){current.dispose()}
  }
}
