import type { Anchor } from '../../shared/types/index'
import {Form, PI, TAU, ink, graphite, chrome, gold, white, red, blue, mint, type Tint} from './art'
import {bottle, dumbbell} from './lift'
import {tailoredStation} from './services'

const pine=0x9d5031, leather=0xb53f45
export const padColors:Record<Anchor['kind'],number> = {
  exercise:0x28c5ed,lift:0xb889ff,coop:gold,rest:mint,shop:0xff7a52,
  portal:mint,gym:0xffa942,quest:0xffde76,contest:gold,pet:0xff8eb1
}

export function bench(m:Form,wood=false) {
  for(const z of [-.65,.65]) m.box(0,.205,z,.076,.409,.084,graphite).box(0,.043,z,.54,.086,.099,ink)
  m.box(0,.361,0,.172,.074,1.77,chrome)
  if(wood)for(const x of [-.168,0,.168]) m.box(x,.43,0,.159,.06,1.8,pine)
  else m.box(0,.415,0,.446,.09,1.8,leather)
}

export function cup(m:Form,c:Tint=gold) {
  m.box(0,.078,0,.496,.155,.404,ink)
  m.box(0,.083,.203,.232,.076,.016,gold)
  m.cyl(0,.234,0,.11,.21,c,.066)
  m.cyl(0,.515,0,.106,.356,c,.283)
  m.ring(0,.696,0,.275,.032,0xfde5a4,PI/2)
  for(const i of [-1,1])m.ring(i*.235,.527,0,.119,.024,c)
}

export function machine(m:Form,id:number) {
  if(id===1||id===2||id===3||id===15) {
    for(const i of [-1,1]) {
      m.box(i*.52,.417,0,.071,.822,.094,chrome)
      m.box(i*.52,.052,0,.093,.092,.524,ink)
    }
    for(const h of [.346,.784]) {
      m.box(0,h,0,1.26,.072,.406,graphite).box(0,h,.204,1.246,.041,.016,h>.6?red:blue)
      if(id===1)for(const x of [-.433,-.205,.23,.439])m.at(x,h+.036,0,b=>bottle(b,h>.6?.365:.29,x<0?blue:mint))
      else for(const i of [-1,1])m.at(i*.314,h+.138,0,b=>dumbbell(b,.72,false,h>.6?ink:0x7d483d))
    }
  } else if(id===17||id===18) {
    for(const x of [-.6,.6]) {
      if(id===17)m.at(x,0,0,b=>bench(b))
      else m.cyl(x,.049,0,.388,.067,blue)
    }
    for(const x of [-1.17,0,1.17])m.box(x,.56,-.535,.091,1.12,.093,graphite)
  } else if(id===4||id===5||id===6) {
    if(id===4)bench(m)
    const h=id===5?1.46:id===6?.26:.94
    for(const x of [-.646,.646]) {
      m.box(x,h*.5,-.443,.076,h+.114,.084,graphite)
      m.box(x,.04,-.328,.094,.08,.91,ink)
      m.box(x,h-.04,-.355,.118,.053,.29,chrome)
    }

  } else if(id===8||id===9) {
    if(id===8) {
      for(const i of [-1,1])m.cyl(i*.82,1.12,0,.062,2.24,graphite).box(i*.82,.045,0,.15,.09,.96,ink)
      m.rod([-.92,2.24,0],[.92,2.24,0],.042,chrome)
      for(const x of [-.41,.41])m.rod([x-.152,2.24,0],[x+.152,2.24,0],.048,red)
    } else for(const x of [-.38,.38]) {
      for(const z of [-.58,.58])m.cyl(x,.64,z,.043,1.28,graphite).box(x,.05,z,.39,.1,.125,ink)
      m.rod([x,1.28,-.72],[x,1.28,.72],.049,chrome)
    }
  } else if(id===10) {
    m.box(0,.061,0,.976,.12,1.778,graphite).box(0,.13,0,.713,.02,1.721,ink)
    for(const i of [-1,1]) {
      m.rod([i*.443,.095,.464],[i*.443,1.19,.696],.049,chrome)
      m.rod([i*.443,1.1,.66],[i*.443,1.1,.18],.05,red)
      m.box(i*.43,.136,0,.052,.04,1.636,red)
    }
    m.box(0,1.192,.692,.98,.204,.137,graphite,0,.32).box(0,1.202,.617,.432,.124,.015,mint,0,.32)
  } else if(id===11) {
    for(const z of [-.51,.457])m.box(0,.064,z,.66,.125,.11,ink)
    m.rod([0,.086,-.51],[0,.086,.457],.071,graphite).rod([0,.086,-.314],[0,.885,-.2],.053,chrome)
    m.rod([0,.096,.406],[0,1.13,.53],.058,chrome).rod([-.347,1.13,.53],[.347,1.13,.53],.041,ink)
    m.box(0,.857,-.2,.313,.087,.294,red).cyl(0,.303,.1,.253,.151,red,undefined,18,PI/2)
  } else if(id===12||id===13) {
    m.box(0,.07,0,1.25,.14,1.684,ink)
    for(const i of [-1,1])m.cyl(i*.487,1.08,-.488,.047,2.067,chrome)
    for(let i=0;i<8;i++)m.box(0,.208+i*.076,-.484,.878,.06,.381,graphite)
    m.box(0,2.064,-.148,1.15,.146,1.086,red).box(0,.424,.19,.64,.122,.617,leather)
  } else if(id===16) {
    m.box(0,.135,0,1.161,.234,1.312,graphite)
    for(const x of [-.487,.487]) m.cyl(x,.638,-.485,.061,1.205,chrome)
    m.rod([-.521,1.131,-.491],[.521,1.131,-.491],.057,red)
    for(let i=0;i<3;i++)m.cyl(0,.31+i*.107,.087,.423,.103,i%2?graphite:leather)
  } else {
    m.box(0,.033,0,.876,.059,1.8,blue)
    for(const s of [-1,1])m.box(0,.071,s*.745,.816,.024,.044,white)
    if(id===14)m.box(0,.213,0,.554,.277,.436,red)
  }
}

