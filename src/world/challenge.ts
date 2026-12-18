import * as T from 'three'
import type {Anchor,RoomState} from '../../shared/types/index'
import {stage} from '../../shared/world/layout'
import {Form,PI,TAU,chrome,gold,ink,mint,white,disposeObject} from './art'
import {makeLift} from './lift'
import {challengeSize,epicLift} from './lift-scale'
import {deepLift,lightDeepCargo,makeTether} from './deep-lift'
import {levelFraction,targetStature} from '../player/physique'
import {cargoContact} from './shading'
export {challengeSize} from './lift-scale'

// Keep heads out of the cargo volume. The carrying camera looks towards +Z,
// the normal lift camera towards -Z. The handles stay on the authoritative rail.
function clearance(id:number) {
  if(id===-2)return .794
  if(id===-1)return 1.34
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

// A tournament carry is independent of the current zone's challenge object.
function eventCrate() {
  const b=new Form()
  for(let i=0;i<5;i++){
    b.box(0,-.343+i*.172,0,1.357,.166,.881,i%2?0xa35e34:0xb77343)
  }
  for(const d of [-1,1]){
    b.box(0,d*.435,0,1.39,.09,.952,0x704739)
    for(const k of [-1,1]){
      b.box(k*.571,0,d*.441,.103,.974,.074,ink)
      b.box(d*.673,0,k*.369,.077,.937,.097,0x744429)
      for(const h of [-.358,.358])b.cyl(k*.571,h,d*.48,.029,.019,chrome,undefined,6,0,PI/2)
      b.box(k*.099,.146,d*.469,.288,.076,.033,gold,0,0,-k*.736)
    }
    b.box(0,0,d*.446,.638,.612,.029,ink)
    b.box(0,-.015,d*.467,.078,.358,.031,gold)
    b.box(0,-.211,d*.467,.326,.047,.03,white)
  }
  const root=new T.Group()
  root.name='Турнирный груз'
  root.userData.halfHeight=.487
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

function rollingLane(){
  const path=new Form()
  for(const d of [-1,1])for(let i=0;i<12;i++){
    // Each short interval is half a scene metre. Staging markings and the
    // landing target remain on the authoritative six-metre route.
    const x=d*2.315
    path.box(x,.043,.19+i*.50,i%2?.041:.078,.012,i%2?.125:.225,gold)
    if(i%2===0)path.box(x-d*.15,.044,.19+i*.50,.245,.014,.042,gold)
  }
  for(const z of [1.341,2.597,3.853])for(const i of [-1,1]){
    path.box(i*.261,.061,z,.697,.035,.126,white,.589*i)
  }
  path.ring(0,.076,6,1.906,.079,mint,PI/2,0,40)
  path.ring(0,.081,6,1.67,.034,white,PI/2,0,40)
  return path.mesh(false,false)
}

/** A suspended planet must not swallow a player walking into the prompt.
 * During the countdown it settles onto the same lifting rig as the other loads. */
function celestialFX(parent:T.Group,industrial=false) {
  const b=new Form()
  const outer=industrial?0xffdb94:0x89eafd, inner=industrial?0xeed4a6:0x82e0ff
  for(let i=0;i<16;i++){
    const a=TAU*i/16
    b.at(0,0,0,u=>{
      u.box(0,.134,1.368,.231,.047,.231,i%4?outer:gold,PI/4)
      u.cyl(0,.24,.944,.041,.403,inner,.008,5)
    },a)
  }
  for(const [h,r] of [[.078,1.683],[.413,.932],[.96,.572]]){
    b.ring(0,h,0,r,.028,industrial?0xf9e0ab:0xa7fbff,PI/2,0,40)
  }
  const flux=b.mesh(false,false)
  flux.name='Поле левитации'
  const rays=new Form()
  for(let i=0;i<36;i++){
    const a=i*TAU/36
    const l=i%3?.275:.673,r=2.61+l*.5
    rays.box(Math.cos(a)*r,Math.sin(a)*r,0,l,.062,.047,i%3?0xffe691:0xfff5df,0,0,a)
    if(i%3===0)rays.box(Math.cos(a)*(r+.56),Math.sin(a)*(r+.56),0,.135,.135,.064,gold,0,0,a+PI/4)
  }
  const halo=rays.mesh(false,false)
  halo.name='Солнечный венец'
  halo.visible=flux.visible=false
  parent.add(flux,halo)
  return {flux,halo}
}

function restingBed(floor:Form, zone:number, size:T.Vector3){
  const width=Math.max(.72,size.x*.5+.15),depth=Math.max(.51,size.z*.5+.09)
  const metal=zone<=2?0x494b47:0x49515c,stripe=zone<=2?0xc79b54:0xd7a747
  floor.at(stage.x,0,stage.z,b=>{
    // Upper surface exactly meets the bottom of the idle cargo. This is a
    // sunk loading bed, never a step or a new obstacle on the carry rail.
    b.cushion(0,.014,0,width*2,.042,depth*2,metal)
    for(const x of [-width+.075,width-.075]){
      b.box(x,.029,0,.066,.016,depth*1.92,ink)
      for(const z of [-depth+.09,depth-.09]) b.box(x,.036,z,.043,.008,.137,stripe)
    }
    for(const z of [-depth+.038,depth-.038])
      for(let i=-Math.floor(width/.25);i<=Math.floor(width/.25);i++){
        b.paint(i*.25,.0395,z,.112,i%2===0?.057:.033,i%2===0?stripe:chrome,0,-PI/2)
      }
  })
}

export function createChallenge(root:T.Group,zone:number,gate:Anchor|undefined,floor?:Form) {
  const lift=new T.Group()
  lift.name='Совместный подъём'
  const handles=grips()
  const shadow=cargoContact()
  const size=new T.Vector3()
  let cargoBottom=0,straddle=0,platformWidth=1,platformDepth=1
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
  platform.name='Несущая платформа'
  // The athlete still lifts on the authoritative rails. A narrow, braced
  // telescoping column transfers that motion to the taller cargo platform.
  const brace=new Form()
  for(const x of [-.365,.365]){
    brace.box(x,.46,0,.137,.92,.16,chrome)
    brace.box(x,.29,0,.21,.56,.206,ink)
    brace.box(x,.703,.087,.075,.233,.025,gold)
  }
  brace.rod([-.365,.12,0],[.365,.94,0],.055,gold,6)
  brace.rod([.365,.12,0],[-.365,.94,0],.055,ink,6)
  const riser=brace.mesh()
  riser.name='Телескопическая подъёмная опора'
  const lane=rollingLane()
  lane.position.set(stage.x,0,stage.z)
  const meter=new T.Mesh(new T.RingGeometry(2.28,2.372,96,1,-PI/2,TAU),
    new T.MeshBasicMaterial({color:mint,side:T.DoubleSide}))
  meter.rotation.x=-PI/2
  meter.position.set(stage.x,.066,stage.z)
  lift.add(handles,forks,platform,lane,meter,shadow,riser)
  const resting=gate ? +gate.id : 0
  const glow=epicLift(resting)?celestialFX(lift,zone<11):null
  const tether=deepLift(resting)?makeTether():undefined
  if(tether)lift.add(tether.root)
  root.add(lift)
  let active=0, cargo:T.Group|undefined,clouds:T.Object3D|undefined,liftHeight=0,shift=0
  let hover=0,spinTime=0,overheadDeck:number|undefined
  let returning=false,hadLoad=false,renderedBottom:number|undefined
  const change=(id:number)=>{
    if(cargo)disposeObject(cargo)
    active=id
    hover=!!epicLift(id)&&id===resting?1:0
    if(glow)glow.flux.visible=glow.halo.visible=false
    const deep=deepLift(id)
    cargo=id===-2?eventCrate():id===-1?trolley():id?makeLift(id,challengeSize(id)*(deep?.magnification??1)):undefined
    if(tether)tether.root.visible=false
    clouds=cargo?.getObjectByName('Облака')
    if(cargo) {
      if(deep){
        cargo.position.set(stage.x,deep.restY,-deep.distance)
        lightDeepCargo(cargo)
      }else cargo.position.set(stage.x,(cargo.userData.halfHeight??0)+.054,stage.z)
      // Measure the true transformed hull (not the rotated conservative
      // boxes of nested meshes); also keep the landing support under it.
      const bounds=new T.Box3().setFromObject(cargo,true)
      bounds.getSize(size)
      cargoBottom=deep?0:cargo.position.y-bounds.min.y
      straddle=size.z*.50+.545
      platformWidth=Math.max(.64,(size.x+.19)/2.32)
      platformDepth=Math.max(.66,(size.z+.14)/1.156)
      shadow.scale.set(size.x*.685/(deep?.magnification??1),1,size.z*.756/(deep?.magnification??1))
      shadow.position.set(stage.x,.024,stage.z)
      lift.add(cargo)
    }
    lift.visible=!!cargo
    riser.visible=handles.visible=forks.visible=platform.visible=lane.visible=meter.visible=false
    liftHeight=0;shift=0;overheadDeck=renderedBottom=undefined
    returning=hadLoad=false
  }
  change(resting)
  if(floor&&resting&&!epicLift(resting))restingBed(floor,zone,size)
  return (dt:number,time:number,room:RoomState,effects:boolean)=>{
    const action=room.coop?.zone===zone?room.coop:null
    const engaged=action&&action.phase!=='invite'&&action.kind!=='marathon'&&action.kind!=='contest'
    const push=engaged&&action.kind==='push'
    const cargoRun=engaged&&action.kind==='carry'&&action.objectId===0
    const id=push?-1:cargoRun?-2:engaged&&action.objectId?action.objectId:resting
    if(id!==active)change(id)
    if(!cargo)return
    const epic=epicLift(id)
    const deep=deepLift(id)
    const progress=engaged ? T.MathUtils.clamp(action.progress,0,1):0
    const moving=engaged && (action.kind==='carry'||action.kind==='push')
    const z=stage.z+(moving?progress*(stage.endZ-stage.z):0)
    const desired=engaged?push?.96:moving?1.14:.78+1.25*progress:0
    liftHeight=T.MathUtils.damp(liftHeight,desired,12,dt)
    lane.visible=!!moving
    meter.visible=!!engaged&&progress>0&&!moving
    if(meter.visible)meter.geometry.setDrawRange(0,6*Math.floor(progress*96))
    const radiant=id===60&&engaged&&(action.phase==='divine'||action.phase==='won')
    meter.material.color.setHex(radiant?gold:mint)
    // Resting and in-use cargo have identical dimensions. Idle is overhead
    // (walkable and nonblocking); the loaded platform travels behind the pair.
    if(epic)hover=T.MathUtils.damp(hover,engaged?0:1,7.25,dt)
    let clearDeck=epic?.approachDeck??1.812
    let buildClearance=0
    if(epic&&!deep||engaged&&!epic&&id>0){
      for(const player of room.players)if(player.online&&player.zone===zone){
        const stature=targetStature(levelFraction(player.level,player.xp,player.xpNext))
        // Late athletes shed none of their normal reach or width in a
        // beginner hall: move the payload's bed, not the athlete or rails.
        if(epic)clearDeck=Math.max(clearDeck,stature+.42)
        else buildClearance=Math.max(buildClearance,.40*T.MathUtils.smoothstep(stature,1.9,3.0))
      }
    }
    overheadDeck=overheadDeck===undefined?clearDeck:T.MathUtils.damp(overheadDeck,clearDeck,5.75,dt)
    const floatHeight=overheadDeck+(effects?.062*Math.cos(time*1.103):0)
    // The shallow angle on this especially broad shell needs more depth
    // for a late actor straightening up immediately after a released set.
    const wideShellStandoff=id===49&&epic?Math.max(0,overheadDeck-epic.approachDeck)*1.15:0
    const standOff=epic?.backstage??(id<0?clearance(id):Math.max(clearance(id),straddle+buildClearance))
    const desiredShift=engaged?(moving?1:-1)*(standOff+wideShellStandoff):0
    const aboveHandles=epic?.activeDeck??.133
    let bottom=epic?T.MathUtils.lerp(liftHeight+aboveHandles,floatHeight,hover):liftHeight+(engaged?.133:.035)
    // On release the tall athletes can still be standing at the rail. Lift
    // the local display clear before returning it across their lane; returning
    // diagonally could briefly sweep a low corner through a head.
    returning=!!(epic&&!deep&&!engaged&&(hadLoad||returning))
    if(returning&&renderedBottom!==undefined)bottom=T.MathUtils.damp(renderedBottom,floatHeight,9.75,dt)
    const clearToCross=bottom>=overheadDeck-.099
    if(!returning||clearToCross)shift=T.MathUtils.damp(shift,desiredShift,8.5,dt)
    if(returning&&clearToCross&&Math.abs(shift)<.012&&Math.abs(bottom-floatHeight)<.015)returning=false
    renderedBottom=bottom;hadLoad=!!engaged
    handles.visible=!!engaged
    forks.visible=platform.visible=!!engaged&&!push
    handles.position.set(stage.x,liftHeight,z)
    forks.position.copy(handles.position)
    forks.rotation.y=shift<0?PI:0
    forks.scale.z=Math.max(.001,Math.abs(shift))
    platform.position.set(stage.x,liftHeight,z+shift)
    platform.scale.x=id<0?.865:platformWidth
    platform.scale.z=id<0?1:platformDepth
    if(epic){
      const blend=1-hover
      platform.position.y=bottom-.130
      platform.scale.x=id===46?.84:id===41?1.41:1.08
      platform.scale.z=id===39?1.57:id===46?1.32:1
      // Top of the mast matches the slab; its foot travels with the fork.
      riser.visible=!!engaged&&blend>.025
      riser.position.set(stage.x,liftHeight,z+shift)
      riser.scale.set(1,Math.max(.02,bottom-liftHeight-.128),1)
    }
    if(deep){
      // The visible rise is driven by the same damped liftHeight as the
      // athletes' rail. The backdrop has no physics body or scoring hook.
      const offset=effects?.038*Math.cos(time*.7):0
      cargo.position.set(stage.x,deep.restY+liftHeight*deep.riseScale+offset,-deep.distance+shift*.12)
      tether?.sync(!!engaged&&hover<.97,stage.x,bottom,z+shift,cargo,effects,progress)
    }else cargo.position.set(stage.x,push?0:cargoBottom+bottom,z+shift)
    // Keep both devices looking at the same hemisphere; smooth sparse server timestamps.
    if(id>=49&&id!==55) {
      const now=room.now?room.now*.001:time
      spinTime=Math.abs(now-spinTime)>1?now:T.MathUtils.damp(spinTime+dt,now,5,dt)
      cargo.rotation.y=(spinTime*.163)%TAU
      if(clouds)clouds.rotation.y=(spinTime*.089)%TAU
    }else cargo.rotation.y=engaged||!effects?0:Math.sin(time*.53)*.162
    shadow.position.z=z+shift
    shadow.rotation.y=cargo.rotation.y
    shadow.material.opacity=push?1:Math.max(.25,1-bottom*.33)
    if(glow) {
      const {halo,flux}=glow
      flux.visible=effects&&!!epic&&hover>.07
      if(flux.visible){
        flux.position.set(stage.x,.01,z+shift)
        flux.scale.set(hover,hover*1.72,hover)
        flux.rotation.y=time*.663
      }
      halo.visible=effects&&!!radiant
      if(halo.visible){
        halo.position.copy(cargo.position)
        halo.position.z-=deep?2.45:.225
        halo.rotation.z=(spinTime*.196)%TAU
        halo.scale.setScalar((epic?epic.size/4.6:1)*(deep?deep.magnification*.81:1)*(1+.021*Math.sin(time*3.94)))
      }
    }
  }
}
