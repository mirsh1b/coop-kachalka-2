import type { Anchor } from '../../shared/types/index'
import {Form, PI, TAU, ink, graphite, chrome, gold, white, red, blue, mint, type Tint} from './art'
import {bottle, dumbbell} from './lift'
import {tailoredStation} from './services'
import {cardioBeltX,cardioBeltYaw,cardioBeltZ} from './cardio-visual'
import {restBench} from './rest-visual'

const pine=0x9d5031, leather=0xb53f45
/** The two actual supports and the shared pose read the same datum. */
export const teamLaneHalf=1.095
export const teamBarHalf=teamLaneHalf+1.175
// Display and metal bracket share one surveyed mount at the outer edge of the pad.
export const dipDial={x:.15,y:.713,z:.714,yaw:.18} as const
export const padColors:Record<Anchor['kind'],number> = {
  exercise:0x28c5ed,lift:0xb889ff,coop:gold,rest:mint,shop:0xff7a52,
  portal:mint,gym:0xffa942,quest:0xffde76,contest:gold,pet:0xff8eb1,cardio:0x92e4b7
}

export function bench(m:Form,wood=false) {
  for(const z of [-.65,.65]) m.box(0,.205,z,.076,.409,.084,graphite).box(0,.043,z,.54,.086,.099,ink)
  m.box(0,.361,0,.172,.074,1.77,chrome)
  if(wood)for(const x of [-.168,0,.168]) m.box(x,.43,0,.159,.06,1.8,pine)
  else {
    m.cushion(0,.416,.542,.448,.095,.62,leather)
    m.cushion(0,.416,-.352,.449,.096,1.12,leather)
    for(const x of [-.19,.19])m.box(x,.464,-.35,.009,.006,1.018,0xd28a73)
  }
}

export function cup(m:Form,c:Tint=gold) {
  m.box(0,.078,0,.496,.155,.404,ink)
  m.box(0,.083,.203,.232,.076,.016,gold)
  m.cyl(0,.234,0,.11,.21,c,.066)
  m.cyl(0,.515,0,.106,.356,c,.283)
  m.ring(0,.696,0,.275,.032,0xfde5a4,PI/2)
  for(const i of [-1,1])m.ring(i*.235,.527,0,.119,.024,c)
}

