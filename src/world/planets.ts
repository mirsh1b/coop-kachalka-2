import * as T from 'three'
import {PI,TAU} from './art'

/** Original rough coastlines in lon/lat degrees; evaluated only when creating the globe. */
const coasts = [
  [-168,66,-161,71,-136,70,-122,72,-80,73,-73,65,-60,61,-56,49,-73,43,-81,31,-81,25,-86,30,-93,29,-98,23,-90,18,-87,22,-77,8,-85,8,-101,17,-112,22,-119,34,-125,45,-130,52,-143,60,-157,58],
  [-81,9,-73,13,-59,8,-47,0,-34,-7,-45,-23,-53,-31,-63,-41,-68,-55,-76,-48,-72,-29,-79,-16,-82,-3],
  [-73,79,-45,84,-20,80,-24,67,-42,60,-53,67],
  [-16,36,7,37,18,33,33,31,37,20,45,11,52,10,42,-5,39,-18,31,-30,18,-35,12,-21,8,-4,2,4,-10,5,-18,16],
  [-10,36,-10,44,-2,45,4,50,12,54,5,59,15,67,30,71,42,66,59,69,75,72,100,77,122,73,137,72,155,69,178,66,167,59,157,49,143,54,137,47,123,39,119,24,106,17,100,8,94,15,87,22,78,8,72,19,65,25,55,26,52,18,44,13,38,28,30,34,22,40,18,44,15,38,12,44,6,43,3,39,-3,37],
  [112,-21,121,-15,137,-11,151,-22,153,-31,143,-39,132,-33,117,-35],
  [96,4,108,-1,118,6,120,-6,106,-8],
  [129,-1,150,-5,151,-11,135,-7],
  [139,34,145,44,143,33,135,31],
  [-7,50,-7,57,0,59,1,51],
  [48,-14,50,-14,46,-26,43,-24]
]
function contains(lon:number,lat:number,poly:number[]) {
  let yes=false
  for(let i=0,j=poly.length-2;i<poly.length;j=i,i+=2) {
    const xi=poly[i],yi=poly[i+1],xj=poly[j],yj=poly[j+1]
    if((yi>lat)!==(yj>lat)&&lon<(xj-xi)*(lat-yi)/(yj-yi)+xi)yes=!yes
  }
  return yes
}
const wave=(x:number,y:number,z:number)=>Math.sin(x*11+y*5)*Math.cos(y*7-z*6)+.45*Math.sin(23*z-12*x)+.24*Math.cos(21*y+x*17)
function earthColor(x:number,y:number,z:number,r:number) {
  const lon=Math.atan2(x,z)*180/PI+2.55*r,lat=Math.asin(y)*180/PI+2.5*Math.sin(52*x+11*z)
  if(lat < -68 || lat>75 || (lat>62&&lon<-22&&lon>-63))return 0xe7fbff
  if(coasts.some(c=>contains(lon,lat,c))){
    if(lat>56)return 0x7fba72
    if((lat>13&&lat<32&&lon>-20&&lon<69)||(lat<-17&&lon>118&&lon<147))return 0xf1c66c
    if(lat>28&&lat<38&&lon>66&&lon<106)return 0xb9be94
    return r>.55?0x4ab561:r<-.54?0x64bf56:0x86d866
  }
  return r>.87?0x18aada:r<-.43?0x2061bf:0x1b83da
}

const shades:Record<number,number[]> = {
  53:[0x502749,0x84454c,0xcf6447,0xf89749],
  54:[0x473d62,0x71668a,0x8e829b,0xafa0ab],
  56:[0x828496,0xb6bbcb,0xdfdfe1,0xf4f3e8],
  57:[0x604176,0xd18ac1,0xd99986,0xf8c28c],
  58:[0x65554d,0x998370,0xbcaa94,0xdbcab6],
  59:[0x8e312f,0xbd4830,0xe76436,0xff934d]
}
function surfaceColor(id:number,x:number,y:number,z:number) {
  const r=wave(x,y,z)
  if(id===60)return earthColor(x,y,z,r)
  if(id===59&&Math.abs(y)>.94)return 0xf9eedc
  if(id===57&&Math.abs(Math.sin(y*12))>.84)return 0xf2bc9e
  const p=shades[id]
  if([56,58,59].includes(id)){
    const craters=id===59?5:13
    for(let i=0;i<craters;i++) {
      const cy=Math.sin(9.81*i+.4)*.847,k=Math.sqrt(1-cy*cy)
      const cx=Math.cos(i*2.39)*k,cz=Math.sin(i*2.39)*k
      const d=(x-cx)**2+(y-cy)**2+(z-cz)**2
      const radius=.011+.012*(i%4)
      if(d<radius)return p[0]
      if(d<radius*1.63)return p[3]
    }
  }
  return p[id===53 && Math.sin(x*16+z*13)>.847 ? 3:r>.89?3:r>.02?2:r>-.99?1:0]
}

