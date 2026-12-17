import type {Stage} from './architecture'
import {lettering} from './architecture'
import {Form,PI,TAU,graphite,ink,white,gold,blue,chrome,red,mint,type Tint} from './art'
import {flatBlock,tower} from './landmarks'
import {courtyardDetails} from './street-kit'
import {bench,cup,machine} from './stations'

export function court(f:Form,primary:Tint,secondary:Tint,trim:Tint,style:'planks'|'tiles'|'track'|'smooth'='tiles') {
  f.box(0,-.254,0,24.161,.43,24.161,graphite)
  if(style==='tiles'){
    for(let i=0;i<8;i++)for(let j=0;j<8;j++){
      f.box(-10.5+i*3,-.023,-10.5+j*3,2.978,.043,2.978,(i+j)%2?primary:secondary)
    }
  } else if(style==='planks'){
    for(let i=0;i<32;i++)for(let j=0;j<4;j++){
      f.box(-11.625+.75*i,-.023,-9+j*6,.741,.043,5.984,(i*i+j*13)%5>2?primary:secondary)
    }
  } else f.box(0,-.026,0,24,.048,24,primary)
  for(const d of [-1,1]){
    f.box(11.57*d,.004,0,.12,.006,23.289,trim)
    f.box(0,.004,11.57*d,23.11,.006,.12,trim)
    if(style==='track'){
      f.box(10.49*d,.001,0,2.9,.003,24,secondary)
      for(let j=0;j<3;j++)f.box((9.08+j*1.229)*d,.006,0,.076,.003,23.882,trim)
    }
  }
}

export function tree(m:Form,k=1,kind=0) {
  m.at(0,0,0,b=>{
    if(kind===1||kind===3){
      const poplar=kind===1,trunk=poplar?0x796448:0xc2bba3
      b.cyl(0,1.19,0,.106,2.38,trunk,.07,7)
      for(const d of [-1,1])b.rod([0,1.36,0],[d*.41,2.15,.07],.058,trunk,6)
      const cols=poplar?[0x537650,0x6a8856,0x76935b]:[0x71884c,0x8a9e53,0x9da85c]
      b.ball(0,2.87,0,poplar?1.31:1.75,poplar?3.37:2.41,1.58,cols[0],1)
      for(const d of [-1,1])b.ball(d*.42,2.39+d*.26,.15,1.16,1.69,1.24,cols[d<0?1:2],1)
      if(!poplar)for(const y of [.46,.81,1.27])b.box(0,y,.088,.09,.028,.016,0x615e56)
      return
    }
    b.cyl(0,1.022,0,.18,2.044,0x71442d,.127,8)
    b.rod([0,1.128,0],[.648,1.736,.171],.081,0x734522,5)
    b.ball(0,2.775,0,2.294,2.407,2.294,0x489e4f,1)
    b.ball(.633,2.143,.156,1.335,1.774,1.461,0x78b644,1)
    b.ball(-.467,2.397,.342,1.373,1.717,1.472,0x35844c,1)
  },0,k)
}

function plant(m:Form) {
  m.cyl(0,.317,0,.273,.628,0xdf774a,.391,8)
  m.cyl(0,.636,0,.428,.121,0xffa471,undefined,8)
  m.cyl(0,.698,0,.338,.036,0x493331,undefined,8)
  for(let i=0;i<9;i++)m.at(0,.705,0,b=>{
    b.box(0,.406,.21,.122,.951,.189,i%2?0x4ab769:0x358759,0,.329+i*.065)
  },TAU*i/9)
}

export function lamp(m:Form,lit:Form,x:number,z:number,yaw=0) {
  m.at(x,0,z,b=>b.cyl(0,2.18,0,.103,4.36,ink,.071,8).cyl(0,.381,0,.19,.762,graphite)
    .rod([0,4.361,0],[0,4.861,.436],.06,ink)
    .box(0,4.847,.716,.379,.135,.882,graphite),yaw)
  lit.at(x,0,z,b=>b.box(0,4.745,.714,.317,.113,.723,0xffea9f),yaw)
}

