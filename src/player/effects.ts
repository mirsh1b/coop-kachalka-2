import {
  AdditiveBlending, Color, DynamicDrawUsage, InstancedMesh, Matrix4,
  MeshBasicMaterial, OctahedronGeometry, Quaternion, Vector3, type Scene
} from 'three'
import { SPECS } from '../../shared/rpg'
import type { PlayerState, RoomState } from '../../shared/types'
import type { Outfit } from './avatar'

const up=new Vector3(0,1,0),point=new Vector3(),rot=new Quaternion(),size=new Vector3()
const matrix=new Matrix4(),colour=new Color()
const capacity=84
function sparks(){
  const m=new InstancedMesh(new OctahedronGeometry(.5),new MeshBasicMaterial({
    transparent:true,blending:AdditiveBlending,depthWrite:false,opacity:.87,toneMapped:false,
  }),capacity)
  m.instanceMatrix.setUsage(DynamicDrawUsage)
  m.setColorAt(0,colour)
  m.instanceColor!.setUsage(DynamicDrawUsage)
  m.frustumCulled=false
  m.name='Заряд'
  m.count=0
  return m
}
type Batch=ReturnType<typeof sparks>
function spark(m:Batch,c:string|number,x:number,y:number,z:number,r:number,h:number,twist=0){
  if(m.count>=capacity)return
  matrix.compose(point.set(x,y,z),rot.setFromAxisAngle(up,twist),size.set(r,h,r))
  m.setMatrixAt(m.count,matrix)
  m.setColorAt(m.count++,colour.set(c))
}
function commit(m:Batch){
  m.visible=m.count>0
  m.instanceMatrix.needsUpdate=true
  m.instanceColor!.needsUpdate=true
}
function release(m?:Batch){
  if(m){
    m.removeFromParent()
    m.dispose()
    m.material.dispose()
    m.geometry.dispose()
  }
}

/** Short world-space trail and locally animated shoulder sparks. No particles
 * survive a scene change, and each effect is bounded to one draw call. */