export function machine(m:Form,id:number,dynamicLoad=false) {
  if(id===1||id===2||id===3||id===15) {
    if(id===15){
      // Low transport rack with two farmer's walk frames; not a curl shelf.
      for(const x of [-.26,.26]){
        m.box(x,.12,0,.187,.21,1.16,0x6a654f)
        for(const z of [-.41,.41])m.cyl(x,.173,z,.168,.267,graphite,undefined,10,0,PI/2)
        m.rod([x,.19,-.25],[x,.454,-.19],.029,chrome).rod([x,.454,-.19],[x,.454,.19],.035,ink).rod([x,.454,.19],[x,.19,.25],.029,chrome)
      }
      return
    }
    for(const i of [-1,1]) {
      m.box(i*.52,.417,0,.071,.822,.094,chrome)
      m.box(i*.52,.052,0,.093,.092,.524,ink)
    }
    for(const h of [.346,.784]) {
      m.box(0,h,0,1.26,.072,.406,graphite).box(0,h,.204,1.246,.041,.016,h>.6?red:blue)
      if(id===1)for(const x of [-.433,-.205,.23,.439])m.at(x,h+.036,0,b=>bottle(b,h>.6?.365:.29,x<0?blue:mint))
      else for(const i of [-1,1])m.at(i*.314,h+.138,0,b=>dumbbell(b,id===2?.63:.81,false,id===2?0x42565a:0x804d3f),id===3?PI/2:0)
      for(const x of [-.508,.508])m.box(x,h+.027,-.179,.1,.049,.048,0xa8a297)
    }
    // Braced back and rolled rubber edge; a towel and training card on the starter rack.
    m.rod([-.52,.11,-.16],[.52,.72,-.16],.023,0x647276,6)
    if(id===1){
      m.cushion(.22,.823,.209,.258,.026,.097,0xd4c5a5).cushion(.22,.729,.232,.255,.18,.025,0xd4c5a5)
      m.box(.22,.684,.249,.253,.023,.016,0x435f65)
      m.box(-.25,.573,-.134,.292,.134,.034,0xe6d4a0,0,.06,-.035)
    }
  } else if(id===17||id===18) {
    for(const d of [-1,1]){
      const x=d*teamLaneHalf
      if(id===17){
        m.at(x,0,0,b=>bench(b))
        const post=d*(teamLaneHalf+.742)
        m.box(post,.532,-.437,.098,1.064,.133,graphite)
        m.box(post,.936,-.351,.161,.077,.224,chrome)
        m.box(post,.040,-.38,.54,.080,.43,ink)
        m.rod([post,.101,-.588],[post,.56,-.428],.032,chrome,6)
      }else{
        m.cyl(x,.049,0,.428,.067,blue)
        m.ring(x,.084,0,.369,.037,chrome,PI/2,0,24)
      }
    }
    m.box(0,.044,-.593,teamLaneHalf*3.4,.083,.112,graphite)
    if(id===18){m.box(0,.33,-.486,.11,.598,.13,graphite);m.box(0,.66,-.482,.372,.139,.144,ink)}
  } else if(id===4||id===5||id===6) {
    if(id===4)bench(m)
    const h=id===5?1.46:id===6?.26:.94
    for(const x of [-.646,.646]) {
      m.box(x,h*.5,-.443,.076,h+.114,.084,graphite)
      m.box(x,.04,-.328,.094,.08,.91,ink)
      m.box(x,h-.04,-.355,.118,.053,.29,chrome)
      const holes=id===5?5:3
      for(let j=0;j<holes;j++)m.box(x,h*.38+j*.095,-.396,.026,.032,.011,ink)
      m.box(x,.094,-.416,.145,.098,.165,0x797f7c)
      if(id===5)m.rod([x,.24,-.56],[x,.64,-.25],.037,0x4d565b,6)
    }

  } else if(id===8||id===9) {
    if(id===8) {
      for(const i of [-1,1])m.cyl(i*.82,1.12,0,.062,2.24,graphite).box(i*.82,.045,0,.15,.09,.96,ink)
      m.rod([-.92,2.24,0],[.92,2.24,0],.042,chrome)
      for(const x of [-.41,.41])m.rod([x-.152,2.24,0],[x+.152,2.24,0],.048,red)
    } else for(const x of [-.38,.38]) {
      // A dip grip only needs the central straight section. Lower the
      // unused ends so the near rail no longer hides the other hand.
      for(const side of [-1,1]){
        const foot=side*.58
        m.cyl(x,.465,foot,.045,.93,graphite)
        m.box(x,.05,foot,.39,.1,.125,ink)
        m.rod([x,.93,foot],[x,1.280,side*.272],.043,graphite,8)
        m.rod([x,1.280,side*.174],[x,1.280,side*.282],.049,chrome,8)
      }
      m.rod([x,1.280,-.174],[x,1.280,.174],.049,0x404b52,8)
    }
  } else if(id===10) {
    m.box(0,.061,0,.976,.12,1.778,graphite).box(0,.13,0,.713,.02,1.721,ink)
    for(const i of [-1,1]) {
      m.rod([i*.443,.095,.464],[i*.443,1.19,.696],.049,chrome)
      m.rod([i*.443,1.1,.66],[i*.443,1.1,.18],.05,red)
      m.box(i*.43,.136,0,.052,.04,1.636,red)
    }
    m.box(0,1.192,.692,.98,.204,.137,graphite,0,.32).box(0,1.202,.617,.432,.124,.015,0x467872,0,.32)
    for(let j=0;j<10;j++)m.box(0,.144,-.71+j*.147,.661,.006,.014,0x465152)
    for(let j=0;j<5;j++)m.box(-.15+j*.06,1.193+(j%3)*.008,.604,.044,.014+(j%3)*.013,.018,mint,0,.32)
    m.box(.322,1.182,.614,.069,.055,.025,red,0,.32)
  } else if(id===11) {
    for(const z of [-.51,.457])m.box(0,.064,z,.66,.125,.11,ink)
    m.rod([0,.086,-.51],[0,.086,.457],.071,graphite).rod([0,.086,-.314],[0,.885,-.2],.053,chrome)
    m.rod([0,.096,.406],[0,1.13,.53],.058,chrome).rod([-.347,1.13,.53],[.347,1.13,.53],.041,ink)
    m.cushion(0,.857,-.2,.313,.087,.294,red).cyl(0,.303,.1,.253,.151,red,undefined,18,PI/2)
    for(const d of [-1,1]){
      m.rod([0,.31,.1],[d*.14,.31+d*.12,.03],.029,chrome)
      m.box(d*.202,.31+d*.12,.03,.139,.043,.15,ink)
    }
    m.box(0,1.183,.557,.231,.137,.063,graphite,0,.4)
  } else if(id===12||id===13) {
    m.box(0,.07,0,1.25,.14,1.684,ink)
    for(const i of [-1,1])m.cyl(i*.487,1.08,-.488,.047,2.067,chrome)
    if(!dynamicLoad)for(let i=0;i<8;i++)m.box(0,.208+i*.076,-.484,.878,.06,.381,graphite)
    m.box(0,2.064,-.148,1.15,.146,1.086,red).cushion(0,.424,.19,.64,.122,.617,leather)
    for(const d of [-1,1]){
      m.rod([d*.364,.71,-.481],[d*.364,1.995,-.481],.014,ink,5)
      m.cyl(d*.36,1.978,-.46,.092,.057,graphite,undefined,8,PI/2)
    }
    m.box(.265,.529,-.271,.154,.038,.071,gold)
  } else if(id===16) {
    m.box(0,.135,0,1.161,.234,1.312,graphite)
    for(const x of [-.487,.487]) m.cyl(x,.638,-.485,.061,1.205,chrome)
    m.rod([-.521,1.131,-.491],[.521,1.131,-.491],.057,red)
    if(!dynamicLoad)for(let i=0;i<3;i++)m.cyl(0,.31+i*.107,.087,.423,.103,i%2?graphite:leather)
  } else {
    m.box(0,.033,0,.876,.059,1.8,blue)
    for(const s of [-1,1])m.box(0,.071,s*.745,.816,.024,.044,white)
    if(id===14)m.box(0,.213,0,.554,.277,.436,red)
  }
}


