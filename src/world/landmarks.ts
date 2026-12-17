import {Form, PI, TAU, graphite, ink, white, chrome, gold, red, blue, mint, type Tint} from './art'

const glass=0x3e789c
export function house(m:Form) {
  m.box(0,.66,0,2.52,1.32,1.89,0xe5a268)
  m.box(0,.088,0,2.597,.176,1.95,graphite)
  m.box(.741,1.876,-.414,.236,.749,.257,0xad4f35)
  m.box(.741,2.261,-.414,.299,.095,.339,0x793d30)
  for(const s of [-1,1]){
    m.box(s*.698,1.643,0,1.694,.138,2.206,0xa43d37,0,0,-s*.506)
    m.box(s*.788,.791,.963,.561,.612,.048,white)
    m.box(s*.789,.791,.991,.485,.522,.035,glass)
    m.box(s*.789,.791,1.023,.043,.522,.029,white)
    m.box(s*1.264,.792,-.161,.057,.583,.772,glass)
  }
  for(let i=0;i<5;i++)m.box(0,1.348+i*.128,0,2.323-i*.455,.138,1.885,0xc17b4c)
  m.box(0,.556,.986,.528,.964,.067,0x674936)
  m.ball(.158,.546,1.051,.062,.062,.062,gold)
  m.box(0,.069,1.116,.751,.142,.425,chrome)
}

export function flatBlock(m:Form,floors:number,base:Tint=0xd6c2b2,accent:Tint=0xcd6038,simple=false,edition=0) {
  const h=floors*.612
  m.box(0,h*.5,0,4.264,h,1.941,base)
  m.box(0,h+.071,0,4.366,.155,2.099,graphite)
  m.box(.686,h+.269,.111,.861,.256,.834,chrome)
  if(edition%3!==0){
    const x=(edition%2?-.83:.14)
    m.rod([x,h+.2,-.25],[x,h+1.23,-.25],.021,graphite,5)
    for(const y of [.83,1.05,1.21])m.box(x,h+y,-.25,.78,.024,.021,chrome)
  }
  for(const i of [-1,1]){
    m.box(i*2.15,h*.5,0,.053,h,.521,accent)
    m.box(i*1.566,.303,1.023,.674,.606,.208,ink)
    m.box(i*1.566,.648,1.161,.866,.106,.585,accent)
  }
  for(let j=0;j<floors;j++){
    const y=.302+j*.612
    for(const z of [-1,1]) {
      if(simple&&z<0)continue
      for(let i=0;i<6;i++) {
        const x=-1.783+i*.714
        const pane=[0x52798b,0x65818a,0x87938c,0x77989e,0xccad7f,0x516f80][(i*5+j*3+edition*7)%6]
        m.box(x,y,z*.988,.442,.361,.074,pane)
        if((i*3+j*5+edition)%7===0)m.box(x-.125,y+.017,z*1.032,.128,.288,.035,0xd6c6a9)
        if((i===2||i===3)&&j>0)m.box(x,y-.111,z*1.102,.639,.209,.318,j%3?accent:white)
      }
    }
  }
}

export function tower(m:Form,style=0) {
  const panel=style===0?0x48a8d7:style===1?0x3768a1:0x6a728c
  const trim=style===0?0xe4f6fd:style===1?0x6abedd:0xffae6d
  const h=style===1?5.62:6.81
  m.box(0,h*.5,0,1.746,h,1.556,panel)
  for(let j=0;j<14;j++)m.box(0,.145+h*j/14,0,1.792,.074,1.608,j%3?0x28517a:trim)
  for(const x of [-.855,.855])for(const z of [-.735,.735])m.box(x,h*.5,z,.093,h+.121,.092,trim)
  if(style!==1) {
    m.box(0,h+.51,0,1.291,1.053,1.259,panel)
    m.box(0,h+1.128,0,.906,.48,.997,trim)
    m.cyl(0,h+1.919,0,.091,1.14,chrome,.03)
    m.ball(0,h+2.55,0,.134,.134,.134,red,0)
  } else m.box(0,h+.045,0,1.921,.219,1.72,chrome)
}

