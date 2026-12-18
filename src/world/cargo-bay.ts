import {Form,PI,chrome,graphite,ink,white} from './art'
import {shelfDeck,shelfOffset,type LiftContact} from './lift-scale'
import type {Anchor} from '../../shared/types'
import {LIFTABLES} from '../../shared/rpg'

/** World-owned side guards. Movement keeps its ordinary 0.34 body padding;
 * the flight/grab animation and the E target still use the original anchor. */
export type CargoCircle={x:number;z:number;radius:number}
export function cargoFootprint(a:Anchor, grip:LiftContact):CargoCircle[]{
  const x=grip.size.x*.5
  const z=Math.max(grip.size.z*.5,grip.lip+.025)
  const offset=shelfOffset(+a.id)
  if(Math.hypot(x,z+Math.abs(offset))<=a.radius+.055)return []
  const alongX=x>=z
  const hi=Math.max(x,z),lo=Math.min(x,z)
  if(hi/Math.max(lo,.05)<1.24){
    return [{x:a.x,z:a.z+offset,radius:Math.max(a.radius,Math.hypot(x,z)*.89)}]
  }
  const radius=Math.max(.27,lo*1.05+.029)
  const step=Math.max(.11,hi-radius*.80)
  return [-1,1].map(side=>({
    x:a.x+(alongX?side*step:0),
    z:a.z+offset+(!alongX?side*step:0),
    radius
  })).filter(c=>Math.hypot(c.x-a.x,c.z-a.z)+c.radius>a.radius+.035)
}

// 7-segment mass plates are baked into the pad's existing mesh. No font,
// canvas or texture fetch in a corridor with several objects in view.
const digits:Readonly<Record<string,string>>={
  '0':'abcedf','1':'bc','2':'abged','3':'abgcd','4':'fgbc','5':'afgcd','6':'afgecd',
  '7':'abc','8':'abcdefg','9':'abfgcd',
}
function massPlate(m:Form, kg:number,face:number){
  if(kg>99||kg<=0)return
  const number=String(kg)
  const scale=.098,w=.065,h=.121
  let x=-number.length*scale*.5+.033
  for(const ch of number){
    if(ch==='.')m.paint(x-.014,.201,face,.018,.018,white)
    else{
      const on=digits[ch]??''
      for(const [key,dx,dy,ww,hh] of [
        ['a',0,h*.5,w,.014],['d',0,-h*.5,w,.014],['g',0,0,w,.014],
        ['b',w*.5,h*.252,.014,h*.49],['c',w*.5,-h*.252,.014,h*.49],
        ['f',-w*.5,h*.252,.014,h*.49],['e',-w*.5,-h*.252,.014,h*.49],
      ] as const)if(on.includes(key))m.paint(x+dx,.269+dy,face,ww,hh,white)
    }
    x+=scale
  }
  // Two small applied kg strokes, deliberately not a second mass reading.
  const inkStroke=(xa:number,ya:number,xb:number,yb:number)=>m.paint(
    (xa+xb)*.5,(ya+yb)*.5,face,Math.hypot(xb-xa,yb-ya),.012,white,0,0,Math.atan2(yb-ya,xb-xa))
  inkStroke(x-.013,.236,x-.013,.29)
  for(const y of [.236,.29])inkStroke(x-.013,.266,x+.011,y)
  inkStroke(x+.028,.237,x+.028,.290)
  inkStroke(x+.028,.290,x+.058,.290)
}

export function cargoBay(body:Form,floor:Form,a:Anchor,contact:LiftContact,zone:number){
  const s=contact.size,id=+a.id
  const offset=shelfOffset(id)
  const cue=zone<=3?0xe6a347:zone>=10?0x7fc7ca:0xd2a34f
  const frame=zone<=3?0x55483e:zone>=10?0x354954:0x4b5153
  const gripZ=offset+contact.hands[0][2]
  const deck=Math.max(.617,contact.skids.x+.126),depth=Math.max(.486,contact.skids.halfDepth+.093)
  const wc=Math.max(.63,s.x*.5+.103),zc=Math.max(.54,s.z*.5+.108)
  floor.at(a.x,0,a.z+offset,m=>{
    m.paint(0,.0275,0,2*wc,2*zc,0x41464a,0,-PI/2)
    for(const v of [-1,1]){
      m.paint(v*wc,.035,0,.022,zc*1.83,0x758284,0,-PI/2)
      for(const q of [-1,1]){
        m.paint(v*(wc-.103),.0375,q*(zc-.068),.213,.026,cue,0,-PI/2)
        m.paint(v*(wc-.033),.0377,q*(zc-.157),.024,.179,cue,0,-PI/2)
      }
    }
    // Real half-metre ticks on the deck outline give objects a common reference.
    for(let x=-Math.floor(wc*2)*.5;x<=wc;x+=.50){
      m.paint(x,.036,zc-.025,.018,x===0?.095:.062,chrome,0,-PI/2)
    }
  })
  body.at(a.x,0,a.z,m=>{
    const pod=.553
    m.cushion(0,.062,0,pod*2,.110,1.096,ink)
    m.cushion(0,.225,.02,1.04,.232,1.029,frame)
    m.cushion(0,.397,offset,2*deck,.104,2*depth,graphite)
    // The rubber and metal must have distinct top planes. All faces are
    // still joined in a single batch; the mat's top is the contact datum.
    m.box(0,shelfDeck-.018,offset,deck*1.986,.032,depth*1.96,chrome)
    m.box(0,shelfDeck-.003,offset,deck*1.88,.006,depth*1.88,0x464b4a)
    // Each heavy support shoe has an actual landing surface under it.
    // Extension plates retain a narrow floor footprint and attach to the pod.
    for(const q of [-1,1]){
      const wx=Math.min(deck-.039,Math.max(.42,contact.skids.x))
      m.box(q*wx,shelfDeck-.001,offset,Math.min(.237,deck*.42),.007,depth*1.31,0x606260)
      if(deck>pod+.11||depth>.72){
        const y=.305
        m.rod([q*.263,.168,.01],[q*wx,y,offset],.042,frame,6)
        m.rod([q*.28,.139,.055],[q*wx,.384,offset-depth*.56],.032,chrome,6)
        m.rod([q*.28,.139,.055],[q*wx,.384,offset+depth*.56],.032,chrome,6)
      }
      for(let i=0;i<4;i++){
        const x=q*(deck-.027-.078*i)
        m.paint(x,.4505,offset+(i%2?1:-1)*(depth-.062),.052,.098,cue,0,-PI/2)
      }
    }
    for(const q of [-1,1]){
      m.rod([q*.49,.119,-.459],[q*.378,.349,-.407],.027,chrome,6)
      m.box(q*.482,.172,-.508,.078,.218,.059,ink)
      m.box(q*.485,.301,-.578,.204,.037,.012,cue)
      m.cyl(q*.506,shelfDeck-.009,.394,.022,.017,white,undefined,8)
    }
    for(const face of [-1,1])m.at(0,0,0,b=>{
      b.box(0,.271,.545,.438,.185,.031,ink)
      b.box(0,.378,.553,.885,.044,.016,cue)
      massPlate(b,LIFTABLES[id-1]?.weight??0,.566)
    },face===1?0:PI)
    // A central front registration strip points to the grip plane. With large
    // bodies it remains painted on the base, not extruded across the aisle.
    m.box(0,.393,-.565,.081,.031,.018,white)
    for(const x of [-.24,-.13,0,.13,.24])
      m.paint(x,.048,Math.max(-1.22,gripZ-.085),x===0?.031:.021,.064,cue,0,-PI/2)
  })
}