export function skyline(m:Form,distance=34,level=-6) {
  for(let i=0;i<25;i++){
    const a=TAU*i/25,r=distance+(i*7%5)
    m.at(r*Math.sin(a),level,r*Math.cos(a),b=>tower(b,i%3),a,1.187+(i*13%9)*.177)
  }
}

export function yard(s:Stage) {
  const {floor:f,structure:m,light:l}=s
  f.box(0,-.148,0,116,.216,116,0x75b357)
  court(f,0x477f83,0x4e888d,0xc0ebe0)
  f.box(0,.003,0,5.288,.004,22.58,0xb96949)
  for(const d of [-1,1]){
    f.box(2.738*d,.008,0,.068,.004,22.93,white)
    f.box(0,.008,8.118*d,5.474,.004,.07,white)
  }
  f.ring(0,.011,-2,2.553,.018,white,PI/2,0,48)
  for(let i=0;i<4;i++){
    const a=i*PI/2
    f.at(0,0,0,b=>{
      b.box(0,-.057,-13.622,28.576,.049,3.049,0xb4b3a5)
      b.box(0,-.051,-23.271,57.816,.066,4.897,0x727078)
      b.box(0,.152,-12.01,24.123,.27,.189,white)
      for(let j=-6;j<=6;j++){
        b.cyl(j*1.96,1.011,-12.01,.047,2.022,0x46656c,undefined,8)
        if(j<6) {
          for(const d of [-1,1])b.rod([j*1.96,.37,-12.02],[j*1.96+.96*d,1.857,-12.02],.019,0x7f9897,5)
        }
      }
      b.rod([-11.85,1.97,-12.02],[11.85,1.97,-12.02],.051,0x23535c)
      for(const d of [-1,1]){
        b.at(d*12.296,-.04,-30.127,t=>flatBlock(t,6+(i+(d<0?2:0))%4,[0xd6ac87,0xe4c49e,0xebe4ca,0xdac6bd][i],i%2?0xa57563:0x5b8589,true,i*2+(d>0?1:0)),0,3.632)
      }
    },a)
    m.at(0,0,0,b=>{
      for(let j=0;j<5;j++){
        const kind=(i*3+j)%4
        b.at(-14+j*6.86,0,-16.3-(j%2)*2,t=>tree(t,.92+(i*3+j*5)%4*.22,kind),i*.75+j*.82)
      }
      for(const d of [-1,1])b.at(d*5.753,0,-12.851,t=>bench(t,true),PI/2,1.387)
    },a)
  }
  for(const x of [-11.9,11.9])for(const z of [-11.9,11.9])lamp(m,l,x,z,z>0?PI:0)
  for(const x of [-6.4,6.4]){
    for(let k=0;k<4;k++)m.cyl(x+k*.93-1.397,1.46,-14.327,.09,2.92,red)
    m.rod([x-1.64,2.892,-14.327],[x+1.642,2.892,-14.327],.084,blue)
  }
  courtyardDetails(s)
  lettering(s.decor,'ДВОР • 02',0,3.429,-12.209,3.726,.816,white,0x1e4f48)
}

function mirror(m:Form,w:number) {
  m.box(0,1.948,0,w,2.715,.131,ink)
  m.box(0,1.948,.072,w-.13,2.589,.042,0x7f9db0)
  for(let i=0;i<3;i++)m.box((i-1)*.321,1.966,.097,i===1?.146:.06,2.565,.007,0xc8e5e9,0,0,-.23)
}

export function lockers(m:Form,n:number,c:Tint) {
  for(let i=0;i<n;i++){
    const x=(i-(n-1)*.5)*.615
    m.box(x,1.013,0,.604,2.02,.52,graphite)
    m.box(x,1.031,.277,.532,1.905,.059,c)
    for(let j=0;j<3;j++)m.box(x,1.621+j*.077,.307,.327,.032,.01,ink)
    m.box(x+.162,1.08,.336,.042,.225,.054,chrome)
    m.box(x-.078,1.402,.31,.152,.108,.023,white)
  }
}

