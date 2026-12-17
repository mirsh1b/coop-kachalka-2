import { Color, Vector3 } from 'three'
import type { Appearance, EquipmentSlot } from '../../shared/types'
import { Shapes } from './shapes'
import { Pose, joint, type Cue } from './pose'
import { ease } from './movement'

export type Build={arms:number;legs:number;chest:number;back:number;mass:number}
export type Outfit=Partial<Record<EquipmentSlot,string>>&{
  hatStyle?:'cap'|'band'|'crown'; shoeStyle?:'slippers'|'winged'
}
export const novice:Build={arms:0,legs:0,chest:0,back:0,mass:0}
const dark='#1b1b32', white='#fff7e2', trim='#ffd647'
const elbow=new Vector3(),knee=new Vector3()
const plasma=new Color(.34,2.4,4.2),solar=new Color(4.5,2.12,.35)

function face(g:Shapes,look:Appearance,t:number,effort:boolean,level:number,hat?:string,hatStyle?:Outfit['hatStyle']){
  const {skin,hair,style,face,accessory,shirt}=look
  g.ball(skin,0,.03,0,.198,.221,.186)
  g.ball(skin,0,-.076,.034,.165,.135,.159)
  const blink=Math.cos(t*1.6)>.992
  for(const s of [-1,1]){
    g.ball(skin,s*.187,-.01,0,.041,.061,.033)
    g.push(s*.073,.016,.166,0,s*.27)
    if(!blink){
      g.ball(white,0,0,.009,.038,.049,.015)
      g.ball(level<60?dark:level<90?plasma:solar,-s*.005,0,.022,.021,.033,.011)
      if(level>=60)g.ball(dark,-s*.004,0,.032,.009,.017,.005)
      g.ball('#ffffff',-.009,.014,.033,.007)
    }else g.box(dark,0,.004,.012,.057,.007,.01)
    g.push(0,.082,.009,0,0,s*(effort||face===1?.4:face===2?-.16:.115))
    g.box(hair,0,0,0,.094,.022,.025)
    g.pop()
    if(accessory===1){
      g.box(dark,0,.003,.04,.131,.107,.026)
      g.box('#47568b',0,.021,.055,.091,.012,.002)
    }
    g.pop()
    if(accessory===3){
      g.box(dark,s*.194,.085,-.009,.023,.20,.048)
      g.ball(dark,s*.212,0,0,.054,.081,.075)
      g.ball(shirt,s*.236,0,0,.037,.057,.054)
    }
  }
  g.ball(skin,0,-.04,.183,.034,.028,.034)
  if(accessory===1)g.box(dark,0,.008,.214,.046,.017,.024)
  if(face===2&&!effort)g.ball('#652d39',0,-.111,.189,.031,.035,.01)
  else if(face===1||effort){
    g.box(dark,0,-.114,.187,.109,.032,.016)
    g.box(white,0,-.114,.195,.093,.017,.006)
  }else{
    g.ball('#642b3d',0,-.113,.18,.079,.039,.017)
    g.box(white,0,-.098,.193,.111,.022,.012)
  }
  if(style!==4){
    g.ball(hair,0,.119,-.027,.213,.16,.195)
    g.ball(hair,0,.063,-.108,.2,.17,.108)
    if(style===0){
      g.push(-.012,.194,.074,-.1,.11,-.21)
      g.ball(hair,0,0,0,.229,.107,.116)
      g.ball(hair,-.075,.03,.023,.171,.098,.091)
      g.pop()
    }else if(style===1){
      for(let j=0;j<5;j++)g.ball(hair,0,.214,.167-j*.074,.065,.114+.042*Math.sin(j),.073)
    }else if(style===2){
      for(let j=0;j<12;j++)g.ball(hair,.155*Math.cos(j*.524),.174+.027*Math.cos(j*2.1),.127*Math.sin(j*.524),.097)
      g.ball(hair,0,.235,0,.133)
    }
  }
  if(accessory===2||hat){
    g.rod(hat||shirt,0,.115,0,.224,.059,.206)
    g.box(white,0,.115,.206,.067,.039,.006)
    if(hat&&hatStyle==='crown'){
      g.rod(hat,0,.196,0,.238,.126,.226)
      g.rod(trim,0,.144,0,.249,.029,.234)
      for(let j=0;j<8;j++){
        g.push(0,.266,0,0,Math.PI*.25*j)
        g.push(0,0,.202,0,0,Math.PI*.25)
        g.box(hat,0,0,0,.127,.127,.043)
        g.box(j%2?'#ee5968':'#36e2fe',0,0,.024,.062,.062,.024)
        g.pop()
        g.ball(white,0,.09,.207,.021)
        g.pop()
      }
    }else if(hat&&hatStyle==='cap'){
      g.ball(hat,0,.205,-.015,.229,.128,.213)
      g.ball(hat,0,.132,.187,.201,.026,.13)
    }
  }
}
function shoes(g:Shapes,color:string,shoeStyle?:Outfit['shoeStyle']){
  g.box(white,0,-.075,.05,.164,.053,.303)
  if(shoeStyle==='slippers'){
    g.box(dark,0,-.041,.051,.157,.021,.291)
    g.ball(white,0,-.024,.055,.073,.049,.141)
    g.rod(color,0,-.002,.097,.083,.061,.063)
    return
  }
  g.ball(color,0,-.03,.052,.086,.07,.159)
  g.box(color,0,.004,-.015,.141,.064,.148)
  g.box(white,0,.031,.02,.114,.018,.02)
  g.box(white,0,.024,.059,.118,.016,.017)
  for(const s of [-1,1]){
    g.box(white,s*.079,-.027,.061,.02,.02,.098)
    g.box(dark,s*.078,-.027,-.03,.015,.046,.037)
    if(shoeStyle==='winged'){
      g.push(s*.096,.012,-.056,.78)
      for(let j=0;j<3;j++)g.ball(j===1?trim:white,0,.028*j,-.015*j,.017,.024,.075+.01*j)
      g.pop()
    }
  }
}
function handWeight(g:Shapes,n:number,load:number){
  if(n===1){
    g.rod('#36c9f3',0,0,0,.049,.216)
    g.rod('#b5f7ff',0,.048,0,.052,.042)
    g.rod('#225a9d',0,.123,0,.028,.043)
    g.rod('#e8fcff',0,-.093,0,.052,.018)
  }else{
    g.push(0,0,0,0,0,n===3?0:Math.PI/2)
    g.rod('#b9c9d6',0,0,0,.025,.365)
    for(const s of [-1,1]){
      g.rod(dark,0,s*.128,0,.092+.017*load,.069)
      if(load>1)g.rod(load>2?'#eb5361':'#57e0ff',0,s*.102,0,.096+.017*load,.018)
      g.rod(trim,0,s*.165,0,.079,.01)
    }
    g.pop()
  }
}
export class Avatar {
  readonly shapes=new Shapes()
  readonly root=this.shapes.root
  readonly pose=new Pose()
  private goal=new Pose()
  private growth={...novice}
  private initial=true

