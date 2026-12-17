import * as T from 'three'
import type {Anchor} from '../../shared/types'
import {TAU, type Tint} from './art'

/** Fake the broad, soft part of ambient lighting without a second depth pass.
 * RGBA fans are batched once per scene; no floor textures and no screen-space cost.
 * The sun's shadow map still supplies the directional silhouettes on higher settings. */
class GroundPaint {
  private p:number[]=[]
  private c:number[]=[]
  private i:number[]=[]
  dab(x:number,y:number,z:number,rx:number,rz:number,tint:Tint,strength:number,steps=20) {
    const color=new T.Color(tint)
    const start=this.p.length/3
    this.p.push(x,y,z)
    this.c.push(color.r,color.g,color.b,strength)
    for(const [radius,opacity] of [[.5,.69],[.79,.15],[1,0]]) {
      const row=this.p.length/3
      for(let j=0;j<steps;j++){
        const a=TAU*j/steps
        this.p.push(x+Math.cos(a)*rx*radius,y,z+Math.sin(a)*rz*radius)
        this.c.push(color.r,color.g,color.b,strength*opacity)
        const cur=row+j,next=row+(j+1)%steps
        if(row===start+1)this.i.push(start,next,cur)
        else this.i.push(cur-steps,next,cur,cur-steps,next-steps,next)
      }
    }
    return this
  }
  mesh(order:number) {
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(this.p,3))
    geo.setAttribute('color',new T.Float32BufferAttribute(this.c,4))
    geo.setIndex(this.i)
    const model=new T.Mesh(geo,new T.MeshBasicMaterial({vertexColors:true,depthWrite:false,transparent:true}))
    model.renderOrder=order
    return model
  }
}

export function paintGround(zone:number,anchors:Anchor[]) {
  const b=new GroundPaint()
  if(zone===1) {
    for(const x of [-6.6,0,6.6])for(const z of [-8,-2,5.9])
      b.dab(x,.001,z,4.76,3.54,0xffcb74,.105)
    for(const side of [-1,1]){
      b.dab(12*side,.003,0,1.385,18.3,0x231828,.368)
      b.dab(0,.003,12*side,18.3,1.385,0x231828,.368)
    }
  } else if(zone===3||zone===4||zone===0) {
    const tone=zone===3?0x84e8ff:0xffda84
    for(const x of [-7,0,7])for(const z of [-7,0,7])b.dab(x,.001,z,5.014,5.118,tone,.086)
  } else if(zone>=10) {
    b.dab(0,-.013,-2,6.226,6.226,zone===11?0x2ccffc:0xffcf68,.136,32)
  }
  for(const a of anchors){
    if(a.kind==='coop')continue
    const radius=a.radius+.56
    // Put the fall-off under the lit ring and above the stand's base plate.
    b.dab(a.x,.013,a.z,radius,radius*.923,0x110e25,.439,16)
    if(a.kind==='portal')b.dab(a.x,.014,a.z,1.51,1.369,0x10f6b9,.206)
    if(a.kind==='lift'&&zone>=3)b.dab(a.x,.014,a.z,.944,.943,0x8963ff,.121,12)
  }
  const ao=b.mesh(-2)
  ao.name='Мягкий свет на полу'
  return ao
}

export function cargoContact() {
  const shadow=new GroundPaint().dab(0,0,0,1,1,0x100b23,.51,24).mesh(-1)
  shadow.name='Контактная тень груза'
  return shadow
}
