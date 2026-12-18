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
/** IcosahedronGeometry is normally unindexed to support UV seams. The world
 * paints only vertex colours, so exactly coincident smooth vertices can share
 * an index. Flat-shaded zero-detail solids intentionally keep separate faces. */
function sphere(detail:number) {
  const shape=new T.IcosahedronGeometry(.5,detail)
  shape.deleteAttribute('uv')
  if(!detail)return shape
  const p=shape.getAttribute('position'),n=shape.getAttribute('normal')
  const ids=new Map<string,number>(),verts:number[]=[],normals:number[]=[],ix:number[]=[]
  for(let i=0;i<p.count;i++){
    const key=[p.getX(i),p.getY(i),p.getZ(i),n.getX(i),n.getY(i),n.getZ(i)].join(':')
    let id=ids.get(key)
    if(id===undefined){
      id=ids.size
      ids.set(key,id)
      verts.push(p.getX(i),p.getY(i),p.getZ(i))
      normals.push(n.getX(i),n.getY(i),n.getZ(i))
    }
    ix.push(id)
  }
  shape.setAttribute('position',new T.Float32BufferAttribute(verts,3))
  shape.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
  shape.setIndex(ix)
  return shape
}

/** A 44-triangle rounded block (a box has 12). Six broad faces, twelve
 * bevel strips and eight corner facets. Reuses one geometry for all props. */
function softBlock(){
  const p:number[]=[],n:number[]=[],ix:number[]=[]
  const a=.39, position:V=[0,0,0],normal:V=[0,0,0]
  const corner=(sx:number,sy:number,sz:number,axis:number)=>{
    const bits=(sx>0?4:0)|(sy>0?2:0)|(sz>0?1:0)
    return bits*3+axis
  }
  for(const x of [-1,1])for(const y of [-1,1])for(const z of [-1,1]){
    for(let i=0;i<3;i++){
      const sign=[x,y,z]
      for(let j=0;j<3;j++){position[j]=sign[j]*(j===i?.5:a);normal[j]=sign[j]*(j===i?.989:.104)}
      p.push(...position);n.push(...normal)
    }
  }
  // Wind each small face outward, so depth/shadow rendering stays single-sided.
  function tri(a:number,b:number,c:number){
    const ux=p[b*3]-p[a*3],uy=p[b*3+1]-p[a*3+1],uz=p[b*3+2]-p[a*3+2]
    const vx=p[c*3]-p[a*3],vy=p[c*3+1]-p[a*3+1],vz=p[c*3+2]-p[a*3+2]
    const outward=(uy*vz-uz*vy)*p[a*3]+(uz*vx-ux*vz)*p[a*3+1]+(ux*vy-uy*vx)*p[a*3+2]
    if(outward>0)ix.push(a,b,c);else ix.push(a,c,b)
  }
  function quad(a:number,b:number,c:number,d:number){tri(a,b,c);tri(a,c,d)}
  for(let i=0;i<3;i++){
    const j=(i+1)%3,k=(i+2)%3
    for(const s of [-1,1]){
      const v=[0,0,0];v[i]=s
      const verts:number[]=[]
      for(const [u,w] of [[-1,-1],[1,-1],[1,1],[-1,1]]){v[j]=u;v[k]=w;verts.push(corner(v[0],v[1],v[2],i))}
      quad(verts[0],verts[1],verts[2],verts[3])
    }
    for(const s of [-1,1])for(const t of [-1,1]){
      const v=[0,0,0];v[i]=s;v[j]=t;v[k]=-1
      const a=corner(v[0],v[1],v[2],i),b=corner(v[0],v[1],v[2],j)
      v[k]=1
      quad(a,b,corner(v[0],v[1],v[2],j),corner(v[0],v[1],v[2],i))
    }
  }
  for(let c=0;c<8;c++)tri(c*3,c*3+1,c*3+2)
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('normal',new T.Float32BufferAttribute(n,3));g.setIndex(ix)
  return g
}
const cube = geom('box',()=>new T.BoxGeometry())
const up = new T.Vector3(0,1,0)
const q = new T.Quaternion(), v = new T.Vector3(), s = new T.Vector3()
const e = new T.Euler(), matrix = new T.Matrix4(), normal = new T.Matrix3(), color = new T.Color()
export const PI=Math.PI, TAU=2*PI
export const ink=0x20243c, graphite=0x343b57, chrome=0xbfd2d8, gold=0xffbc41, white=0xfff3de, red=0xe94541, blue=0x2597cd, mint=0x2cdba9