  draw(dt:number,time:number,cue:Cue,look:Appearance,build:Build=novice,gear:Outfit={},level=0){
    const g=this.shapes,p=this.pose
    const l=this.initial?1:ease(5,dt), size=this.growth
    size.arms+=(build.arms-size.arms)*l
    size.chest+=(build.chest-size.chest)*l
    size.legs+=(build.legs-size.legs)*l
    size.back+=(build.back-size.back)*l
    size.mass+=(build.mass-size.mass)*l
    const {arms,legs,back,chest,mass}=size
    const torso=.176+.136*back+.063*chest+.033*mass
    const depth=.112+.109*chest+.035*mass
    const waist=.132+.047*mass+.012*legs
    const bicep=.048+.114*arms+.023*mass,thigh=.067+.10*legs+.017*mass
    const reach=torso+.032+bicep*.66
    const stance=.092+legs*.094
    this.goal.set(time,cue,reach,stance)
    p.blend(this.goal,this.initial?1:dt)
    this.initial=false
    const skin=look.skin, top=gear.shirt||look.shirt,shorts=gear.shorts||dark
    const footwear=gear.shoes||look.shoes
    const exerting=cue.exercise>0||cue.lift>0||cue.coop>=0||cue.anim==='flex'
    g.begin()
    g.push(p.hip.x,p.hip.y,p.hip.z,p.pitch,p.twist,p.roll)
    g.ball(shorts,0,.006,0,Math.max(waist+.026,stance+thigh*.95),.118+legs*.048,.121+mass*.054)
    g.rod(top,0,.213,0,waist,.29,.098+mass*.044)
    g.ball(top,0,.315,0,waist+.022+back*.106,.199,.100+mass*.042)
    g.rod(gear.belt||dark,0,.082,0,waist+.014,.066,.116+mass*.039)
    g.box(trim,0,.083,.116+mass*.039,.071,.044,.014)
    g.ball(top,0,.418,0,torso,.207,depth)
    g.ball(top,0,.436,-depth*.47,torso,.165,depth*.69)
    for(let i=0;i<2;i++){
      const s=i?1:-1
      g.point(p.shoulders[i],s*reach,.511,0)
      if(level>=100){
        // Ascended form: layered gold epaulettes and luminous inset gems.
        // Ride the shoulder frame rather than scaling the collision capsule.
        g.push(s*reach,.511+bicep*.91,0,0,0,-s*.21)
        g.ball(0x875238,0,0,0,bicep*1.14,bicep*.46,bicep*1.14)
        g.ball(trim,0,bicep*.23,0,bicep*1.145,bicep*.44,bicep*1.15)
        g.ball(solar,0,bicep*.56,0,bicep*.69,bicep*.22,bicep*.68)
        g.ball(plasma,0,bicep*.72,0,bicep*.32,bicep*.15,bicep*.32)
        g.pop()
      }
      g.point(p.hips[i],s*stance,0,0)
      g.ball(top,s*torso*.404,.428,depth*(.274+.197*chest),torso*.55,.107+chest*.012,depth*.684)
      g.push(s*torso*.684,.508,0,0,0,-s*.16)
      g.ball(top,0,0,0,reach-torso*.66+.018,.062+back*.049,.072+back*.068)
      g.pop()
      if(mass>.14)for(let j=0;j<3;j++)g.ball(top,s*waist*.325,.152+.065*j,.058+mass*.054,waist*.375,.041,.037+mass*.017)
      // Contrast piping wraps over the shoulders and makes the back readable in third person.
      g.push(s*torso*.66,.471,0,0,0,-s*.19)
      g.ball(white,0,0,0,torso*.148,.118,depth*.87)
      g.pop()
    }
    g.rod(skin,0,.606,0,.072+.035*mass,.143)
    g.rod(white,0,.578,0,.107+.033*mass,.031)
    g.box(white,0,.468,depth*(1.008+.159*chest),.072,.083,.012)
    g.box(trim,0,.473,depth*(1.008+.159*chest)+.007,.042,.054,.008)
    g.push(0,.789,.002,p.head,.085*Math.sin(time*.95),-.045*Math.cos(time*1.72))
    face(g,look,time,exerting,level,gear.head,gear.hatStyle)
    g.pop(); g.pop()
    for(let i=0;i<2;i++){
      const s=i?1:-1, hip=p.hips[i],foot=p.feet[i],arm=p.shoulders[i],palm=p.hands[i]
      joint(knee,hip,foot,.387,s*.19,cue.exercise===7?-1:1,1)
      g.limb(skin,hip,knee,thigh*.87)
      g.limb(skin,hip,knee,thigh,.43,1.08,true)
      g.limb(shorts,hip,knee,thigh*1.08,.245,.59)
      g.limb(top,hip,knee,thigh*1.09,.529,.047)
      g.ball(skin,knee.x,knee.y,knee.z,thigh*.82)
      g.limb(skin,knee,foot,thigh*.66)
      g.limb(skin,knee,foot,thigh*.8,.438,.90,true)
      g.limb(white,knee,foot,thigh*.71,.831,.39)
      g.limb(top,knee,foot,thigh*.74,.696,.045)
      g.push(foot.x,foot.y,foot.z,p.heel,s*.09)
      shoes(g,footwear,gear.shoeStyle)
      g.pop()
      const pressing=cue.exercise===4||cue.exercise===17||cue.exercise===7
      joint(elbow,arm,palm,.315,cue.anim==='flex'||pressing?s*2.15:s*.43,-1,pressing?.24:-1)
      g.ball(skin,arm.x,arm.y,arm.z,bicep*1.28)
      g.limb(skin,arm,elbow,bicep*.85,.5,1.05)
      g.limb(skin,arm,elbow,bicep*(exerting?1.18:1.04),.501,1.06,true)
      g.ball(skin,elbow.x,elbow.y,elbow.z,bicep*.95)
      g.limb(skin,elbow,palm,bicep*.74,.5,1.07)
      g.limb(skin,elbow,palm,bicep*.925,.37,.948,true)
      g.limb(gear.gloves||top,elbow,palm,bicep*.89,.805,.181)
      g.limb(white,elbow,palm,bicep*.898,.826,.027)
      if(gear.accessory&&i===0){
        g.limb(gear.accessory,elbow,palm,bicep*.937,.809,.12)
        g.ball(gear.accessory,palm.x-bicep*.8,palm.y+.06,palm.z,.039)
        g.ball('#62f9ed',palm.x-bicep*.8-.019,palm.y+.069,palm.z+.012,.023)
      }
      g.push(palm.x,palm.y,palm.z)
      const fist=.069+arms*.042
      g.ball(gear.gloves||skin,0,0,0,fist,fist*1.16,fist*1.02)
      g.ball(gear.gloves||skin,-s*fist*.72,.013,.024,fist*.59)
      for(let j=0;j<3;j++)g.ball(gear.gloves||skin,-s*fist*.28,(j-1)*fist*.43,fist*.61,fist*.579,fist*.276,fist*.512)
      if(cue.relay&&s>0){
        g.push(0,.086,.016,.32)
        g.rod('#ff6866',0,0,0,.033,.405)
        g.rod(trim,0,.179,0,.034,.048)
        g.rod(white,0,.131,0,.034,.046)
        g.pop()
      }
      if((cue.exercise>0&&cue.exercise<=3)||cue.exercise===14||cue.exercise===15) handWeight(g,cue.exercise,cue.load)
      g.pop()
    }
    const ex=cue.exercise
    const a=p.hands[0], b=p.hands[1]
    if(ex===4||ex===5||ex===6||ex===17||ex===18||ex===13||cue.lift>0){
      const lat=ex===13, assisted=ex===17||ex===18
      const half=cue.lift?.32:assisted?(cue.link?.606:.57):lat?.55:Math.max(.798,Math.abs(a.x)+.223)
      const y=(a.y+b.y)*.5,z=(a.z+b.z)*.5
      g.push(0,y,z,0,0,Math.PI*.5)
      g.rod('#a7b6c8',0,0,0,lat?.036:.027,half*2)
      if(!lat&&!cue.lift){
        const plates=cue.load
        for(const s of [-1,1]){
          if(cue.link && cue.link===s)continue
          for(let j=0;j<plates;j++){
            const along=half-(assisted?.095:.142)+j*(assisted?.035:.057)
            g.rod(j===1?trim:dark,0,s*along,0,assisted?.134:.191,assisted?.03:.05)
          }
          g.rod('#d64345',0,s*(half-.018),0,assisted?.12:.157,.034)
          g.rod('#8499b4',0,s*half,0,.066,.029)
        }
      }
      g.pop()
      if(lat)g.rod(dark,0,(y+2)*.5,.341,.015,Math.max(.005,2-y))
      if(ex===18&&cue.link===1){
        // A single, shared weight at the joint of the two actors' bars.
        g.push(.6,y,z)
        g.rod(trim,0,.104,0,.145,.208)
        g.rod('#354a77',0,.345,0,.453,.474)
        for(const offset of [.151,.354,.551])g.rod(trim,0,offset,0,.466,.033)
        for(let j=0;j<10;j++){
          g.push(0,.354,0,0,j*Math.PI*.2)
          g.box('#486699',0,0,.449,.052,.466,.047)
          g.pop()
        }
        g.rod('#22304a',0,.609,0,.362,.084)
        g.pop()
      }
    }
    if(ex===11)for(const s of [-1,1]){
      const foot=p.feet[s>0?1:0]
      g.box(dark,foot.x,foot.y-.089,foot.z+.022,.186,.035,.15)
    }
    if(ex===12){
      const foot=p.feet[0]
      g.push(0,foot.y+.063,foot.z+.159,.27)
      g.box(dark,0,0,0,.814,.472,.077)
      g.box(trim,0,.20,-.041,.762,.025,.013)
      g.box(trim,0,-.20,-.041,.762,.025,.013)
      g.pop()
    }
    g.end()
  }
  dispose(){this.shapes.dispose()}
}