/** Low-profile club running pad. The running feet still use the authored
 * .148m belt datum; no knee-high or upright guard sits inside the spawn camera. */
function cardioPad(m:Form,glow:Form,slot:number){
  const accent=slot?0x67969d:0x9fa292
  m.cushion(0,.074,-.105,1.012,.132,1.74,graphite)
  m.box(0,.132,-.13,.732,.031,1.517,ink)
  for(const d of [-1,1]){
    m.box(d*.412,.126,-.118,.137,.071,1.637,accent)
    m.box(d*.414,.165,-.118,.065,.012,1.49,ink)
    for(const z of [-.739,.659])m.box(d*.385,.034,z,.194,.073,.193,ink)
    for(const z of [-.61,.47])m.cyl(d*.452,.168,z,.023,.017,chrome,undefined,8)
    m.cyl(d*.327,.074,.8,.068,.181,graphite,undefined,10,PI/2)
  }
  for(let i=0;i<13;i++)m.box(0,.148,-.807+i*.104,.707,.003,.009,i%4?0x3c4748:0x596468)
  m.cushion(0,.126,.726,1.024,.224,.348,accent)
  m.box(0,.173,.888,.935,.038,.023,ink)
  m.cushion(0,.236,.751,.654,.044,.214,ink)
  glow.box(0,.261,.75,.317,.011,.078,0x71c79f)
  for(const x of [-.225,.222])m.cyl(x,.261,.756,.039,.018,x<0?red:mint,undefined,10)
  m.box(.324,.169,.903,.119,.067,.017,0x65443e)
  m.rod([.284,.166,.916],[.361,.166,.916],.012,white,6)
}

