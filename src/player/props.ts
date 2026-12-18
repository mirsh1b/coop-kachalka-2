import { Group, MathUtils, Object3D, Scene, Vector3 } from 'three'
import { disposeObject, Form, chrome, gold, graphite } from '../world/art'
import { stationCargo } from '../world/cargo-mount'
import {createWeightVisual,type WeightKind} from '../world/load-appearance'
import { shelfDeck,shelfOffset } from '../world/lift-scale'
import { machine, teamLaneHalf } from '../world/stations'
import type { Avatar } from './avatar'
import type { Anchor } from '../../shared/types'
import type { Cue } from './pose'
import {pressBench} from './bench-press'
import {createPressRackExtension} from '../world/press-rack-extension'

const handCenter=new Vector3()
/** One cached prop and one optional twin of a single-user machine per player.
 * The room retains ownership of its rack and shared platform. */
export class Props {
  private weight?:Group
  private equipmentKey=''
  private loads:ReturnType<typeof createWeightVisual>[]=[]
  private rigLoad=new Group()
  private loadBasis={base:0,step:0}
  private weightId=-1
  private home=new Vector3()
  private halfY=0
  private hullWidth=0
  private splitLift=false
  private lip=0
  private pivot=.576
  private span=.205
  private reach=.47
  private rig?:Group
  private prepare(id:number){
    if(id===this.weightId)return
    if(this.rig)disposeObject(this.rig)
    const {body,hardware,contact}=stationCargo(id)
    this.weight=body;this.weightId=id;this.splitLift=false
    this.rig=new Group();this.rig.name='Предмет в движении '+id;this.rig.add(body)
    this.halfY=contact.bottom;this.hullWidth=contact.size.x;this.pivot=contact.pivot;this.lip=contact.lip
    this.span=contact.span
    this.reach=contact.reach
    if(hardware)this.rig.add(hardware)
    this.rig.visible=false;this.scene.add(this.rig)
  }
  private twin?:Object3D
  private twinId=-1
  private twinStack?:ReturnType<typeof createWeightVisual>
  private twinBenchShaft?:Object3D
  private twinBenchExtension?:ReturnType<typeof createPressRackExtension>
  private twinBenchPlates?:ReturnType<typeof createWeightVisual>
  private pressTwin=false
  private pressTwinSpacing=0
  private starboard=false
  pairCenter?:number
  constructor(private scene:Scene){this.rigLoad.visible=false;this.rigLoad.name='Оснастка спортсмена';scene.add(this.rigLoad)}
  private equipment(avatar:Avatar,c:Cue,dt:number){
    const ex=c.exercise,kg=c.stationKg||0
    const dual=ex===1||ex===2||ex===3||ex===14||ex===15,bar=ex===4||ex===5||ex===6||ex===17
    if(!kg||(!dual&&!bar)||(ex===4&&c.benchTarget&&!avatar.holdingBenchBar)){this.rigLoad.visible=false;return}
    const kind:WeightKind=ex===1?'dial':dual?'hand':'bar',side=(c.link===1?-1:c.link===-1?1:0) as -1|0|1
    const key=kind+'|'+ex+'|'+side
    if(this.equipmentKey!==key){
      for(const visual of this.loads)visual.dispose()
      this.loads.length=0;this.equipmentKey=key
      for(let i=0;i<(dual?2:1);i++){
        const visual=createWeightVisual(kind,{side:bar?side:0,label:!dual||i===0,
          start:bar?(ex===17?(side?teamLaneHalf-.36:.27):ex===4?.639:.49):.091,
          radius:bar?(ex===17?.148:ex===4?.214:.184):.096})
        this.loads.push(visual);this.rigLoad.add(visual.root)
      }
    }
    this.rigLoad.visible=true;this.rigLoad.userData.station=ex;this.rigLoad.userData.owner=c.owner
    this.rigLoad.position.copy(avatar.root.position)
    this.rigLoad.quaternion.copy(avatar.root.quaternion)
    const p=avatar.pose,[a,b]=p.hands
    this.loadBasis.base=c.ratedKg||kg;this.loadBasis.step=c.loadStep||this.loadBasis.base*.5
    for(const [i,v] of this.loads.entries()){
      v.update(kg,this.loadBasis.base,dt,0,c.owner||'',this.loadBasis)
      if(dual){
        v.root.position.copy(p.hands[i])
        if(ex===1){
          v.root.scale.setScalar(.168)
          v.root.position.y+=.018;v.root.position.z+=.049
          v.root.rotation.set(0,i?-.20:.20,0)
        }else{
          v.root.scale.setScalar(1)
          // Both hand rigs use the actual posed wrist orientation. Hammer curls
          // turn their plates vertically, without turning a second fake shaft.
          v.root.rotation.set(avatar.handTilt[i],0,ex===3?Math.PI/2:0,'XYZ')
        }
      }else {
        v.root.position.lerpVectors(a,b,.5)
        v.root.scale.setScalar(1);v.root.rotation.set(0,0,0)
      }
    }
  }
  /** Only the guest moves to the second lane when two athletes use the same station. */
  place(position:Vector3,a:Anchor,c:Cue,slot:number,shared:boolean,lateBulk=0,benchLane?:0|1){
    const id=c.exercise
    if(id===4&&slot===1&&shared)this.pressTwin=true
    const twin=id===4&&benchLane!==undefined?benchLane===1:slot===1&&(shared||id===4&&this.pressTwin)
    if(id===4&&!twin)this.pressTwinSpacing=0
    // Keep side-by-side singles out of the next machine and out of the
    // portal lane. The rear-most row grows toward the inside of the room.
    let spacing=(a.x<=-5?1:-1)*(2.16+(shared?.47*lateBulk:0))
    if(id===4&&twin){this.pressTwinSpacing ||= spacing;spacing=this.pressTwinSpacing}
    const sign=slot===1?1:-1
    const handheld=id===1||id===2||id===3||id===15||c.lift>0
    this.pairCenter=shared?a.x+(handheld||id===17||id===18?0:spacing*.5):undefined
    position.set(a.x,id===10?.14:0,a.z)
    this.starboard=false
    if(c.lift){
      this.prepare(c.lift);const edge=shelfOffset(c.lift);this.home.set(a.x,shelfDeck+this.halfY,a.z+edge)
      c.gripBase=this.pivot;c.gripSpan=this.span
      // Toes remain outside the solid display plinth. The reach comes from a
      // modest forward hinge, not from moving the shoes through the pedestal.
      c.gripReach=this.reach
      position.z+=edge-this.lip-c.gripReach
      // Two independent lifts may be presented side-by-side. Use the width of
      // the real body, not a small prop offset, while keeping the first
      // contact at the shelf. Shift the pair as a group away from a wall.
      const rise=c.liftHeight??0
      // The local carrying film can outlive the network's short shared cue.
      // Keep both lanes until the load reaches the floor, never merge mid-air.
      this.splitLift=shared||this.splitLift&&rise>.03
      if(this.splitLift){
        const halfGap=Math.max(.61+.47*lateBulk,(this.hullWidth+.16)*.50)
        const safeCenter=Math.max(0,11.45-halfGap-this.hullWidth*.50)
        const origin=MathUtils.clamp(a.x,-safeCenter,safeCenter)
        const slide=MathUtils.smoothstep(rise,.03,.45)
        this.pairCenter=MathUtils.lerp(a.x,origin,slide)
        position.x=this.pairCenter+sign*halfGap*slide
      }
    }else if(id===17||id===18){
      position.x+=sign*teamLaneHalf
      if(id===18)position.y=.083
    }else if(handheld){
      // Stay on the inside whenever the fixture is against the back wall.
      position.z+=a.z>7?-a.radius-.42:a.radius+.42
      if(shared)position.x+=sign*(.643+.52*lateBulk)
    }else if(twin){
      this.starboard=true
      position.x+=spacing
      if(id!==this.twinId){
        this.twinStack?.dispose();this.twinStack=undefined
        this.twinBenchPlates?.dispose();this.twinBenchPlates=undefined
        this.twinBenchShaft=undefined;this.twinBenchExtension=undefined
        if(this.twin)disposeObject(this.twin)
        const model=new Form()
        const stacked=id===12||id===13||id===16
        machine(model,id,stacked)
        const assembly=new Group();assembly.add(model.mesh());this.twin=assembly
        if(stacked){
          this.twinStack=createWeightVisual('stack')
          this.twinStack.root.position.set(0,id===16?.281:.173,id===16?.088:-.485);assembly.add(this.twinStack.root)
        }
        if(id===4){
          const b=new Form(),half=1.013
          b.rod([-half,0,0],[half,0,0],.035,chrome)
          for(const d of [-1,1]){
            b.cyl(d*(half-.021),0,0,.066,.044,gold,undefined,10,Math.PI/2)
            b.cyl(d*(half-.50),0,0,.058,.044,graphite,undefined,10,Math.PI/2)
          }
          this.twinBenchShaft=b.mesh();this.twinBenchShaft.position.set(0,pressBench.rackY,pressBench.rackZ)
          this.twinBenchShaft.name='Снаряд на соседней лавке 4'
          this.twinBenchPlates=createWeightVisual('bar',{label:false,start:.639,radius:.214})
          this.twinBenchPlates.root.position.copy(this.twinBenchShaft.position)
          this.twinBenchExtension=createPressRackExtension()
          assembly.add(this.twinBenchShaft,this.twinBenchPlates.root,this.twinBenchExtension.root)
        }
        this.twinId=id
        this.scene.add(this.twin)
      }
      this.twin!.position.set(position.x,0,position.z)
    }
  }
  update(avatar:Avatar,c:Cue,dt=1/60){
    this.equipment(avatar,c,dt)
    if(c.exercise!==4){this.pressTwin=false;this.pressTwinSpacing=0}
    if(this.twin)this.twin.visible=this.starboard&&c.exercise===this.twinId
    if(this.twinBenchShaft&&this.twinBenchPlates&&this.twin?.visible&&c.exercise===4){
      const parked=!avatar.holdingBenchBar&&!!c.stationKg
      this.twinBenchShaft.visible=parked
      this.twinBenchShaft.position.y=avatar.benchRackHeight
      this.twinBenchPlates.root.position.y=avatar.benchRackHeight
      this.twinBenchExtension?.update(avatar.benchRackHeight)
      if(parked){
        const kg=c.stationKg!,base=c.ratedKg||kg
        this.loadBasis.base=base;this.loadBasis.step=c.loadStep||base*.5
        this.twinBenchPlates.update(kg,base,dt,0,c.owner||'',this.loadBasis)
      }else this.twinBenchPlates.root.visible=false
    }
    if(this.twinStack&&this.twin?.visible&&c.stationKg){
      this.loadBasis.base=c.ratedKg||c.stationKg;this.loadBasis.step=c.loadStep||this.loadBasis.base*.5
      this.twinStack.update(c.stationKg,this.loadBasis.base,dt,Math.sin(Math.PI*c.phase)**2*.23,c.owner||'',this.loadBasis)
    }
    const rig=this.rig, h=c.liftHeight??0
    if(!c.lift)this.splitLift=false
    if(!rig)return
    rig.visible=c.lift===this.weightId&&h>.00002
    if(!rig.visible)return
    this.scene.userData.playerLiftDisplays?.add(this.weightId)
    const [a,b]=avatar.pose.hands
    handCenter.lerpVectors(a,b,.5)
    handCenter.y+=this.halfY+shelfDeck-this.pivot
    handCenter.z+=this.lip
    handCenter.applyQuaternion(avatar.root.quaternion).add(avatar.root.position)
    const coupling=MathUtils.smoothstep(h,0,.063)
    rig.position.lerpVectors(this.home,handCenter,coupling)
    rig.position.y=Math.max(this.home.y,rig.position.y)
    rig.rotation.y=avatar.root.rotation.y*coupling
  }
  dispose(){
    for(const visual of this.loads)visual.dispose()
    this.loads.length=0;this.rigLoad.removeFromParent()
    if(this.rig)disposeObject(this.rig)
    this.twinStack?.dispose();this.twinBenchPlates?.dispose()
    if(this.twin)disposeObject(this.twin)
  }
}