function feature(m:Form,glow:Form,a:Anchor,c:Tint) {
  switch(a.kind) {
    case 'exercise':machine(m,+a.id); break
    case 'lift':m.cyl(0,.205,0,.746,.41,graphite,.67,8).cyl(0,.435,0,.736,.064,c,undefined,8); break
    case 'coop': {
      for(let j=0;j<20;j++)m.at(0,0,0,b=>b.box(0,.029,2.144,.486,.032,.136,j%5?gold:white),j*TAU/20)
      for(const x of [-1.22,1.22])m.cyl(x,.034,0,.51,.035,0x564633,undefined,20).ring(x,.052,0,.452,.024,gold,PI/2)
      break
    }
    case 'rest': m.at(0,0,0,b=>bench(b,true),PI/2); m.at(-.64,.46,0,b=>bottle(b,.317));break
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
      m.box(-.526,1.112,0,.428,.288,.316,graphite).box(-.526,1.143,.161,.276,.11,.014,mint)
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
      m.box(0,.336,0,1.07,.671,.844,0xeba459)
      for(const i of [-1,1])m.box(.313*i,.866,0,.812,.112,.988,red,0,0,-.596*i)
      m.box(0,.232,.424,.454,.464,.018,ink).cyl(0,.46,.424,.227,.03,ink,undefined,12,0,PI/2)
      break
    }
    case 'gym': {
      for(const i of [-1,1])m.box(i*.473,1,0,.874,2,.31,graphite).box(i*.473,1,.161,.768,1.843,.035,i>0?blue:0xd54d38).box(i*.173,.99,.204,.082,.326,.079,chrome)
      m.at(0,1.541,.228,b=>dumbbell(b,.987,false,white))
      break
    }
  }
}

export function station(m:Form,glow:Form,a:Anchor,zone:number) {
  const c=padColors[a.kind]
  m.at(a.x,0,a.z,b=>{
    if(a.kind!=='coop') {
      b.cyl(0,.002,0,a.radius+.163,.013,ink,undefined,16)
      b.ring(0,.018,0,a.radius+.089,.031,c,PI/2,0,16)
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
