import type {Stage} from './architecture'
import {lettering} from './architecture'
import {Form,PI,TAU,graphite,ink,white,gold,blue,chrome,red,mint,type Tint} from './art'
import {court, lamp, skyline, tree} from './gym'
import {flatBlock,house,tower} from './landmarks'
import {aircraft,car,cargo,ship} from './vehicles'
import {cup} from './stations'
import {cityLots} from '../../shared/world/layout'
import {cargoApron} from './street-kit'

function scoreboard(s:Stage,text:string) {
  const {floor:f,light:l,decor}=s
  f.box(0,5.627,-14.987,9.273,2.184,.562,ink)
  for(const x of [-3.857,3.857])f.box(x,2.462,-14.971,.325,4.924,.36,graphite)
  l.box(0,6.693,-14.846,9.32,.081,.955,gold)
  lettering(decor,text,0,5.658,-14.658,8.802,1.719,white,ink)
}

export function champions(s:Stage) {
  const {floor:f,structure:m,light:l,decor}=s
  f.box(0,-.139,0,64,.126,64,0x358651)
  court(f,0x418c5c,0xbd5046,white,'track')
  for(let i=0;i<8;i++)f.box(-7.875+i*2.25,.003,0,2.25,.003,22.94,i%2?0x499d5f:0x469854)
  for(let i=0;i<4;i++){
    const a=PI*i/2
    f.at(0,0,0,b=>{
      b.box(0,.039,-12.855,28,.164,1.87,0xb64c3c)
      b.box(0,.48,-13.913,28.239,.933,.244,0x1d4370)
      for(let j=0;j<7;j++){
        const w=30+j*1.697,y=.406+j*.668,z=-15.041-j*1.011
        b.box(0,y,-15.248-j*1.011,w,1.118,1.386,0x566480)
        for(let k=0;k<23;k++){
          const x=(k-11)*w/23.72
          const c=Math.abs(k-11)<4||Math.abs(k-11)>8?red:blue
          b.box(x,y+.605,z,1.042,.206,.683,c)
          b.box(x,y+.895,z-.29,1.038,.612,.171,c,0,-.086)
          if((k+j+i)%3!==0){
            b.box(x,y+.913,z+.073,.444,.548,.334,[white,gold,0x67deda,red,0x8757bc][(i+j*7+k*13)%5])
            b.cyl(x,y+1.339,z+.084,.198,.338,(j+i+k)%2?0xc4784c:0xedb082,undefined,6)
          }
        }
      }
      b.box(0,7.284,-21.481,45,.38,5.461,0xe6e7ea,0,-.114)
      for(let j=-2;j<=2;j++)b.cyl(j*9.237,4,-21.387,.195,8,ink)
    },a)
  }
  for(const x of [-12.374,12.374])for(const z of [-12.33,12.33]){
    f.cyl(x,4.548,z,.142,9.09,graphite)
    f.box(x,9.647,z,3.296,1.483,.153,ink)
    for(let i=-2;i<=2;i++)for(let j of [-1,1])l.box(x+i*.61,9.63+j*.338,z,.495,.493,.215,0xffffed)
  }
  scoreboard(s,'СТАДИОН ЧЕМПИОНОВ')
  for(const x of [-6.481,6.481]){
    m.cyl(x,.483,-12.564,.828,.966,ink)
    m.at(x,1,-12.564,b=>cup(b),0,3.172)
  }
  lettering(decor,'СИЛА В КОМАНДЕ',0,1.671,13.711,8.517,1.289,white,0xcd3743,PI)
}

export function crane(m:Form,c:Tint=0xf49c23) {
  for(const x of [-3.583,3.583]) {
    for(const z of [-2.461,2.461]) {
      m.rod([x,.312,z],[x*.858,9.319,z*.413],.198,c)
      m.box(x,.359,z,1.283,.714,.961,graphite)
    }
    for(let i=0;i<4;i++){
      const tx=x*(1-.032*i)
      for(const d of [-1,1])m.rod([tx,1.293+i*1.849,d*(2.144-.271*i)],[tx,3.102+i*1.849,-d*(1.9-.271*i)],.081,c)
    }
  }
  for(const z of [-1,1]) {
    for(const y of [9.323,10.521])m.box(.623,y,z,13.813,.26,.267,c)
    for(let i=0;i<12;i++){
      const x=-6.088+i*1.116
      m.rod([x,i%2?9.325:10.522,z],[x+1.118,i%2?10.522:9.325,z],.081,c)
    }
  }
  m.box(3.622,8.92,0,1.831,.608,2.217,graphite)
  m.box(3.624,8.238,.326,1.228,.942,1.362,0x7db8d9)
  for(const d of [-1,1])m.rod([.13,9.313,d*.635],[.13,5.548,d*.635],.041,ink)
  m.box(.13,5.393,0,.758,.371,1.758,c)
  m.ring(.13,5.085,0,.292,.091,ink)
}

function stack(m:Form,x:number,z:number,n:number) {
  for(let i=0;i<n;i++)m.at(x,2.099*i,z,b=>cargo(b,[0xaa4137,blue,0x348b73,gold][(i+n)%4]),0,.93)
}

