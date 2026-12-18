import {describe,expect,it} from 'vitest'
import {PerspectiveCamera,Vector3} from 'three'
import {Avatar} from '../src/player/avatar'
import {neutral} from '../src/player/pose'
import {pullupEffort, pullupGripSpan, pullupRail} from '../src/player/pull-up'
import {layout} from '../shared/world/layout'
import {Orbit} from '../src/player/camera'
import type {Controls} from '../src/player/controls'
import {RepFilm,repLength} from '../src/player/rep-film'
import {BARE_END,BARE_START,physiqueProportions} from '../src/player/physique'

const look={skin:'#f9a667',hair:'#392336',shirt:'#7434ef',shoes:'#faf7e6',style:0,face:0,accessory:0}
const novice={arms:.10,legs:.15,chest:.15,back:.15,mass:.12}
const large={arms:1,legs:1,chest:1,back:1,mass:1}
const bar=()=>({...neutral(),exercise:8})
function chin(actor:Avatar,headScale:number){
  const p=actor.pose, tilt=p.pitch+p.head
  return p.hip.y+Math.cos(p.pitch)*(.789+actor.torsoRise)
    -.205*headScale*Math.cos(tilt)
}
describe('pull-up visual geometry',()=>{
  it('hangs with extended elbows and clears the real rail at every stature, then returns completely',()=>{
    for(const progress of [1,5,45,70,92,100])for(const sportTop of [false,true])for(const build of [novice,large]){
      const cue=bar(), rig=new Avatar(), lookProfile={progress,sportTop}
      rig.draw(1,0,cue,look,build,{},progress,lookProfile)
      const bottom=rig.pose.hip.y
      const limits=physiqueProportions(rig.stature,build.legs,build.chest)
      const arms=2*(.315+rig.stature*.177)
      for(let i=0;i<2;i++){
        const p=rig.pose, wrist=p.hands[i]
        expect(wrist.y).toBeCloseTo(pullupRail.height,7)
        expect(Math.abs(wrist.x)).toBeCloseTo(pullupGripSpan(rig.stature/(BARE_END-BARE_START)),7)
        expect(wrist.distanceTo(p.shoulders[i])/arms).toBeGreaterThan(.967)
        expect(wrist.distanceTo(p.shoulders[i])/arms).toBeLessThan(.997)
        expect(p.feet[i].y).toBeGreaterThan(.17)
      }
      for(let i=0;i<90;i++)rig.draw(1/60,i/60,{...cue,phase:.5},look,build,{},progress,lookProfile)
      expect(chin(rig,limits.headScale)).toBeGreaterThan(pullupRail.height+.047)
      expect(rig.pose.shoulders[0].y).toBeLessThan(pullupRail.height-.010)
      expect(rig.pose.hip.y-bottom).toBeGreaterThan(.25)
      for(let i=0;i<90;i++)rig.draw(1/60,1.5+i/60,{...cue,phase:1},look,build,{},progress,lookProfile)
      expect(rig.pose.hip.y).toBeCloseTo(bottom,6)
      expect(rig.pose.feet[0].y).toBeGreaterThan(.17)
      rig.dispose()
    }
  })

  it('keeps both world contact points on each actual lane as local/peer roots settle at different heights',()=>{
    for(const [lane,progress] of [[-8.9,1],[-6.49,92]]){
      const rig=new Avatar(), p={progress}, gear={}, cue={...bar(),pullupRail:{x:lane,y:0,z:5,yaw:.21}}
      // Simulate the real Figure approaching a local or twin station from the
      // front, then animate slight root/yaw corrections between remote snapshots.
      let last = 0
      for(let i=0;i<70;i++){
        const a=Math.pow(0.89,i)
        rig.root.position.set(lane+a*.28,0,5+a*.62)
        rig.root.rotation.y=.21+a*.75
        rig.draw(1/60,i/60,cue,look,large,gear,progress,p)
        if(i>3)expect(Math.abs(rig.pose.hands[0].y-last)).toBeLessThan(.30)
        last=rig.pose.hands[0].y
      }
      expect(rig.pullupReady).toBe(true)
      const half=pullupGripSpan(rig.stature/(BARE_END-BARE_START))
      for(let f=0;f<70;f++){
        rig.root.position.set(lane+.026*Math.sin(f*.23),0,5+.019*Math.cos(f*.18))
        rig.root.rotation.y=.21+.033*Math.sin(f*.16)
        rig.draw(1/60,(f+70)/60,{...cue,phase:f/69},look,large,gear,progress,p)
        rig.root.updateMatrixWorld()
        for(let i=0;i<2;i++){
          const s=i?1:-1, target=new Vector3(lane+s*half*Math.cos(.21),pullupRail.height,5-s*half*Math.sin(.21))
          expect(rig.root.localToWorld(rig.pose.hands[i].clone()).distanceTo(target)).toBeLessThan(.0005)
        }
      }
      for(let f=0;f<30;f++)rig.draw(1/60,3+f/60,neutral(),look,large,gear,progress,p)
      expect(rig.pullupReady).toBe(false)
      expect(rig.pose.feet[0].y).toBeCloseTo(.105,3)
      rig.dispose()
    }
  })


  it('clears the rail during a single confirmed film at software-renderer and normal frame rates',()=>{
    const idealTime=repLength(42,42)
    for(const progress of [1,5,92])for(const hz of [15,25,60,144]){
      const rig=new Avatar(), cue=bar(), profile={progress}
      rig.draw(1,0,cue,look,large,{},progress,profile)
      const upper=physiqueProportions(rig.stature,large.legs,large.chest).headScale
      let maxChin=0
      for(let i=1;i<=Math.ceil((idealTime+.35)*hz);i++){
        const time=i/hz
        rig.draw(1/hz,time,{...cue,phase:Math.min(1,time/idealTime)},look,large,{},progress,profile)
        maxChin=Math.max(maxChin,chin(rig,upper))
        expect(rig.pose.hands[0].y).toBeCloseTo(pullupRail.height,7)
      }
      expect(maxChin).toBeGreaterThan(pullupRail.height+.046)
      expect(chin(rig,upper)).toBeLessThan(pullupRail.height-.15)
      rig.dispose()
    }
  })


  it('frames the rail and shoes above the panel from both lanes without adding standing height',()=>{
    const controls={zoom:5.2,yaw:.25,pitch:.42,cameraRevision:0} as Controls
    for(const zone of [2,6,8,9,10])for(const aspect of [16/9,4/3,.8])for(const pair of [false,true]){
      const anchors=layout(zone), rail=anchors.find(a=>a.kind==='exercise'&&a.id==='8')!
      const side=rail.x<=-5?1:-1
      const second=rail.x+side*2.63
      const centre=pair?(second+rail.x)/2:undefined
      const camera=new PerspectiveCamera(52,aspect,.055,200)
      const orbit=new Orbit(camera)
      const focus=new Vector3(pair?second:rail.x,0,rail.z)
      for(let j=0;j<20;j++)orbit.follow(1/60,controls,focus,1,anchors,false,rail,0,false,0,undefined,false,0,centre,undefined,BARE_END-BARE_START,zone)
      camera.updateMatrixWorld()
      for(const x of pair?[rail.x,second]:[rail.x]){
        const shoe=new Vector3(x,.17,rail.z-.75).project(camera)
        const head=new Vector3(x,2.79,rail.z-.31).project(camera)
        expect(Math.abs(head.x)).toBeLessThan(.81)
        expect(head.y).toBeLessThan(.88)
        expect(shoe.y).toBeGreaterThan(-.30)
      }
    }
  })

  it('holds a true top, freezes a confirmed film until the grip is ready, and cannot replay a missed or cancelled input',()=>{
    expect(pullupEffort(0)).toBe(0)
    expect(pullupEffort(.43)).toBe(1)
    expect(pullupEffort(.52)).toBe(1)
    expect(pullupEffort(.62)).toBe(1)
    expect(pullupEffort(1)).toBe(0)
    const f=new RepFilm()
    for(let i=0;i<30;i++)f.update(0,8,42,42,1,8,42,true,.95)
    expect(f.phase).toBe(0)
    expect(f.active).toBe(true)
    for(let i=0;i<17;i++)f.update(1/60,8,42,42,1,8,42,true,.95)
    const motion=f.phase
    for(let i=0;i<10;i++)f.update(0,8,42,42,1,8,42,true,.95)
    expect(f.phase).toBe(motion)
    f.update(1/60,0,0,0,1,8,42,true,.95)
    expect(f.active).toBe(false)
    for(let i=0;i<17;i++)f.update(1/60,8,42,42,1,8,42,true,.95)
    expect(f.phase).toBe(0)
    expect(f.active).toBe(false)
    f.update(1/60,8,42,42,2,8,42,true,.95)
    expect(f.phase).toBeGreaterThan(0)
  })
})
