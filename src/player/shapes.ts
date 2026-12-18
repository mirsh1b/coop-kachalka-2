import {
  BoxGeometry, Color, CylinderGeometry, DynamicDrawUsage, Euler, Group, InstancedMesh,
  Matrix4, MeshStandardMaterial, Quaternion, SphereGeometry, Vector3, type BufferGeometry
} from 'three'

import { trainedTorso, skull, trainer } from './contours'
import { reliefCommon, skinLimbs, skinTorso, torsoDetail } from './muscle-detail'
import { Skin } from './skin'

const yAxis=new Vector3(0,1,0)
const plain=new Quaternion()
const at=new Vector3(), scale=new Vector3(), axis=new Vector3(), dir=new Quaternion()
const spin=new Euler(), offset=new Matrix4(), mat=new Matrix4(), ink=new Color()
const normalRelief='#include <normal_fragment_maps>\nnormal = gymBump(normal, -vViewPosition, gymHeight, faceDirection);'

/** Actor-local immediate primitives. Reuse typed instance buffers instead of hundreds
 * of draw calls or allocating a new scene tree whenever the silhouette changes. */
export class Shapes {
  readonly root=new Group()
  private material=new MeshStandardMaterial({roughness:.72,flatShading:true})
  private detailed=new MeshStandardMaterial({roughness:.82,vertexColors:true})
  private inked=new MeshStandardMaterial({roughness:.84,vertexColors:true})
  private skin=new MeshStandardMaterial({roughness:.85,vertexColors:true})
  private pigments={uGymTop:{value:new Color()},uGymCovered:{value:0},uGymTone:{value:0},uGymEffort:{value:0}}
  private lower={uGymShorts:{value:new Color()},uGymPiping:{value:new Color()},uGymEffort:this.pigments.uGymEffort}
  private batch(geo:BufferGeometry,count:number,contoured=false){
    const mesh=new InstancedMesh(geo,contoured?this.detailed:this.material,count)
    mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    mesh.setColorAt(0,ink)
    mesh.instanceColor!.setUsage(DynamicDrawUsage)
    mesh.castShadow=true
    mesh.receiveShadow=true
    mesh.frustumCulled=false
    mesh.count=0
    this.root.add(mesh)
    return mesh
  }
  private balls = this.batch(new SphereGeometry(1,12,8),168)
  private cubes = this.batch(new BoxGeometry(),96)
  private tubes = this.batch(new CylinderGeometry(1,1,1,12),128)
  private adjustTorso?:ReturnType<typeof torsoDetail>
  private lastWaist=-5
  private lastDepth=-5
  private lastChest=-5
  private lastBack=-5
  private lastCore=-5
  private flesh?:Skin
  private rig?:{jersey:InstancedMesh;head:InstancedMesh;organic:InstancedMesh;sneaker:InstancedMesh}
  private stack = Array.from({length:8},()=>new Matrix4())
  private depth = 0
  constructor(athlete=false){
    if(!athlete)return // Companions keep the original three primitive buffers and style.
    this.material.flatShading=false;this.material.roughness=.81
    this.flesh=new Skin()
    this.rig={jersey:this.batch(trainedTorso(),1,true),head:this.batch(skull(),1,true),organic:this.batch(this.flesh.geometry,1,true),sneaker:this.batch(trainer(),4,true)}
    this.adjustTorso=torsoDetail(this.rig.jersey.geometry)
    this.rig.organic.setMatrixAt(0,new Matrix4());this.rig.jersey.material=this.inked;this.rig.organic.material=this.skin
    this.inked.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,this.pigments)
      shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nattribute vec3 gymTorso; varying vec3 vGymFabric; varying vec3 vGymTorso;').replace('#include <begin_vertex>','#include <begin_vertex>\nvGymFabric = position; vGymTorso=gymTorso;')
      shader.fragmentShader=shader.fragmentShader
        .replace('#include <common>','#include <common>\nvarying vec3 vGymFabric; varying vec3 vGymTorso; uniform vec3 uGymTop; uniform float uGymCovered; uniform float uGymTone; uniform float uGymEffort;'+reliefCommon)
        .replace('#include <color_fragment>','#include <color_fragment>\n'+skinTorso)
        .replace('#include <normal_fragment_maps>',normalRelief)
    }
    this.inked.customProgramCacheKey=()=>'gym-athlete-torso-4.6.1-detail'
    this.skin.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,this.lower)
      shader.vertexShader=shader.vertexShader
        .replace('#include <common>','#include <common>\nattribute vec4 gymLimb; varying vec4 vGymLimb;')
        .replace('#include <begin_vertex>','#include <begin_vertex>\nvGymLimb=gymLimb;')
      shader.fragmentShader=shader.fragmentShader
        .replace('#include <common>','#include <common>\nvarying vec4 vGymLimb; uniform vec3 uGymShorts; uniform vec3 uGymPiping; uniform float uGymEffort;'+reliefCommon)
        .replace('#include <color_fragment>','#include <color_fragment>\n'+skinLimbs)
        .replace('#include <normal_fragment_maps>',normalRelief)
    }
    this.skin.customProgramCacheKey=()=>'gym-athlete-limb-4.6.1-detail'
  }

  begin(){
    this.depth=0
    this.balls.count=this.cubes.count=this.tubes.count=0
    const r=this.rig;if(r)r.jersey.count=r.head.count=r.organic.count=r.sneaker.count=0
  }
  end(){
    this.flesh?.flush()
    for(const obj of this.root.children){
      const mesh=obj as InstancedMesh
      mesh.instanceMatrix.needsUpdate=true
      mesh.instanceColor!.needsUpdate=true
    }
  }
  push(x:number,y:number,z:number,rx=0,ry=0,rz=0){
    offset.makeRotationFromEuler(spin.set(rx,ry,rz,'YXZ')).setPosition(x,y,z)
    this.stack[this.depth+1].multiplyMatrices(this.stack[this.depth],offset)
    this.depth++
  }
  pop(){this.depth--}
  /** Convert a point in the current torso frame into actor space. */
  point(out:Vector3,x:number,y:number,z:number){return out.set(x,y,z).applyMatrix4(this.stack[this.depth])}
  private draw(mesh:InstancedMesh,color:string|number|Color,q=plain){
    mat.compose(at,q,scale).premultiply(this.stack[this.depth])
    mesh.setMatrixAt(mesh.count,mat)
    mesh.setColorAt(mesh.count++,ink.set(color))
  }
  ball(c:string|number|Color,x:number,y:number,z:number,w:number,h=w,d=w){
    at.set(x,y,z); scale.set(w,h,d); this.draw(this.balls,c)
  }
  box(c:string|number|Color,x:number,y:number,z:number,w:number,h:number,d:number){
    at.set(x,y,z); scale.set(w,h,d); this.draw(this.cubes,c)
  }
  rod(c:string|number|Color,x:number,y:number,z:number,r:number,h:number,rZ=r){
    at.set(x,y,z); scale.set(r,h,rZ); this.draw(this.tubes,c)
  }
  scale(x:number,y=x,z=x){
    offset.makeScale(x,y,z);this.stack[this.depth+1].multiplyMatrices(this.stack[this.depth],offset);this.depth++
  }
  /** Set and return the same torso surface that the draw path will use.
   * The original morphology cache keeps the contact fit off the hot path. */
  torsoSurface(w:number,d:number,waist:number,beltDepth:number,chest:number,back:number,core:number){
    const waistRatio=Math.max(.56,Math.min(1.13,waist/(w*.71))),depthRatio=Math.max(.56,Math.min(1.10,beltDepth/(d*.82)))
    if(Math.abs(waistRatio-this.lastWaist)>.005||Math.abs(depthRatio-this.lastDepth)>.005||
      Math.abs(chest-this.lastChest)>.005||Math.abs(back-this.lastBack)>.005||Math.abs(core-this.lastCore)>.006){
      this.adjustTorso!(waistRatio,depthRatio,chest,back,core)
      this.lastWaist=waistRatio;this.lastDepth=depthRatio;this.lastChest=chest;this.lastBack=back;this.lastCore=core
    }
    return this.rig!.jersey.geometry.getAttribute('position') as import('three').BufferAttribute
  }
  body(c:string,x:number,y:number,z:number,w:number,h:number,d:number,waist:number,beltDepth:number,
    chest=0,back=0,core=0,exertion=0,sportTop?:string){
    const uniform=this.pigments
    uniform.uGymTone.value=.48*chest+.31*back+.21*core
    uniform.uGymEffort.value=exertion
    uniform.uGymCovered.value=Number(!!sportTop)
    if(sportTop)uniform.uGymTop.value.set(sportTop)
    this.torsoSurface(w,d,waist,beltDepth,chest,back,core)
    at.set(x,y,z);scale.set(w,h,d);this.draw(this.rig!.jersey,c)
  }
  skull(c:string,x:number,y:number,z:number,w:number,h:number,d:number){
    at.set(x,y,z);scale.set(w,h,d);this.draw(this.rig!.head,c)
  }
  shoe(c:string,x:number,y:number,z:number,w:number,h:number,d:number){
    at.set(x,y,z);scale.set(w,h,d);this.draw(this.rig!.sneaker,c)
  }
  shorts(color:string,piping:string){
    this.lower.uGymShorts.value.set(color);this.lower.uGymPiping.value.set(piping)
  }
  chain(c:string,slot:number,a:Vector3,j:Vector3,b:Vector3,r:number,pump=0,development=0){
    this.flesh!.draw(slot,a,j,b,r,pump,development)
    // All four limbs share one skin colour and one identity instance transform.
    if(slot===0){const mesh=this.rig!.organic;mesh.count=1;mesh.setColorAt(0,ink.set(c))}
  }
  rotation(q:Quaternion){
    offset.makeRotationFromQuaternion(q);this.stack[this.depth+1].multiplyMatrices(this.stack[this.depth],offset);this.depth++
  }
  limb(c:string|number|Color,a:Vector3,b:Vector3,r:number,t=.5,span=1,soft=false){
    at.lerpVectors(a,b,t)
    axis.subVectors(b,a)
    const length=axis.length()
    if(length<.00001) return
    dir.setFromUnitVectors(yAxis,axis.multiplyScalar(1/length))
    scale.set(r,span*length*(soft?.5:1),r)
    this.draw(soft?this.balls:this.tubes,c,dir)
  }
  dispose(){
    this.root.removeFromParent()
    for(const obj of this.root.children){
      const mesh=obj as InstancedMesh
      mesh.dispose()
      mesh.geometry.dispose()
    }
    this.material.dispose();this.detailed.dispose();this.inked.dispose();this.skin.dispose()
    this.root.clear()
  }
}
