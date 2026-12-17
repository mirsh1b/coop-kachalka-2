import type {Anchor} from '../../shared/types'
import {Form,PI,TAU,graphite,ink,white,gold,blue,chrome,red,mint,type Tint} from './art'
import {bottle,dumbbell} from './lift'

/** One shared interaction language, but architecture and furniture match the neighborhood. */
type Style = {
  shell:Tint
  trim:Tint
  light:Tint
  variant:'street'|'club'|'works'|'temple'|'space'
}

const street:Style={shell:0x9d5031,trim:0xc56a45,light:0xffdda1,variant:'street'}
const styles:Record<number,Style>={
  0:{shell:0x563947,trim:0xe2834e,light:mint,variant:'club'},
  3:{shell:0x21507a,trim:0x31a0d4,light:0x74f4ff,variant:'club'},
  4:{shell:0x29233c,trim:0xbb7e49,light:0xffda73,variant:'club'},
  5:{shell:0x244073,trim:0xbf383e,light:0xffe69b,variant:'club'},
  6:{shell:0x383949,trim:0xf08a23,light:0xffc333,variant:'works'},
  7:{shell:0x2d4161,trim:0xbad8e9,light:0x75edff,variant:'works'},
  8:{shell:0x37536b,trim:0xc95444,light:0xffcc79,variant:'works'},
  9:{shell:0x275873,trim:0x86bed0,light:0x8cfafe,variant:'club'},
  10:{shell:0xe9c999,trim:0xbf7a31,light:0xffef99,variant:'temple'},
  11:{shell:0x233d67,trim:0x637dc5,light:0x6bebff,variant:'space'},
  12:{shell:0x422a68,trim:0xc78337,light:0xffdd78,variant:'temple'}
}

export function serviceStyle(zone:number){return styles[zone]??street}

function paw(b:Form,y:number,z:number,size:number,color:Tint) {
  b.at(0,y,z,t=>{
    t.cyl(0,0,0,.137,.029,color,undefined,10,0,PI/2)
    for(const i of [-1.5,-.5,.5,1.5])t.cyl(i*.13,.233-.036*i*i,0,.059,.03,color,undefined,8,0,PI/2)
  },0,size)
}

function register(m:Form,g:Form,v:Style) {
  const ornate=v.variant==='temple'
  const technical=v.variant==='space'||v.variant==='works'
  m.box(0,.468,0,1.784,.895,.827,v.shell)
  m.box(0,.16,0,1.842,.142,.863,v.trim)
  m.box(0,.967,0,1.935,.126,.989,v.trim)
  m.box(0,.998,0,1.942,.044,1.031,technical?chrome:ink)
  for(const d of [-1,1]){
    if(ornate){
      m.cyl(d*.803,1.544,-.271,.096,1.084,v.trim,undefined,10)
      m.cyl(d*.803,1.989,-.271,.148,.113,v.light)
      m.box(d*.422,2.139,-.223,.922,.128,.624,v.trim,0,0,-.254*d)
    }else if(technical){
      m.box(d*.808,1.456,-.331,.142,.955,.163,graphite)
      m.box(d*.803,.563,.419,.148,.659,.073,v.trim)
      g.box(d*.803,.719,.459,.067,.199,.019,v.light)
    }else{
      m.box(d*.834,1.494,-.381,.078,1.034,.112,v.trim)
      m.box(d*.796,.508,.42,.048,.593,.038,v.trim)
      m.box(d*.797,.508,-.42,.048,.593,.038,v.trim)
    }
  }
  if(!ornate){
    m.box(0,1.983,-.295,1.967,.175,.427,v.shell)
    g.box(0,1.901,-.295,1.935,.039,.461,v.light)
  }
  for(const sign of [-1,1]){
    m.box(0,.561,sign*.419,1.28,.512,.033,ink)
    m.at(0,.564,sign*.469,b=>dumbbell(b,.954,false,v.trim))
    g.box(0,.897,sign*.427,1.832,.038,.038,v.light)
  }
  m.box(-.476,1.194,.068,.535,.331,.158,ink,0,-.216)
  g.box(-.476,1.213,.154,.469,.246,.043,v.light,0,-.216)
  for(let i=0;i<3;i++)m.at(.138+i*.212,1.031,.137,t=>bottle(t,i===1?.44:.382,i%2?mint:blue))
}

