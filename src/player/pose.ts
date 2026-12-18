import { Vector3 } from 'three'
import { ease } from './movement'
import { posePullup, type PullupRailTarget } from './pull-up'
import type { BenchTarget, BenchExit } from './bench-press'

export type Cue={
  anim:string; exercise:number; phase:number; lift:number; coop:number; stride:number
  load:number; sync:number; link:number; pullupRail?:PullupRailTarget; relay?:boolean; risk?:number; liftHeight?:number; gripBase?:number; gripSpan?:number; gripReach?:number; effort?:number; contact?:number; stationKg?:number; ratedKg?:number; loadStep?:number; owner?:string; rest?:number; benchTarget?:BenchTarget; benchActive?:boolean; benchExit?:BenchExit
}
export const neutral=():Cue=>({anim:'idle',exercise:0,phase:0,lift:0,coop:-1,stride:0,load:1,sync:0,link:0})
const zero = new Vector3()
/** Equal length upper/lower limb with pole target. A minor reach stretch keeps
 * the hand locked to the prop even during a pose transition. */
export function joint(out:Vector3,start:Vector3,end:Vector3,length:number,x:number,y:number,z:number){
  const dir=zero.subVectors(end,start)
  const d=dir.length()
  if(d>.00001) dir.multiplyScalar(1/d)
  out.set(x,y,z)
  out.addScaledVector(dir,-out.dot(dir))
  if(out.lengthSq()<.0001) out.set(0,0,1).cross(dir)
  if(out.lengthSq()<.0001) out.set(1,0,0)
  return out.setLength(Math.sqrt(Math.max(0,length*length-.25*d*d))).addScaledVector(start,.5).addScaledVector(end,.5)
}
export class Pose {
  hip=new Vector3(0,.84,0)
  pitch=0
  twist=0
  roll=0
  head=0
  heel=0
  toe=[0,0]
  hands=[new Vector3(-.29,.79,0),new Vector3(.29,.79,0)]
  feet=[new Vector3(-.105,.105,0),new Vector3(.105,.105,0)]
  shoulders=[new Vector3(),new Vector3()]
  hips=[new Vector3(),new Vector3()]
  blend(goal:Pose,dt:number){this.mix(goal,ease(19,dt))}
  mix(goal:Pose,k:number){
    this.hip.lerp(goal.hip,k)
    this.pitch+=(goal.pitch-this.pitch)*k
    this.roll+=(goal.roll-this.roll)*k
    this.twist+=(goal.twist-this.twist)*k
    this.head+=(goal.head-this.head)*k
    this.heel+=(goal.heel-this.heel)*k
    for(let i=0;i<2;i++){
      this.toe[i]+=(goal.toe[i]-this.toe[i])*k
      this.hands[i].lerp(goal.hands[i],k)
      this.feet[i].lerp(goal.feet[i],k)
    }
  }
  set(time:number,cue:Cue,reach:number,stance:number){
    const {anim,exercise:ex,stride,coop,phase}=cue
    const walking=anim==='walk', running=anim==='run'||anim==='sprint'||ex===10
    const moving=walking||running, sprint=anim==='sprint'
    const wave=Math.sin(stride), breath=Math.sin(time*2.7), bounce=Math.abs(wave)
    // A short gathering breath, quicker concentric drive, short lockout and
    // measured eccentric return. Smooth endpoints mean the grip never snaps.
    const progress=Math.min(1,Math.max(0,phase)), apex=.408
    const part=progress<apex?progress/apex:1-(progress-apex)/(1-apex)
    const effort=part*part*(3-2*part)
    const airborne=anim==='jump', landing=anim==='land', tired=anim==='tired'
    const dance=anim==='dance', flex=anim==='flex', victory=anim==='victory', joy=anim==='joy'
    this.pitch=running?(sprint?.26:.15):tired?.27:landing?.4:.018*breath
    this.hip.set(dance?.11*Math.sin(time*7):0,
      .845+(moving?bounce*.065:breath*.009)+(airborne?.04:landing?-.18:dance?.05*Math.cos(time*14):joy?.14*Math.abs(Math.sin(time*7)):0),0)
    this.twist=moving?-.17*wave:dance?.44*Math.sin(time*7):.04*breath
    if(moving){this.hip.x=.021*wave;this.hip.y-=.024;this.pitch+=.028*Math.cos(stride*2)}
    this.roll=dance?.18*Math.cos(time*7):moving?-.047*wave:.009*Math.sin(time*1.1)
    this.head=tired?.3+.1*breath:-this.pitch*.62
    this.heel=0
    const press=ex===4||ex===17
    const bent=1-effort
    for(let i=0;i<2;i++){
      const sign=i?1:-1,step=sign*wave
      const foot=this.feet[i],hand=this.hands[i]
      this.toe[i]=0
      foot.set(stance*sign,.105,0)
      hand.set(sign*(reach+.031),.785+breath*.008+(sign*.007),.061+.009*Math.sin(time*1.15+sign))
      if(moving){
        const swing=Math.max(0,Math.cos(stride)*sign)
        foot.y+=swing*swing*(running?.201:.11)
        foot.z=step*(running?.34:.22)
        this.toe[i]=swing*(step>.10?-.21:.38)-(1-swing)*step*.09
        // The glenohumeral swing leads the hand; it follows a C-shaped arc.
        hand.set(sign*(reach+.043+.018*swing),.94-(running?.12:.082)*step,
          (running?.145:.08)-step*(running?.34:.235))
      } else if(airborne){
        foot.set(sign*stance,.2+.095*sign,sign*.275)
        hand.set(sign*(reach+.32),1.36-sign*.32,.23)
      } else if(landing) hand.set(sign*(reach+.15),.62,.38)
      else if(flex) hand.set(sign*(reach+.17),1.66+.03*breath,.13)
      else if(joy){
        const leap=Math.abs(Math.sin(time*7))
        hand.set(sign*(reach+.035),1.31+leap*.48,.18)
        foot.y+=.16*leap
        foot.x+=sign*.073*leap
        this.head=-.13*leap
      } else if(victory) hand.set(sign*(reach+.29),1.89+.033*Math.sin(time*5),.04)
      else if(dance){
        hand.set(sign*(reach+.24),1.35+.44*sign*Math.cos(time*7),.2)
        foot.x*=1.6
      } else if(tired) hand.set(sign*reach,.815,.26)
      // Exercise dimensions are shared with the authored station geometry.
      if(ex>=1&&ex<=3){
        const angle=.15+2.38*(ex===3&&i?bent:effort)
        this.pitch=.046-.066*effort
        this.hip.y=.838-.012*effort;this.twist=ex===3?.055*(effort-.5):.014*breath
        this.head=-.055-.07*effort
        hand.set(sign*(reach+.037-.011*effort),1.05-.308*Math.cos(angle),.112+.3*Math.sin(angle))
      } else if(press){
        this.hip.set(0,.596,.184)
        this.pitch=-Math.PI*.5
        this.head=.1
        this.twist=0
        foot.set(sign*(ex===17?.345:.37),.105,.802)
        hand.set(sign*(ex===17?.397:.406),.872+.374*bent,-.251-bent*.072)
      } else if(ex===5){
        this.hip.set(0,.847-.424*effort,-.198*effort)
        this.pitch=.114+.397*effort
        this.head=-this.pitch*.7
        foot.x=sign*(stance+.104)
        hand.set(sign*(reach+.124),this.hip.y+.52*Math.cos(this.pitch),-.053+this.hip.z+.52*Math.sin(this.pitch))
      } else if(ex===6){
        this.hip.set(0,.848-bent*.28,-.176*bent)
        this.pitch=.067+1.019*bent
        this.head=-this.pitch*.34
        foot.x=sign*(stance+.023)
        hand.set(sign*(reach+.064),.235+.557*effort,.228)
      } else if(ex===7){
        this.hip.set(0,.552-.199*effort,-.035)
        this.pitch=1.187+.284*effort
        this.head=-.43
        this.heel=1.1
        foot.set(sign*stance,.21,-.797)
        hand.set(sign*(reach+.048),.129,.49)

      } else if(ex===9){
        this.hip.set(0,1.327-.372*effort,-.134)
        this.pitch=.27+.24*effort
        this.head=-.25
        foot.set(sign*stance,.685-.313*effort,-.371)
        hand.set(sign*.38,1.28,0)
      } else if(ex===11){
        this.hip.set(0,1.001,-.203)
        this.pitch=.48
        this.head=-.312
        foot.set(sign*.171,.355+.161*sign*Math.cos(stride),.101+.161*step)
        hand.set(sign*.278,1.13,.53)
      } else if(ex===12){
        this.hip.set(0,.616,.14)
        this.pitch=-.352
        this.head=.19
        foot.set(sign*.171,.846+.16*effort,.485+.313*effort)
        hand.set(sign*(reach+.063),.578,.265)
        this.heel=-.917
      } else if(ex===13){
        this.hip.set(0,.596,.19)
        this.pitch=.082-.219*effort
        this.head=-.117
        foot.set(sign*.224,.246,.728)
        hand.set(sign*.404,1.644-.447*effort,.341)
      } else if(ex===14){
        const hop=Math.max(0,effort*1.08-.195)
        const crouch=.15*Math.sin(phase*Math.PI*3)
        this.hip.set(0,1.187+hop-crouch,0)
        this.pitch=.14-.196*effort
        foot.set(sign*stance,.454+hop,0)
        hand.set(sign*(reach+.048),1.121+hop-crouch,.105)
      } else if(ex===15){
        foot.y+=.138*Math.max(0,Math.cos(stride)*sign)
        foot.z=step*.24
        this.hip.y=.808+.045*bounce
        this.pitch=.078
        hand.set(sign*(reach+.054),.762+.045*bounce,.035-step*.047)
      } else if(ex===16){
        this.hip.set(0,.732-.041*bounce,-1.314)
        this.pitch=.568
        this.head=-.392
        foot.set(sign*(stance+.048),.105+Math.max(0,Math.cos(stride)*sign)*.088,-1.483+.264*step)
        hand.set(sign*.422,1.131,-.491)
      } else if(ex===18){
        this.hip.set(0,.531+.322*effort,0)
        this.pitch=.318*bent
        this.head=-.186
        foot.x+=sign*.042
        hand.set(sign*.239,.663+1.262*effort,.422)
      }
      if(coop>=0){
        this.pitch=.466-.37*coop
        this.head=-this.pitch-.155*coop
        this.hip.y=.58+.295*coop+.029*cue.sync
        this.hip.z=.136*coop
        if(moving){
          foot.x+=sign*.07
          foot.y+=.103*Math.max(0,Math.cos(stride)*sign)
        }
        hand.set(sign*.243,.78+1.25*coop,.58)
      } else if(cue.lift){
        this.hip.y=.562+.292*effort
        this.pitch=.46*bent
        this.head=-.295
        hand.set(sign*.205,.551+1.285*effort,.484-.188*effort)
        if(cue.liftHeight!==undefined){
          const h=cue.liftHeight,u=cue.effort||0,w=Math.sin(time*18)*u*.004*Math.sin(Math.PI*h)
          // Hip drive leads the arms, then the elbows pass smoothly under the load.
          const hip=Math.min(1,h*1.72),stand=hip*hip*(3-2*hip)
          const reachLine=cue.gripReach??.47
          const forward=Math.max(0,reachLine-.47)
          this.hip.set(0,.565+.28*stand,-.065+.075*stand+forward*.43*(1-stand))
          this.pitch=.52-.60*stand+.046*h+forward*.30*(1-stand);this.roll=w*.32;this.twist=0;this.head=-.28+.18*stand
          foot.x=sign*(stance+.058);foot.z=sign*.025
          const base=cue.gripBase??.576
          hand.set(sign*(cue.gripSpan??.205),base+(1.80-base)*h+w,reachLine-(reachLine-.287)*h+.046*Math.sin(Math.PI*h))
        }else if(cue.risk!==undefined){
          // Server-confirmed incomplete attempt. Arms brace against the load;
          // never invent a full lift, a score, or a successful rep locally.
          const grit=Math.min(.99,Math.max(0,cue.risk))
          const shiver=Math.sin(time*22)*grit*.009
          this.hip.set(0,.558+.078*grit,-.045)
          this.pitch=.53-.092*grit;this.roll=shiver*.43;this.twist=0;this.head=-.27-.044*grit
          foot.x=sign*(stance+.073)
          hand.set(sign*.205,.551+.113*grit+shiver,.484-.023*grit)
        }
      }
    }
    if(ex===8&&coop<0&&!cue.lift)posePullup(this,{shoulderX:reach-.021,torsoRise:0,headScale:1,chinBase:.205,
      armLength:.63,legLength:.774,stance,statureFactor:0},phase)
    if((cue.rest??0)>0 && !ex && !cue.lift && coop<0){
      const f=cue.rest!,sway=.009*Math.sin(time*1.7)
      this.hip.y+=(.565+sway*.34-this.hip.y)*f
      this.hip.z+=(-.025-this.hip.z)*f
      this.pitch+=(.19+sway-this.pitch)*f;this.head+=(-.06+sway-this.head)*f
      this.twist*=1-f;this.roll*=1-f
      for(let i=0;i<2;i++){
        const side=i?1:-1,foot=this.feet[i],hand=this.hands[i]
        foot.x+=(side*(stance+.055)-foot.x)*f
        foot.y+=(.105-foot.y)*f;foot.z+=(.32-foot.z)*f
        hand.x+=(side*(stance+.051)-hand.x)*f
        hand.y+=(.596+sway-hand.y)*f;hand.z+=(.308-hand.z)*f
        this.toe[i]*=1-f
      }
    }
  }
}