function shell(id:number,detail:number,clouds=false) {
  const g=new T.IcosahedronGeometry(1,detail)
  g.deleteAttribute('uv') // no mapped images on the procedurally coloured globe
  const p=g.getAttribute('position')
  const face=new T.Vector3(),v=new T.Vector3()
  const color=new T.Color(),data=new Float32Array(p.count*3)
  let index=0
  for(let i=0;i<p.count;i+=3) {
    face.set(0,0,0)
    for(let j=0;j<3;j++)face.add(v.fromBufferAttribute(p,i+j))
    face.normalize()
    const {x,y,z}=face
    if(clouds){
      const cover=wave(x*1.77,y*2.783,z*1.366)+.42*Math.cos(x*13+z*7+y*48+.8*Math.sin(x*21))
      if(cover>1.086&&Math.abs(y)<.913)for(let k=i;k<i+3;k++){
        data[index++]=p.getX(k);data[index++]=p.getY(k);data[index++]=p.getZ(k)
      }
      continue
    }
    color.setHex(surfaceColor(id,x,y,z))
    color.multiplyScalar(.964+.047*Math.sin(433*x+341*y+282*z))
    for(let j=0;j<3;j++){
      data[index++]=color.r;data[index++]=color.g;data[index++]=color.b
    }
  }
  if(clouds){
    // Weather is unlit. Only upload faces which survived the coverage mask.
    g.deleteAttribute('normal')
    g.setAttribute('position',new T.BufferAttribute(data.slice(0,index),3))
  }else g.setAttribute('color',new T.BufferAttribute(data,3))
  if(id===53||id===54){
    for(let i=0;i<p.count;i++) {
      v.fromBufferAttribute(p,i)
      const k=.837+.112*wave(v.x*.49,v.y*.436,v.z*.29)
      p.setXYZ(i,v.x*k,v.y*k*.79,v.z*k*1.17)
    }
    g.computeVertexNormals()
  }
  return g
}

/** Full-size Earth uses face colors, an independent moving weather shell and atmospheric rim. */
export function planet(id:number,maxSize:number) {
  const root=new T.Group()
  const earth=id===60
  const detail=earth?(maxSize>2?25:14):id<55?3:maxSize>2?13:7
  const surface=new T.Mesh(shell(id,detail),new T.MeshLambertMaterial({
    vertexColors:true,emissive:earth?0x071831:id===53?0x351204:0x0b0910
  }))
  surface.castShadow=true; surface.receiveShadow=true
  root.add(surface)
  let clouds:T.Mesh|undefined
  if(earth){
    clouds=new T.Mesh(shell(id,detail-3,true),new T.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.8,depthWrite:false}))
    clouds.scale.setScalar(1.026)
    clouds.name='Облака'
    root.add(clouds)
    const rim=new T.Mesh(new T.IcosahedronGeometry(1.058,7),new T.ShaderMaterial({
      vertexShader:`varying vec3 n; varying vec3 eye;
        void main(){
          n=normalize(normalMatrix*normal);
          vec4 pos=modelViewMatrix*vec4(position,1.0); eye=-pos.xyz;
          gl_Position=projectionMatrix*pos;
        }`,
      fragmentShader:`varying vec3 n; varying vec3 eye;
        void main(){
          float f=pow(1.0-clamp(abs(dot(normalize(n),normalize(eye))),0.0,1.0),2.5);
          gl_FragColor=vec4(0.18,0.73,1.0,0.8*f);
          #include <colorspace_fragment>
        }`,
      transparent:true,depthWrite:false,blending:T.AdditiveBlending
    }))
    rim.renderOrder=1; root.add(rim)
    root.rotation.z=-.173
  }
  if(id===57) {
    const ring=new T.Mesh(new T.RingGeometry(1.113,1.375,44),new T.MeshBasicMaterial({
      color:0xffd6c9,side:T.DoubleSide,transparent:true,opacity:.81,depthWrite:false
    }))
    ring.rotation.set(PI*.435,.23,-.27)
    root.add(ring)
  }
  root.scale.setScalar(maxSize/(id===57?2.75:2))
  root.userData.halfHeight=root.scale.y*(id<55?.82:1.027)
  root.name='Предмет '+id
  return root
}
