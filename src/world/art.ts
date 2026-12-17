import * as T from 'three'

/** One indexed vertex-color batch for hundreds of independent, low-poly parts. */
type V = [number, number, number]
export type Tint = number | string
const geometries = new Map<string,T.BufferGeometry>()
function geom(key:string, create:()=>T.BufferGeometry) {
  let g = geometries.get(key)
  if (!g) { g = create(); geometries.set(key,g) }
  return g
}
const cube = geom('box',()=>new T.BoxGeometry())
const up = new T.Vector3(0,1,0)
const q = new T.Quaternion(), v = new T.Vector3(), s = new T.Vector3()
const e = new T.Euler(), matrix = new T.Matrix4(), normal = new T.Matrix3(), color = new T.Color()
export const PI=Math.PI, TAU=2*PI
export const ink=0x20243c, graphite=0x343b57, chrome=0xbfd2d8, gold=0xffbc41, white=0xfff3de, red=0xe94541, blue=0x2597cd, mint=0x2cdba9

export class Form {
  private p:number[]=[]
  private n:number[]=[]
  private c:number[]=[]
  private i:number[]=[]
  private transform=new T.Matrix4()
  /** Add a model in its own local frame. */
  at(x:number,y:number,z:number,fn:(m:Form)=>void,turn=0,k=1) {
    const old=this.transform
    this.transform=old.clone().multiply(matrix.makeRotationY(turn).scale(s.setScalar(k)).setPosition(x,y,z))
    fn(this); this.transform=old
    return this
  }
  private draw(g:T.BufferGeometry,x:number,y:number,z:number,w:number,h:number,d:number,tint:Tint) {
    matrix.compose(v.set(x,y,z),q,s.set(w,h,d)).premultiply(this.transform)
    normal.getNormalMatrix(matrix)
    const p=g.getAttribute('position'), n=g.getAttribute('normal'), index=g.getIndex()
    const offset=this.p.length/3
    color.set(tint)
    for (let j=0;j<p.count;j++) {
      v.fromBufferAttribute(p,j).applyMatrix4(matrix)
      this.p.push(v.x,v.y,v.z)
      v.fromBufferAttribute(n,j).applyNormalMatrix(normal)
      this.n.push(v.x,v.y,v.z)
      this.c.push(color.r,color.g,color.b)
    }
    if(index) for(let j=0;j<index.count;j++) this.i.push(offset+index.getX(j))
    else for(let j=0;j<p.count;j++) this.i.push(offset+j)
    return this
  }
  box(x:number,y:number,z:number,w:number,h:number,d:number,tint:Tint,yaw=0,pitch=0,roll=0) {
    q.setFromEuler(e.set(pitch,yaw,roll,'YXZ'))
    return this.draw(cube,x,y,z,w,h,d,tint)
  }
  cyl(x:number,y:number,z:number,r:number,h:number,tint:Tint,top=r,seg=12,roll=0,pitch=0) {
    const ratio=r>0?top/r:0
    const g=geom('c'+seg+':'+ratio,()=>new T.CylinderGeometry(ratio,1,1,seg))
    q.setFromEuler(e.set(pitch,0,roll))
    return this.draw(g,x,y,z,r,h,r,tint)
  }
  ball(x:number,y:number,z:number,w:number,h:number,d:number,tint:Tint,detail=1) {
    const g=geom('s'+detail,()=>new T.IcosahedronGeometry(.5,detail))
    q.identity()
    return this.draw(g,x,y,z,w,h,d,tint)
  }
  rod(a:V,b:V,r:number,tint:Tint,seg=8) {
    const g=geom('c'+seg+':1',()=>new T.CylinderGeometry(1,1,1,seg))
    v.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]); const h=v.length()
    if(h<1e-5) return this
    q.setFromUnitVectors(up,v.normalize())
    return this.draw(g,(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,r,h,r,tint)
  }
  ring(x:number,y:number,z:number,r:number,tube:number,tint:Tint,pitch=0,yaw=0,seg=24) {
    const ratio=tube/r
    const g=geom('t'+seg+':'+ratio,()=>new T.TorusGeometry(1,ratio,6,seg))
    q.setFromEuler(e.set(pitch,yaw,0,'YXZ'))
    return this.draw(g,x,y,z,r,r,r,tint)
  }
  mesh(shadow=true,lit=true) {
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(this.p,3))
    g.setAttribute('normal',new T.Float32BufferAttribute(this.n,3))
    g.setAttribute('color',new T.Float32BufferAttribute(this.c,3))
    g.setIndex(this.i)
    const m=lit?new T.MeshLambertMaterial({vertexColors:true}):new T.MeshBasicMaterial({vertexColors:true})
    const obj=new T.Mesh(g,m)
    obj.castShadow=shadow; obj.receiveShadow=lit
    this.p=[];this.c=[];this.i=[];this.n=[]
    return obj
  }
}
export function disposeObject(obj:T.Object3D) {
  const materials=new Set<T.Material>(), geometries=new Set<T.BufferGeometry>()
  obj.traverse(child=>{
    if (child instanceof T.Mesh || child instanceof T.Points || child instanceof T.Sprite) {
      if (!(child instanceof T.Sprite)) geometries.add(child.geometry)
      if(Array.isArray(child.material)) child.material.forEach(m=>materials.add(m))
      else materials.add(child.material)
    }
    if(child instanceof T.Light) child.dispose()
  })
  for(const g of geometries) g.dispose()
  for(const mat of materials) {
    if ('map' in mat && mat.map instanceof T.Texture) mat.map.dispose()
    mat.dispose()
  }
  obj.removeFromParent()
}
