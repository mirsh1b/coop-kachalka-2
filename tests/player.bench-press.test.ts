import { MathUtils } from 'three'
import { describe,expect,it } from 'vitest'
import { Avatar,novice } from '../src/player/avatar'
import { benchApproach,pressBench } from '../src/player/bench-press'
import { neutral,type Cue } from '../src/player/pose'

const look={skin:'#dba884',hair:'#352719',shirt:'#556044',shoes:'#fff',style:0,face:0,accessory:0}
const large={arms:1,legs:.78,chest:1,back:.97,mass:1}
const dt=1/60

describe('solo bench entry and bar handoff',()=>{
  it.each([{progress:1,sportTop:false},{progress:92,sportTop:true}])(
    'keeps one rack handoff on entry and returns the held bar ($progress)', profile=>{
    const actor=new Avatar()
    const target={x:-8.9,y:0,z:0,yaw:0,primary:true}
    const cue:Cue={...neutral(),exercise:4,benchTarget:target,benchActive:true}
    const build=profile.progress===1?novice:large
    const scale=1-Math.exp(-28*dt)
    let t=0
    const render=(what=cue)=>{
      // Same visual-only target easing as Figure. Neither pose nor bar data
      // changes the authority's original position or accepted-rep timestamp.
      if(what.benchTarget){
        const off=1-actor.benchPlacement
        actor.root.position.x=MathUtils.lerp(actor.root.position.x,target.x+benchApproach.x*off,scale)
        actor.root.position.z=MathUtils.lerp(actor.root.position.z,target.z+benchApproach.z*off,scale)
      }
      t+=dt
      actor.draw(dt,t,what,look,build,{},profile.progress,profile)
    }
    const barCentre=()=>actor.pose.hands[0].clone().add(actor.pose.hands[1]).multiplyScalar(.5).add(actor.root.position)
    try{
      actor.root.position.set(target.x+1.12,0,target.z+1.30)
      render(neutral())
      let frames=0
      while(!actor.benchPressReady&&frames<80){
        expect(actor.holdingBenchBar).toBe(false)
        render()
        frames++
      }
      expect(frames).toBeGreaterThan(24)
      expect(frames).toBeLessThan(80)
      expect(actor.holdingBenchBar).toBe(true)
      expect(actor.pose.pitch).toBeLessThan(-1)
      const start=barCentre()
      const rackY=actor.benchRackHeight
      if(profile.progress===1)expect(rackY).toBeCloseTo(pressBench.rackY,3)
      else expect(rackY).toBeGreaterThan(pressBench.rackY+.10)
      expect(start.y).toBeCloseTo(rackY,3)
      expect(start.z).toBeCloseTo(pressBench.rackZ,3)
      cue.phase=.17
      render()
      expect(barCentre().y).toBeGreaterThan(start.y+.12)
      for(const foot of actor.pose.feet)expect(foot.y+actor.root.position.y).toBeCloseTo(.105,3)
      const raised=barCentre()
      cue.benchActive=false
      cue.benchExit={time:.20,y:raised.y-actor.root.position.y,z:raised.z-actor.root.position.z,held:true}
      render()
      expect(actor.holdingBenchBar).toBe(true)
      const returnY=barCentre().y
      expect(returnY).toBeLessThan(raised.y-.09)
      expect(returnY).toBeGreaterThanOrEqual(rackY-.001)
      cue.benchExit.time=.226
      render()
      expect(actor.holdingBenchBar).toBe(false)
      render(neutral())
      expect(actor.benchPressReady).toBe(false)
    }finally{actor.dispose()}
  })
})
