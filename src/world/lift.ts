import * as T from 'three'
import {landmark} from './landmarks'
import {planet} from './planets'
import {monumentalPeak} from './monuments'
import {car,industrial,aircraft,ship} from './vehicles'
import {Form, PI, TAU, ink, graphite, chrome, gold, white, red, blue, mint, type Tint} from './art'

export function bottle(m:Form,height:number,c:Tint=blue) {
  m.at(0,0,0,b=>{
    b.cyl(0,.39,0,.165,.72,0x68c9e6)
    b.cyl(0,.805,0,.165,.12,0xa0e6f4,.073)
    b.cyl(0,.895,0,.073,.06,0x68c9e6)
    b.cyl(0,.958,0,.094,.084,c)
    b.cyl(0,.43,0,.169,.26,c)
    for(const y of [.08,.17,.3,.56,.67,.734]) b.cyl(0,y,0,.17,.023,y===.3||y===.56?white:0xb7ecf7)
    b.box(.02,.43,.167,.1,.11,.015,white,0,0,.24)
    b.box(-.093,.64,.141,.02,.155,.018,white,-.5)
  },0,height)
}

export function dumbbell(m:Form,size=1,long=false,c:Tint=ink) {
  m.at(0,0,0,b=>{
    const span=long?.83:.226
    b.rod([-span-.15,0,0],[span+.15,0,0],.033,chrome)
    for(const i of [-1,1]) {
      for(let j=0;j<2;j++) {
        const a=i*(span-.025+j*.095)
        b.cyl(a,0,0,(long?.235:.146)-j*.023,.086,c,undefined,14,PI/2)
      }
      b.cyl(i*(span+.113),0,0,.066,.044,gold,undefined,10,PI/2)
    }
  },0,size)
}

