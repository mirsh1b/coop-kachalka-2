import {
  BoxGeometry, Color, CylinderGeometry, DynamicDrawUsage, Euler, Group, InstancedMesh,
  Matrix4, MeshStandardMaterial, Quaternion, SphereGeometry, Vector3, type BufferGeometry
} from 'three'

const yAxis=new Vector3(0,1,0)
const plain=new Quaternion()
const at=new Vector3(), scale=new Vector3(), axis=new Vector3(), dir=new Quaternion()
const spin=new Euler(), offset=new Matrix4(), mat=new Matrix4(), ink=new Color()

/** Actor-local immediate primitives. Reuse typed instance buffers instead of hundreds
 * of draw calls or allocating a new scene tree whenever the silhouette changes. */
export class Shapes {
  readonly root=new Group()
  private material=new MeshStandardMaterial({roughness:.72,flatShading:true})
  private batch(geo:BufferGeometry,count:number){
    const mesh=new InstancedMesh(geo,this.material,count)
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
  private balls = this.batch(new SphereGeometry(1,12,8),136)
  private cubes = this.batch(new BoxGeometry(),96)
  private tubes = this.batch(new CylinderGeometry(1,1,1,12),128)
  private stack = Array.from({length:8},()=>new Matrix4())
  private depth = 0

  begin(){
    this.depth=0
    this.balls.count=this.cubes.count=this.tubes.count=0
  }
  end(){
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
    this.material.dispose()
    this.root.clear()
  }
}