export function stadium(m:Form) {
  m.box(0,.128,0,5.921,.244,4.393,0x408749)
  for(let i=0;i<6;i++)m.box(-1.75+i*.7,.261,0,.699,.035,2.396,i%2?0x54a04a:0x6fbe54)
  m.box(0,.288,0,.043,.024,2.32,white)
  m.ring(0,.293,0,.436,.027,white,PI/2)
  for(const s of [-1,1]){
    for(let i=0;i<3;i++){
      m.box(0,.358+.229*i,s*(1.345+.318*i),5.867,.31,.351,[blue,white,red][i])
      m.box(s*(2.247+.281*i),.358+.229*i,0,.282,.31,2.425,[red,blue,white][i])
    }
    m.box(0,1.225,s*1.958,5.99,.093,.691,chrome,0,.135*s)
    for(const d of [-1,1]) {
      m.cyl(s*2.72,.811,d*1.819,.071,1.622,graphite)
      m.box(s*2.72,1.766,d*1.819,.644,.314,.119,white)
    }
  }
}

function showcaseTower(m:Form){
  // The lifted tower uses a lit stepped crown and a warmer copper frame so
  // its silhouette can be read against the colder repetitive city skyline.
  const teal=0x5caeae, bronze=0xc28b5b, belt=0x513f42, pane=0x254652, cream=0xf5c684
  for(const [h,y,w,d] of [[.28,.14,2.77,2.06],[.55,.499,2.41,1.86],[2.43,1.913,2.12,1.66],[3.58,4.89,1.72,1.44],[1.02,7.165,1.37,1.13]]){
    m.box(0,y,0,w,h,d,pane)
    for(const z of [-1,1])for(const x of [-1,1])m.box(x*(w*.5-.061),y,z*(d*.5-.036),.101,h+.019,.084,bronze)
  }
  for(let i=0;i<15;i++){
    const y=.853+i*.393, w=i>5?1.751:2.169, d=i>5?1.472:1.689
    m.box(0,y,0,w,.047,d,i%4===0?cream:belt)
    for(const z of [-1,1])for(let q=0;q<5;q++){
      const c=(i*17+q*7+z)%14
      if(c===1||c===4||q===2)m.box((q-2)*w*.15,y+.155,z*d*.504,w*.109,.201,.026,c<3?cream:teal)
    }
  }
  m.box(0,6.828,0,1.927,.22,1.581,bronze)
  m.box(0,6.964,0,1.807,.051,1.472,cream)
  m.box(0,7.728,0,1.48,.142,1.29,bronze)
  m.box(0,7.84,0,1.153,.086,1.107,cream)
  m.cyl(0,8.314,0,.088,.899,chrome,.03,8)
  for(const d of [-1,1])m.rod([d*.451,7.803,0],[0,8.45,0],.024,bronze,5)
  m.ball(0,8.79,0,.116,.116,.116,0xF1A248,1)
  m.box(0,.485,.947,.792,.476,.089,bronze)
  m.box(0,.468,1.006,.602,.43,.031,teal)
}
export function landmark(m:Form,id:number) {
  switch(id) {
    case 42:return house(m)
    case 43:return flatBlock(m,9)
    case 44: {
      m.box(0,.917,0,4.86,1.822,3.535,0xffac49)
      m.box(0,.064,0,5.29,.138,4.081,graphite)
      m.box(0,1.919,0,5.184,.244,3.814,white)
      m.box(0,.794,1.777,4.604,1.215,.107,glass)
      m.box(0,1.58,1.824,2.517,.591,.201,red)
      for(let i=0;i<5;i++)m.box((i-2)*.411,1.575,1.945,.301,.37,.075,white)
      m.box(0,.759,1.863,.982,1.198,.214,0x91cfcd)
      for(let j=0;j<8;j++)m.box(-2.272+j*.649,.721,1.836,.068,1.251,.077,white)
      m.box(0,2.15,.282,1.529,.278,.834,chrome); break
    }
    case 45:return stadium(m)
    case 46:return showcaseTower(m)
    case 47: {
      m.cyl(0,2.039,0,.696,4.078,chrome,.156)
      m.cyl(0,4.144,0,.403,.349,red,.911)
      m.cyl(0,4.476,0,.9,.312,glass,undefined,18)
      m.cyl(0,4.748,0,.974,.195,white,.565)
      for(let i=0;i<6;i++)m.cyl(0,5.01+i*.414,0,.167-i*.02,.42,i%2?red:white,.156-i*.02)
      for(let i=0;i<8;i++)m.at(0,0,0,b=>b.rod([0,0,.874],[0,2.538,.256],.097,graphite),TAU*i/8)
      break
    }
    case 48: {
      m.box(0,-.093,0,7.976,.179,7.976,graphite)
      for(const x of [-1.987,1.987])for(const z of [-1.987,1.987])m.box(x,.042,z,3.228,.093,3.228,0x84b257)
      for(let i=-5;i<=5;i++)m.box(i*.717,.009,0,.337,.009,.052,white).box(0,.01,i*.717,.052,.009,.337,white)
      m.at(-1.842,.094,-2.015,b=>tower(b),0,.831)
      m.at(2.16,.094,-2.044,b=>tower(b,1),.3,.77)
      m.at(1.944,.094,1.744,b=>flatBlock(b,4,0xe8c38c,red,true),0,.659)
      m.at(-2.126,.094,1.809,b=>house(b),.12,.931)
      break
    }
    case 49: case 50: {
      const volcanic=id===50
      m.cyl(0,.175,0,1.464,.346,volcanic?ink:0x659954,1.266,8)
      m.cyl(0,.983,0,1.322,1.739,volcanic?0x5e3b46:0x818397,volcanic?.423:.372,7)
      for(let i=0;i<5;i++)m.at(0,0,0,b=>{
        const h=1.439-i*.127
        b.cyl(0,h*.5,.786,.698,h,volcanic?0x6f464a:0x685d71,.082,6)
        if(!volcanic)b.cyl(0,h-.019,.786,.195,.382,white,0,6)
      },i*TAU/5)
      if(volcanic){
        m.cyl(0,1.872,0,.431,.068,red,.387,7)
        m.cyl(0,1.914,0,.29,.034,gold,undefined,7)
        for(let i=0;i<5;i++)m.at(0,0,0,b=>{
          b.rod([0,1.887,.357],[.094,1.38,.735],.065,red)
          b.rod([.094,1.38,.735],[.178,.984,.973],.048,0xff683a)
          b.ball(.11,2.095+i*.077,.196,.066,.089,.057,gold,0)
        },TAU*i/5)
      } else m.cyl(0,1.933,0,.491,.977,white,0,7)
      break
    }
    case 51: case 52: {
      m.cyl(0,.083,0,1.637,.168,blue,1.516,10)
      if(id===51){
        m.cyl(0,.222,0,1.29,.172,0xf5c976,.94,9)
        m.cyl(0,.329,0,.816,.137,0x62ad45,.672,9)
        for(const x of [-.43,.388]){
          const h=1.396+x*.381
          m.rod([x,.319,.127],[x+.225,h,.055],.092,0x8c5734)
          for(let i=0;i<6;i++)m.at(x+.225,h,.055,b=>b.box(0,-.033,.237,.194,.079,.589,i%2?0x34793d:0x4ab04a,0,.303),TAU*i/6)
          m.ball(x+.226,h-.149,.101,.251,.206,.198,0x734738)
        }
      } else {
        for(let i=0;i<8;i++){
          const x=Math.sin(1.85*i)*.71, z=Math.cos(i*1.142)*.69
          m.cyl(x,.247,z,.597,.153,i%2?0x65a956:0x9cc445,.467,6)
          m.cyl(x,.496,z,.276,.529,0x897968,.04,5)
          m.cyl(x,.771,z,.115,.182,white,0,5)
        }
      }
      break
    }
    case 55: {
      m.cyl(0,0,0,.524,3.862,chrome,undefined,16,0,PI/2)
      for(const i of [-1,1]){
        m.cyl(0,0,i*1.462,.398,1.401,white,undefined,12,PI/2)
        m.cyl(0,0,i*1.204,.429,.153,red,undefined,12,PI/2)
        m.rod([i*.736,0,0],[i*5.211,0,0],.133,chrome)
        for(const j of [-1,1]) {
          m.box(i*3.873,0,j*1.007,3.478,.172,1.708,gold)
          for(let k=0;k<6;k++)for(let d=0;d<3;d++)m.box(i*(2.486+k*.554),0,j*(.479+d*.54),.503,.201,.49,0x324793)
        }
      }
      m.rod([0,0,0],[0,1.296,0],.112,ink)
      m.cyl(0,1.242,0,.242,.413,white,.676,16)
      m.cyl(0,1.561,0,.044,.59,graphite)
      m.ball(0,1.891,0,.134,.134,.134,red)
      break
    }
  }
}