export function interior(s:Stage,elite:boolean) {
  const {floor:f,light:l,structure:m,decor}=s
  const trim=elite?0xd2904d:0x37c7f5
  const trimLight=elite?0xffde86:0x67ffff
  const wall=elite?0x29233c:0x2d3e51
  const light=elite?0xefe6d3:0xd9e6ef
  const dark=elite?0x555261:0x406381
  court(f,elite?0xc2b6b2:0x7094a9,elite?0xd4c9bf:0x7198b1,trim,elite?'tiles':'planks')
  skyline(f,elite?27:33,elite?-8.75:-2.117)
  f.box(0,6.455,0,24.4,.283,24.4,wall)
  for(let i=0;i<4;i++){
    const yaw=PI*i/2
    f.at(0,0,0,b=>{
      b.box(0,.323,-12.061,24.214,.646,.18,wall).box(0,5.947,-12.013,24.212,.953,.362,wall)
      b.box(0,.686,-11.968,24.257,.082,.122,trim)
      for(let j=-4;j<=4;j++)b.box(2.943*j,3.134,-12.017,.152,5.48,.174,dark)
      if(i===2 || (!elite&&i===1)){
        b.box(0,3.091,-12.245,24.157,5.433,.279,light)
        for(const x of [-7.499,-1.521,4.412])b.at(x,.225,-11.847,t=>mirror(t,2.593))
        for(const x of [-4.479,1.512,7.393])b.at(x,0,-11.781,t=>lockers(t,4,trim))
      } else {
        for(const x of [-8.87,8.87,0]){
          b.box(x,3.111,-11.867,.525,6.227,.553,wall)
          b.box(x,3.111,-11.563,.082,6.209,.067,trim)
        }
      }
      if(elite)for(const d of [-1,1]){
        b.cyl(10.624*d,3.159,-11.764,.323,6.303,light,undefined,12)
        for(const h of [.164,.465,5.753,6.09])b.cyl(10.624*d,h,-11.764,.423,.216,trim)
      }
    },yaw)
    l.at(0,0,0,b=>b.box(0,5.571,-11.717,23.711,.082,.082,trimLight),yaw)
    for(const d of [-1,1])m.at(0,0,0,b=>b.at(10.975*d,0,-11.62,t=>plant(t)),yaw)
  }
  if(elite) {
    for(let j=0;j<3;j++){
      const radius=4.379+j*2.636
      f.ring(0,6.16,0,radius,.14,trim,PI/2,0,48)
      l.ring(0,6.022,0,radius,.068,trimLight,PI/2,0,48)
    }
    for(const d of [-1,1]){
      f.box(d*3.32,0,-.014,.102,.017,23.388,trim)
      for(let i=0;i<13;i++)f.box(d*3.77,.009,i*1.698-10,.267,.01,.267,trim,PI/4)
    }
  } else {
    for(let j=0;j<9;j++){
      const x=-10.64+j*2.662
      f.box(x,6.19,0,.476,.306,23.994,0x45596b)
      l.box(x,6.016,0,.176,.052,23.364,j%3?0xe8feff:trimLight)
    }
    for(let j=0;j<4;j++)m.at(-7.878+j*1.54,0,-11.106,b=>machine(b,10),PI,.85)
  }
  for(const i of [-1,1]) {
    const x=i*6.986
    m.box(x,.65,-11.451,1.3,1.3,.725,wall).box(x,1.328,-11.451,1.383,.059,.762,trim)
    m.at(x,1.36,-11.425,b=>cup(b),0,1.327)
    m.at(x,0,11.376,b=>bench(b),PI/2)
  }
  const title=elite?'ВЫСШАЯ ЛИГА':'ГОРОДСКОЙ КЛУБ'
  lettering(decor,title,0,4.265,-11.389,6.561,1.147,trimLight,wall)
}

