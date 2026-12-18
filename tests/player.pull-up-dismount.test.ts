import {describe,expect,it} from 'vitest'
import {Avatar} from '../src/player/avatar'
import {Pose,neutral} from '../src/player/pose'
import {PullupDismount} from '../src/player/pullup-dismount'

const look={skin:'#f9a667',hair:'#392336',shirt:'#7434ef',shoes:'#faf7e6',style:0,face:0,accessory:0}
const body={arms:.8,legs:.9,chest:.8,back:.8,mass:.7}
describe('controlled landing after releasing the rail',()=>{
  it('plants the feet first, cushions the knees and only then returns to standing',()=>{
    for(const progress of [1,92])for(const phase of [0,.51]){
      const actor=new Avatar()
      actor.draw(1,0,{...neutral(),exercise:8,phase},look,body,{},progress,{progress})
      const idle=new Avatar()
      idle.draw(1,0,neutral(),look,body,{},progress,{progress})
      const f=new PullupDismount()
      f.begin(actor.pose,idle.pose.hip.y)
      const goal=new Pose()
      let plantedAt=-1,liftedHip=0,compression=0
      for(let i=1;i<=130;i++){
        goal.mix(idle.pose,1)
        f.apply(goal,1/144)
        if(f.planted&&plantedAt<0){plantedAt=i;liftedHip=goal.hip.y}
        if(f.planted){
          expect(goal.feet[0].y).toBeCloseTo(.105,7)
          expect(goal.feet[1].y).toBeCloseTo(.105,7)
          compression=Math.max(compression,liftedHip-goal.hip.y)
        }
        expect(goal.feet[0].y).toBeGreaterThanOrEqual(.105-1e-8)
        expect(Number.isFinite(goal.hip.y)).toBe(true)
      }
      expect(plantedAt).toBeGreaterThan(5)
      expect(plantedAt/144).toBeLessThan(.37)
      expect(compression).toBeGreaterThan(.016)
      expect(f.active).toBe(false)
      expect(goal.hip.y).toBeCloseTo(idle.pose.hip.y,7)
      actor.dispose();idle.dispose()
    }
  })
  it('does not survive a run, jump, or another station selection',()=>{
    const a=new Avatar(), profile={progress:92}, cue={...neutral(),exercise:8,phase:.48}
    a.draw(1,0,cue,look,body,{},92,profile)
    const high=a.pose.hands[0].y
    a.draw(.02,.02,neutral(),look,body,{},92,profile)
    expect(a.pullupReady).toBe(false)
    expect(a.pullupDismounting).toBe(true)
    expect(a.pose.hands[0].y).toBeLessThan(high)
    for(let i=1;i<=24;i++)a.draw(1/60,.02+i/60,{...neutral(),anim:'run',stride:i*.21},look,body,{},92,profile)
    expect(a.pullupDismounting).toBe(false)
    expect(Math.abs(a.pose.feet[0].z-a.pose.feet[1].z)).toBeGreaterThan(.25)
    expect(a.pose.hands[0].y).toBeLessThan(2)
    a.dispose()
  })
})
