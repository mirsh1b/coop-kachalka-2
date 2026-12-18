import * as T from 'three'
import type {Anchor,GameSettings,RoomState} from '../../shared/types/index'
import {Form, TAU, disposeObject, chrome, gold, ink, white, graphite} from './art'
import {arena, lettering, type Stage} from './architecture'
import {stationCargo} from './cargo-mount'
import {cargoBay,cargoFootprint,type CargoCircle} from './cargo-bay'
import {createCargoGuide} from './cargo-guide'
import {nearest} from '../player/movement'
import {attachStationLoads} from './station-loads'
import {createPressRackExtension} from './press-rack-extension'
import {shelfDeck,shelfOffset,type LiftContact} from './lift-scale'
import {station,deliveryCrate,teamBarHalf} from './stations'
import {restSign} from './rest-sign'
import {cardioLane} from './cardio-visual'
import {createRoomProgress,unlockedExercises} from '../../shared/rpg'
import {climate} from './sky'
import {createChallenge} from './challenge'
import {paintGround} from './shading'
import {serviceStyle} from './services'
import {starterWayfinding} from './starter-wayfinding'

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
  const accent=new T.PointLight(style.point,zone>=10?9:27,10,2)
  if(zone>=10)accent.position.set(-2.2,5.8,2.6)
  else accent.position.set(0,4.7,-2)
  if(interior||zone>=10)root.add(accent)

  const loads=attachStationLoads(root)
  const guards:CargoCircle[]=[]
  scene.userData.worldLoadCollision=guards
  const shelf: {model:T.Group,hardware?:T.Mesh,anchor:Anchor,wings:{circle:CargoCircle,base:number}[]}[]=[]
  const guide=anchors.some(a=>a.kind==='lift')?createCargoGuide():undefined
  if(guide)root.add(guide.object)
  const guideOrigin=new T.Vector3()
  const guideByAnchor=new Map<Anchor,LiftContact>()
  const restingBars:{id:number,mesh:T.Mesh,extension?:ReturnType<typeof createPressRackExtension>}[]=[]
  const service=serviceStyle(zone)
  const gate=anchors.find(a=>a.kind==='coop')
  const updateStage=createChallenge(root,zone,gate,s.floor)
  arena(s,zone,level)
  for(const a of anchors){
    if(zone===0&&a.kind==='exercise'&&!(available??[]).includes(+a.id)){
      deliveryCrate(s.structure,a)
      continue
    }
    if(a.kind!=='lift')station(s.structure,s.light,a,zone)
    let shaft:T.Mesh|undefined
    if(a.kind==='exercise'&&[4,5,6,12,13,17].includes(+a.id)){
      const b=new Form()
      if(+a.id===12)b.box(0,.68,.682,.665,.517,.059,0x343b57,0,-.183)
      else if(+a.id===13) b.rod([0,2,.341],[0,1.644,.341],.025,ink).rod([-.532,1.644,.341],[.532,1.644,.341],.043,chrome)
      else {
        const half=+a.id===17?teamBarHalf:1.013
        b.rod([-half,0,0],[half,0,0],.035,chrome)
        for(const d of [-1,1]){
          b.cyl(d*(half-.021),0,0,.066,.044,gold,undefined,10,Math.PI/2)
          b.cyl(d*(half-.50),0,0,.058,.044,graphite,undefined,10,Math.PI/2)
        }
      }
      const mesh=b.mesh()
      if(+a.id===12||+a.id===13) mesh.position.set(a.x,0,a.z)
      else mesh.position.set(a.x,+a.id===5?1.46:+a.id===6?.26:.94,a.z-.306)
      mesh.name='Снаряд на стойке '+a.id
      const extension=+a.id===4?createPressRackExtension():undefined
      if(extension){extension.root.position.set(a.x,0,a.z);root.add(extension.root)}
      restingBars.push({id:+a.id,mesh,extension})
      shaft=mesh
      root.add(mesh)
    }
    if(a.kind==='exercise')loads.add(a,shaft)
    if(a.kind==='lift') {
      const id=+a.id
      const {body:model,hardware,contact}=stationCargo(id)
      model.position.set(a.x,shelfDeck+contact.bottom,a.z+shelfOffset(id))
      root.add(model)
      if(hardware){hardware.position.copy(model.position);root.add(hardware)}
      cargoBay(s.structure,s.floor,a,contact,zone)
      const wings=cargoFootprint(a,contact).map(circle=>({circle,base:circle.radius}))
      for(const {circle} of wings)guards.push(circle)
      shelf.push({anchor:a,model,hardware,wings})
      guideByAnchor.set(a,contact)
    }
    if(a.kind==='shop') {
      const wall=service.variant==='street'?0xa43831:service.shell
      const z=service.variant==='street'?a.z:a.z+.254
      for(const d of [-1,1])s.structure.box(a.x+d*.67,2.117,z,.057,.414,.057,service.trim)
      s.structure.box(a.x,2.419,z,1.975,.48,.073,service.trim)
      lettering(root,'МАГАЗИН',a.x,2.419,z,1.908,.433,zone===10?ink:white,wall,0,.086)
    }else if(a.kind==='rest') {
      restSign(s.structure,root,a)
    }else if(a.kind==='portal') {
      s.structure.box(a.x,2.575,a.z,2.228,.525,.528,ink)
      lettering(root,'КАРТА МИРА',a.x,2.575,a.z,2.16,.504,white,ink,0,.547)
    }else if(a.kind==='contest') {
      for(const d of [-1,1]){
        s.structure.box(a.x+d*.814,1.077,a.z-.161,.048,2.129,.071,ink)
        s.structure.box(a.x+d*.814,.096,a.z-.161,.123,.192,.443,gold)
      }
      s.structure.box(a.x,2.315,a.z-.161,1.959,.488,.104,ink)
      lettering(root,'ТУРНИР',a.x,2.315,a.z-.161,1.9,.452,gold,ink,0,.121)
    }else if(a.kind==='cardio'){
      // The label belongs to the compact motor cover, not to an upright in
      // the lens path. Use the same transforms as the two running poses.
      for(let slot=0;slot<2;slot++){
        const lane=cardioLane(a,slot),lead=.743
        const x=lane.x+Math.sin(lane.yaw)*lead,z=lane.z+Math.cos(lane.yaw)*lead
        const fascia=new T.Group();fascia.position.set(x,.283,z);fascia.rotation.y=lane.yaw
        fascia.rotateX(-Math.PI/2)
        lettering(fascia,'КАРДИО',0,0,0,.643,.118,white,0x174841)
        root.add(fascia)
      }
    }else if(zone===1&&a.kind==='exercise'&&a.id==='1'){
      starterWayfinding(s.floor,a)
      const z=a.z-.168
      for(const d of [-1,1])s.structure.box(a.x+d*.439,1.091,z,.041,.593,.058,graphite)
      s.structure.box(a.x,1.407,z,1.09,.319,.071,0x52dcee)
      lettering(root,'СТАРТ',a.x,1.407,z,1.062,.297,white,0x086079,0,.083)
    }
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
  // Animated scenery owns its path transform. Establish a valid first pose
  // even when low quality or reduced effects disable all subsequent movement.
  for(const step of s.animate)step(0)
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
    update(dt:number,time:number,room:RoomState,training?:Anchor|null,localId?:string) {
      if(effects)for(const step of s.animate)step(time)
      const action=room.coop?.zone===zone?room.coop:null
      const engaged=action&&action.phase!=='invite'
      updateStage(dt,time,room,effects)
      const benchBars=scene.userData.playerBenchBars as {mainPress:boolean,mainRackY:number,mainOccupant?:string}|undefined
      for(const bar of restingBars) {
        if(bar.id===4&&benchBars){
          bar.mesh.visible=!benchBars.mainPress
          bar.mesh.position.y=benchBars.mainRackY
          bar.extension?.update(benchBars.mainRackY)
          continue
        }
        bar.mesh.visible=!(training?.kind==='exercise'&&+training.id===bar.id)
          && !room.players.some(p=>p.zone===zone && p.lastExercise===bar.id && room.now-p.lastRep<1350)
      }
      loads.update(dt,room,zone,training,localId,benchBars?.mainOccupant)
      const displayed=scene.userData.playerLiftDisplays as Set<number>|undefined
      for(const row of shelf){
        const id=+row.anchor.id
        const hasHolder=displayed?displayed.has(id):
          (training?.kind==='lift' && training.id===row.anchor.id)
          || room.players.some(p=>p.zone===zone && ((p.liftAttempt?.objectId===id && room.now<p.liftAttempt.expiresAt)
            || (p.lastObject===id && room.now-p.lastRep<1120)))
        row.model.visible=!hasHolder && !(engaged && action.objectId===id)
        if(row.hardware)row.hardware.visible=row.model.visible
        for(const {circle,base} of row.wings)circle.radius=row.model.visible?base:0
      }
      if(guide){
        const me=localId&&!training&&!engaged?room.players.find(p=>p.id===localId&&p.zone===zone&&p.pos.y<.26):undefined
        const pick=me?nearest(guideOrigin.set(me.pos.x,me.pos.y,me.pos.z),anchors):undefined
        const contact=pick?guideByAnchor.get(pick):undefined
        guide.sync(pick??undefined,contact,!!pick&&!!displayed?.has(+pick.id))
      }
    },
    dispose() {
      disposeObject(root)
      if(scene.userData.worldLoadCollision===guards)delete scene.userData.worldLoadCollision
      s.animate.length=0
      scene.fog=null
      scene.background=null
    }
  }
}

export function createWorld(scene:T.Scene,zone:number,anchors:Anchor[],initial?:RoomState|null) {
  let level=zone===0?(initial?.world.gymLevel??1):1
  let config:GameSettings|undefined
  let current=setup(scene,zone,anchors,level,zone===0?unlockedExercises(0,initial?.world??createRoomProgress()):undefined)
  return {
    settings(settings:GameSettings) {config=settings;current.settings(settings)},
    update(dt:number,time:number,room:RoomState,training?:Anchor|null,localId?:string) {
      if(zone===0&&room.world.gymLevel!==level){
        level=room.world.gymLevel
        current.dispose()
        current=setup(scene,zone,anchors,level,unlockedExercises(zone,room.world))
        if(config)current.settings(config)
      }
      current.update(dt,time,room,training,localId)
    },
    dispose(){current.dispose()}
  }
}
