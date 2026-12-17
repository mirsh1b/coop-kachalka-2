import {
 BufferGeometry,Color,DoubleSide,Euler,Float32BufferAttribute,InstancedMesh,Matrix4,MeshStandardMaterial,Vector3
} from 'three'
import type {Appearance} from '../../shared/types'
import type {Cue,Pose} from './pose'
import {skullSections} from './contours'
import {yuliaHeadBase,yuliaHeadDepth,yuliaHeadHeight,yuliaHeadWidth} from './feminine'

type P = readonly [number,number,number]
type HairLook={hat?:boolean}
const TAU=Math.PI*2
const torsoM=new Matrix4(),faceM=new Matrix4(),sizeM=new Matrix4(),m=new Matrix4(),angle=new Euler()
const pathA=new Vector3(),pathB=new Vector3(),axis=new Vector3(),across=new Vector3(),front=new Vector3()
const palette=new Color()
function geometry(style:number,cap:boolean){
  const xyz:number[]=[],colors:number[]=[],flex:number[]=[],indices:number[]=[]
  const v=(x:number,y:number,z:number,shade:number,weight=0)=>{
    xyz.push(x,y,z);colors.push(shade,shade*.985,shade*.973);flex.push(weight)
  }
  function sheet(first:number,rows:number,sides:number){
    for(let j=0;j<rows-1;j++)for(let i=0;i<sides;i++){
      const n=first+j*sides+i,k=first+j*sides+(i+1)%sides
      indices.push(n,k,n+sides,k,k+sides,n+sides)
    }
  }
  function strand(start:P,mid:P,end:P,wide:number,depth:number,shader:number,swing=0,steps=14,sides=10){
    const first=xyz.length/3
    for(let j=0;j<=steps;j++){
      const t=j/steps,l=1-t
      pathA.set(l*l*start[0]+2*l*t*mid[0]+t*t*end[0],l*l*start[1]+2*l*t*mid[1]+t*t*end[1],l*l*start[2]+2*l*t*mid[2]+t*t*end[2])
      axis.set(l*(mid[0]-start[0])+t*(end[0]-mid[0]),l*(mid[1]-start[1])+t*(end[1]-mid[1]),l*(mid[2]-start[2])+t*(end[2]-mid[2])).normalize()
      across.set(1,0,0)
      if(Math.abs(axis.x)>.92)across.set(0,0,1)
      across.addScaledVector(axis,-axis.dot(across)).normalize()
      front.crossVectors(axis,across).normalize()
      const r=Math.max(.012,Math.pow(l,.44)*(.58+.62*Math.sin(Math.PI*t*.78)))
      for(let i=0;i<sides;i++){
        const a=i/sides*TAU
        pathB.copy(pathA).addScaledVector(across,Math.cos(a)*wide*r).addScaledVector(front,Math.sin(a)*depth*r)
        const shade=shader*(.91+.14*Math.max(0,Math.sin(a))+.05*Math.sin(5.3*a+t*3))
        v(pathB.x,pathB.y,pathB.z,shade,swing*Math.pow(t,1.65))
      }
    }
    sheet(first,steps+1,sides)
  }
  const steps=22,sides=52
  for(let j=0;j<=steps;j++){
    const t=j/steps,outline=Math.max(.007,Math.sin(t*Math.PI*.5))
    for(let i=0;i<sides;i++){
      const a=i/sides*TAU,si=Math.sin(a),co=Math.cos(a)
      const fringe=co>0?.010*Math.cos(2.25*a+1.6)+.006*Math.sin(3.2*a):0
      const edge=style===3?.056+.028*co+.061*Math.max(0,co)**5-fringe:.022+.112*co+fringe
      const hi=cap?.249:style===2?.272:.264
      const y=hi+(edge-hi)*t+(style===2?.006:0)*Math.cos(9*a+10*t)*t*(1-t*t)
      const level=Math.min(1,Math.max(0,(y-yuliaHeadBase)/yuliaHeadHeight))
      let j=0
      while(j<skullSections.length-2&&skullSections[j+1][0]<level)j++
      const A=skullSections[j],B=skullSections[j+1],f=(level-A[0])/(B[0]-A[0])
      const rX=(A[1]+(B[1]-A[1])*f)*yuliaHeadWidth
      const rZ=(A[2]+(B[2]-A[2])*f)*yuliaHeadDepth
      const center=(A[3]!+(B[3]!-A[3]!)*f)*yuliaHeadDepth-.002
      const thickness=.010+.022*Math.sin(t*Math.PI*.92)*(style===3?.53:1)
      const crest=Math.min(1,.15+t*10.4)
      const shadow=.86+.11*Math.cos((a-.34*t)*3)+.074*Math.sin(11*a+t*7)+.067*co
      // Conform the scalp to the same head sections, including the back of
      // the skull; a standalone ellipsoid goes inside the ears/top and
      // produces alternating wedges of exposed skin when orbiting.
      v(si*(rX+thickness)*crest,y,co*(rZ+thickness)*crest+center,Math.max(.63,shadow),.018*outline)
    }
  }
  sheet(0,steps+1,sides)
  // Swept sculpted fringe: the geometry, from temples to crown, gives the
  // color something to catch; not a row of floating spherical clumps.
  if(!cap){
    strand([-.122,.161,.119],[-.157,.227,.162],[.104,.223,.126],.051,.039,1.09,.12,17)
    strand([.131,.153,.113],[.173,.228,.141],[-.018,.240,.131],.057,.037,.97,.095,16)
  }
  if(style===0||style===1||style===2){
    const y=style===0?.046:style===1?.164:.190
    const split=style===0?-.067:.057
    // Keep long flexible locks behind shoulders even on crouch or sharp turns.
    const bottom=style===0?-.276:style===1?-.203:.042
    strand([split,y,-.177],[split+.093,y-.016,-.291],[split+.15,bottom,-.290],style===2?.092:.069,.071,1.05,style===2?.28:1,15,12)
    strand([split-.026,y+.014,-.184],[split+.014,y-.039,-.319],[split+.082,bottom-.048,-.334],.062,.062,.84,style===2?.26:.95,15)
    strand([split+.033,y-.006,-.177],[split+.141,y-.013,-.243],[split+.079,bottom+.029,-.273],.041,.051,1.15,style===2?.21:.81)
    if(style===2)for(let i=0;i<5;i++){
      const a=i/5*TAU
      strand([split,y,-.187],[split+Math.cos(a)*.11,.291,-.284+Math.sin(a)*.056],[split+Math.cos(a+.6)*.075,.202,-.313+Math.sin(a+.6)*.045],.045,.049,1+.11*Math.sin(a),.31,10,9)
    }
    // A small binding ring keeps the root readable from the side; rest of
    // the hair remains the user's saved pigment.
    for(let j=0;j<3;j++)strand([split-.035,y+.013+j*.008,-.180],[split+.006,y+.059+j*.008,-.218],[split+.049,y+.016+j*.008,-.203],.009,.010,.66,.05,8,7)
  }else if(style===3){
    strand([-.155,.138,-.016],[-.198,.055,-.092],[-.115,-.049,-.143],.052,.036,.84,.16)
    strand([.153,.143,-.016],[.188,.032,-.101],[.108,-.038,-.135],.056,.042,.97,.15)
  }
  const g=new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute(xyz,3))
  g.setAttribute('color',new Float32BufferAttribute(colors,3))
  g.setAttribute('gymHairWeight',new Float32BufferAttribute(flex,1))
  g.setIndex(indices);g.computeVertexNormals();return g
}

