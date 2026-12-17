import { Group, Object3D, Scene, Vector3 } from 'three'
import { disposeObject, Form } from '../world/art'
import { makeLift } from '../world/lift'
import { machine } from '../world/stations'
import type { Avatar } from './avatar'
import type { Anchor } from '../../shared/types'
import type { Cue } from './pose'

const handCenter=new Vector3()
/** One cached prop and one optional twin of a single-user machine per player.
 * The room retains ownership of its rack and shared platform. */
export class Props {
  private weight?:Group
  private weightId=-1
  private twin?:Object3D
  private twinId=-1
  private starboard=false
  pairCenter?:number
  constructor(private scene:Scene){}
  /** Only the guest moves to the second lane when two athletes use the same station. */
  place(position:Vector3,a:Anchor,c:Cue,slot:number,shared:boolean){
    const id=c.exercise
    const twin=slot===1 && shared
    // Keep side-by-side singles out of the next machine and out of the
    // portal lane. The rear-most row grows toward the inside of the room.
    const spacing=a.x<=-5?2.16:-2.16
    const sign=slot===1?1:-1
    const handheld=id===1||id===2||id===3||id===15||c.lift>0
    this.pairCenter=shared?a.x+(handheld||id===17||id===18?0:spacing*.5):undefined
    position.set(a.x,id===10?.14:0,a.z)
    this.starboard=false
    if(id===17||id===18){
      position.x+=sign*.6
      if(id===18)position.y=.083
    }else if(handheld){
      // Stay on the inside whenever the fixture is against the back wall.
      position.z+=a.z>7?-a.radius-.42:a.radius+.42
      if(shared)position.x+=sign*.643
    }else if(twin){
      this.starboard=true
      position.x+=spacing
      if(id!==this.twinId){
        if(this.twin)disposeObject(this.twin)
        const model=new Form()
        machine(model,id)
        this.twin=model.mesh()
        this.twinId=id
        this.scene.add(this.twin)
      }
      this.twin!.position.set(position.x,0,position.z)
    }
  }
  update(avatar:Avatar,c:Cue){
    if(this.twin)this.twin.visible=this.starboard&&c.exercise===this.twinId
    const id=c.lift
    if(this.weight)this.weight.visible=id!==0
    if(!id)return
    if(id!==this.weightId){
      if(this.weight)disposeObject(this.weight)
      const width=id<=3?.359:id<9?.536:id<17?.865:id<32?1.27:1.55
      this.weight=makeLift(id,width)
      this.weightId=id
      this.scene.add(this.weight)
    }
    const model=this.weight!
    const [a,b]=avatar.pose.hands
    handCenter.lerpVectors(a,b,.5)
    handCenter.y+=model.userData.halfHeight+.022
    model.position.copy(handCenter).applyQuaternion(avatar.root.quaternion).add(avatar.root.position)
    model.rotation.y=avatar.root.rotation.y
  }
  dispose(){
    if(this.weight)disposeObject(this.weight)
    if(this.twin)disposeObject(this.twin)
  }
}