export function works(s:Stage) {
  cargoApron(s,6)
  const {floor:f,structure:m,light:l,decor}=s
  f.box(0,-.139,0,116,.151,116,0x746864)
  court(f,0x6c7076,0x656972,0xff9836)
  for(const d of [-1,1]){
    for(let i=0;i<42;i++)f.box(d*3.114,.002,-11.046+i*.539,.38,.009,.221,i%2?ink:gold,.317)
    f.box(d*11.917,.152,0,.182,.306,24.194,graphite)
    m.at(d*15.857,0,-4.55,b=>crane(b),d*PI/2,1.13)
    for(let j=0;j<3;j++)stack(m,d*14.943,-7.411+j*6.393,2+(j%2))
    for(let i=0;i<4;i++) {
      const x=d*(4.626+i*6.147)
      f.box(x,3.34,-24.691,6.169,6.691,6.385,0x584b4e)
      f.box(x,7.091,-24.685,6.311,1.347,6.529,0x535360,0,0,.123)
      for(let k=0;k<4;k++)f.box(x-2.116+k*1.354,4.85,-21.491,1.091,1.996,.129,0xd78c5d)
      const h=12.719+i%2*4.596
      f.cyl(x,h*.5,-25.125,1.257,h,0x97534a,.882)
      for(const offset of [1.357,3.617])f.cyl(x,h-offset,-25.125,1.016,1.119,white)
      f.cyl(x,h,-25.125,1.134,.276,ink)
    }
    for(const z of [-11.954,11.954])lamp(f,l,d*11.967,z,z>0?PI:0)
  }
  for(let i=-2;i<=2;i++){
    stack(m,i*5.389,15.872,2+Math.abs(i)%2)
    if(i)stack(m,i*5.727,-16.222,1+Math.abs(i)%2)
  }
  const plumes=new Form()
  for(let i=-3;i<=3;i++)if(i!==0)for(let k=0;k<6;k++){
    const ordinal=Math.abs(i)-1
    plumes.ball(Math.sign(i)*(4.626+ordinal*6.147)+k*.775,13.263+ordinal%2*4.596+k*.677,-25.113,1.651+k*.349,1.821+k*.189,1.931+k*.1,0x997e83,0)
  }
  const smoke=plumes.mesh(false)
  decor.add(smoke)
  s.animate.push(t=>{smoke.position.set(Math.sin(t*.57)*.37,Math.sin(t*.53)*.267,0)})
  scoreboard(s,'ЦЕХ • ТЯЖЁЛЫЙ ВЕС')
}

function hangar(m:Form) {
  m.box(0,2.819,0,13.891,5.637,11.284,0xaab7be)
  for(const d of [-1,1])m.box(3.473*d,6.38,0,7.417,.286,11.628,graphite,0,0,-d*.231)
  m.box(0,5.834,0,12.435,1.158,11.284,0xaab7be)
  m.box(0,6.619,0,6.561,.523,11.282,0xaab7be)
  m.box(0,2.567,5.677,10.891,5.141,.186,ink)
  for(let i=-3;i<=3;i++)m.box(i*1.517,2.539,5.809,1.433,5.063,.139,0x477799)
  m.box(0,5.331,5.71,12.144,.192,.511,red)
}

export function airport(s:Stage) {
  cargoApron(s,7)
  const {floor:f,structure:m,light:l,decor}=s
  f.box(0,-.15,0,121,.184,121,0x6f9c5e)
  f.box(0,-.076,0,37,.067,109,0x6c7382)
  court(f,0x5f6575,0x767d85,white,'smooth')
  for(let i=-13;i<=13;i++)f.box(0,.01,i*3.224,.226,.003,1.762,white)
  for(const d of [-1,1]){
    for(let i=-14;i<=14;i++){
      f.box(d*12,.041,i*3.774,.237,.099,.441,ink)
      l.box(d*12,.131,i*3.774,.18,.102,.317,0xffd351)
    }
    f.box(d*3.262,.006,0,.075,.006,22.713,0xffd351)
    for(let i=0;i<3;i++)m.at(26.766*d,0,-18.761+i*17.525,b=>hangar(b),-d*PI/2)
  }
  m.cyl(-15.657,5.749,-16.777,1.434,11.498,white,1.844,10)
  m.cyl(-15.657,10.976,-16.777,1.879,.811,red,undefined,10)
  m.cyl(-15.657,11.942,-16.777,1.871,1.098,graphite,3.458,10)
  m.cyl(-15.657,13.548,-16.777,3.173,2.183,0x31769b,3.513,10)
  m.cyl(-15.657,14.861,-16.777,3.815,.496,white,undefined,10)
  m.rod([-15.657,14.977,-16.777],[-15.657,17.392,-16.777],.104,red)
  l.ball(-15.657,17.435,-16.777,.359,.359,.359,0xff5544)
  m.at(23.61,0,-29.17,b=>aircraft(b,40),-.43,1.79)
  m.at(-10.114,0,27.845,b=>aircraft(b,38),-.684,1.87)
  const fly=new Form()
  aircraft(fly,40)
  const plane=fly.mesh(false)
  plane.rotation.z=.123
  decor.add(plane)
  s.animate.push(t=>{
    const distance=((t*2.48+43)%108)-54
    plane.position.set(distance,15.46+distance*.064,-38.938)
  })
  lettering(decor,'ВЗЛЁТ • 07',-15.657,7.7,-14.659,4.916,1.227,white,red)
}

