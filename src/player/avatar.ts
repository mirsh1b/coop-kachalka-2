import { Color, Quaternion, Vector3 } from 'three'
import type { Appearance, EquipmentSlot } from '../../shared/types'
import { Shapes } from './shapes'
import { Pose, joint, neutral, type Cue } from './pose'
import { posePullup, pullupMountApproach, pullupRail, pullupRailInActor } from './pull-up'
import { PullupDismount } from './pullup-dismount'
import { StepSupport } from './step-support'
import { PressEntry, PressFit } from './bench-press'
import { lowerTouchdownFeet, plantTouchdown, VisualTouchdown } from './visual-touchdown'
import { fitDeadliftBar } from './deadlift-bar'
import { fitSharedBarPose } from './shared-bar-fit'
import { ease } from './movement'
import {presentYuliaFace} from './feminine'
import {YuliaHair} from './yulia-hair'
import {teamLaneHalf,teamBarHalf} from '../world/stations'
import {BARE_START,physiqueProportions,targetStature,type Physique} from './physique'

export type Build={arms:number;legs:number;chest:number;back:number;mass:number}
export type Outfit=Partial<Record<EquipmentSlot,string>>&{
  hatStyle?:'cap'|'band'|'crown'; shoeStyle?:'slippers'|'winged'
}
export const novice:Build={arms:0,legs:0,chest:0,back:0,mass:0}
const dark='#1b1b32', white='#fff7e2', trim='#ffd647'
const elbow=new Vector3(),knee=new Vector3(), foreAxis=new Vector3()
const phalanxA=new Vector3(),phalanxB=new Vector3()
const shade=new Color(), wristDirection=new Quaternion(), down=new Vector3(0,-1,0), wristAxis=new Vector3()
const tint=(c:string,f:number)=>shade.set(c).multiplyScalar(f)
const standingCue=neutral()
const plasma=new Color(.34,2.4,4.2),solar=new Color(4.5,2.12,.35)