function furniture(m:Form,id:number) {
  switch(id) {
    case 1: case 2: bottle(m,id===1?.26:.4,id===1?blue:mint);break
    case 3: {
      m.box(0,.1,0,.68,.2,.32,0xc45c37)
      for(let i=-1;i<=1;i++) m.cyl(i*.2,.2,0,.068,.008,0x663333,undefined,8)
      m.box(-.12,.096,.16,.28,.05,.01,0xe37c4a);break
    }
    case 4: case 8: case 12: dumbbell(m,id===8?1.4:1,id===12,id===4?0x775748:ink);break
    case 5: {
      m.ball(0,0,0,.85,.77,.77,0x5bad38,2)
      for(let i=0;i<11;i++) {
        const a=i*TAU/11
        const stripe=(j:number):[number,number,number]=>{
          const t=j*PI/12, angle=a+Math.sin(j*1.63)*.034
          return [Math.sin(t)*Math.cos(angle)*.419,Math.cos(t)*.381,Math.sin(t)*Math.sin(angle)*.381]
        }
        for(let j=0;j<12;j++)m.rod(stripe(j),stripe(j+1),.012+.011*Math.sin(j*PI/12),0x216c40,5)
      }
      m.rod([0,.36,0],[.06,.43,0],.018,0x724d2a);break
    }
    case 6: {
      m.cyl(0,.24,0,.195,.48,0xb6ccd5,.27)
      m.ring(0,.47,0,.27,.023,graphite,PI/2)
      m.cyl(0,.484,0,.245,.01,blue)
      for(const i of [-1,1])m.rod([i*.275,.42,0],[i*.135,.72,0],.015,ink)
      m.rod([-.14,.72,0],[.14,.72,0],.027,red); break
    }
    case 7: m.ball(0,.22,0,.46,.43,.45,graphite).ring(0,.48,0,.14,.037,ink).box(0,.21,.215,.16,.08,.019,gold);break
    case 9: {
      m.ball(0,.34,0,.67,.8,.62,0xc29255,2).cyl(0,.66,0,.106,.145,0xe0b476,.212).cyl(0,.62,0,.169,.04,ink)
      for(let i=0;i<5;i++)m.ball(Math.cos(i*1.25)*.12,.74+(i%2)*.034,Math.sin(i*1.25)*.12,.172,.12,.143,0xb57a42)
      m.box(0,.32,.305,.32,.2,.025,white);break
    }
    case 10: {
      for(let i=0;i<5;i++) m.at(0,0,0,b=>b.box(0,.11,.14,.05,.05,.34,graphite).ball(0,.055,.264,.098,.098,.098,ink),TAU*i/5)
      m.cyl(0,.28,0,.053,.31,chrome).box(0,.465,0,.55,.115,.54,ink).box(0,.85,-.228,.525,.7,.102,0x47879e,0,-.12)
      m.box(0,.949,-.175,.372,.088,.037,ink,0,-.12)
      for(const i of [-1,1])m.box(.29*i,.59,0,.046,.2,.044,ink).box(.29*i,.716,0,.067,.053,.31,ink)
      break
    }
    case 11:{
      for(const x of [-.56,.56]) {
        m.ring(x,.33,0,.293,.037,ink)
        for(let i=0;i<5;i++)m.rod([x,.33,0],[x+.28*Math.sin(i*TAU/5),.33+.28*Math.cos(i*TAU/5),0],.008,chrome)
      }
      const a:[number,number,number]=[-.56,.33,0], b:[number,number,number]=[-.23,.73,0]
      const c:[number,number,number]=[0,.34,0], d:[number,number,number]=[.37,.74,0]
      m.rod(a,b,.027,red).rod(a,c,.027,red).rod(b,c,.027,red).rod(b,d,.023,red).rod(c,d,.029,red)
      m.rod([.56,.33,0],[.29,.94,0],.026,chrome).rod([.29,.94,-.15],[.29,.94,.15],.024,ink)
      m.box(-.23,.77,0,.24,.055,.14,ink).ring(0,.34,0,.082,.021,chrome);break
    }
    case 13: m.box(0,.47,0,1.31,.78,.115,ink).box(0,.47,.057,1.225,.673,.015,blue).box(0,.045,0,.47,.09,.26,graphite);break
    case 14: case 15: {
      const h=id===14?.88:1.75
      m.box(0,h/2,0,.68,h,.68,0xbfcacf).box(0,h/2,.345,.666,h-.019,.05,white)
      if(id===14) {
        m.cyl(0,.377,.377,.221,.044,blue,undefined,18,0,PI/2)
        m.ring(0,.377,.403,.225,.043,chrome)
        m.box(-.081,.77,.395,.403,.089,.03,ink).ball(.2,.77,.403,.099,.099,.06,graphite)
      } else {
        m.box(0,1.19,.367,.668,.021,.036,graphite)
        for(const y of [1,1.355])m.box(-.24,y,.396,.043,.228,.066,chrome)
        m.box(.117,1.477,.385,.169,.178,.018,gold,0,0,-.15)
      }
      break
    }
    case 16: {
      for(const x of [-.88,.88])for(const z of [-.31,.31])m.cyl(x,.093,z,.063,.186,0x673f31)
      m.cushion(0,.259,0,2.1,.263,.891,0x78483f).cushion(0,.565,-.34,2.05,.691,.199,0x93634f,0,-.13)
      for(const x of [-.95,.95]) m.cushion(x,.45,0,.247,.488,.87,0xa5664f)
      for(const x of [-.532,0,.532]){
        m.cushion(x,.478,.094,.52,.169,.636,0xbc8062)
        m.cushion(x,.72,-.207,.52,.439,.172,0xa8735b,0,-.13)
        for(const y of [.659,.798])for(const d of [-1,1])m.ball(x+d*.133,y,-.123,.023,.021,.015,0x805548,0)
        m.box(x,.438,.396,.445,.012,.014,0xd19373)
      }
      m.cushion(-.62,.692,.104,.42,.399,.193,0xd6ae75,.3,-.24,.19)
      // Tartan throw over the other arm: woven bands stay in one opaque draw.
      m.cushion(.91,.701,.094,.298,.058,.475,0x476367)
      m.cushion(1.047,.564,.093,.037,.27,.469,0x3e555a)
      for(const z of [-.035,.007,.183]) {
        m.box(.914,.732,z,.27,.006,.02,0xc6b18c)
        m.box(1.068,.566,z,.007,.254,.019,0xaf996f)
      }
      break
    }
    case 17: {
      for (const x of [-.748,.748])m.cyl(x,.383,.566,.069,.766,ink,.1)
      m.cyl(0,.388,-.924,.07,.776,ink,.103)
      m.box(0,.898,.317,1.841,.369,1.206,ink)
      m.cyl(-.172,.913,-.349,.746,.34,ink,undefined,24)
      m.box(0,.819,.976,1.69,.105,.315,graphite)
      for(let j=0;j<21;j++) {
        const x=-.77+.077*j
        m.box(x,.891,.999,.073,.092,.259,white)
        if(j%7!==2&&j%7!==6)m.box(x+.039,.955,.956,.04,.05,.135,ink)
      }
      m.box(0,1.415,.178,1.774,.053,1.416,graphite,0,0,-.339)
      m.rod([-.752,1.04,.552],[-.743,1.69,.477],.025,gold)
      m.box(0,.122,.416,.495,.112,.227,ink)
      for(const x of [-.151,.151]){
        m.box(x,.447,.42,.074,.571,.116,ink)
        m.box(x,.194,.42,.108,.023,.159,gold)
        m.rod([x,.239,.366],[x,.761,-.217],.022,chrome)
      }
      for(const x of [-.164,0,.164])m.box(x,.087,.58,.075,.036,.267,gold,0,.091)
      break
    }
    case 18: case 19: {
      const vending=id===19, color=vending?red:blue
      m.box(0,1,0,1.19,2,.768,color)
      m.box(0,.052,0,1.219,.104,.796,graphite)
      if(vending){
        m.box(-.151,1.197,.392,.807,1.336,.04,ink)
        for(let i=0;i<4;i++){
          for(let j=0;j<4;j++)m.at(-.438+.193*j,.587+.32*i,.436,b=>bottle(b,.239,[mint,gold,red,blue][(j+i)%4]))
          m.box(-.151,.562+.32*i,.421,.768,.031,.129,chrome)
        }
        m.box(.404,1.187,.419,.233,.831,.064,graphite).box(.412,1.454,.455,.14,.121,.023,mint)
        m.box(-.144,.303,.402,.735,.202,.063,ink)
      } else {
        m.box(0,1.416,.436,.964,.774,.125,graphite).box(0,1.462,.513,.664,.438,.037,0x88fccc)
        m.box(0,.982,.52,.877,.167,.423,chrome)
        for(const x of [-.106,0,.106])for(let i=0;i<3;i++)m.box(x,1.078,.529+.065*i,.09,.032,.048,ink)
        m.box(0,.726,.405,.641,.084,.093,graphite).box(0,.704,.493,.487,.014,.134,mint)
      }
      break
    }
    default:
      if(id<=30) car(m,id)
      else if(id<=35) industrial(m,id)
      else if(id<=37||id===41) ship(m,id)
      else if(id<=40) aircraft(m,id)
      else landmark(m,id)
  }
}

/** Balanced around the origin; callers can mount directly on a hand or platform. */
export function makeLift(id:number,maxSize=1) {
  if(id>=53&&id!==55) return planet(id,maxSize)
  const root=new T.Group()
  const shape=new Form()
  if(id!==49)furniture(shape,id)
  const model=id===49?monumentalPeak():shape.mesh()
  const bounds=new T.Box3().setFromObject(model)
  model.position.sub(bounds.getCenter(new T.Vector3()))
  const size=bounds.getSize(new T.Vector3())
  root.add(model)
  root.scale.setScalar(maxSize/Math.max(size.x,size.y,size.z,1e-4))
  root.userData.halfHeight=size.y*root.scale.y*.5
  root.name='Предмет '+id
  return root
}
