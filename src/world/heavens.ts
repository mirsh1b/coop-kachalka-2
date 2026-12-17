import * as T from 'three'
import {Form,PI,TAU,graphite,ink,white,gold,blue,chrome,red,mint,type Tint} from './art'
import {lettering,type Stage} from './architecture'
import {statue} from './gym'
import {landmark} from './landmarks'
import {planet} from './planets'

function altar(s:Stage,divine:boolean,station=false) {
  const {floor:f,light:l}=s
  const pad=station?0x263e5c:divine?0x34336b:0xf5ebca
  const edge=station?0x7995bc:divine?0xd89847:0xe9a646
  const runes=station?0x3fdbfc:divine?0xffdc73:0xfff0a8
  const base=station?0x14203d:divine?0x1d1b40:0xad8370
  f.cyl(0,-1.412,0,9.614,2.273,base,16.91,24)
  f.cyl(0,-.441,0,16.914,.279,edge,16.914,24)
  f.cyl(0,-.213,0,16.961,.39,pad,16.961,24)
  for(const r of [2.614,5.697,11.774,15.731]){
    f.ring(0,0,r===2.614?-2:0,r,.051,edge,PI/2,0,64)
    l.ring(0,.009,r===2.614?-2:0,r+.119,.017,runes,PI/2,0,64)
  }
  for(let i=0;i<24;i++) {
    const a=TAU*i/24
    // A circular railing used to cut through the square walkable corners.
    const railing=station&&Math.max(Math.abs(Math.cos(a)),Math.abs(Math.sin(a)))>.96
    f.at(0,0,0,b=>{
      b.box(0,-.015,13.787,.082,.043,4.27,edge)
      b.box(0,-.013,8.678,.039,.037,5.931,edge)
      b.box(0,.029,10.839,.434,.071,.434,edge,PI/4)
      b.box(0,.019,15.058,.923,.041,.923,edge,PI/4)
      b.box(0,.036,15.058,.676,.059,.676,base,PI/4)
      if(railing){
        b.box(0,.253,12.631,2.65,.529,.813,0x283951)
        b.box(0,.579,12.649,2.392,.137,.508,chrome)
      }
    },a)
    l.at(0,0,0,b=>{
      for(const d of [-1,1]) {
        b.box(d*.695,.017,13.737,.082,.037,1.574,runes,d*.224)
        if(railing)b.box(d*.607,.277,12.215,.693,.163,.047,runes)
      }
    },a)
  }
}

function column(m:Form,high:number,main:Tint,edge:Tint) {
  m.box(0,.267,0,2.051,.534,2.051,main)
  m.cyl(0,.692,0,1.024,.316,edge,.932,12)
  m.cyl(0,high*.5,0,.653,high-.689,main,.537,12)
  for(const y of [.953,high-.717,high-.469])m.cyl(0,y,0,.732,.196,edge,undefined,12)
  m.box(0,high-.106,0,1.812,.362,1.812,main)
  for(let j=0;j<8;j++)m.at(0,0,0,b=>b.cyl(0,high*.49,.581,.057,high-1.963,main,undefined,6),TAU*j/8)
}

export function olympus(s:Stage) {
  const {floor:f,structure:m,light:l,decor}=s
  altar(s,false)
  for(let i=0;i<12;i++){
    const a=TAU*(i+.5)/12
    const radius=i%3===1?18.61:13.679
    m.at(0,0,0,b=>{
      b.at(0,0,-radius,k=>column(k,i===0||i===11?8.148:7.123,0xffe6bd,gold))
      b.cyl(0,-1.092,-radius,1.078,2.177,0x997d75,1.894,8)
    },a)
    l.at(0,0,0,b=>b.ring(0,1.394,-radius,.718,.044,0xffde62,PI/2),a)
  }
  f.box(0,8.178,-13.205,9.608,.606,2.164,0xf5ddb7)
  for(const d of [-1,1]){
    f.box(d*2.351,9.219,-13.18,5.027,.34,2.136,gold,0,0,-d*.327)
    m.at(d*7.348,0,-13.283,b=>statue(b),-d*.289,1.394)
    m.at(d*12.938,0,1.559,b=>statue(b),-d*1.319,1.039)
  }
  for(let i=0;i<19;i++){
    const a=TAU*i/19
    const radius=32.748+(i%3)*6.11
    f.at(Math.sin(a)*radius,-6.116-i%4,Math.cos(a)*radius,b=>landmark(b,49),a,4.691+i%5*.579)
  }
  const mist=new Form()
  for(let i=0;i<56;i++){
    const a=TAU*i/56, r=18.381+Math.sin(i*12.753)*4.442
    mist.ball(Math.sin(a)*r,-2.613+(i%3)*.463,Math.cos(a)*r,5.437+(i%4)*1.12,3.719+i%4*.351,6.592,0xfff0e2,1)
  }
  const bank=mist.mesh(false,false)
  decor.add(bank)
  s.animate.push(t=>{bank.rotation.y=t*.012;bank.position.y=Math.sin(t*.392)*.35})
  lettering(decor,'ХРАМ ОЛИМПА',0,7.208,-12.068,5.77,1.153,gold,0x524458)
}

