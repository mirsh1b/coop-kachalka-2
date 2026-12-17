import {Color} from 'three'
import type {Appearance} from '../../shared/types'
import type {Shapes} from './shapes'

/** One opacity mask on the skin surface: cloth never slips off the mesh
 * and neither seams nor muscle veins can poke through the fabric. */
export const yuliaTop=`
if(uGymCovered>.5){
   float aa=clamp(softened,.008,.031);
   float rear=max(0.,-cos(u));
   float hem=.458+.046*front+.013*sin(u*2.);
   float neck=.773+.081*rear-.036*front+.026*clamp(x*1.6,0.,1.);
   float armDrop=.096*smoothstep(.70,.94,side);
   float band=smoothstep(hem-aa,hem+aa,y)*(1.-smoothstep(neck-armDrop-aa,neck-armDrop+aa,y));
   float racer=mix(.491-.35*(y-.74),.332-.33*(y-.75),rear);
   float strap=(1.-smoothstep(.078,.135,abs(x-racer)))*
      smoothstep(.620,.683,y)*(1.-smoothstep(.987,1.016,y));
   gymCover=max(band,strap);
   float under=(1.-smoothstep(.012,.036+aa,abs(y-hem-.035)));
   float upper=(1.-smoothstep(.010,.026+aa,abs(y-neck+armDrop+.025)))*band;
   float stitch=(1.-smoothstep(.004,.012+aa,abs(y-hem-.061)));
   float seam=(1.-smoothstep(.018,.035,abs(x-(.337+.13*cos(y*8.)))));
   float sidePanel=clamp(smoothstep(.67,.96,side)*.31+under*.34,0.,.59);
   vec3 cloth=uGymTop*(.94+.14*front);
   vec3 piping=mix(cloth,vec3(.76,.80,.83),.54);
   cloth=mix(cloth,cloth*.42,sidePanel);
   cloth=mix(cloth,piping,max(upper*.55,stitch*.61));
   gymCloth=mix(cloth,cloth*.74,seam*.55);
}
`;

const tone=new Color(),brown=new Color(),pink=new Color('#b7584a'),lid=new Color(),green=new Color('#48634b')
export const yuliaHeadWidth=.166, yuliaHeadDepth=.168, yuliaHeadHeight=.441, yuliaHeadBase=-.205
const white='#fff0e4',dark='#312127',lash='#37232b'
const mark=(skin:string,paint:Color,t:number)=>tone.set(skin).lerp(paint,t)

/** Same action/expression roles and head height, different jaw/eye/nose planes.
 * All coordinates are local to the same head joint the animation already uses. */
export function presentYuliaFace(g:Shapes,look:Appearance,t:number,effort:boolean,level:number,strain:number,mood:string){
  const skin=look.skin,col=look.hair,expression=look.face
  const tired=mood==='tired',joy=mood==='joy'||mood==='victory'||mood==='dance'
  const beat=(t%4.83+4.83)%4.83
  const blink=Math.max(0,1-Math.abs(beat-3.10)/.126, t%9.66<4.8?.76*(1-Math.abs(beat-3.41)/.086):0)
  const open=(1-.93*blink)*(tired?.69:1)+(expression===2?.095:0)-strain*.075
  const emotion=tired?.17:effort?.12+.25*strain:joy?-.13:expression===1?.20:expression===2?-.21:-.04
  g.skull(skin,0,yuliaHeadBase,-.002,yuliaHeadWidth,yuliaHeadHeight,yuliaHeadDepth)
  // Soft cheek plane meets nose; avoid a second floating facial silhouette.
  g.ball(skin,0,-.028,.154,.019,.035,.025)
  g.ball(mark(skin,pink,.073),0,-.052,.171,.025,.018,.024)
  for(const s of [-1,1]){
    g.ball(skin,s*.158,-.005,-.017,.026,.043,.027)
    g.ball(mark(skin,pink,.22),s*.177,-.007,-.009,.008,.024,.016)
    g.push(s*.066,.017,.145,0,s*.37,s*.072)
    const glint=joy?.004:tired?-.005:-.001
    if(blink<.89){
      g.ball(mark(skin,pink,.30),0,.005,-.001,.040,.026,.014)
      g.ball(lash,0,.002,.008,.039,.018*open+.005,.013)
      g.ball(white,0,-.002,.015,.035,.017*open,.014)
      g.ball(level>=90?'#ad7650':level>=60?'#5e83a1':green,-s*.003+.003*Math.sin(t*.76),glint,.028,.0138,.0168*open,.0092)
      g.ball(dark,-s*.003,glint,.035,.0065,.012*open,.005)
      g.ball('#ffffff',-.005,.005,.041,.004)
      g.push(s*.033,.008,.014,0,0,s*.34)
      g.ball(lash,0,0,0,.012,.0036,.0038)
      g.pop()
    }else{
      g.ball(mark(skin,pink,.14),0,.001,.012,.039,.011,.013)
      g.ball(lash,0,-.004,.022,.034,.0028,.0038)
    }
    g.push(0,.044+(!effort&&expression===2?.009:0)-strain*.005,.008,0,0,s*emotion)
    g.ball(brown.set(col).lerp(lid.set(dark),.48),-.004,.001,.003,.035,.007,.010)
    g.push(s*.022,-.003,.002,0,0,-s*.24)
    g.ball(brown,0,0,0,.011,.0046,.007)
    g.pop();g.pop()
    if(look.accessory===1){
      g.box('#34253c',0,.003,.054,.122,.091,.012)
      g.box('#6684aa',0,.015,.061,.099,.009,.002)
    }
    g.pop()
    if(look.accessory===3){
      g.ball('#242339',s*.182,0,-.010,.041,.062,.060)
      g.ball(look.shirt,s*.211,0,-.010,.019,.047,.045)
    }
  }
  if(look.accessory===1)g.box('#34253c',0,.020,.202,.038,.009,.010)
  if(look.accessory===3)for(const d of [-1,1]){
    g.push(d*.105,.159,-.020,0,0,d*.66)
    g.ball('#242339',0,0,0,.078,.011,.023);g.pop()
  }
  const corner=joy?.008:tired?-.006:expression===1?-.004:.006
  const tint=mark(skin,pink,effort?.50:.61)
  g.ball('#713c38',0,-.106,.151,.035,joy?.011:.0055+strain*.006,.011)
  for(const d of [-1,1]){
    g.push(d*.013,-.106+Math.abs(d)*corner,.158,0,d*.13,d*(joy?.17:expression===1?-.08:.13))
    g.ball(tint,0,-.002,0,.022,.0057,.006);g.pop()
  }
  g.ball(mark(skin,pink,.37),0,-.114,.161,.027,.005,.006)
  if(joy)g.ball('#f5decf',0,-.104,.160,.024,.005,.004)
}
