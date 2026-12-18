import {Box3, BufferAttribute, Group, Mesh, Vector3} from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {Form, chrome, gold, graphite, ink, PI} from './art'
import {makeLift} from './lift'
import {heldLiftSize,liftContact,type LiftContact} from './lift-scale'

/** A steel handling frame stays on the actual load during picking, lifting
 * and replacement. The bright surfaces are real tubes exactly at the pose
 * cue's datum, not decorative objects with an offset guessed from the camera. */
function frame(spec:LiftContact){
  const b=new Form()
  const {size,bottom,lip,span}=spec
  const y=spec.hands[0][1], rear=size.z*.33
  const r=spec.skids.x
  const w=Math.max(r+.075,span+.092)
  const rail=Math.max(.278,span+.064)
  const foot=-bottom
  for(const side of [-1,1]){
    // Rubber saddles and steel webs actually sit against the underside of
    // the model, instead of floating at hand height in front of its face.
    const x=side*r
    b.cushion(x,foot+.026,0,Math.min(w*.43,.148),.051,2*spec.skids.halfDepth,graphite)
    b.box(x,foot+.0275,0,.083,.055,2*spec.skids.halfDepth,ink)
    b.rod([side*rail,y,-lip],[x,y,-size.z*.30],.016,chrome,6,false)
    b.rod([x,y,-size.z*.30],[x,foot+.041,rear],.015,graphite,6,false)
    b.cyl(side*rail,y,-lip,.037,.042,gold,undefined,10,PI/2)
    b.rod([side*(span-.047),y,-lip],[side*(span+.047),y,-lip],.027,ink,10)
    for(const z of [-1,1])b.cyl(x,foot+.05,z*size.z*.30,.022,.025,chrome,undefined,6)
  }
  b.rod([-rail,y,-lip],[rail,y,-lip],.016,chrome,8,false)
  b.box(0,foot+.022,Math.min(.02,size.z*.14),2*w,.044,.092,graphite)
  const mesh=b.mesh()
  mesh.name='Несущая оснастка'
  return mesh
}

/** Join the frame to the load's primary opaque vertex-colour surface.
 * Other children, such as a transparent ring, retain their own materials. */
function bakeFrame(body:Group,hardware:Mesh){
  const surface=body.children[0]
  if(!(surface instanceof Mesh)||Array.isArray(surface.material)||!surface.material.vertexColors||surface.material.transparent)return false
  const a=surface.geometry
  const g=a.index?hardware.geometry.clone():hardware.geometry.toNonIndexed()
  const sameAttributes=Object.keys(a.attributes).every(k=>!!g.attributes[k])&&
    Object.keys(g.attributes).every(k=>!!a.attributes[k])
  if(!sameAttributes){g.dispose();return false}
  body.updateMatrix();surface.updateMatrix()
  g.applyMatrix4(body.matrix.clone().multiply(surface.matrix).invert())
  // Specialized procedural bodies may use Float32 normals where Form uses
  // normalized shorts. Convert the tiny rail, not the larger original mesh.
  for(const [key,from] of Object.entries(g.attributes)){
    const to=a.getAttribute(key)
    if(from.array.constructor===to.array.constructor&&from.normalized===to.normalized)continue
    const Data=to.array.constructor as {new(size:number):typeof to.array}
    const attr=new BufferAttribute(new Data(from.count*from.itemSize),from.itemSize,to.normalized)
    for(let i=0;i<from.count;i++)for(let j=0;j<from.itemSize;j++){
      attr.setComponent(i,j,from.getComponent(i,j))
    }
    g.setAttribute(key,attr)
  }
  const merged=mergeGeometries([a,g],false)
  g.dispose()
  if(!merged)return false
  surface.geometry=merged
  a.dispose()
  hardware.geometry.dispose()
  if(!Array.isArray(hardware.material))hardware.material.dispose()
  return true
}

export function stationCargo(id:number){
  const body=makeLift(id,heldLiftSize(id))
  const bounds=new Box3().setFromObject(body,true)
  const size=bounds.getSize(new Vector3())
  // Planet rings/terrain can have a centre that is not half of the total
  // height. Use the actual lower vertex, so putting them down is contact
  // with the deck plane rather than a scale-derived guess.
  const contact=liftContact(id,size,Math.max(.008,-bounds.min.y))
  const hardware=contact.cradle?frame(contact):undefined
  if(hardware&&bakeFrame(body,hardware))return {body,hardware:undefined,contact}
  if(hardware)hardware.name='Несущая оснастка '+id
  return {body,hardware,contact}
}
