import * as T from 'three'
import {Form, TAU, PI, white, gold, graphite, red, ink, blue, chrome, type Tint} from './art'
import {cup} from './stations'
import {home,yard,interior} from './gym'
import {sky} from './sky'
import {olympus,cosmos} from './heavens'
import {champions,works,airport,harbor,giantCity} from './city'

export interface Stage {
  structure: Form
  floor: Form
  light: Form
  decor: T.Group
  animate: ((t:number)=>void)[]
}

export function lettering(parent:T.Group,text:string,x:number,y:number,z:number,width:number,height:number,shade:Tint=gold,bg:Tint=ink,yaw=0) {
  if(typeof document==='undefined') return
  const cv=document.createElement('canvas')
  cv.width=512;cv.height=Math.max(64,Math.round(512*height/width))
  const ctx=cv.getContext('2d')
  if(!ctx)return
  ctx.fillStyle='#'+new T.Color(bg).getHexString()
  ctx.fillRect(0,0,cv.width,cv.height)
  ctx.fillStyle='#'+new T.Color(shade).getHexString()
  ctx.fillRect(0,cv.height-6,cv.width,6)
  ctx.font='900 '+Math.min(96,Math.round(cv.height*.68))+'px Arial, sans-serif'
  ctx.textAlign='center';ctx.textBaseline='middle'
  ctx.fillText(text,256,cv.height*.49,468)
  const texture=new T.CanvasTexture(cv)
  texture.colorSpace=T.SRGBColorSpace
  texture.anisotropy=4
  const panel=new T.Mesh(new T.PlaneGeometry(width,height),new T.MeshBasicMaterial({map:texture}))
  panel.position.set(x,y,z); panel.rotation.y=yaw
  parent.add(panel)
}

function fan(s:Stage,x:number,y:number,z:number) {
  s.structure.box(x,y,z,1.34,1.34,.097,graphite).cyl(x,y,z+.055,.581,.04,ink,undefined,24,0,PI/2)
  const blades=new Form()
  for(let i=0;i<5;i++){
    const a=TAU*i/5
    blades.box(-Math.sin(a)*.283,Math.cos(a)*.283,0,.173,.475,.038,chrome,0,.15,a+.22)
  }
  blades.cyl(0,0,0,.121,.094,red,undefined,12,0,PI/2)
  const mesh=blades.mesh(false)
  mesh.position.set(x,y,z+.124)
  s.decor.add(mesh)
  s.animate.push(t=>mesh.rotation.z=t*1.55)
  s.structure.ring(x,y,z+.174,.578,.045,0x596573)
  for(const a of [-.64,.64])s.structure.box(x,y,z+.184,.025,1.09,.025,graphite,0,0,a)
}

export function basement(s:Stage) {
  const {structure:m,light:l,floor:f,decor}=s
  f.box(0,-.17,0,24.5,.27,24.5,ink)
  // Worn rubber over concrete, large plank stripes, warm shadows at the edges.
  for(let i=-6;i<6;i++)for(let j=-6;j<6;j++){
    const edge=i===-6||j===-6||j===5||i===5
    const base=edge?[0x48424a,0x544850]:Math.abs(i+.5)<1.9?[0x745a50,0x805f50]:[0x4c5063,0x51566a]
    f.box(i*2+1,-.024,j*2+1,1.975,.043,1.975,base[(i+j+12)%2])
  }
  const brick=[0x9f4f3f,0xae5942,0xa2503c,0x934439,0xb26247,0x91453b]
  // Wrap the room with staggered brickwork, factory windows, radiator pipes.
  for(let side=0;side<4;side++){
    const yaw=side*PI/2
    f.at(0,0,0,b=>{
      b.box(0,3,-12.17,24.6,6,.22,0x613844)
      for(let j=0;j<12;j++) for(let i=-11;i<11;i++) {
        const x=i*1.154+(j%2)*.577
        b.box(x,1.374+j*.388,-12.05,1.132,.369,.117,brick[(j*31+i*i+24+side*7+i*j+brick.length*999)%brick.length])
      }
      b.box(0,.61,-11.99,24.15,1.22,.18,0x343e51)
      b.box(0,1.228,-11.86,24.15,.082,.113,0xd19352)
      b.box(0,.108,-11.859,24.15,.216,.12,ink)
      for(const x of [-11.83,-7.85,-3.93,3.93,7.85,11.83]) {
        b.box(x,3,-11.88,.313,6,.354,0x4c4244).box(x,.68,-11.755,.369,1.36,.355,ink)
        b.box(x,1.262,-11.733,.381,.097,.385,gold)
      }
      for(const y of [5.02,5.296]) {
        b.rod([-12,y,-11.632],[12,y,-11.632],.095,y>5.1?0x914136:0x66707b)
        for(let x=-10;x<=10;x+=4)b.cyl(x,y,-11.632,.132,.093,graphite,undefined,10,PI/2)
      }
      for(const x of [-5.93,5.93]){
        b.box(x,3.847,-11.864,3.279,1.557,.196,ink)
        b.box(x,3.041,-11.703,3.532,.129,.45,0x675450)
        for(const y of [3.51,4.19])for(let i=-1;i<=1;i++) b.box(x+i*1.03,y,-11.746,.953,.6,.05,y>4?0x8bc4ce:0x6199bb)
        for(const a of [-.313,.79])b.box(x+a,3.848,-11.702,.063,1.34,.024,0xc0e2e5,0,0,-.29)
      }
    },yaw)
  }
  for(const x of [-10.1,10.1]) fan(s,x,3.4,-11.802)
  for(const z of [-8,-2,5.9]) {
    f.box(0,5.998,z,24.16,.413,.321,0x362b3b)
    for(const x of [-6.6,0,6.6]){
      for(const d of [-.748,.748]) f.rod([x+d,5.985,z],[x+d,5.499,z],.024,ink)
      f.box(x,5.472,z,2.44,.162,.543,graphite)
      l.box(x,5.357,z,2.296,.096,.399,0xffe6a3)
    }
  }
  f.box(0,6.118,0,24.4,.15,24.4,0x383045)
  for(const x of [-3.6,3.6]) {
    f.box(x,.005,0,.051,.003,21.473,0xba8d55)
    for(let i=0;i<17;i++)f.box(x,.006,-10+i*1.22,.174,.003,.045,0xba8d55)
  }
  lettering(decor,'ПОДВАЛ ДЯДИ ВАСИ',0,4.085,-11.69,6.18,1.078)
  lettering(decor,'КАЖДЫЙ ПОВТОР В СЧЁТ',0,3.633,11.69,6.315,1.063,white,0x953c39,PI)
  for(const i of [-1,1]){
    lettering(decor,i===1?'ЖЕЛЕЗО':'ДЕНЬ НОГ',-11.68,3.883,i*1.777,2.63,1.008,white,i===1?0x9f372f:0x196588,PI/2)
    m.box(i*3.037,1.738,-11.692,1.148,.091,.533,0x6a462f)
    m.at(i*3.037,1.784,-11.692,b=>cup(b),0,.973)
  }
}

export function arena(s:Stage,zone:number,level:number) {
  sky(s,zone)
  switch(zone) {
    case 0:return home(s,level)
    case 1:return basement(s)
    case 2:return yard(s)
    case 3:case 4:return interior(s,zone===4)
    case 5:return champions(s)
    case 6:return works(s)
    case 7:return airport(s)
    case 8:return harbor(s)
    case 9:return giantCity(s)
    case 10:return olympus(s)
    case 11:return cosmos(s,false)
    case 12:return cosmos(s,true)
    default:throw new Error('Неизвестный зал: '+zone)
  }
}
