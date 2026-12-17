import * as T from 'three'
import {Form,PI,TAU,ink,graphite,chrome} from './art'
import type {Stage} from './architecture'

type Ctx=CanvasRenderingContext2D
// The starting hall is a club that has been used for decades, not a series
// of floating exercise pads. Paint grain, scuffs and mortar once on load;
// neither moving the camera nor advancing the simulation touches these maps.
function dice(seed:number) {return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)}
function path(c:Ctx,pts:number[][],color:string,fill=true,w=1){
  c.beginPath();c.moveTo(pts[0][0],pts[0][1]);for(let i=1;i<pts.length;i++)c.lineTo(pts[i][0],pts[i][1])
  if(fill){c.closePath();c.fillStyle=color;c.fill()}else{c.lineWidth=w;c.strokeStyle=color;c.stroke()}
}
function rect(c:Ctx,x:number,y:number,w:number,h:number,color:string){c.fillStyle=color;c.fillRect(x,y,w,h)}
function board(c:Ctx,r:()=>number,x:number,y:number,w:number,h:number) {
  const warmth=r(),v=Math.floor(r()*15)
  rect(c,x,y,w,h,'rgb('+(123+v)+','+(86+v*.85|0)+','+(58+v*.64|0)+')')
  c.save();c.beginPath();c.rect(x,y,w,h);c.clip()
  for(let i=0;i<8;i++){
    const xx=x+w*r(), yy=y+h*r(), wave=w*(r()-.5)*.8, len=12+r()*h
    c.beginPath();c.moveTo(xx,yy);c.bezierCurveTo(xx+wave,yy+len*.28,xx-wave*.7,yy+len*.69,xx+wave*.21,yy+len)
    c.lineWidth=.4+r()*.9;c.strokeStyle=i%3?'rgba(75,41,23,.20)':'rgba(250,193,119,.18)';c.stroke()
  }
  rect(c,x,y,1,h,'rgba(233,186,131,.33)');rect(c,x+1,y,w-1,1,'rgba(243,197,143,.21)')
  if(warmth>.79){c.beginPath();c.ellipse(x+w*.67,y+h*.63,w*.09,h*.105,.03,0,TAU);c.strokeStyle='rgba(78,45,26,.22)';c.lineWidth=1;c.stroke()}
  c.restore()
}
function floorArt(c:Ctx,n:number) {
  const r=dice(0x15B451),px=n/24
  rect(c,0,0,n,n,'#292d34')
  // Square recycled rubber tiles outside, narrow staggered boards on the central platform.
  for(let i=0;i<12;i++)for(let j=0;j<12;j++){
    const x=i*n/12,y=j*n/12,v=(r()*10)|0
    rect(c,x+.6,y+.6,n/12-1.2,n/12-1.2,'rgb('+(49+v)+','+(57+v)+','+(64+v)+')')
    rect(c,x+1,y+1,n/12-2,1,'rgba(167,183,181,.21)')
    for(let k=0;k<65;k++){
      const tx=x+n/12*r(),ty=y+n/12*r(),sz=.4+r()*1.7
      rect(c,tx,ty,sz,sz*.68,k%5===0?'rgba(201,184,147,.28)':'rgba(172,187,190,.18)')
    }
  }
  const edge=(12-3.56)*px,wd=7.12*px,step=wd/20
  rect(c,edge,0,wd,n,'#5e422f')
  for(let i=0;i<20;i++){
    let y=-r()*px*3.1
    while(y<n){
      const h=px*(2.15+r()*2.2)
      board(c,r,edge+i*step+.55,y+.7,step-.9,h-1.05);y+=h
    }
  }
  for(const s of [-1,1]){
    const x=(12+s*3.62)*px
    rect(c,x-1,0,2,n,'#4c3a2a');rect(c,x+1,0,1.3,n,'#d7ad72')
  }
  // Restrained inlaid belt on the ends, leaving the central co-op circle clear.
  for(const end of [-1,1]){
    c.save();c.translate(n/2,n/2+end*8.15*px);c.rotate(end<0?PI:0)
    const col='rgba(233,210,157,.64)',sub='rgba(65,49,38,.44)'
    for(const dir of [-1,1]){
      path(c,[[dir*28,-3],[dir*74,-3],[dir*84,7],[dir*29,7]],sub)
      path(c,[[dir*30,0],[dir*71,0],[dir*75,3],[dir*30,3]],col)
      rect(c,dir*37-2,-7,4,19,col);rect(c,dir*44-1,-5,2,15,col)
    }
    c.lineWidth=1.5;c.strokeStyle=col;c.beginPath();c.arc(0,0,22,0,TAU);c.stroke()
    c.font='bold 23px sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillStyle=col;c.fillText('01',0,1)
    c.restore()
  }
  // Surface wear follows traffic rather than uniformly masking the materials.
  for(let i=0;i<118;i++){
    const x=(6+12*r())*px,y=(1+22*r())*px
    c.beginPath();c.ellipse(x,y,1+r()*4,2+r()*13,.15+r()*.8,1,2.4)
    c.lineWidth=.6+r()*.5;c.strokeStyle=i%4?'rgba(230,216,185,.12)':'rgba(38,40,44,.20)';c.stroke()
  }
  // Sky spilling through two western windows: the sash casts a broken pool,
  // not a full-room transparent plane or additional realtime shadow map.
  for(const zz of [6.05,17.92]){
    c.save();c.translate(2.7*px,zz*px);c.transform(1,.43,-.14,1,0,0)
    for(let i=0;i<3;i++)for(let j=0;j<2;j++){
      const grad=c.createLinearGradient(0,0,5.1*px,0)
      grad.addColorStop(0,'rgba(253,210,139,.25)');grad.addColorStop(.57,'rgba(254,220,163,.21)');grad.addColorStop(1,'rgba(254,219,168,.10)')
      c.fillStyle=grad;c.fillRect(j*2.35*px,i*.85*px,2.19*px,.72*px)
    }
    c.restore()
  }
  const shade=c.createRadialGradient(n*.5,n*.48,n*.19,n*.5,n*.5,n*.75)
  shade.addColorStop(0,'rgba(19,22,28,0)');shade.addColorStop(.69,'rgba(25,27,34,.06)');shade.addColorStop(1,'rgba(14,24,33,.52)')
  c.fillStyle=shade;c.fillRect(0,0,n,n)
}
function brickArt(c:Ctx,w:number,h:number) {
  const r=dice(0xFB92)
  rect(c,0,0,w,h,'#7b7166')
  // Full wall at actual scale. Plaster and oxide subtly bleed into one another.
  const bh=h/25.5,bw=bh*3.18
  for(let j=-1;j<27;j++)for(let i=-1;i<w/bw+1;i++){
    const x=(i+(j%2)*.5)*bw,y=j*bh,v=Math.floor(r()*20)
    const warm=r(),rgb=[119+v+(warm>.82?10:0),75+v*.73,58+v*.68]
    const hex='rgb('+rgb.map(Math.round).join(',')+')'
    rect(c,x+.85,y+.85,bw-1.7,bh-1.4,hex)
    rect(c,x+1,y+.9,bw-2,.9,'rgba(239,185,140,.28)')
    rect(c,x+.6,y+bh-1.8,bw-1.4,1.2,'rgba(71,46,43,.38)')
    for(let k=0;k<3;k++){
      const xx=x+2+r()*(bw-4),yy=y+2+r()*(bh-4)
      rect(c,xx,yy,2+r()*(bw*.14),.6+r(),k%2?'rgba(232,190,154,.10)':'rgba(52,36,33,.13)')
    }
  }
  const water=c.createLinearGradient(0,0,0,h)
  water.addColorStop(0,'rgba(27,30,38,.44)');water.addColorStop(.23,'rgba(34,28,29,.06)');water.addColorStop(.7,'rgba(62,42,37,0)');water.addColorStop(1,'rgba(34,31,34,.33)')
  c.fillStyle=water;c.fillRect(0,0,w,h)
}
function canvasMap(w:number,h:number,paint:(c:Ctx)=>void) {
  const el=document.createElement('canvas');el.width=w;el.height=h
  const ctx=el.getContext('2d',{alpha:false})!
  paint(ctx)
  const map=new T.CanvasTexture(el);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
  map.addEventListener('dispose',()=>{el.width=el.height=0})
  return map
}
export function clubSurfaces(s:Stage){
  if(typeof document==='undefined')return
  const floor=new T.Mesh(new T.PlaneGeometry(24.2,24.2),new T.MeshLambertMaterial({map:canvasMap(1024,1024,c=>floorArt(c,1024))}))
  floor.rotation.x=-PI/2;floor.position.y=-.002;floor.receiveShadow=true;floor.name='Паркет и резиновые маты'
  s.decor.add(floor)
  // Four inward facing surfaces, a shared material and just one draw.
  const base=new T.PlaneGeometry(24.2,6)
  const pos:number[]=[],norm:number[]=[],uv:number[]=[],ix:number[]=[]
  for(let i=0;i<4;i++){
    const q=base.clone().translate(0,3,-12.1).rotateY(i*PI/2)
    const p=q.getAttribute('position'),n=q.getAttribute('normal'),u=q.getAttribute('uv')
    for(let j=0;j<p.count;j++){pos.push(p.getX(j),p.getY(j),p.getZ(j));norm.push(n.getX(j),n.getY(j),n.getZ(j));uv.push(u.getX(j),u.getY(j))}
    for(let j=0;j<q.index!.count;j++)ix.push(i*4+q.index!.getX(j))
    q.dispose()
  }
  base.dispose()
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setAttribute('normal',new T.Float32BufferAttribute(norm,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(ix)
  const walls=new T.Mesh(geo,new T.MeshLambertMaterial({map:canvasMap(1024,256,c=>brickArt(c,1024,256))}))
  walls.receiveShadow=true;walls.name='Обожжённый кирпич';s.decor.add(walls)
}
// Physical old-club fittings: an arched transom, a cast-steel column capital
// and one analogue clock. All go into existing static batches.
export function clubFittings(s:Stage){
  const m=s.structure,l=s.light,f=s.floor
  for(const side of [0,1,2,3])f.at(0,0,0,b=>{
    for(const x of [-5.93,5.93]) {
      b.box(x,4.62,-11.80,3.61,.12,.43,0x765c50)
      for(const d of [-1,1]){
        b.box(x+d*1.67,3.84,-11.806,.145,1.51,.252,0x72594d)
        b.box(x+d*1.63,3.14,-11.72,.24,.14,.33,0x9b8169)
      }
      // Narrow timber meeting rails sit in front of the courtyard view.
      for(const d of [-1,1])b.box(x+d*.524,3.846,-11.65,.057,1.38,.069,0x596760)
      b.box(x,3.819,-11.651,3.14,.073,.071,0x687269)
    }
    for(const x of [-7.85,7.85,-3.93,3.93]){
      for(const h of [1.32,4.79])b.box(x,h,-11.665,.44,.10,.26,0x83766b)
      for(const d of [-1,1])b.box(x+d*.29,4.61,-11.70,.091,.66,.144,0x675a55,0,0,-d*.54)
    }
  },side*PI/2)
  // Outside playable bounds: a stepped wall-mounted shelf, gloves, old chalk tin.
  m.at(-11.82,0,-8.25,b=>{
    for(const h of [.73,1.38]) {
      b.box(0,h,0,1.57,.085,.43,0xad8158)
      for(const d of [-1,1])b.box(d*.55,h-.13,-.06,.062,.28,.16,graphite,0,-.32)
    }
    for(const d of [-1,1]) {
      b.ball(d*.18,1.57,0,.24,.32,.24,0xa84436,1);b.box(d*.18,1.465,.075,.22,.11,.14,0x532e2e)
    }
    b.cyl(.48,.88,0,.13,.20,0xd4cdc0,undefined,10);b.cyl(.48,.994,0,.14,.042,0x505e67,undefined,10)
  },PI/2)
  m.at(3.12,2.88,-11.72,b=>{
    b.cyl(0,0,0,.38,.093,0x4c494a,undefined,20,0,PI/2)
    b.cyl(0,0,.057,.333,.032,0xf5dfb6,undefined,20,0,PI/2)
    for(let i=0;i<12;i++) {
      const a=i*TAU/12;b.box(.275*Math.sin(a),.275*Math.cos(a),.078,.024,i%3?.041:.076,.013,ink,0,0,-a)
    }
    b.rod([0,0,.094],[-.153,.093,.094],.013,graphite,5).rod([0,0,.094],[.096,.209,.094],.011,graphite,5)
  })
  // Practical wall lights read as light sources even with low quality (no dynamic lights).
  for(const x of [-2.26,2.26]){
    m.box(x,3.29,-11.76,.49,.224,.19,graphite)
    l.box(x,3.256,-11.641,.412,.12,.057,0xffd08b)
    for(const d of [-1,1])m.box(x+d*.222,3.25,-11.625,.03,.183,.076,chrome)
  }
}

function badgeArt(c:Ctx,w:number,h:number){
  const r=dice(0x71)
  rect(c,0,0,w,h,'#233c3c')
  const grad=c.createLinearGradient(0,0,0,h);grad.addColorStop(0,'#2e4642');grad.addColorStop(1,'#243534')
  c.fillStyle=grad;c.fillRect(0,0,w,h)
  c.strokeStyle='#c8ad7b';c.lineWidth=2;c.strokeRect(7,7,w-14,h-14)
  c.lineWidth=.8;c.strokeRect(11,11,w-22,h-22)
  const badge=96; c.save();c.translate(badge,h*.5)
  path(c,[[-45,-37],[45,-37],[45,3],[32,25],[0,42],[-32,25],[-45,3]],'#b4573b')
  path(c,[[-37,-29],[37,-29],[37,2],[26,18],[0,32],[-26,18],[-37,2]],'#d6b381')
  path(c,[[-32,-24],[32,-24],[32,1],[22,14],[0,26],[-22,14],[-32,1]],'#303e3a')
  // Embossed strongman's bar with three weights on each side.
  rect(c,-35,-5,70,6,'#eddbad')
  for(const d of [-1,1]){
    for(let i=0;i<3;i++)rect(c,d*(20+6*i)-2,-15+i*3,4,27-i*6,'#efd7a7')
    path(c,[[d*3,6],[d*9,8],[d*19,3],[d*23,-6],[d*18,-9],[d*12,-1],[d*5,1]],'#d09b64')
  }
  c.restore()
  c.textAlign='left';c.textBaseline='middle'
  c.fillStyle='#ddba89';c.font='bold 14px sans-serif';c.fillText('СЕКЦИЯ ТЯЖЁЛОЙ АТЛЕТИКИ',177,32)
  c.fillStyle='#f0e2bd';c.font='bold 49px sans-serif';c.fillText('ПОДВАЛ ДЯДИ ВАСИ',171,71,w-265)
  c.fillStyle='#d2bd94';c.font='bold 13px sans-serif';c.fillText('ДИСЦИПЛИНА   /   ТЕХНИКА   /   СИЛА',176,108)
  c.fillStyle='#c9a674';c.textAlign='right';c.font='bold 17px sans-serif';c.fillText('№01',w-29,32)
  for(const x of [18,w-18])for(const y of [17,h-17]){c.beginPath();c.arc(x,y,3.8,0,TAU);c.fillStyle='#9e8d71';c.fill();path(c,[[x-2,y+1],[x+2,y-1]],'#52514a',false,1)}
  for(let i=0;i<180;i++)rect(c,w*r(),h*r(),.8+r()*3,.8,'rgba(239,217,162,.15)')
}
function panorama(c:Ctx,w:number,h:number){
  const r=dice(0x56722)
  const sky=c.createLinearGradient(0,0,0,h);sky.addColorStop(0,'#6e9aab');sky.addColorStop(.55,'#c6cbb9');sky.addColorStop(1,'#e5c48e');c.fillStyle=sky;c.fillRect(0,0,w,h)
  // Two lengths of the same block, with distinct towers and trees. Rotated
  // window bays sample different segments rather than repeating a blue card.
  for(let i=0;i<15;i++){
    const x=i*41-6+r()*14,y=74+r()*25,bw=27+r()*41
    rect(c,x,y,bw,h-y,'#8a9e9c')
    rect(c,x+3,y-3,bw-5,3,'#9aa9a2')
    if(i%3===0)rect(c,x+bw*.47,y-11,4,11,'#899999')
  }
  for(let i=0;i<6;i++){
    const x=i*97-22,y=91+r()*21,bw=57+r()*35
    rect(c,x,y,bw,60,'#797f79');rect(c,x-1,y-2,bw+2,3,'#6b7877')
    for(let k=0;k<8;k++)for(let row=0;row<2;row++)rect(c,x+5+9*k,y+4+10*row,4,5,(k+row)%3===0?'#c3b899':'#566b6e')
  }
  for(let i=0;i<15;i++){
    const x=r()*w, ht=11+r()*32, b=h-5-r()*10
    path(c,[[x,b],[x-1,b-ht],[x-6,b-ht-5]],'#5a706f',false,1.3)
    path(c,[[x-1,b-ht+7],[x+6,b-ht-1],[x+9,b-ht-7]],'#5a706f',false,.9)
  }
  const shade=c.createLinearGradient(0,0,0,h);shade.addColorStop(0,'rgba(47,64,68,.22)');shade.addColorStop(.18,'rgba(55,70,70,0)');shade.addColorStop(.86,'rgba(57,62,55,.03)');shade.addColorStop(1,'rgba(41,49,47,.26)');c.fillStyle=shade;c.fillRect(0,0,w,h)
}
export function frontage(s:Stage){
  if(typeof document==='undefined')return
  const badge=new T.Mesh(new T.PlaneGeometry(7.08,1.23),new T.MeshBasicMaterial({map:canvasMap(832,144,c=>badgeArt(c,832,144))}))
  badge.position.set(0,4.0,-11.64);badge.name='Шильд клуба';s.decor.add(badge)
  const geo=new T.BufferGeometry(),pos:number[]=[],norm:number[]=[],uv:number[]=[],ix:number[]=[]
  for(let i=0;i<4;i++)for(const d of [-1,1]){
    const q=new T.PlaneGeometry(3.12,1.37).translate(d*5.93,3.846,-11.702).rotateY(i*PI/2)
    const p=q.getAttribute('position'),n=q.getAttribute('normal'),u=q.getAttribute('uv'),o=pos.length/3,off=((i+(d===1?2:0))%4)*.16
    for(let j=0;j<p.count;j++){pos.push(p.getX(j),p.getY(j),p.getZ(j));norm.push(n.getX(j),n.getY(j),n.getZ(j));uv.push(off+u.getX(j)*.51,u.getY(j))}
    for(let j=0;j<q.index!.count;j++)ix.push(o+q.index!.getX(j))
    q.dispose()
  }
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setAttribute('normal',new T.Float32BufferAttribute(norm,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(ix)
  const glass=new T.Mesh(geo,new T.MeshBasicMaterial({map:canvasMap(512,128,c=>panorama(c,512,128))}));glass.name='Двор в окнах';s.decor.add(glass)
}