function galaxy(s:Stage,divine:boolean) {
  const p:number[]=[],c:number[]=[]
  const scratch=new T.Color()
  const colors=divine?[0x906aff,0x6a60f6,0xffd186,0xfcd5ff,0xd78add]:[0x536ccc,0xbfd9f7,0x9b6ad9,0x8db5ff,0x5daaf6]
  for(let i=0;i<865;i++) {
    const a=i*2.399963, h=(i/865)*2-1, r=Math.sqrt(1-h*h),dist=31+(i*17%20)
    p.push(dist*Math.sin(a)*r,h*dist,Math.cos(a)*r*dist)
    scratch.setHex(i%3?colors[i%5]:white)
    c.push(scratch.r,scratch.g,scratch.b)
  }
  for(let i=0;i<1326;i++){
    const t=i*.002357
    const r=1+(i%187)*.082, e=Math.sin(i*91.858)*.717
    const a=t+r*.385+(i%3)*TAU/3
    const x=Math.sin(a)*r,z=Math.cos(a)*r
    p.push(11.575+x,9.871+z*.416+x*.378+e,-30.928+z*.779-x*.437)
    scratch.setHex(i%8===0?white:colors[i%5])
    c.push(scratch.r,scratch.g,scratch.b)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(p,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(c,3))
  const stars=new T.Points(geo,new T.PointsMaterial({vertexColors:true,size:.193,sizeAttenuation:true,
    transparent:true,blending:T.AdditiveBlending,opacity:.883,depthWrite:false}))
  s.decor.add(stars)
  s.animate.push(t=>{stars.rotation.y=Math.sin(t*.031)*.291;stars.material.opacity=.83+.165*Math.cos(t*1.379)})
}

function ribbons(s:Stage) {
  const p:number[]=[],c:number[]=[]
  const tint=new T.Color()
  for(let i=0;i<11;i++){
    const a=i*TAU/11,r=2.856+.326*Math.sin(i)
    for(let j=0;j<21;j++){
      const d=j/20,h=d*4.793
      p.push(Math.cos(a+d)*r,h,Math.sin(a+d)*r)
      tint.setHex(i%2?0xffda73:0x84e8ff).multiplyScalar(1-d*.647)
      c.push(tint.r,tint.g,tint.b)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(p,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(c,3))
  const swirls=new T.Points(geo,new T.PointsMaterial({vertexColors:true,size:.074,sizeAttenuation:true,
    transparent:true,blending:T.AdditiveBlending,opacity:.8,depthWrite:false}))
  swirls.position.z=-2
  s.decor.add(swirls)
  s.animate.push(t=>{swirls.rotation.y=t*.35;swirls.position.y=Math.sin(t*1.1)*.243})
}

export function cosmos(s:Stage,divine:boolean) {
  const {structure:m,light:l,decor}=s
  altar(s,divine,!divine)
  galaxy(s,divine)
  const celestial=planet(divine?57:59,divine?9.58:10.314)
  celestial.position.set(-16.244,8.984,-22.172)
  celestial.rotation.z=.461
  decor.add(celestial)
  s.animate.push(t=>celestial.rotation.y=t*.048)
  const asteroids=new Form()
  for(let i=0;i<61;i++) {
    const a=TAU*i/61,r=19.271+i%5*2.637,n=.527+i%7*.223
    asteroids.ball(r*Math.sin(a),Math.sin(9.378*i)*6.487+1.794,r*Math.cos(a),n,n*.81,n*1.246,divine?0x815b93:0x6f617e,0)
  }
  const belt=asteroids.mesh(false)
  decor.add(belt)
  s.animate.push(t=>belt.rotation.y=t*.0272)
  if(divine) {
    ribbons(s)
    for(let i=0;i<10;i++){
      const a=TAU*(i+.5)/10
      // Preserve the camera arm's ±11.55 m envelope at the diagonal approaches.
      const radius=Math.abs(Math.cos(a))>.55&&Math.abs(Math.sin(a))>.65?16.375:13.835
      const x=Math.sin(a)*radius,z=Math.cos(a)*radius
      if(radius>16)m.cyl(x,-.436,z,1.008,.872,0x562b59,1.61,8)
      m.at(x,0,z,b=>column(b,5.622,0x524471,0xe9a547),a)
      l.cyl(x,6.87,z,.358,2.372,0xffb147,.016,8)
      m.cyl(x,6.212,z,.683,1.292,gold,.456,8)
      l.ring(x,5.013,z,.741,.066,0xffdf8d,PI/2)
    }
    for(const d of [-1,1])m.at(d*8.344,0,-12.978,b=>statue(b),-d*.436,1.545)
    for(let i=0;i<3;i++){
      const hoop=new Form()
      hoop.ring(0,0,0,8.156+i*.627,.083,i===1?0xfff0ad:gold,0,0,72)
      for(let j=0;j<13;j++){
        const a=TAU*j/13,r=8.156+i*.627
        hoop.box(Math.cos(a)*r,Math.sin(a)*r,0,.387,.387,.113,i===1?0xfff1b1:0xefadff,0,0,a+PI/4)
      }
      const gate=hoop.mesh(false,false)
      gate.position.set(0,2.448,-19.261)
      gate.rotation.y=(i-1)*.457
      decor.add(gate)
      s.animate.push(t=>gate.rotation.z=t*(i===1?.121:-.062))
    }
    // Frame the entry from inside the room; leave the central victory camera clear.
    m.box(0,6.148,13.114,9.483,1.535,.399,0xb8773d)
    for(const d of [-1,1])m.box(d*4.246,5.362,13.114,.516,.857,.74,gold)
    lettering(decor,'ЗАЛ БОГОВ',0,6.148,12.899,9.197,1.309,0xffedb5,0x493066,PI)
  } else {
    for(let i=0;i<8;i++){
      const a=TAU*(i+.5)/8
      m.at(0,0,0,b=>{
        b.box(0,2.374,-13.673,1.619,4.741,1.616,0x5e718d)
        b.box(0,4.544,-13.675,1.123,.573,1.98,chrome)
        b.box(0,1.479,-12.853,.766,2.144,.133,graphite)
        for(const y of [.623,.798,.973])b.box(0,y,-12.762,.537,.073,.03,ink)
        for(const d of [-1,1])b.rod([d*.439,4.298,-13.152],[d*1.619,6.197,-13.837],.133,chrome)
      },a)
      l.at(0,0,0,b=>b.box(0,3.391,-12.838,.386,1.117,.089,mint),a)
    }
    for(const y of [6.283,6.581]){
      m.ring(0,y,0,13.683,.186,graphite,PI/2,0,48)
      l.ring(0,y,0,13.491,.054,0x75edff,PI/2,0,48)
    }
    for(const d of [-1,1]){
      const asset=new Form()
      landmark(asset,55)
      const relay=asset.mesh(false)
      relay.position.set(d*16.442,5.748,d*18.421)
      relay.scale.setScalar(1.562)
      relay.rotation.set(.63,-.624,.13)
      decor.add(relay)
      s.animate.push(t=>relay.rotation.z=.143*Math.sin(t*.247+d))
    }
    lettering(decor,'ОРБИТА • 11',0,5.844,-13.441,5.937,1.071,0x9affff,ink)
  }
}