function face(g:Shapes,look:Appearance,t:number,effort:boolean,level:number,strain:number,mood:string,hat?:string,hatStyle?:Outfit['hatStyle']){
  const {skin,hair,style,face,accessory,shirt}=look
  g.skull(skin,0,-.205,-.002,.184,.441,.170)
  // Bridge + tip read as a single small nose from profile. Cheek and jaw planes
  // come from the sculpt, rather than a second head sphere.
  g.ball(skin,0,-.023,.158,.024,.047,.029)
  const cycle=(t%4.5+4.5)%4.5, blink=Math.max(0,1-Math.abs(cycle-3.1)/.115)
  const weary=mood==='tired', happy=mood==='joy'||mood==='victory'||mood==='dance'
  const aperture=(1-.86*blink)*(weary?.66:1)-.14*strain+(!effort&&face===2?.13:0)
  const gazeY=weary?-.006:happy?.004:effort?-.0045*strain:0
  for(const s of [-1,1]){
    g.ball(skin,s*.177,-.001,-.002,.034,.049,.032)
    g.ball(tint(skin,.77),s*.198,-.003,.009,.012,.025,.014)
    g.push(s*.069,.020,.153,0,s*.32)
    if(blink<.91){
      g.ball(white,0,0,.009,.035,.029*aperture,.013)
      g.ball(level<60?dark:level<90?plasma:solar,-s*.004+.002*Math.sin(t*.66),gazeY,.020,.018,.022*aperture,.009)
      if(level>=60)g.ball(dark,-s*.004,0,.032,.009,.017,.005)
      g.ball('#ffffff',-.008,.007*aperture,.029,.0048)
    }else g.box(dark,0,.004,.012,.057,.007,.01)
    g.push(0,.053-.008*strain,.010,0,0,s*(effort?.13+.18*strain:weary?-.22:happy?-.09:face===1?.22:face===2?-.18:.08))
    g.ball(hair,0,0,0,.044,.011+.003*strain,.012)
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
  g.ball(skin,0,-.052,.177,.028,.022,.028)
  if(accessory===1)g.box(dark,0,.015,.195,.046,.017,.024)
  if(happy&&!effort){
    g.ball('#80463c',0,-.116,.156,.054,.023,.009)
    g.ball(white,0,-.107,.162,.042,.008,.004)
  }else if(weary&&!effort)g.ball('#805042',0,-.115,.159,.032,.011,.007)
  else if(face===2&&!effort)g.ball('#652d39',0,-.105,.161,.025,.022,.009)
  else if(face===1||effort){
    g.ball('#713f39',0,-.113,.159,.048,.009+.011*strain,.008)
    if(strain>.28)g.ball(white,0,-.110,.165,.034,.004+.003*strain,.004)
  }else{
    g.ball('#743f3d',0,-.111,.158,.055,.019,.009)
    g.ball(white,0,-.104,.164,.041,.008,.004)
  }
  if(style!==4){
    g.ball(hair,0,.130,-.029,.194,.134,.172)
    g.ball(hair,0,.072,-.110,.182,.145,.084)
    if(style===0){
      g.push(-.012,.194,.074,-.1,.11,-.21)
      g.ball(hair,0,0,0,.202,.075,.105)
      // Broad overlapping swept locks keep the hairline deliberate and lift the fringe.
      for(let j=0;j<4;j++){
        g.push(-.121+.070*j,.002-.009*j,.045-.012*j,-.34,.16,-.45)
        g.ball(tint(hair,.87+.11*j),0,0,0,.056,.042,.092);g.pop()
      }
      g.pop()
    }else if(style===1){
      for(let j=0;j<5;j++)g.ball(hair,0,.214,.167-j*.074,.065,.114+.042*Math.sin(j),.073)
    }else if(style===2){
      for(let j=0;j<12;j++)g.ball(hair,.155*Math.cos(j*.524),.174+.027*Math.cos(j*2.1),.127*Math.sin(j*.524),.097)
      g.ball(hair,0,.235,0,.133)
    }
  }
  headwear(g,look,hat,hatStyle)
}
function headwear(g:Shapes,look:Appearance,hat?:string,hatStyle?:Outfit['hatStyle']){
  const {accessory,shirt}=look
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
  g.shoe(white,0,-.101,.049,.087,.048,.157)
  if(shoeStyle==='slippers'){
    g.box(dark,0,-.041,.051,.157,.021,.291)
    g.ball(white,0,-.024,.055,.073,.049,.141)
    g.rod(color,0,-.002,.097,.083,.061,.063)
    return
  }
  g.shoe(color,0,-.071,.046,.085,.115,.154)
  g.ball(tint(color,.60),0,.019,-.034,.061,.026,.062)
  g.ball(tint(color,.65),0,.037,.005,.051,.014,.063)
  for(let j=0;j<3;j++){
    const z=.012+j*.031,y=.046-.009*j
    g.push(0,y,z,-.2,0,j%2?.14:-.14);g.box(white,0,0,0,.091-.003*j,.009,.012);g.pop()
  }
  g.ball(white,0,-.034,.159,.058,.013,.028)
  for(const s of [-1,1]){
    g.push(s*.074,-.021,.031,-.28)
    g.box(white,0,0,0,.013,.012,.075)
    g.pop()
    g.box(dark,s*.078,-.027,-.03,.015,.046,.037)
    if(shoeStyle==='winged'){
      g.push(s*.096,.012,-.056,.78)
      for(let j=0;j<3;j++)g.ball(j===1?trim:white,0,.028*j,-.015*j,.017,.024,.075+.01*j)
      g.pop()
    }
  }
}
function handWeight(g:Shapes,n:number,load:number,custom=false){
  if(n===1){
    g.rod('#36c9f3',0,0,0,.049,.216)
    g.rod('#b5f7ff',0,.048,0,.052,.042)
    g.rod('#225a9d',0,.123,0,.028,.043)
    g.rod('#e8fcff',0,-.093,0,.052,.018)
  }else{
    g.push(0,0,0,0,0,n===3?0:Math.PI/2)
    g.rod('#b9c9d6',0,0,0,.025,.365)
    if(!custom)for(const s of [-1,1]){
      g.rod(dark,0,s*.128,0,.092+.017*load,.069)
      if(load>1)g.rod(load>2?'#eb5361':'#57e0ff',0,s*.102,0,.096+.017*load,.018)
      g.rod(trim,0,s*.165,0,.079,.01)
    }
    g.pop()
  }
}
/** The grip origin stays exactly on the station or prop. Only the knuckles
 * offset around it, so the load does not dangle from the center of a fist. */
function hands(g:Shapes,c:string,s:number,r:number,cue:Cue,axis:Vector3){
  const ex=cue.exercise, floor=ex===7, rail=ex===8||ex===9||ex===11||ex===13||ex===16,
    shaft=rail||[4,5,6,17,18].includes(ex)||cue.lift>0||cue.coop>=0,
    free=!ex&&!cue.lift&&cue.coop<0&&cue.anim!=='flex'&&!cue.relay,
    carrying=!free&&!floor&&!shaft
  // Keep the broad heel *outside* the handle. Wrap fingers around its
  // near edge rather than drawing a sphere (mostly inside the held object).
  if(!free&&!floor&&(ex>0||cue.relay||cue.coop>=0||cue.lift>0)){
    const vertical=ex===1||ex===3||!!cue.relay||(cue.lift>0&&cue.lift<=2)
    const radius=ex===8?pullupRail.sleeveRadius:ex===1?.049:cue.relay?.032:.027
    const parallel=ex===9||ex===11||ex===16
    if(parallel)g.push(0,0,0,0,s*Math.PI*.5)
    if(vertical){
      g.ball(c,s*(radius+r*.31),.003,0,r*.45,r*.87,r*.68)
      for(let j=0;j<4;j++){
        const y=(1.36-j)*r*.35,rx=radius+r*.10,tip=(j===3?.24:.42)*rx
        phalanxA.set(s*rx,y,rx*.26);phalanxB.set(s*rx*.59,y-.002,rx*.91)
        g.limb(c,phalanxA,phalanxB,r*.19,.5,1.45,true)
        phalanxA.copy(phalanxB);phalanxB.set(-s*tip,y-.005,rx*.96)
        g.limb(c,phalanxA,phalanxB,r*.19,.5,1.39,true)
      }
      phalanxA.set(s*(radius+r*.18),.003,-radius*.56);phalanxB.set(s*radius*.05,r*.43,-radius*.98)
      g.limb(c,phalanxA,phalanxB,r*.255,.5,1.43,true)
    }else{
      const rx=radius+r*.11
      g.ball(c,0,r*.21,-rx*.91,r*.76,r*.75,r*.46)
      for(let j=0;j<4;j++){
        const x=s*(1.46-j)*r*.32
        phalanxA.set(x,r*.51,-rx*.55);phalanxB.set(x,rx*.92,rx*.22)
        g.limb(c,phalanxA,phalanxB,r*.20,.5,1.42,true)
        phalanxA.copy(phalanxB);phalanxB.set(x+r*.02,-rx*.35,rx*.92)
        g.limb(c,phalanxA,phalanxB,r*.192,.5,1.39,true)
      }
      phalanxA.set(-s*r*.46,-r*.12,-rx*.82);phalanxB.set(-s*r*.59,-rx*.86,rx*.22)
      g.limb(c,phalanxA,phalanxB,r*.235,.5,1.42,true)
    }
    if(parallel)g.pop();return
  }
  const wrist=free?Math.max(-.57,Math.min(.57,Math.atan2(-axis.z,-axis.y)*.65)):
    floor?-.9:shaft?-.47:Math.max(-.58,Math.min(.35,Math.atan2(-axis.z,Math.abs(axis.y)+.001)*.5))
  const gesture=!ex&&!cue.lift&&cue.coop<0&&!cue.relay
  if(gesture){wristDirection.setFromUnitVectors(down,wristAxis.copy(axis).normalize());g.rotation(wristDirection)}
  g.push(0,free?r*.07:0,0,gesture?-.09:wrist,s*(free?.40:carrying?.12:.08),free?s*.10:0)
  // Four tapered fingers and an opposing thumb, open at rest and wrapped
  // around the grip under load. Palm heel overlaps the forearm taper.
  g.ball(c,s*r*.24,free?0:r*.27,-r*.10,r*.67,r*1.01,r*.51)
  for(let n=0;n<4;n++){
    const u=(n-1.5)/1.5,len=[.72,.92,.82,.59][n],x=s*r*(.18+.45*u)
    if(free||floor){
      const spread=floor?.22:.07
      g.push(x, -r*.64, r*.075, floor?-.48:-.10,0,u*s*spread)
      g.ball(c,0,-r*len*.50,r*.06,r*.168,r*len*.60,r*.155)
      g.ball(c,0,-r*len*.88,r*.15,r*.15,r*.23,r*.15);g.pop()
    }else{
      g.ball(c,x,-r*.37,r*.20,r*.176,r*.47,r*.275)
      g.ball(c,x,-r*.58,r*.48,r*.159,r*.20,r*.36)
    }
  }
  g.push(-s*r*.43,r*.19,r*.07,free?-.41:-.84,0,s*(free?-.31:.36))
  g.ball(c,0,-r*.28,r*.20,r*.215,r*.54,r*.227);g.pop();g.pop();if(gesture)g.pop()
}
export class Avatar {
  readonly shapes=new Shapes(true)
  readonly root=this.shapes.root
  readonly pose=new Pose()
  readonly handTilt=[0,0]
  private goal=new Pose()
  private approach=new Pose()
  private railLocal=new Vector3()
  private pullupMount=0
  private readonly dismount=new PullupDismount()
  get pullupReady(){return this.pullupMount===1}
  get pullupDismounting(){return this.dismount.active}
  private growth={...novice}
  /** Added standing metres; root is unscaled and both feet still use the motor floor. */
  stature=0
  torsoRise=0
  private initial=true
  private readonly stepSupport=new StepSupport()
  private readonly touchdown=new VisualTouchdown()
  private hairstyle?:YuliaHair
  private readonly pressEntry=new PressEntry()
  private readonly pressFit=new PressFit()
  get benchPressReady(){return this.pressEntry.ready}
  get benchPlacement(){return this.pressEntry.placement}
  get benchRackHeight(){return this.pressEntry.rackHeight}
  get holdingBenchBar(){return this.pressEntry.carrying}

  draw(dt:number,time:number,cue:Cue,look:Appearance,build:Build=novice,gear:Outfit={},level=0,profile:Physique={progress:Math.max(1,level)}){
    const g=this.shapes,p=this.pose
    this.stepSupport.restore(p.feet)
    if(!cue.exercise&&!cue.lift&&cue.coop<0&&!cue.rest){
      const anim=this.touchdown.update(cue.anim,this.root.position.y,dt)
      if(anim!==cue.anim)cue={...cue,anim}
    }else this.touchdown.reset()
    const blend=this.initial?1:ease(3.35,Math.min(.10,dt)),size=this.growth
    size.arms+=(build.arms-size.arms)*blend
    size.chest+=(build.chest-size.chest)*blend
    size.legs+=(build.legs-size.legs)*blend
    size.back+=(build.back-size.back)*blend
    size.mass+=(build.mass-size.mass)*blend
    const {arms,legs,back,chest,mass}=size
    const target=targetStature(profile.progress)-BARE_START
    this.stature+=(target-this.stature)*(this.initial?1:ease(2.15,Math.min(.10,dt)))
    const extra=this.stature,{factor,legRise,torsoRise:bodyRise,headScale}=physiqueProportions(extra,legs,chest)
    this.torsoRise=bodyRise
    const core=.42*chest+.37*back+.13*legs+.08*mass
    const female=!!profile.sportTop
    // Keep the early figure exactly light. The extra size is driven by each
    // muscle group's trained development as height/late progression advances.
    const dress=Math.pow(Math.max(0,(factor-.29)/.71),1.62)
    const shoulder=dress*(.78*back+.22*chest)
    const torso=(.176+.134*back+.075*chest+.038*mass+factor*.072)*(female?.867:1)+shoulder*(female?.079:.129)
    const depth=(.112+.084*chest+.029*back+.035*mass+factor*.037)*(female?.94:1)+(female?.017:0)+dress*(female?.048:.069)*(.70*chest+.30*back)
    const waist=(.132+.047*mass+.012*legs+factor*.034)*(female?.877:1)+dress*.018*mass
    const bicep=(.058+.108*arms+.021*mass+factor*.025)*(female?.863:1)+dress*(female?.044:.064)*arms
    const thigh=(.081+.090*legs+.016*mass+factor*.027)*(female?1.06:1)+dress*(female?.046:.055)*legs
    const reach=torso+.032+bicep*.66
    const stance=(female?.102:.092)+legs*.084+factor*.041+dress*.014*legs
    this.goal.set(time,cue,reach,stance)
    if(this.touchdown.extend>0)lowerTouchdownFeet(this.goal,this.touchdown.extend)
    const intent=this.goal,exId=cue.exercise
    const sit=Math.min(1,Math.max(0,cue.rest||0))
    let extend=Math.max(0,Math.min(1,(intent.hip.y-.31)/.53))
    const bench=exId===4||exId===17,plank=exId===7,seat=[11,12,13,16].includes(exId),overhead=exId===8||exId===9
    const standingFree=exId===0&&!cue.lift&&cue.coop<0
    if(bench||plank||seat)extend=0
    else if(overhead)extend=-.31
    else if(cue.lift||cue.coop>=0||exId===18)extend*=.60
    else if(exId===5||exId===6)extend*=.74
    intent.hip.y+=legRise*extend*(1-sit)
    // Keep the seat, bench, bars and foot plates in their authored location.
    // Taller athletes sit into a deeper knee hinge or lean under a fixed grip.
    if(bench)intent.hip.z+=bodyRise*.44
    else if(plank){intent.hip.z-=bodyRise*.42;intent.pitch+=.041*factor}
    else if(cue.lift||cue.coop>=0){intent.hip.z-=bodyRise*.21;intent.pitch+=.125*factor}
    else if(exId===6||exId===16){intent.hip.z-=bodyRise*.13;intent.pitch+=.10*factor}
    const handsFree=standingFree||exId<=3&&exId>0||exId===10||exId===14||exId===15
    for(let i=0;i<2;i++){
      const sign=i?1:-1
      if(handsFree){
        intent.hands[i].y+=(legRise*(standingFree?1:extend)+bodyRise*.60)*(1-sit)
        if(standingFree&&cue.anim==='flex'){
          intent.hands[i].x+=sign*factor*.155
          intent.hands[i].y+=bodyRise*.28
        }
      }
      if(bench)intent.feet[i].z+=legRise*.43
      else if(plank)intent.feet[i].z-=legRise*.68
      else if(overhead)intent.feet[i].y-=legRise*.21
      else if(exId===10||exId===15||standingFree&&['walk','run','sprint'].includes(cue.anim)){
        intent.feet[i].z*=1+.28*factor
        intent.feet[i].y+=(intent.feet[i].y-.105)*.16*factor
      }
      if(sit){
        intent.feet[i].z+=legRise*.58*sit
        intent.hands[i].y+=legRise*.15*sit
      }
    }
    if(female&&standingFree&&sit===0&&(cue.anim==='walk'||cue.anim==='run'||cue.anim==='sprint')){
      // A restrained offset between hips and shoulders; held props and fixed
      // targets never inherit this flourish.
      intent.roll+=.016*Math.sin(cue.stride)
      intent.twist-=.033*Math.sin(cue.stride)
    }
    if(exId===4&&cue.coop<0&&!cue.lift){
      const wide=torso*1.10,length=.530+bodyRise,deep=depth*1.13
      const hipsY=.118+legs*.048,hipsZ=.121+mass*.054+(female?.012:0)
      const surface=g.torsoSurface(wide,deep,waist+.004,.102+mass*.040,chest,back,core)
      const fit=this.pressFit.locate(surface,{width:wide,length,depth:deep,hipsY,hipsZ,torsoRise:bodyRise})
      this.pressEntry.apply(intent,p,dt,time,cue.benchTarget,this.root.position,this.root.rotation.y,reach,stance,
        legRise,bodyRise,hipsY,fit,cue.phase,cue.benchActive??!cue.benchTarget,cue.benchExit)
    }else this.pressEntry.reset()
    const barPull=exId===8&&cue.coop<0&&!cue.lift
    if(barPull){
      this.dismount.cancel()
      const rail=cue.pullupRail, yaw=this.root.rotation.y
      const angle=rail?Math.atan2(Math.sin(rail.yaw-yaw),Math.cos(rail.yaw-yaw)):0
      const target=rail?pullupRailInActor(this.railLocal,rail,this.root.position,yaw):this.railLocal.set(0,pullupRail.height,0)
      const aim=pullupMountApproach(Math.hypot(target.x,target.z),angle)
      this.pullupMount+=(aim-this.pullupMount)*ease(15,dt)
      if(!rail||aim===1&&this.pullupMount>.991)this.pullupMount=1
      posePullup(intent,{shoulderX:reach-.021-.05*bicep,torsoRise:bodyRise,headScale,
        chinBase:.205,armLength:2*(.315+extra*.177),legLength:2*(.387+legRise*.50),
        stance,statureFactor:factor},cue.phase,target,angle)
      if(!this.pullupReady){
        this.approach.set(time,standingCue,reach,stance)
        this.approach.hip.y+=legRise
        for(const hand of this.approach.hands)hand.y+=legRise+bodyRise*.60
        intent.mix(this.approach,1-this.pullupMount)
      }
    }else{
      const stand=exId===0&&!cue.lift&&cue.coop<0&&!sit&&(cue.anim==='idle'||cue.anim==='tired')
      if(stand){
        if(this.pullupReady)this.dismount.begin(p,intent.hip.y)
        this.dismount.apply(intent,dt)
      }else this.dismount.cancel()
      this.pullupMount=0
    }
    p.blend(this.goal,this.initial?1:dt)
    if(this.touchdown.planted)plantTouchdown(p,this.root.position.y,stance,2*(.387+legRise*.50))
    if(exId===4&&this.pressEntry.ready&&(!cue.benchExit||this.holdingBenchBar)){
      for(let i=0;i<2;i++){
        p.hands[i].copy(intent.hands[i])
        p.feet[i].copy(intent.feet[i])
      }
    }
    if(exId===18)fitSharedBarPose(p,reach-.021-.05*bicep,.506+bodyRise*.855,2*(.315+extra*.177))
    if(this.dismount.planted){
      for(let i=0;i<2;i++)p.feet[i].copy(intent.feet[i])
    }
    if(barPull&&this.pullupReady){
      // Blend the torso and knees, but keep both hand contact points on the
      // actual world-space rail, including during remote position smoothing.
      for(let i=0;i<2;i++)p.hands[i].copy(intent.hands[i])
    }
    this.initial=false
    const skin=look.skin, top=gear.shirt||look.shirt,shorts=gear.shorts||dark
    const footwear=gear.shoes||look.shoes
    const exerting=cue.exercise>0||cue.lift>0||cue.coop>=0||cue.anim==='flex'
    const strain=exerting?Math.max(.15,cue.effort??(cue.risk===undefined?Math.sin(Math.PI*cue.phase)**2:Math.min(1,.26+.74*cue.risk)),cue.coop>=0?cue.coop*.88:cue.anim==='flex'?.7:0):0
    g.begin();g.shorts(shorts,top)
    g.push(p.hip.x,p.hip.y,p.hip.z,p.pitch,p.twist,p.roll)
    g.ball(shorts,0,.006,0,Math.max(waist+.026,stance+thigh*.95)+(female?.014:0),.118+legs*.048,.121+mass*.054+(female?.012:0))
    g.body(skin,0,.053,0,torso*1.10,.530+bodyRise,depth*1.13,waist+.004,.102+mass*.040,chest,back,core,strain,profile.sportTop?top:undefined)
    g.rod(gear.belt||shorts,0,.082,0,waist+.014,.056,.117+mass*.039)
    if(gear.belt)g.box(trim,0,.083,.117+mass*.039,.055,.033,.009)
    else for(const s of [-1,1]){
      g.push(s*.014,.068,.123+mass*.043,0,0,s*.25);g.box(white,0,0,0,.007,.032,.007);g.pop()
    }
    for(let i=0;i<2;i++){
      const s=i?1:-1
      g.point(p.shoulders[i],s*(reach-.021-.05*bicep),.506+bodyRise*.855,0)
      if(level>=100){
        // Ascended form: layered gold epaulettes and luminous inset gems.
        // Ride the shoulder frame rather than scaling the collision capsule.
        g.push(s*reach,.511+bodyRise*.855+bicep*.91,0,0,0,-s*.21)
        g.ball(0x875238,0,0,0,bicep*1.14,bicep*.46,bicep*1.14)
        g.ball(trim,0,bicep*.23,0,bicep*1.145,bicep*.44,bicep*1.15)
        g.ball(solar,0,bicep*.56,0,bicep*.69,bicep*.22,bicep*.68)
        g.ball(plasma,0,bicep*.72,0,bicep*.32,bicep*.15,bicep*.32)
        g.pop()
      }
      g.point(p.hips[i],s*stance,0,0)
    }
    const neckHeight=.143+bodyRise*.08
    g.rod(skin,0,.61+bodyRise,-.006,(.068+.033*mass+factor*.012)*(female?.895:1),neckHeight)
    for(const s of [-1,1]){
      g.push(s*torso*.43,.537+bodyRise*.94,-.022,0,0,-s*.20)
      g.ball(skin,0,0,0,torso*.43,.036+back*.016,.062+back*.029);g.pop()
    }
    g.push(0,.789+bodyRise,.002,p.head,.085*Math.sin(time*.95),-.045*Math.cos(time*1.72))
    g.scale(headScale)
    if(female){
      presentYuliaFace(g,look,time,exerting,level,strain,cue.anim)
      headwear(g,look,gear.head,gear.hatStyle)
      if(!this.hairstyle){this.hairstyle=new YuliaHair();this.root.add(this.hairstyle.mesh)}
      this.hairstyle.update(dt,time,cue,p,look,{hat:!!gear.head},bodyRise,headScale)
    }else{
      if(this.hairstyle)this.hairstyle.mesh.visible=false
      face(g,look,time,exerting,level,strain,cue.anim,gear.head,gear.hatStyle)
    }
    g.pop();g.pop();g.pop()
    if(standingFree&&!sit&&!this.dismount.active){
      this.stepSupport.update(p.feet,this.root.position,this.root.rotation.y,cue.anim,cue.stride,dt,extra,p.hips,2*(.387+legRise*.50))
    }else this.stepSupport.clear()
    if(cue.exercise===6)fitDeadliftBar(p.shoulders,p.hands,2*(.315+extra*.177))
    for(let i=0;i<2;i++){
      const s=i?1:-1, hip=p.hips[i],foot=p.feet[i],arm=p.shoulders[i],palm=p.hands[i]
      const anchoredFoot=bench||plank||seat||overhead
      const legLength=.387+legRise*(seat?.38:.50)
      const tucked=barPull||this.dismount.active
      joint(knee,hip,foot,legLength,s*(tucked?.11:anchoredFoot?.27:.16),plank?-1:tucked?.39:1,tucked?1.30:overhead?.59:1)
      g.chain(skin,i,hip,knee,foot,thigh,strain,legs)
      g.limb(white,knee,foot,thigh*.732*(1-.23*legs),.855,.30)
      g.limb(top,knee,foot,thigh*.752*(1-.20*legs),.733,.040)
      g.limb(white,knee,foot,thigh*.756*(1-.18*legs),.704,.023)
      g.push(foot.x,foot.y,foot.z,p.heel+p.toe[i],s*.070)
      g.scale(1+factor*.21,1,1+factor*.17)
      shoes(g,footwear,gear.shoeStyle)
      g.pop();g.pop()
      const pressing=cue.exercise===4||cue.exercise===17||cue.exercise===7
      const limbLength=.315+extra*.177
      const fixedGrip=!handsFree||sit>.8
      const elbowSpan=cue.anim==='flex'?2.15:pressing?1.31:barPull?.64:fixedGrip?.59:.31
      joint(elbow,arm,palm,limbLength,s*elbowSpan,-1,pressing?.32:barPull?-.19:fixedGrip?-.82:-1)
      g.chain(skin,i+2,arm,elbow,palm,bicep,strain,arms)
      g.limb(gear.gloves||top,elbow,palm,bicep*.62*(1-.22*arms),.84,.12)
      g.limb(white,elbow,palm,bicep*.635*(1-.21*arms),.815,.025)
      if(gear.accessory&&i===0){
        g.limb(gear.accessory,elbow,palm,bicep*.937,.809,.12)
        g.ball(gear.accessory,palm.x-bicep*.8,palm.y+.06,palm.z,.039)
        g.ball('#62f9ed',palm.x-bicep*.8-.019,palm.y+.069,palm.z+.012,.023)
      }
      g.push(palm.x,palm.y,palm.z)
      const fist=(.057+arms*.030+factor*.013)*(female?.936:1)
      foreAxis.subVectors(palm,elbow)
      hands(g,gear.gloves||skin,s,fist,cue,foreAxis)
      if(cue.relay&&s>0){
        g.push(0,.086,.016,.32)
        g.rod('#ff6866',0,0,0,.033,.405)
        g.rod(trim,0,.179,0,.034,.048)
        g.rod(white,0,.131,0,.034,.046)
        g.pop()
      }
      if((cue.exercise>0&&cue.exercise<=3)||cue.exercise===14||cue.exercise===15){
        const tip=cue.exercise<=3?Math.max(-.24,Math.min(.18,-foreAxis.z*.70)):0
        this.handTilt[i]=tip
        g.push(0,0,0,tip);handWeight(g,cue.exercise,cue.load,!!cue.stationKg);g.pop()
      }
      g.pop()
    }
    const ex=cue.exercise
    const a=p.hands[0], b=p.hands[1]
    if(ex===4&&(!cue.benchTarget||this.holdingBenchBar)||ex===5||ex===6||ex===17||ex===18||ex===13||(cue.lift>0&&cue.liftHeight===undefined)){
      const lat=ex===13, assisted=ex===17||ex===18
      const half=cue.lift?.32:assisted?(cue.link?teamBarHalf*.5:.57):lat?.55:ex===4&&cue.benchTarget?1.013:Math.max(.798,Math.abs(a.x)+.223)
      const y=(a.y+b.y)*.5,z=(a.z+b.z)*.5
      const steelCenter=assisted&&cue.link?-cue.link*(teamBarHalf-2*teamLaneHalf)*.5:0
      g.push(steelCenter,y,z,0,0,Math.PI*.5)
      g.rod('#a7b6c8',0,0,0,lat?.036:.027,half*2)
      if(!lat&&!cue.lift&&(!cue.stationKg||ex===18)){
        const plates=cue.load
        for(const s of [-1,1]){
          if(cue.link && cue.link===-s)continue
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
  dispose(){this.hairstyle?.dispose();this.shapes.dispose()}
}
