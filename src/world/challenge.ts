import * as T from 'three'
import type {Anchor,RoomState} from '../../shared/types/index'
import {stage} from '../../shared/world/layout'
import {Form,PI,TAU,chrome,gold,ink,mint,white,disposeObject} from './art'
import {makeLift} from './lift'
import {cargoContact} from './shading'

function challengeSize(id:number) {
  if(id===60)return 4.6
  if(id>=49)return 3.85
  if(id>=38)return 3.62
  if(id>=25)return 3.34
  if(id>=22)return 2.63
  if(id===16)return 2.03
  if(id===15)return 1.77
  if(id<=8)return 1.02
  return 1.66
}

// Keep heads out of the cargo volume. The carrying camera looks towards +Z,
// the normal lift camera towards -Z. The handles stay on the authoritative rail.
function clearance(id:number) {
  if(id<0)return 1.34
  if(id===39||id===38||id===40||id===49||id===50)return 1.93
  if(id===60||id===56||id===59)return 2.04
  if(id===16)return .76
  if(id===15||id===46)return .55
  if(id<15)return .74
  return 1.23
}

function trolley() {
  const b=new Form()
  for(const x of [-.69,.69]) {
    b.box(x,.146,0,.21,.23,1.533,ink)
    b.rod([x,.234,-.529],[x,.958,-1.364],.065,chrome)
    b.box(x,.291,0,.312,.13,1.458,gold)
    for(const z of [-.52,.52])b.cyl(x,.151,z,.144,.237,0x3c4656,undefined,12,PI/2)
  }
  b.box(0,.334,0,1.783,.134,1.472,chrome)
  b.cyl(0,.708,0,.082,.802,chrome)
  for(let j=0;j<4;j++)b.cyl(0,.48+j*.144,0,.535,.136,j%2?ink:0x9d4544,undefined,16)
  const root=new T.Group()
  root.name='Платформа для толкания'
  root.add(b.mesh())
  return root
}

function grips() {
  const b=new Form()
  b.rod([-.92,0,0],[.92,0,0],.075,chrome)
  for(const x of [-.815,.815])b.cyl(x,0,0,.117,.072,gold,undefined,12,PI/2)
  for(const x of [-.62,.62]) {
    b.rod([x,0,-.33],[x,0,.33],.046,ink)
    for(const z of [-.33,.33])b.cyl(x,0,z,.06,.062,gold,undefined,10,0,PI/2)
  }
  return b.mesh()
}

function rollingLane() {
  const path=new Form()
  for(const x of [-1.946,1.946])for(let i=0;i<8;i++){
    path.box(x,.062,.322+i*.717,.087,.033,.415,gold)
  }
  for(const z of [1.341,2.597,3.853])for(const i of [-1,1]){
    path.box(i*.261,.061,z,.697,.035,.126,white,.589*i)
  }
  path.ring(0,.076,6,1.906,.079,mint,PI/2,0,40)
  path.ring(0,.081,6,1.67,.034,white,PI/2,0,40)
  return path.mesh(false,false)
}

export function createChallenge(root:T.Group,zone:number,gate:Anchor|undefined) {
  const lift=new T.Group()
  lift.name='Совместный подъём'
  const handles=grips()
  const shadow=cargoContact()
  const tines=new Form()
  for(const x of [-.478,.478]) {
    tines.box(x,0,.514,.089,.118,1.1,ink)
    tines.box(x,.061,.478,.047,.01,.937,gold)
  }
  const forks=tines.mesh()
  const base=new Form()
  base.box(0,.051,0,2.264,.095,1.117,ink)
  base.box(0,.113,0,2.32,.031,1.156,chrome)
  for(const z of [-.563,.563]){
    base.box(0,.067,z,1.937,.044,.023,gold)
    for(const x of [-1.035,1.035])base.box(x,.058,z,.115,.047,.028,white)
  }
  const platform=base.mesh()
  const lane=rollingLane()
  lane.position.set(stage.x,0,stage.z)
  const meter=new T.Mesh(new T.RingGeometry(2.28,2.372,96,1,-PI/2,TAU),
    new T.MeshBasicMaterial({color:mint,side:T.DoubleSide}))
  meter.rotation.x=-PI/2
  meter.position.set(stage.x,.066,stage.z)
  lift.add(handles,forks,platform,lane,meter,shadow)
  root.add(lift)
  let active=0, cargo:T.Group|undefined,clouds:T.Object3D|undefined,liftHeight=0,shift=0
  const resting=gate ? +gate.id : 0
  const change=(id:number)=>{
    if(cargo)disposeObject(cargo)
    active=id
    cargo=id===-1?trolley():id?makeLift(id,challengeSize(id)):undefined
    clouds=cargo?.getObjectByName('Облака')
    if(cargo) {
      cargo.position.set(stage.x,(cargo.userData.halfHeight??0)+.054,stage.z)
      const size=new T.Box3().setFromObject(cargo).getSize(new T.Vector3())
      shadow.scale.set(size.x*.685,1,size.z*.756)
      shadow.position.set(stage.x,.024,stage.z)
      lift.add(cargo)
    }
    lift.visible=!!cargo
    handles.visible=forks.visible=platform.visible=lane.visible=meter.visible=false
    liftHeight=0;shift=0
  }
  change(resting)
  return (dt:number,time:number,room:RoomState,effects:boolean)=>{
    const action=room.coop?.zone===zone?room.coop:null
    const engaged=action&&action.phase!=='invite'&&action.kind!=='marathon'&&action.kind!=='contest'
    const push=engaged&&action.kind==='push'
    const id=push?-1:engaged&&action.objectId?action.objectId:resting
    if(id!==active)change(id)
    if(!cargo)return
    const progress=engaged ? T.MathUtils.clamp(action.progress,0,1):0
    const moving=engaged && (action.kind==='carry'||action.kind==='push')
    const z=stage.z+(moving?progress*(stage.endZ-stage.z):0)
    const desired=engaged?push?.96:moving?1.14:.78+1.25*progress:0
    liftHeight=T.MathUtils.damp(liftHeight,desired,12,dt)
    shift=T.MathUtils.damp(shift,engaged?(moving?1:-1)*clearance(id):0,8.5,dt)
    handles.visible=!!engaged
    forks.visible=platform.visible=!!engaged&&!push
    handles.position.set(stage.x,liftHeight,z)
    forks.position.copy(handles.position)
    forks.rotation.y=shift<0?PI:0
    forks.scale.z=Math.max(.001,Math.abs(shift))
    platform.position.set(stage.x,liftHeight,z+shift)
    platform.scale.x=id===16?.865:id===15?.628:id===46?.647:id===39?.499:id<=14?.65:1
    platform.scale.z=id===39?1.801:id===29||id===34?.826:1
    lane.visible=!!moving
    meter.visible=!!engaged&&progress>0&&!moving
    if(meter.visible)meter.geometry.setDrawRange(0,6*Math.floor(progress*96))
    const y=push?0:(cargo.userData.halfHeight+liftHeight+(engaged?.133:.035))
    cargo.position.set(stage.x,y,z+shift)
    shadow.position.z=z+shift
    shadow.rotation.y=cargo.rotation.y
    shadow.material.opacity=push?1:Math.max(.25,1-liftHeight*.33)
    cargo.rotation.y=id>=49&&id!==55?time*.163:engaged||!effects?0:Math.sin(time*.53)*.162
    if(clouds)clouds.rotation.y=time*.089
  }
}