/** One extra draw, a small damped motion on tip vertices only. No absolute-time
 * lag on the head, dependency, duplicate avatar, or changes to race physics. */
export class YuliaHair{
  private readonly mat=new MeshStandardMaterial({roughness:.71,vertexColors:true,side:DoubleSide})
  private readonly wind={value:new Vector3()}
  readonly mesh:InstancedMesh
  private style=-1
  private helmet=false
  private tilt=new Vector3()
  private velocity=new Vector3()
  private target=new Vector3()
  private age=0
  private lastTurn=0
  constructor(){
    this.mesh=new InstancedMesh(new BufferGeometry(),this.mat,1)
    // Shapes flushes color buffers even when the first saved style is shaved.
    this.mesh.setColorAt(0,palette.set(0xffffff))
    this.mesh.name='Причёска Юли';this.mesh.frustumCulled=false;this.mesh.castShadow=true;this.mesh.receiveShadow=true
    this.mat.customProgramCacheKey=()=>'gym-yulia-hair1'
    this.mat.onBeforeCompile=shader=>{
      shader.uniforms.uGymHairWind=this.wind
      shader.vertexShader=shader.vertexShader
       .replace('#include <common>','#include <common>\nattribute float gymHairWeight; uniform vec3 uGymHairWind;')
       .replace('#include <begin_vertex>','#include <begin_vertex>\ntransformed += uGymHairWind * gymHairWeight;')
    }
  }
  update(dt:number,time:number,cue:Cue,p:Pose,look:Appearance,settings:HairLook,headRise:number,headScale:number){
    const style=look.style,helmet=!!settings.hat
    this.mesh.visible=style!==4
    if(!this.mesh.visible)return
    if(this.style!==style||this.helmet!==helmet){
      const shape=geometry(style,helmet)
      this.mesh.geometry.dispose();this.mesh.geometry=shape;this.style=style;this.helmet=helmet
      this.tilt.set(0,0,0);this.velocity.set(0,0,0)
    }
    this.mesh.setColorAt(0,palette.set(look.hair));this.mesh.instanceColor!.needsUpdate=true
    const move=cue.anim==='sprint'?1:cue.anim==='run'?.78:cue.anim==='walk'?.53:cue.anim==='jump'?.69:0
    const turn=p.twist-this.lastTurn; this.lastTurn=p.twist
    const phase=cue.liftHeight??(cue.coop>=0?cue.coop:cue.phase)
    const force=Math.min(1,Math.max(0,phase))
    this.age+=Math.min(.10,dt)
    this.target.set(Math.sin(this.age*2.13)*.014+move*Math.sin(cue.stride-.48)*.095-turn*.24,
      .007+move*(.024+.041*Math.abs(Math.sin(cue.stride-.15)))+.041*force-(cue.rest??0)*.021,
      -.021-move*.081-Math.max(0,p.pitch)*.075)
    const step=Math.min(.10,dt)
    // Stable at 15–144Hz: exact damping per substep, no oscillation spikes on
    // menu re-open or packet-delayed poses.
    const steps=Math.max(1,Math.ceil(step*65)),h=step/steps
    for(let i=0;i<steps;i++){
      this.velocity.addScaledVector(this.target,66*h).addScaledVector(this.tilt,-66*h).multiplyScalar(Math.exp(-9*h))
      this.tilt.addScaledVector(this.velocity,h)
    }
    this.wind.value.copy(this.tilt)
    torsoM.makeRotationFromEuler(angle.set(p.pitch,p.twist,p.roll,'YXZ')).setPosition(p.hip)
    faceM.makeRotationFromEuler(angle.set(p.head,.085*Math.sin(time*.95),-.045*Math.cos(time*1.72),'YXZ')).setPosition(0,.789+headRise,.002)
    sizeM.makeScale(headScale,headScale,headScale)
    m.multiplyMatrices(torsoM,faceM).multiply(sizeM)
    this.mesh.setMatrixAt(0,m);this.mesh.instanceMatrix.needsUpdate=true
  }
  dispose(){this.mesh.removeFromParent();this.mesh.dispose();this.mesh.geometry.dispose();this.mat.dispose()}
}
