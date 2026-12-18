import { Form, PI } from './art'
import type { Anchor } from '../../shared/types'

type Segment=readonly [number,number,number,number]
const stencil:Readonly<Record<string,readonly Segment[]>>={
  С:[[1,0,.18,0],[.18,0,0,.16],[0,.16,0,.84],[0,.84,.18,1],[.18,1,1,1]],
  Т:[[0,0,1,0],[.5,0,.5,1]],
  А:[[0,1,.48,0],[.52,0,1,1],[.21,.64,.79,.64]],
  Р:[[0,1,0,0],[0,0,.82,0],[.82,0,1,.16],[1,.16,1,.40],[1,.40,.82,.54],[.82,.54,0,.54]],
}

/** A physical floor stencil visible before either player turns towards the
 * first rack. The upright label at the rack still marks the destination. */
export function starterWayfinding(f:Form,target:Pick<Anchor,'x'|'z'>){
  const x=-.025,z=3.05,top=.021,paint=0xf5e3b5
  const face=(a:number,b:number,w:number,h:number,tint:number,layer=0)=>f.paint(a,top+layer,b,w,h,tint,0,-PI/2)
  const stroke=(a:number,b:number,c:number,d:number,w:number,tint=paint)=>{
    const dx=c-a,dz=d-b
    f.paint((a+c)*.5,top+.004,(b+d)*.5,Math.hypot(dx,dz)+w*.20,w,tint,Math.atan2(-dz,dx),-PI/2)
  }
  face(x,z,1.26,.60,0x24444b)
  for(const edge of [-1,1])face(x,z+edge*.274,1.15,.021,0x649a97,.002)
  const dx=target.x-x,dz=target.z-z,norm=Math.hypot(dx,dz)||1
  const u=dx/norm,v=dz/norm,ox=x-.352,oz=z
  const tipX=ox+u*.248,tipZ=oz+v*.248
  stroke(ox-u*.182,oz-v*.182,tipX,tipZ,.049)
  for(const edge of [-1,1])
    stroke(tipX,tipZ,tipX-u*.179-v*edge*.119,tipZ-v*.179+u*edge*.119,.049)
  for(const [i,char] of [...'СТАРТ'].entries()){
    const xx=x-.094+i*.139
    for(const [a,b,c,d] of stencil[char]??[])
      stroke(xx+a*.103,z-.156+b*.312,xx+c*.103,z-.156+d*.312,.028)
  }
}