function feature(m:Form,glow:Form,a:Anchor,c:Tint) {
  switch(a.kind) {
    case 'exercise':{
      machine(m,+a.id,true)
      if(a.id==='9'){
        const {x,y,z,yaw}=dipDial,seat=y-.102
        m.box(.38,seat,.58,.103,.057,.105,graphite)
        m.rod([.409,seat,.597],[x,seat,z],.021,graphite,8)
        m.box(x,seat,z,.242,.025,.051,graphite,yaw)
      }
      break
    }
    case 'cardio': for(let i=0;i<2;i++){
      const x=cardioBeltX(i),z=cardioBeltZ(i),yaw=cardioBeltYaw(i)
      glow.at(x,0,z,g=>m.at(x,0,z,b=>cardioPad(b,g,i),yaw),yaw)
    } break
    case 'lift':m.cyl(0,.205,0,.746,.41,graphite,.67,8).cyl(0,.435,0,.736,.064,c,undefined,8); break
    case 'coop': {
      for(let j=0;j<20;j++)m.at(0,0,0,b=>b.box(0,.029,2.144,.486,.032,.136,j%5?gold:white),j*TAU/20)
      for(const x of [-1.22,1.22])m.cyl(x,.034,0,.51,.035,0x564633,undefined,20).ring(x,.052,0,.452,.024,gold,PI/2)
      break
    }
    case 'rest': restBench(m,0x855138,0xb47245,true);break
    case 'contest':m.cyl(0,.409,0,.532,.819,graphite,.421,8);m.at(0,.819,0,b=>cup(b),0,1.54);break
    case 'quest': {
      for(const x of [-.574,.574])m.box(x,.858,0,.088,1.714,.123,pine)
      m.box(0,1.3,0,1.617,1.09,.135,0x7b432f).box(0,1.3,.069,1.476,.949,.02,0xcb8853)
      for(let i=0;i<3;i++) {
        const x=i*.461-.461
        m.box(x,1.307,.09,.376,.608,.016,i===1?gold:white,0,0,i===2?.073:-.07)
        m.ball(x,1.564,.111,.064,.064,.036,red)
        for(let j=0;j<4;j++)m.box(x,1.449-j*.093,.108,j===3?.131:.257,.026,.008,graphite)
      }
      break
    }
    case 'shop': {
      m.box(0,.46,0,1.674,.92,.78,0x634242).box(0,.926,0,1.883,.115,.873,pine)
      for(const x of [-.78,.78]) m.box(x,1.415,-.25,.082,1.434,.085,graphite)
      for(let i=-4;i<=4;i++) {
        const tint=i%2===0?red:white
        m.box(i*.219,2.061,0,.219,.124,1.022,tint,0,.192)
        m.box(i*.219,1.897,.474,.219,.196,.091,tint)
      }
      // The stall is read from all four approaches: inherited walls were empty
      // on three sides. A paneled kickplate, inlaid brass bands and a turnstile
      // receipt printer give a reason to walk around it.
      for(const d of [-1,1]){
        m.box(0,.134,d*.402,1.697,.117,.027,0x354143)
        m.box(0,.817,d*.402,1.65,.042,.024,0xc3a372)
        for(const x of [-.57,0,.57]){
          m.box(x,.467,d*.403,.503,.479,.03,0x795b49)
          m.box(x,.47,d*.421,.429,.397,.012,0x584b43)
        }
        m.box(d*.843,.459,0,.031,.632,.685,0x775b4c)
        for(const z of [-.262,0,.262])m.box(d*.865,.465,z,.018,.528,.032,0xa28464)
      }
      m.cushion(-.515,1.005,.074,.494,.104,.356,0x3e4a4b)
      m.box(-.526,1.123,-.019,.411,.212,.163,graphite,0,-.17)
      m.box(-.526,1.139,.072,.288,.111,.022,0x83a59b,0,-.17)
      for(let row=0;row<2;row++)for(let col=0;col<4;col++)m.box(-.623+col*.061,1.073,.107+row*.046,.044,.017,.031,col===3?0xb07c57:chrome)
      m.box(-.222,1.05,-.094,.151,.137,.21,0x74756a)
      m.box(-.222,1.124,-.071,.106,.011,.158,0xe2d6af,0,-.12)
      for(let i=0;i<3;i++)m.at(.162+.21*i,.983,0,b=>bottle(b,.371,i===1?gold:blue))
      break
    }
    case 'portal': {
      for(const x of [-.935,.935])m.box(x,1.186,0,.23,2.373,.408,ink).box(x,.153,0,.449,.306,.551,graphite)
      m.box(0,2.46,0,2.105,.247,.422,graphite)
      glow.ring(0,1.197,0,.944,.069,mint,0,0,36)
      for(let i=0;i<8;i++)glow.at(0,1.197,0,b=>b.box(0,.661,0,.112,.112,.093,white,0,0,PI/4),TAU*i/8)
      break
    }
    case 'pet': {
      // Weathered clapboards, pitched roof and steel water bowl; nothing is
      // added to the anchor/collision mesh.
      m.box(0,.336,0,1.07,.671,.844,0xb98a59)
      for(let row=0;row<4;row++){
        const y=.111+row*.16, timber=[0xb68b60,0xc59a6a,0xc19266,0xbe9060][row]
        for(const d of [-1,1])m.box(d*.537,y,0,.023,.144,.844,timber)
        m.box(0,y,-.429,1.073,.145,.025,timber)
        for(const d of [-1,1])m.box(d*.398,y,.43,.273,.145,.025,timber)
      }
      for(const i of [-1,1]){
        m.box(.313*i,.866,0,.812,.112,.988,0x8e4d44,0,0,-.596*i)
        m.box(.313*i,.885,.487,.817,.144,.057,0x724b41,0,0,-.596*i)
        m.box(i*.504,.329,.454,.059,.656,.049,0x856648)
      }
      m.box(0,.232,.446,.454,.464,.018,ink).cyl(0,.46,.446,.227,.03,ink,undefined,12,0,PI/2)
      m.cyl(.68,.079,.35,.155,.132,0x8c9490,.211,12)
      m.cyl(.68,.149,.35,.185,.014,0x596f75,undefined,12)
      m.cyl(.68,.159,.35,.147,.009,0x859d9b,undefined,12)
      break
    }
    case 'gym': {
      for(const i of [-1,1])m.box(i*.473,1,0,.874,2,.31,graphite).box(i*.473,1,.161,.768,1.843,.035,i>0?blue:0xd54d38).box(i*.173,.99,.204,.082,.326,.079,chrome)
      m.at(0,1.541,.228,b=>dumbbell(b,.987,false,white))
      break
    }
  }
}