function notice(m:Form,g:Form,v:Style) {
  const ornate=v.variant==='temple'
  m.cyl(0,.304,0,.424,.62,v.shell,.269,8)
  m.cyl(0,.088,0,.503,.163,v.trim,undefined,8)
  m.box(0,1.214,0,1.587,1.268,.167,v.trim)
  for(const d of [-1,1]){
    const z=d*.098
    m.box(0,1.218,z,1.458,1.097,.044,ornate?0xf9dc94:ink)
    for(let i=0;i<3;i++){
      const y=1.521-i*.297, c=ornate?0x77412e:v.light
      g.box(-.499,y,z+d*.036,.177,.177,.026,i===0?mint: c,0,0,PI/4)
      g.box(.131,y+.045,z+d*.034,.832,.047,.027,c)
      g.box(.008,y-.041,z+d*.034,.586,.04,.027,ornate?0x985434:0x8eabc0)
    }
    if(ornate)m.cyl(0,d<0?.642:1.817,0,.108,1.739,v.trim,undefined,12,PI/2)
  }
}

function petPod(m:Form,g:Form,v:Style) {
  const classic=v.variant==='temple'
  m.cyl(0,.092,0,.629,.189,v.trim,.622,10)
  m.cyl(0,.469,0,.563,.638,v.shell,.483,10)
  m.cyl(0,.846,0,.551,.128,v.trim,.556,10)
  g.cyl(0,.904,0,.49,.024,v.light,undefined,10)
  if(classic){
    m.cyl(0,1.122,0,.604,.438,v.trim,.047,8)
    m.ball(0,1.371,0,.129,.15,.129,v.light,0)
  }else{
    m.ball(0,.914,0,.856,.488,.867,0x569bc4,1)
  }
  m.cyl(0,.466,.444,.314,.151,ink,undefined,12,0,PI/2)
  paw(g,.391,.524,.935,v.light)
}

function lounge(m:Form,v:Style) {
  m.box(0,.207,0,1.57,.246,.528,v.shell)
  m.box(0,.39,0,1.715,.194,.613,v.trim)
  for(const d of [-1,1]){
    m.box(d*.798,.501,-.014,.133,.366,.591,v.shell)
    m.box(d*.683,.128,0,.146,.256,.525,ink)
    m.box(d*.357,.714,-.209,.683,.469,.181,v.trim,0,-.089)
  }
}

function portal(m:Form,g:Form,v:Style) {
  if(v.variant==='temple'){
    for(const d of [-1,1]) {
      m.cyl(d*.98,1.156,0,.148,2.258,v.trim,.108,10)
      for(const y of [.128,2.216])m.cyl(d*.98,y,0,.212,.211,v.shell,undefined,10)
    }
    m.box(0,2.369,0,2.45,.144,.51,v.trim)
  } else {
    for(const d of [-1,1]){
      m.box(d*.985,1.163,0,.248,2.347,.435,v.shell)
      g.box(d*.985,1.533,.228,.057,1.243,.05,v.light)
      m.box(d*.983,.368,0,.332,.736,.562,v.trim)
    }
    m.box(0,2.343,0,2.257,.152,.444,v.trim)
  }
  m.ring(0,1.143,0,.953,.108,ink,0,0,32)
  g.ring(0,1.143,.071,.939,.067,mint,0,0,32)
  for(let i=0;i<12;i++){
    const a=TAU*i/12
    g.box(.925*Math.cos(a),1.143+.925*Math.sin(a),.133,.131,.13,.048,v.light,0,0,a+PI/4)
  }
}

export function tailoredStation(m:Form,g:Form,a:Anchor,zone:number) {
  const v=serviceStyle(zone)
  if(v.variant==='street') {
    if(a.kind==='pet')paw(g,.843,.443,.629,white)
    return false
  }
  switch(a.kind){
    case 'shop':register(m,g,v);return true
    case 'quest':notice(m,g,v);return true
    case 'pet':petPod(m,g,v);return true
    case 'rest':lounge(m,v);return true
    case 'portal':portal(m,g,v);return true
    case 'lift': {
      m.cyl(0,.073,0,.772,.146,v.shell,.704,10)
      m.cyl(0,.236,0,.527,.272,v.trim,.458,10)
      m.cyl(0,.387,0,.642,.117,v.shell,.708,10)
      g.cyl(0,.456,0,.684,.045,v.light,undefined,10)
      for(let j=0;j<4;j++)m.at(0,0,0,t=>t.cyl(0,.272,.551,.051,.286,chrome),PI*.5*j)
      return true
    }
    default:return false
  }
}
