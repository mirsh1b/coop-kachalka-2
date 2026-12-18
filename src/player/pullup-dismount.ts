import { Pose } from './pose'

const clamp=(n:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,n))
const smooth=(x:number)=>{x=clamp(x,0,1);return x*x*(3-2*x)}
const mix=(a:number,b:number,x:number)=>a+(b-a)*x

/** Local rendering only. Leaving a mounted rail drops the feet before the
 * hips uncoil. A standing/moving input may cancel at any moment. */
export class PullupDismount {
  private readonly from=new Pose()
  private elapsed=0
  private air=0
  private settle=0
  active=false
  planted=false

  begin(from:Pose,standingHip:number){
    this.from.mix(from,1)
    const drop=Math.max(0,Math.max(from.feet[0].y,from.feet[1].y)-.105)
    this.air=clamp(Math.sqrt(2*drop/9.81),.13,.35)
    this.settle=clamp(.168+Math.max(0,standingHip-from.hip.y)*.16,.17,.325)
    this.elapsed=0;this.active=true;this.planted=false
  }
  cancel(){this.active=false;this.planted=false}
  apply(goal:Pose,dt:number){
    if(!this.active)return
    this.elapsed+=Math.max(0,dt)
    if(this.elapsed>=this.air+this.settle){
      this.cancel()
      return
    }
    const air=clamp(this.elapsed/this.air,0,1), fly=smooth(air), fall=air*air
    const settle=clamp((this.elapsed-this.air)/this.settle,0,1), stand=smooth((settle-.16)/.84)
    const impact=settle<.39?Math.sin(Math.PI*settle/.39):0
    const start=this.from
    const hip=goal.hip.y, pitch=goal.pitch, head=goal.head
    const contactHip=Math.max(.255,Math.min(hip-.163,start.hip.y-.033))
    this.planted=this.elapsed>=this.air
    goal.hip.x=mix(start.hip.x,goal.hip.x,fly)
    goal.hip.z=mix(start.hip.z,goal.hip.z,fly)
    goal.hip.y=this.planted?mix(contactHip,hip,stand)-.042*impact:mix(start.hip.y,contactHip,fall)
    goal.pitch=this.planted?mix(.25,pitch,stand)+.07*impact:mix(start.pitch,.25,fly)
    goal.head=this.planted?mix(-.1,head,stand):mix(start.head,-.1,fly)
    goal.twist=mix(start.twist,goal.twist,fly)
    goal.roll=mix(start.roll,goal.roll,fly)
    goal.heel=mix(start.heel,goal.heel,fly)
    for(let i=0;i<2;i++){
      const fromFoot=start.feet[i], fromHand=start.hands[i]
      const foot=goal.feet[i], hand=goal.hands[i]
      foot.set(mix(fromFoot.x,foot.x,fly),mix(fromFoot.y,foot.y,fall),mix(fromFoot.z,foot.z,fly))
      goal.toe[i]=mix(start.toe[i],goal.toe[i],fly)
      const reach=smooth(air*1.34)
      // Hands open at release and move to a low balance position rather than
      // following an invisible rail after the feet have arrived.
      const braceY=hand.y-.67*(hip-contactHip)+.09, braceZ=hand.z+.16
      hand.x=mix(fromHand.x,hand.x,reach)
      hand.y=this.planted?mix(braceY,hand.y,stand):mix(fromHand.y,braceY,reach)
      hand.z=this.planted?mix(braceZ,hand.z,stand):mix(fromHand.z,braceZ,reach)
    }
  }
}
