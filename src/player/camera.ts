import { MathUtils, Vector3, type PerspectiveCamera } from 'three'
import {arenaWalkRadius} from '../../shared/world/layout'
import { challengeSize, epicLift, heldLiftSize } from '../world/lift-scale'
import { deltaAngle, ease } from './movement'
import type { Controls } from './controls'
import type { Anchor } from '../../shared/types'
const position=new Vector3()
const wideAngles:Readonly<Record<number,number>>={39:56,41:61,46:61,49:56,56:68,60:71}
const fitInPortrait=(aspect:number,margin:number)=>MathUtils.radToDeg(2*Math.atan(margin/Math.max(.38,aspect)))
/** Contract arm before a wall, then tilt it up. Keeping the focal point fixed
 * avoids the camera jumping through the player when walking into a corner. */
export function boom(out:Vector3,focus:Vector3,yaw:number,pitch:number,zoom:number,fixtures:Anchor[],ignore?:Anchor,zone=1){
  const u=Math.sin(yaw),v=Math.cos(yaw)
  const wallX=(11.55-Math.sign(u)*focus.x)/Math.max(.00001,Math.abs(u))
  const wallZ=(11.55-Math.sign(v)*focus.z)/Math.max(.00001,Math.abs(v))
  const radius=arenaWalkRadius(zone)
  const dot=focus.x*u+focus.z*v,r=radius+.65
  const wall=radius>0?Math.max(.08,-dot+Math.sqrt(Math.max(0,dot*dot+r*r-focus.x*focus.x-focus.z*focus.z))):Math.min(wallX,wallZ)
  let range=Math.max(.08,Math.min(wall,zoom*Math.cos(pitch)))
  let rise=Math.max(zoom*Math.sin(pitch),2.56-range)
  for(const a of fixtures){
    if(a===ignore || a.kind==='coop' || a.kind==='rest') continue
    const x=a.x-focus.x,z=a.z-focus.z
    const along=x*u+z*v
    if(along<.36 || along>range+.45) continue
    const cross=Math.abs(x*v-z*u)
    if(cross>=a.radius+.12)continue
    const high=a.kind==='portal'?3.45:a.kind==='exercise'?2.41:2.16
    const needed=range*Math.max(0,high-focus.y)/along
    if(needed<4.2-focus.y) rise=Math.max(rise,needed)
    else if(along>2)range=Math.min(range,along-a.radius)
    else rise=Math.max(rise,2.4)
  }
  out.set(focus.x+range*u,Math.min(4.2,focus.y+rise),focus.z+range*v)
}
export class Orbit {
  private focus=new Vector3()
  private goal=new Vector3()
  private yaw=0
  private pitch=.42
  private zoom=5
  private initialized=false
  private zone=-1
  private viewRevision=0
  private reveal=0
  private watched=0
  constructor(private camera:PerspectiveCamera){}
  follow(dt:number,input:Controls,target:Vector3,mass:number,anchors:Anchor[],coop:boolean,exercise?:Anchor,objectId=0,advancing=false,record=0,showcase?:number,shake=true,progress=0,pairCenter?:number,partner?:{x:number,z:number},stature=0,zone=1){
    this.goal.copy(target)
    if(this.zone!==zone){this.zone=zone;this.reveal=0;this.watched=0;this.viewRevision=input.cameraRevision||0}
    const manual=(input.cameraRevision||0)!==this.viewRevision
    const dist=Math.hypot(target.x,target.z+2)
    const gateView=Math.abs(deltaAngle(input.yaw,Math.atan2(target.x,target.z+2)))<.76
    const roomIntro=zone>=11&&!manual&&!exercise&&!coop&&showcase===undefined&&dist<8.5&&gateView
    if(roomIntro)this.watched=Math.min(1,this.watched+dt)
    const want=roomIntro?(1-MathUtils.smoothstep(dist,5.5,8.5))*MathUtils.smoothstep(this.watched,.10,.9):0
    this.reveal+=(want-this.reveal)*ease(want>this.reveal?2.45:4.2,dt)
    let yaw=input.yaw,pitch=input.pitch,zoom=input.zoom+mass*1.35
    let trainingFov=52
    this.goal.y+=1.02+mass*.13
    if(coop){
      this.goal.x=0
      const earth=objectId===60
      const giant=objectId===46||objectId===49||objectId>=53
      // Dolly back as the load rises. A low angle keeps the athletes above
      // the timing strip and the planet behind them, not in front of their faces.
      const lift=MathUtils.smoothstep(progress,0,1)
      this.goal.y=earth?1.38+lift*.31:giant?1.16+lift*.13:advancing?.97:1.01
      yaw=advancing?Math.PI+.20:earth?-.018:giant?-.19:.15
      pitch=advancing?.39:earth?-.081:giant?.015:.175
      zoom=earth?8.66+lift*1.99:giant?7.53+lift*.71:advancing?6.1:6.28
      const epic=advancing?undefined:epicLift(objectId)
      if(epic){this.goal.y=epic.aimY+lift*.22;yaw=-.047;pitch=epic.pitch;zoom=epic.distance+lift*.9}
      else if(this.camera.aspect<1&&objectId>0&&!epicLift(objectId)){
        const width=challengeSize(objectId)
        trainingFov=Math.max(trainingFov,fitInPortrait(this.camera.aspect,width*(advancing?.096:.0912)+.012))
      }
    }else if(exercise){
      const id=exercise.kind==='exercise'?Number(exercise.id):0
      const floor=id===4||id===7||id===17
      const high=id===8||id===14||id===18||exercise.kind==='lift'
      // Keep the full silhouette above the lower training panel.
      this.goal.y+=floor?-.68:high?-.20:-.45
      zoom=(floor?3.54:high?5.68:4.19)+mass*.74
      yaw=exercise.x<0?.85:-.85
      pitch=floor?.45:.18
      if(exercise.z>7) yaw=exercise.x<0?1.33:-1.33
      // Center paired singles between both athletes. Along the back wall
      // raise the boom rather than falling into the next station.
      if(pairCenter!==undefined||exercise.z>7){
        const rear=exercise.z>7
        this.goal.x=pairCenter??this.goal.x
        this.goal.y=floor?.38:high?.97:.72
        const handheld=id===1||id===2||id===3||id===15||exercise.kind==='lift'
        if(rear&&!handheld){
          pitch=.74
          yaw=.38
          zoom=4.49
          this.goal.y=id===14?1.54:.83
        }else{
          yaw=exercise.x<-7?.25:exercise.x<0?(exercise.z<0?.45:-.45):-.34
          pitch=floor?.41:.26
          zoom=(high?5.83:floor?4.7:4.83)+mass*.52
        }
      }
      // Paired equipment needs a view down the middle, including the rear row.
      if(id===17||id===18){
        this.goal.x=exercise.x
        this.goal.z=exercise.z
        this.goal.y=id===17?.31:.91
        const rear=exercise.z>7
        // Hold both athletes and the long shared bar above the training UI
        // without shortening the bodies or changing the bench contacts.
        if(id===17)this.goal.z+=(rear?-1:1)*.37
        yaw=rear?Math.PI-.24:.21
        pitch=id===17?.48:.23
        zoom=(id===17?5.39:6.11)+mass*.58
      }
      if(id===8){
        // The rail is always at the same world height. Tall people hang below
        // it with bent knees, so adding their standing stature hides the feet.
        // Shoot across the near aisle, not between the neighbouring upright frames.
        this.goal.set(pairCenter??target.x,.71,exercise.z)
        const pair=pairCenter!==undefined
        yaw=(exercise.x<0?1:-1)*(pair?.94:.86)
        pitch=.19;zoom=pair?7.08:6.27
      }
      if(exercise.kind==='lift'){
        // Shoot down the gaps between consecutive display stands. A fixed
        // diagonal would cut through the tournament board and, for the last
        // orbit row, push the lens inside the athlete.
        const pickup=Number(exercise.id)
        const pair=pairCenter!==undefined
        this.goal.y=pickup<17?.82:1.04
        pitch=.19
        zoom=pickup<=8?4.33:pickup<=17?5.04:pickup<=32?5.57:6.11
        if(exercise.x<7)yaw=-.78
        else if(exercise.z>7)yaw=-.66
        else if(exercise.z>2)yaw=-.136
        else if(pickup>=42&&pickup<=48){
          // The miniature streets run between the city columns. Look down
          // an inside avenue rather than straight through a house.
          yaw=.405
          pitch=.42
          zoom=5.28
        }
        else if(exercise.z===0)yaw=pair?.33:-1.31
        else if(exercise.z< -7)yaw=pair?-.43:-1.31
        else yaw=pair?.31:-.86
        // A three-quarter side view shows the contact instead of perfectly
        // overlaying the bottle on the face. Keep the inside corridor clear.
        if(pickup<=8)yaw=(exercise.z>7?-.73:-.86)
        if(heldLiftSize(pickup)>1.9){
          const size=heldLiftSize(pickup);this.goal.y=1.28+size*.125
          this.goal.z+=.42;zoom=5.1+size*.72;pitch=.21
          yaw=exercise.z < -6?-.89:-.75
          if(pair&&this.camera.aspect<1){
            trainingFov=Math.max(trainingFov,fitInPortrait(this.camera.aspect,.365+(size-1.90)*.078))
          }
        }
      }
      if(exercise.kind==='cardio'){
        // Shoot across the belts, not at the sign over the consoles. Its
        // side view leaves both the figure and the cadence panel legible.
        yaw=-1.52;pitch=.21;zoom=4.36+mass*.54
        this.goal.y=.68
      }
      if(record>0&&exercise.kind!=='lift'&&id!==8){
        yaw+=Math.sin(record*Math.PI)*.21
        zoom-=Math.sin(record*Math.PI)*.135
      }
      // For single free-weight reps use a mild three-quarter portrait:
      // the back hand and the implement stay separated in silhouette.
      if(pairCenter===undefined && [1,2,3].includes(id)&&exercise.z<=7){
        yaw+=exercise.x<0?.075:-.075;zoom-=.12;this.goal.y-=.065
      }
      if(id){
        const narrow=MathUtils.smoothstep(1.22-this.camera.aspect,0,.54)
        const grown=MathUtils.smoothstep(stature,.07,1.09)
        const pair=pairCenter!==undefined||id===17||id===18
        const large=[10,14,16].includes(id)
        // The entire repetition is framed once, not chased by the lens.
        // On tall screens leave width for both lanes before shifting the view up.
        trainingFov+=narrow*(pair?18:9)
        if(pair&&(id===11||id===12))trainingFov+=narrow*8
        if(pair)zoom+=narrow*.62
        if(large){
          const rear=exercise.z>7
          if(id===14){
            this.goal.y=Math.max(this.goal.y,1.34+.42*grown)
            pitch=.225;zoom=Math.max(zoom,5.80+stature*.42)
            if(rear)yaw=Math.PI+.32
          }else if(id===10){
            this.goal.y=Math.max(this.goal.y,1.03+.48*grown)
            pitch=.20;zoom=Math.max(zoom,4.80+stature*.42)
            if(rear)yaw=Math.PI+.48
          }else{
            this.goal.y=Math.max(this.goal.y,1.18+.16*grown)
            this.goal.z=target.z-.37
            pitch=.23;zoom=Math.max(zoom,5.30+stature*.42)
            if(rear)yaw=Math.PI+.55
          }
          trainingFov+=4+grown*(id===14?9:5)+narrow*(id===14?11:5)
        }
      }
    }else if(showcase!==undefined){
      yaw=showcase+.23
      pitch=.094
      zoom=3.63+mass
    }else if(partner){
      // A restrained shoulder offset for nearby pairs keeps nameplates out
      // of the corner HUD. Keep forward motion and mouse aim unchanged.
      const dx=partner.x-target.x,dz=partner.z-target.z
      const u=Math.cos(yaw),v=-Math.sin(yaw)
      const close=1-MathUtils.smoothstep(dx*dx+dz*dz,9,25)
      const offset=close*MathUtils.clamp((dx*u+dz*v)*.27,-.63,.63)
      this.goal.x+=offset*u
      this.goal.z+=offset*v
    }
    if(this.reveal>.001&&!coop&&!exercise){
      this.goal.y+=this.reveal*.70;pitch+=(-.055-pitch)*this.reveal;zoom+=this.reveal*2.15
    }
    const onPullup=exercise?.kind==='exercise'&&exercise.id==='8'
    if(!coop&&!onPullup){
      const onBench=exercise?.kind==='exercise'&&[4,7,17].includes(Number(exercise.id))
      const sitting=!exercise&&showcase!==undefined
      this.goal.y+=stature*(exercise?.kind==='lift'?.36:onBench?.22:exercise?.kind==='exercise'?.30:sitting?.38:.53)
      zoom+=stature*(onBench?.80:exercise?.kind==='lift'?1.29:exercise||sitting?1.04:.75)
    }else if(coop&&!advancing&&!epicLift(objectId)){this.goal.y+=stature*.12;zoom+=stature*.58}
    const epicFov=coop&&!advancing&&!!epicLift(objectId)
    // The widest deep hull needs a little more horizontal room in portrait.
    // Preserve the 71° desktop framing, the same world dimensions, and the
    // existing damped projection transition through the pickup.
    const deepPortrait=epicFov&&objectId===60&&this.camera.aspect<1?
      MathUtils.radToDeg(2*Math.atan(.640/Math.max(.38,this.camera.aspect))):0
    const targetFov=epicFov?Math.max((wideAngles[objectId]||58)+(this.camera.aspect<1&&objectId===41?6:0),deepPortrait):
      trainingFov+12*this.reveal
    if(Math.abs(this.camera.fov-targetFov)>.02){
      this.camera.fov+= (targetFov-this.camera.fov)*(this.initialized?ease(4.7,dt):1)
      this.camera.updateProjectionMatrix()
    }
    const a=this.initialized?ease(showcase!==undefined?6.7:exercise?.kind==='lift'?5.0:exercise?8.7:10,dt):1
    this.yaw+=deltaAngle(yaw,this.yaw)*a
    this.pitch+=(pitch-this.pitch)*a
    this.zoom+=(zoom-this.zoom)*a
    this.focus.lerp(this.goal,this.initialized?ease(exercise?.kind==='lift'?7:18,dt):1)
    boom(position,this.focus,this.yaw,this.pitch,this.zoom,anchors,exercise,coop?1:zone)
    this.camera.position.lerp(position,this.initialized?ease(22,dt):1)
    this.camera.lookAt(this.focus)
    if(shake&&record>.78&&exercise?.kind!=='lift'&&!onPullup)this.camera.rotateZ(.015*Math.sin(record*49)*(record-.78)/.22)
    this.initialized=true
  }
}

/** Frame the avatar to the right of a menu; scale framing with vertical FOV. */
export function previewCamera(camera:PerspectiveCamera,pair:boolean){
  const tangent=Math.tan(MathUtils.degToRad(camera.fov)*.5)
  const distance=1.075*Math.max(2.15,1.33/tangent,(pair?1.95:.97)/(camera.aspect*tangent))
  const x = camera.aspect<1?0:-.36*distance*tangent*camera.aspect
  camera.position.set(x,1.15,4+distance)
  camera.lookAt(x,.98,4)
}