export function home(s:Stage,lv:number) {
  const {floor:f,light:l,structure:m,decor}=s
  const polished=lv>=4
  const wall=lv<4?0x7d685c:lv>=8?0x343451:0x526581
  const trim=lv>=9?0xffb33e:lv>=5?0x30cee1:0xef9057
  court(f,lv<2?0x77523e:lv<7?0x596385:0xb2794d,lv<2?0x90614b:lv<7?0x58638a:0xbf8458,trim,lv<2||lv>=7?'planks':'tiles')
  const extent=lv>=9?15.678:12.257
  if(lv>=9) {
    skyline(f,34,-8.724)
    f.box(0,-.238,0,extent*2,.377,extent*2,0x675447)
  }
  for(let i=0;i<4;i++) {
    const yaw=i*PI/2
    f.at(0,0,0,b=>{
      b.box(0,.287,-extent,extent*2,.574,.25,ink)
      if(lv<9||i===2)b.box(0,3.149,-extent,extent*2,6.278,.234,wall)
      for(let j=-3;j<=3;j++)b.box(j*extent/3,3.175,-extent+.158,.22,6.35,.298,polished?ink:0x5d4739)
      b.box(0,5.513,-extent+.213,extent*2,.419,.258,trim)
      if(lv>=4&&i%2===1)for(const x of [-6,0,6])b.at(x,0,-extent+.393,t=>mirror(t,3.5))
      if(lv>=5&&i===2)for(const x of [-6,6])b.at(x,0,-extent+.414,t=>lockers(t,6,red))
    },yaw)
    if(lv>=8)l.at(0,0,0,b=>b.box(0,5.135,-extent+.356,extent*2,.09,.072,mint),yaw)
  }
  f.box(0,6.36,0,extent*2,.242,extent*2,wall)
  for(let i=0;i<(lv>=3?5:1);i++){
    const x=i===0?0:((i%2)*2-1)*Math.ceil(i*.5)*4
    f.box(x,5.965,0,.492,.347,22.931,ink)
    l.box(x,5.767,0,.284,.063,22.855,polished?0xd3f9ff:0xffca80)
  }
  m.box(0,.018,-2,3.349,.027,2.184,lv>=6?0x2d8193:0x73524d)
  for(const d of [-1,1]) {
    m.box(d*1.556,.037,-2,.098,.014,2.157,lv>=6?0x94efbb:0xc99263)
    m.box(0,.037,-2+d*.977,3.226,.012,.089,lv>=6?0x94efbb:0xc99263)
    for(let i=0;i<13;i++)m.box(-1.478+i*.246,.022,-2+d*1.146,.079,.014,.134,0xd3a878)
  }
  if(lv>=3) for(const d of [-1,1])lettering(decor,d<0?'ДЕНЬ НОГ':'БЕЗ ПРОПУСКОВ',d*6.319,3.037,-extent+.393,3.457,1.784,white,d<0?red:blue)
  if(lv>=6)for(const d of [-1,1]){
    m.at(d*10.535,0,-11.519,b=>plant(b))
    m.at(d*7.523,0,11.422,b=>bench(b),PI/2)
  }
  if(lv>=7) {
    m.box(0,1.419,-extent+.602,6.392,.137,.615,ink)
    for(let i=-2;i<=2;i++)m.at(i*1.157,1.493,-extent+.583,b=>cup(b,i%2?chrome:gold),0,1.48-.194*Math.abs(i))
  }
  if(lv>=10)for(const d of [-1,1])m.at(d*10.481,0,-13.294,b=>statue(b),.15*d,1.397)
  lettering(decor,'НАША КАЧАЛКА • '+lv,0,4.274,-extent+.483,7.548,1.024,lv>=8?mint:trim,ink)
}

/** A stylised golden strongman supporting a championship bar. */
export function statue(m:Form) {
  m.cyl(0,.286,0,.847,.573,graphite,undefined,8).cyl(0,.614,0,.756,.116,gold,undefined,8)
  m.cyl(0,1.926,0,.289,.961,gold,.561,9)
  m.ball(0,2.804,0,.561,.652,.57,gold)
  m.cyl(0,3.05,0,.314,.142,0xd99538)
  for(const i of [-1,1]){
    m.rod([i*.35,.676,0],[i*.183,1.478,0],.168,gold)
    m.rod([i*.436,2.276,0],[i*.764,2.738,0],.184,gold)
    m.rod([i*.764,2.738,0],[i*.693,3.398,0],.136,gold)
    m.ball(i*.693,3.397,0,.328,.315,.302,gold)
    m.cyl(i*1.121,3.388,0,.293,.277,0xb26b24,undefined,12,PI/2)
  }
  m.rod([-1.464,3.388,0],[1.464,3.388,0],.076,0xffe6a8)
}
