import { MathUtils, Vector3, type PerspectiveCamera } from 'three'
import { deltaAngle, ease } from './movement'
import type { Controls } from './controls'
import type { Anchor } from '../../shared/types'
const position=new Vector3()
/** Contract arm before a wall, then tilt it up. Keeping the focal point fixed
 * avoids the camera jumping through the player when walking into a corner. */
export function boom(out:Vector3,focus:Vector3,yaw:number,pitch:number,zoom:number,fixtures:Anchor[],ignore?:Anchor){
  const u=Math.sin(yaw),v=Math.cos(yaw)
  const wallX=(11.55-Math.sign(u)*focus.x)/Math.max(.00001,Math.abs(u))
  const wallZ=(11.55-Math.sign(v)*focus.z)/Math.max(.00001,Math.abs(v))
  let range=Math.max(.08,Math.min(wallX,wallZ,zoom*Math.cos(pitch)))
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
  constructor(private camera:PerspectiveCamera){}
  follow(dt:number,input:Controls,target:Vector3,mass:number,anchors:Anchor[],coop:boolean,exercise?:Anchor,objectId=0,advancing=false,record=0,showcase?:number,shake=true,progress=0,pairCenter?:number,partner?:{x:number,z:number}){
    this.goal.copy(target)
    let yaw=input.yaw,pitch=input.pitch,zoom=input.zoom+mass*1.35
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
        this.goal.y=id===17?.49:.91
        const rear=exercise.z>7
        yaw=rear?Math.PI-.24:.21
        pitch=id===17?.48:.23
        zoom=(id===17?4.6:5.34)+mass*.58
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
      }
      if(record>0){
        yaw+=Math.sin(record*Math.PI)*(exercise.kind==='lift'?.036:.21)
        zoom-=Math.sin(record*Math.PI)*.135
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
    const a=this.initialized?ease(showcase===undefined?10:6.7,dt):1
    this.yaw+=deltaAngle(yaw,this.yaw)*a
    this.pitch+=(pitch-this.pitch)*a
    this.zoom+=(zoom-this.zoom)*a
    this.focus.lerp(this.goal,this.initialized?ease(18,dt):1)
    boom(position,this.focus,this.yaw,this.pitch,this.zoom,anchors,exercise)
    this.camera.position.lerp(position,this.initialized?ease(22,dt):1)
    this.camera.lookAt(this.focus)
    if(shake&&record>.78)this.camera.rotateZ(.015*Math.sin(record*49)*(record-.78)/.22)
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
