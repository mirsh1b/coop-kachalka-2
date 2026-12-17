import { DynamicDrawUsage, InstancedMesh, Matrix4, type Scene } from 'three'
import { cargoContact } from '../world/shading'
import type { Avatar } from './avatar'

const transform=new Matrix4()

function footprint(){
  const {geometry,material}=cargoContact()
  const mesh=new InstancedMesh(geometry,material,3)
  mesh.name='Опора спортсмена'
  mesh.frustumCulled=false
  mesh.instanceMatrix.setUsage(DynamicDrawUsage)
  mesh.renderOrder=-1
  material.polygonOffset=true
  material.polygonOffsetFactor=-1
  material.polygonOffsetUnits=-1
  return mesh
}

/** One draw call for a soft body shadow plus both soles, including Low quality.
 * Use local foot positions so the dark cores follow the stride and leave the
 * ground in flight. Unlike a projected shadow this needs no shadow atlas. */
export class Contact {
  private mesh=footprint()
  constructor(scene:Scene){scene.add(this.mesh)}
  update(avatar:Avatar,exercise=0){
    const m=this.mesh,{root,pose}=avatar
    m.visible=root.visible
    if(!m.visible)return
    const base=exercise===10?.14:exercise===18?.083:0
    const air=Math.max(0,root.position.y-base+Math.min(pose.feet[0].y,pose.feet[1].y)-.105)
    const spread=Math.min(.31,air*.204)
    const stance=Math.abs(pose.feet[0].x-pose.feet[1].x)
    m.position.set(root.position.x,base+.021,root.position.z)
    m.quaternion.copy(root.quaternion)
    m.material.opacity=.67/(1+air*2.35)
    transform.makeScale(.286+.59*stance+spread,1,exercise===7?.74:.321+spread)
    m.setMatrixAt(0,transform.setPosition(pose.hip.x,0,pose.hip.z+.023))
    m.count=1
    for(const foot of pose.feet){
      const size=1-Math.max(0,foot.y-.105)*4.7
      if(air>.19||size<.02)continue
      transform.makeScale(.159*size,1,.252*size)
      m.setMatrixAt(m.count++,transform.setPosition(foot.x,0,foot.z+.055))
    }
    m.instanceMatrix.needsUpdate=true
  }
  dispose(){
    this.mesh.removeFromParent()
    this.mesh.dispose()
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
  }
}