export class Form {
  // Keep only small draw commands until the final vertex/index counts are known.
  // Large growing number[]s used to dominate transient CPU memory on fast travel.
  private parts:{shape:T.BufferGeometry, pose:T.Matrix4, tint:Tint}[]=[]
  private vertices=0
  private indices=0
  private transform=new T.Matrix4()
  /** Add a model in its own local frame. */
  at(x:number,y:number,z:number,fn:(m:Form)=>void,turn=0,k=1) {
    const old=this.transform
    this.transform=old.clone().multiply(matrix.makeRotationY(turn).scale(s.setScalar(k)).setPosition(x,y,z))
    fn(this); this.transform=old
    return this
  }
  private draw(g:T.BufferGeometry,x:number,y:number,z:number,w:number,h:number,d:number,tint:Tint) {
    const pose=new T.Matrix4().compose(v.set(x,y,z),q,s.set(w,h,d)).premultiply(this.transform)
    this.parts.push({shape:g,pose,tint})
    const count=g.getAttribute('position').count
    this.vertices+=count
    this.indices+=g.getIndex()?.count??count
    return this
  }
  box(x:number,y:number,z:number,w:number,h:number,d:number,tint:Tint,yaw=0,pitch=0,roll=0) {
    q.setFromEuler(e.set(pitch,yaw,roll,'YXZ'))
    return this.draw(cube,x,y,z,w,h,d,tint)
  }
  /** Paint on an existing surface with one sided, shared opaque geometry. */
  paint(x:number,y:number,z:number,w:number,h:number,tint:Tint,yaw=0,pitch=0,roll=0) {
    q.setFromEuler(e.set(pitch,yaw,roll,'YXZ'))
    return this.draw(geom('paint-quad',()=>new T.PlaneGeometry()),x,y,z,w,h,1,tint)
  }
  cushion(x:number,y:number,z:number,w:number,h:number,d:number,tint:Tint,yaw=0,pitch=0,roll=0) {
    q.setFromEuler(e.set(pitch,yaw,roll,'YXZ'))
    return this.draw(geom('soft-block',softBlock),x,y,z,w,h,d,tint)
  }
  /** A flat-sided trapezoid, with the two upper corners inset independently. */
  slope(x:number,y:number,z:number,w:number,h:number,d:number,tint:Tint,left:number,right:number) {
    if(!left&&!right)return this.box(x,y,z,w,h,d,tint)
    const a=left/w,b=right/w
    const g=geom('slope:'+a+':'+b,()=>{
      const shape=new T.BoxGeometry()
      const p=shape.getAttribute('position')
      for(let j=0;j<p.count;j++)if(p.getY(j)>0)p.setX(j,p.getX(j)<0?-.5+a:.5-b)
      shape.computeVertexNormals()
      return shape
    })
    q.identity()
    return this.draw(g,x,y,z,w,h,d,tint)
  }
  cyl(x:number,y:number,z:number,r:number,h:number,tint:Tint,top=r,seg=12,roll=0,pitch=0) {
    const ratio=r>0?top/r:0
    const g=geom('c'+seg+':'+ratio,()=>new T.CylinderGeometry(ratio,1,1,seg))
    q.setFromEuler(e.set(pitch,0,roll))
    return this.draw(g,x,y,z,r,h,r,tint)
  }
  ball(x:number,y:number,z:number,w:number,h:number,d:number,tint:Tint,detail=1) {
    const g=geom('s'+detail,()=>sphere(detail))
    q.identity()
    return this.draw(g,x,y,z,w,h,d,tint)
  }
  rod(a:V,b:V,r:number,tint:Tint,seg=8,caps=true) {
    const g=geom((caps?'c':'open-c')+seg+':1',()=>new T.CylinderGeometry(1,1,1,seg,1,!caps))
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
    const positions=new Float32Array(this.vertices*3)
    const normals=lit?new Int16Array(this.vertices*3):null
    const colors=new Uint16Array(this.vertices*3)
    const indices=this.vertices>65535?new Uint32Array(this.indices):new Uint16Array(this.indices)
    let offset=0,i=0
    for(const {shape,pose,tint} of this.parts) {
      const p=shape.getAttribute('position'),n=shape.getAttribute('normal'),index=shape.getIndex()
      if(normals)normal.getNormalMatrix(pose)
      color.set(tint)
      // Keep dark tones: quantize linear RGB to sixteen bits, not eight.
      const cr=Math.round(color.r*65535),cg=Math.round(color.g*65535),cb=Math.round(color.b*65535)
      for(let j=0;j<p.count;j++){
        const k=(offset+j)*3
        v.fromBufferAttribute(p,j).applyMatrix4(pose)
        positions[k]=v.x;positions[k+1]=v.y;positions[k+2]=v.z
        colors[k]=cr;colors[k+1]=cg;colors[k+2]=cb
        if(normals) {
          v.fromBufferAttribute(n,j).applyNormalMatrix(normal)
          normals[k]=Math.round(v.x*32767)
          normals[k+1]=Math.round(v.y*32767)
          normals[k+2]=Math.round(v.z*32767)
        }
      }
      if(index)for(let j=0;j<index.count;j++)indices[i++]=offset+index.getX(j)
      else for(let j=0;j<p.count;j++)indices[i++]=offset+j
      offset+=p.count
    }
    this.parts=[];this.indices=0;this.vertices=0
    g.setAttribute('position',new T.BufferAttribute(positions,3))
    if(normals)g.setAttribute('normal',new T.BufferAttribute(normals,3,true))
    g.setAttribute('color',new T.BufferAttribute(colors,3,true))
    g.setIndex(new T.BufferAttribute(indices,1))
    const m=lit?new T.MeshLambertMaterial({vertexColors:true}):new T.MeshBasicMaterial({vertexColors:true})
    const obj=new T.Mesh(g,m)
    obj.castShadow=shadow; obj.receiveShadow=lit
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