// A station's colour remains its affordance, but the object is grounded in
// its surroundings instead of living on an identical luminous hockey puck.
function mat(m:Form,a:Anchor,c:Tint,zone:number){
  const r=a.radius+.085
  if(a.kind==='lift'||a.kind==='contest'){
    m.cyl(0,.008,0,r,.028,zone>=10?0x3e3951:0x384347,undefined,8)
    for(let j=0;j<4;j++)m.at(0,0,0,b=>b.box(0,.028,r*.82,r*.48,.017,.05,c),j*PI/2)
    return
  }
  const paired=a.kind==='exercise'&&(a.id==='17'||a.id==='18')
  const wide=paired?1.52:a.kind==='cardio'?1.12:a.kind==='exercise'?1.09:1, d=a.kind==='rest'?.69:a.kind==='cardio'?1.48:a.kind==='exercise'?.92:.81
  const w=r*wide,h=r*d
  // Very low-profile neoprene mat: actual interaction radius and anchor untouched.
  m.box(0,.005,0,w*2,.021,h*2,zone>=10?0x393948:0x344047)
  for(const i of [-1,1]){
    m.box(i*(w-.027),.019,0,.052,.007,h*1.95,0x495258)
    m.box(0,.019,i*(h-.029),w*1.92,.007,.054,0x495258)
    for(const j of [-1,1]){
      m.box(i*(w-.17),.025,j*(h-.068),.246,.009,.038,c)
      m.box(i*(w-.068),.025,j*(h-.127),.038,.009,.151,c)
    }
  }
  if(a.kind==='exercise'){
    for(let i=0;i<3;i++)m.box((i-1)*.12,.025,h-.12,.071,.011,.036,c)
  }
}
export function station(m:Form,glow:Form,a:Anchor,zone:number) {
  const c=padColors[a.kind]
  m.at(a.x,0,a.z,b=>{
    if(a.kind!=='coop') {
      mat(b,a,c,zone)
    }
    glow.at(a.x,0,a.z,g=>{if(!tailoredStation(b,g,a,zone))feature(b,g,a,c)},a.yaw)
  },a.yaw)
}


/** Folded stations retain their server collider without implying they can already be used. */
export function deliveryCrate(m:Form,a:Anchor) {
  m.at(a.x,0,a.z,b=>{
    b.cyl(0,.01,0,a.radius+.113,.017,ink,undefined,12)
    b.box(0,.329,0,1.017,.648,.754,0xb88559)
    for(const side of [-1,1]){
      b.box(side*.374,.34,0,.053,.678,.771,0x76513e)
      for(const y of [.093,.589])b.box(0,y,side*.389,1.034,.095,.037,0xe9b77f)
      b.box(0,.308,side*.387,.302,.211,.028,ink)
      b.ring(0,.433,side*.385,.089,.023,ink)
      b.cyl(0,.331,side*.411,.033,.026,gold,undefined,8,0,PI/2)
      b.box(0,.291,side*.412,.027,.077,.022,gold)
    }
  })
}
