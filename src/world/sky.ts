import * as T from 'three'
import {Form,PI,TAU} from './art'
import type {Stage} from './architecture'

interface Climate {
  horizon:number
  zenith:number
  top:number
  ground:number
  key:number
  power:number
  rim:number
  point:number
  shaft:number
  angle:[number,number,number]
}
const climates:Climate[] = [
  {horizon:0xffc7a6,zenith:0x757bcb,top:0xfff0e2,ground:0xa78095,key:0xffdeb7,power:2.1,rim:0x80e8ff,point:0xffc86e,shaft:1.9,angle:[-8,15,4]},
  {horizon:0x885860,zenith:0x452a48,top:0xe9f0ef,ground:0xad9585,key:0xffdcaf,power:2.39,rim:0xb0deeb,point:0xffc991,shaft:1.67,angle:[-12,14,2]},
  {horizon:0xc2ecfa,zenith:0x469fe5,top:0xe6faff,ground:0x648172,key:0xfff0c4,power:2.52,rim:0x88c8ff,point:0xffc275,shaft:2.0,angle:[-10,15,-7]},
  {horizon:0xffd49f,zenith:0x80caff,top:0xeaffff,ground:0x7d8d9f,key:0xffe4b7,power:2.33,rim:0x94d8ff,point:0x65eaff,shaft:1.77,angle:[13,11,-4]},
  {horizon:0xdf9386,zenith:0x434291,top:0xffe6ff,ground:0x99828e,key:0xffcb82,power:2.34,rim:0xac99ff,point:0xffbd51,shaft:1.72,angle:[-9,11,3]},
  {horizon:0x9cdbfc,zenith:0x3371c9,top:0xf4ffff,ground:0x748a92,key:0xfff7dc,power:2.6,rim:0x74afff,point:0x6bbcff,shaft:1.86,angle:[-7,15,-3]},
  {horizon:0xe6ba99,zenith:0x8997bf,top:0xf6daba,ground:0x978c97,key:0xffbf89,power:2.45,rim:0x6bc3ff,point:0xff7048,shaft:1.73,angle:[9,10,-10]},
  {horizon:0xc7e6fb,zenith:0x5577dc,top:0xe2f7ff,ground:0x9394a8,key:0xffffe8,power:2.37,rim:0x98e7ff,point:0xffd171,shaft:1.88,angle:[9,14,-4]},
  {horizon:0xffb177,zenith:0x6249a5,top:0xffd7e6,ground:0x9b7093,key:0xffbc7b,power:2.73,rim:0x76bdff,point:0xffb85d,shaft:1.78,angle:[-12,9,-3]},
  {horizon:0xb1dddd,zenith:0x79a4dc,top:0xf4faff,ground:0x8190a9,key:0xffdc98,power:2.55,rim:0xbadaff,point:0xffd7a1,shaft:1.86,angle:[7,15,-10]},
  {horizon:0xffedb5,zenith:0x50c4e6,top:0xfff4e3,ground:0x9284ae,key:0xffde80,power:2.83,rim:0xbbdeff,point:0xffbe41,shaft:1.86,angle:[-9,13,-8]},
  {horizon:0x221b47,zenith:0x06082a,top:0xb2c5fb,ground:0x9951c4,key:0xa9d3ff,power:2.62,rim:0xdf84ff,point:0x69e3ff,shaft:1.86,angle:[9,12,5]},
  {horizon:0x403779,zenith:0x0b0c37,top:0xffebff,ground:0xaf5eaf,key:0xffedb5,power:2.53,rim:0x57d4ff,point:0xc261ff,shaft:1.86,angle:[-8,13,6]}
]

export function climate(zone:number) {
  return climates[zone]??climates[1]
}

export function sky(s:Stage,zone:number) {
  if(zone===1)return
  const p=climate(zone)
  const dome=new T.SphereGeometry(77,32,28)
  const verts=dome.getAttribute('position'), cols:number[]=[]
  const bottom=new T.Color(p.horizon),top=new T.Color(p.zenith),tmp=new T.Color()
  const twilight=[0,4,6,8].includes(zone)
  const sunX=p.angle[0],sunZ=p.angle[2],len=Math.hypot(sunX,sunZ)||1
  const dx=sunX/len,dz=sunZ/len,trace=new T.Vector3(),warm=new T.Color(twilight?0xffce98:0xffe6bc)
  for(let i=0;i<verts.count;i++){
    const t=Math.max(0,Math.min(1,verts.getY(i)/42+.013))
    tmp.copy(bottom).lerp(top,Math.pow(t,.76))
    if(zone<11){
      trace.fromBufferAttribute(verts,i).normalize()
      const directional=Math.max(0,trace.x*dx+trace.z*dz)
      tmp.lerp(warm,Math.min(.5,directional**5*(twilight?.47:.21)*(1-t*.76)))
    }
    cols.push(tmp.r,tmp.g,tmp.b)
  }
  dome.setAttribute('color',new T.Float32BufferAttribute(cols,3))
  const mesh=new T.Mesh(dome,new T.MeshBasicMaterial({side:T.BackSide,vertexColors:true,depthWrite:false,fog:false}))
  mesh.renderOrder=-10
  s.decor.add(mesh)
  if(zone>=11)return
  const sun=new Form()
  const h=twilight?8.2:18.9
  sun.ball(dx*45,h,dz*45,twilight?6.1:4.7,twilight?6.1:4.7,4.7,twilight?0xffe9ad:0xfff6d5,2)
  const disc=sun.mesh(false,false);disc.material.fog=false;s.decor.add(disc)
  const clouds=new Form()
  for(let i=0;i<12;i++){
    const a=TAU*(i+.22*Math.sin(i*9.1))/12
    const l=31+(i*17%13)
    clouds.at(Math.sin(a)*l,5.75+(i*7%13),Math.cos(a)*l,b=>{
      const c=twilight?0xffd5b9:0xf2f9f7, grey=twilight?0xc2a8b0:0xc2d7db
      const count=3+i%3
      for(let j=0;j<count;j++){
        const amp=Math.sin(PI*(j+.5)/count),x=(j-(count-1)*.5)*2.22
        b.ball(x,.52+amp*(1.12+(i%3)*.22),(.5-j%2)*.55,3.8+amp*1.7,1.12+amp*2.36,2.79+amp*1.2,c,1)
      }
      b.ball(0,.36,0,3.6+count*1.8,.99,3.36,grey,1)
    },a,.64+(i%5)*.136)
  }
  const bank=clouds.mesh(false,false)
  s.decor.add(bank)
  s.animate.push(t=>bank.rotation.y=t*.0036)
}