export function harbor(s:Stage) {
  cargoApron(s,8)
  const {floor:f,structure:m,light:l,decor}=s
  f.box(0,-1.558,0,141,.389,141,0x315675)
  court(f,0x9b775e,0x916d54,0xfbb861,'planks')
  f.box(0,-.793,0,24.231,1.376,24.256,0x654438)
  f.box(0,-.386,24,57,.658,25,0x604e48)
  for(const i of [-1,1]){
    m.at(i*14.43,0,16.259,b=>crane(b),i*.152,1.318)
    m.at(i*30,-1.321,-13.866,b=>crane(b,0x3f6282),i*.562,1.72)
    stack(m,i*7.124,15.487,3)
    stack(m,i*10.36,20.724,2)
    for(let j=-3;j<=3;j++) {
      f.cyl(i*12.138,-.371,j*3.451,.217,1.806,0x392d38)
      f.cyl(i*12.138,.284,j*3.451,.233,.226,0xf5c351)
      f.cyl(j*3.451,-.371,-12.138,.217,1.806,0x392d38)
      m.ring(j*3.451,-.477,-12.116,.476,.152,ink)
    }
    lamp(m,l,i*11.791,11.699,PI)
    lamp(m,l,i*11.791,-11.699)
  }
  const ripples=new Form()
  for(let i=0;i<208;i++){
    const a=i*2.54,r=14.648+i*17%33
    ripples.box(Math.sin(a)*r,-1.35,Math.cos(a)*r,1.323+i%6*.48,.027,.063,i%7?0x8292ae:0xffbc78)
  }
  const glints=ripples.mesh(false,false)
  decor.add(glints)
  s.animate.push(t=>glints.position.set(Math.sin(t*.421)*.529,0,Math.sin(t*.319)*.667))
  for(let i=0;i<3;i++){
    const b=new Form()
    ship(b,i===0?37:36)
    const boat=b.mesh(false)
    boat.rotation.y=i===0?.329:-.516
    boat.scale.setScalar(i===0?1.761:1.034)
    decor.add(boat)
    s.animate.push(t=>{
      boat.position.set(i===0?-10.42:i===1?17.657:-18.235,-1.329+.068*Math.sin(t*.871+i),i===0?-26.821:i===1?-6.818:1.778)
      boat.rotation.x=.043*Math.sin(t*.767+i)
    })
  }
}

export function giantCity(s:Stage) {
  const {floor:f,structure:m,light:l,decor}=s
  f.box(0,-.243,0,127,.311,127,0x749356)
  court(f,0x5a6e78,0x60727e,white,'smooth')
  skyline(f,27,-1.718)
  for(let j=0;j<4;j++){
    const yaw=PI*j/2
    f.at(0,0,0,b=>{
      b.box(0,-.158,-13.492,27.752,.28,2.881,0x364355)
      for(let k=0;k<42;k++)b.box(-13.417+k*.649,-.011,-13.517,.379,.014,.049,white)
      for(let k=0;k<5;k++)b.box(-.398+k*.184,.014,-10.714,.123,.006,1.049,white)
      for(const h of [-2.658,2.658])for(let i=0;i<17;i++)b.box(h,.004,-10.882+i*1.384,.078,.006,.764,0xf6d786)
      for(let i=0;i<7;i++){
        const x=(i-3)*4.247
        b.box(x,-.022,-16.685,3.839,.128,3.834,0x91ad74)
        if((i+j)%3===0)b.at(x,.046,-16.731,u=>flatBlock(u,5+i%5,0xd1bb93,0x4c879d,true),0,.682)
        else b.at(x,.046,-16.731,u=>tower(u,i%3),0,.519+(j*i%5)*.084)
        b.at(x+1.493,.051,-16.458,u=>tree(u),0,.317)
      }
    },yaw)
    const road=new Form()
    for(let i=0;i<3;i++)road.at(-6.977+i*6.787,0,0,b=>car(b,22+(j+i)%7),0,.239)
    const traffic=road.mesh(false)
    traffic.name='Уличный поток'
    traffic.rotation.y=yaw
    decor.add(traffic)
    s.animate.push(t=>{
      const along=(t*.956+j*5.43)%40-20
      traffic.position.set(Math.cos(yaw)*along-Math.sin(yaw)*13.148,.023,-Math.sin(yaw)*along-Math.cos(yaw)*13.148)
    })
  }
  for(const lot of cityLots){
    m.at(lot.house.x,.026,lot.house.z,b=>house(b),.145,.462)
    m.at(lot.tree.x,.026,lot.tree.z,b=>tree(b),0,.23)
  }
  for(const d of [-1,1])lamp(m,l,d*11.751,-11.789)
  lettering(decor,'ГОРОД ТИТАНОВ',0,3.418,-14.548,5.727,1.021,gold,ink)
}