export class Field {
  private batch?:Batch
  private trail:Vector3[]=[]
  private lastStep=0
  private lastLevel=0
  private levelAt=-3
  private impactAt=-3
  private wasLanding=false
  constructor(private scene:Scene){}
  update(t:number,room:RoomState,p:PlayerState,pos:Vector3,gear:Outfit,active:boolean,anim=p.anim){
    if(this.lastLevel&&p.level>this.lastLevel)this.levelAt=t
    this.lastLevel=p.level
    const boosted=p.abilityUntil>room.now||p.boostedUntil>room.now
    const synced=p.lastSync>0&&room.now-p.lastSync<800
    const divine=room.world.unionUntil>room.now
    const empowered=boosted||divine||synced
    const age=t-this.levelAt
    const level=age<1.38
    const landing=anim==='land'
    if(landing&&!this.wasLanding)this.impactAt=t
    this.wasLanding=landing
    const impact=(t-this.impactAt)/.39
    const rep=p.lastRep>0?(room.now-p.lastRep)/610:2
    const training=p.level>=10&&rep>=0&&rep<1
    const running=anim==='sprint'
    const trail=gear.trail || (p.level>=20?p.level>=80?'#63eaff':'#b17bff':'')
    const aura=gear.aura || (room.world.friendship>=25||p.level>=90?'#ffcd52':p.level>=30?'#6addff':'')
    if(!active||(!empowered&&!level&&!trail&&!aura&&!training&&!running&&impact>=1)){
      if(this.batch)this.batch.visible=false
      this.lastStep=0
      return
    }
    if(!this.batch){
      this.batch=sparks()
      this.scene.add(this.batch)
    }
    const m=this.batch
    m.count=0
    const {x,y,z}=pos
    if(impact>=0&&impact<1){
      const large=p.level>=70
      const count=large?18:8
      const radius=.20+impact*(large?1.22:.58)
      for(let j=0;j<count;j++){
        const a=j*Math.PI*2/count
        const r=(large?.158:.10)*(1-impact*.86)
        spark(m,large?0xb7f7ff:0xf2deb5,x+Math.sin(a)*radius,y+.04+.09*Math.sin(impact*Math.PI),z+Math.cos(a)*radius,r,r*.49,a)
      }
    }
    if(training||running){
      const count=training?7:4
      for(let j=0;j<count;j++){
        const k=training?rep:(t*3+j*.25)%1
        const a=2*Math.PI*j/count
        const radius=(training?.43:.19)+k*.22
        const r=(1-k)*.057
        spark(m,training?0xffdc77:0xfad7b1,x+Math.cos(a)*radius,y+(training?.84+k*.72:.03+k*.19),
          z+Math.sin(a)*radius,r,training?r*2.7:r,a)
      }
    }
    if(trail){
      if(this.trail.length===0)for(let i=0;i<13;i++)this.trail.push(pos.clone())
      const prev=this.trail[0]
      if(!this.lastStep || prev.distanceToSquared(pos)>9){
        for(const v of this.trail)v.copy(pos)
        this.lastStep=t
      }
      if(t-this.lastStep>.04){
        this.lastStep=t
        for(let i=this.trail.length-1;i>0;i--)this.trail[i].copy(this.trail[i-1])
        prev.copy(pos)
      }
      for(let j=1;j<this.trail.length;j++){
        const f=this.trail[j],r=.118*(1-j/this.trail.length)
        if(f.distanceToSquared(pos)>.065)spark(m,trail,f.x,f.y+.071,f.z,r,r*.49,t*4+j)
      }
    }
    const spec=boosted?SPECS.find(s=>s.id===p.spec):undefined
    const color=divine?'#ffe375':spec?spec.color:synced?'#5dffce':aura
    if(color){
      const count=empowered?26:p.level>=80?22:p.level>=50?17:p.level>=40?12:8
      for(let j=0;j<count;j++){
        const k=(j*.618+t*(empowered?1.013:.51))%1
        const a=t*(spec?.id==='athlete'?5.2:1.75)+j*2.39
        const radius=.56+.12*Math.sin(a+2*k)+.1*(p.level/100)
        const r=(.014+.046*Math.sin(Math.PI*k))*(empowered?1.27:p.level>=80?1.1:p.level>=50?.93:.74)
        const rise=spec?.id==='runner'?.29:spec?.id==='lucky'?1.97:!empowered&&p.level<40?.21:1.67
        spark(m,j%5===0?0xfff1de:p.level>=80&&j%3===0?0x99bcff:color,x+Math.cos(a)*radius,y+.078+rise*k,z+Math.sin(a)*radius,r,
          spec?.id==='lifter'?r*5.5:spec?.id==='builder'?r*3:spec?.id==='coach'?r*1.35:r*1.93,a)
      }
    }
    if(level||divine||p.level>=90){
      const cycle=level?age/1.38:1
      const radius=.37+.17*Math.sin(Math.PI*cycle)
      const lift=level?.20+cycle*2.14:2.24
      for(let j=0;j<20;j++){
        const a=j*Math.PI/10+t*1.24
        spark(m,j%3===0?0xfffbcb:0xfdd654,x+radius*Math.cos(a),y+lift+.026*Math.sin(a*3),
          z+radius*Math.sin(a),.068,j%5?.046:.16,a)
      }
    }
    commit(m)
  }
  dispose(){
    release(this.batch)
    this.batch=undefined
    this.trail.length=0
  }
}

/** Shared co-op tether: deliberately separate from both actors to avoid
 * rendering it twice and to retain natural parallax on either client. */
export class Link {
  private batch?:Batch
  constructor(private scene:Scene){}
  update(t:number,a:Vector3|undefined,b:Vector3|undefined,enabled:boolean){
    if(!enabled||!a||!b){
      if(this.batch)this.batch.visible=false
      return
    }
    if(!this.batch){
      this.batch=sparks()
      this.scene.add(this.batch)
    }
    const m=this.batch
    m.count=0
    const length=Math.max(12,Math.min(64,Math.ceil(a.distanceTo(b)*9)))
    for(let i=0;i<length;i++){
      const u=(i/length+t*.43)%1
      const phase=t*7.4+u*12
      const r=.045+.055*Math.sin(u*Math.PI)**2
      spark(m,i%3===0?'#ffe985':'#87eafd',a.x+(b.x-a.x)*u,a.y+(b.y-a.y)*u+1.04+.56*Math.sin(u*Math.PI)+.06*Math.cos(phase),
        a.z+(b.z-a.z)*u+.085*Math.sin(phase),r,r*1.24,phase)
    }
    commit(m)
  }
  dispose(){release(this.batch);this.batch=undefined}
}
