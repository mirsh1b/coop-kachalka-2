import {describe,expect,it} from 'vitest'
import {Avatar} from '../src/player/avatar'
import {neutral,Pose} from '../src/player/pose'
import {lowerTouchdownFeet,plantTouchdown,VisualTouchdown} from '../src/player/visual-touchdown'
import {physiqueProportions} from '../src/player/physique'
const look={skin:'#dba884',hair:'#352719',shirt:'#556044',shoes:'#fff',style:0,face:0,accessory:0}
const build={arms:.66,legs:.83,chest:.47,back:.58,mass:.7}

describe('visible contact in an ordinary jump',()=>{
 it('keeps an early incoming landing airborne until the rendered model reaches the floor',()=>{
  const a=new VisualTouchdown()
  expect(a.update('jump',.63,.025)).toBe('jump')
  expect(a.extend).toBe(0)
  expect(a.update('land',.19,.025)).toBe('jump')
  expect(a.extend).toBeGreaterThan(.4)
  expect(a.update('idle',.08,.025)).toBe('jump')
  expect(a.planted).toBe(false)
  expect(a.update('idle',.035,.025)).toBe('land')
  expect(a.planted).toBe(true)
  for(let i=0;i<9;i++)a.update('idle',0,.016)
  expect(a.planted).toBe(false)
  expect(a.update('idle',0,.016)).toBe('idle')
 })
 it('gets the feet ready only on descent, and does not latch a second jump or snap',()=>{
  const a=new VisualTouchdown()
  a.update('jump',.038,.016)
  a.update('jump',.28,.016)
  expect(a.extend).toBe(0)
  a.update('jump',.19,.016)
  expect(a.extend).toBeGreaterThan(0)
  const p=new Pose()
  p.feet[1].y=.25;p.feet[1].z=.23
  lowerTouchdownFeet(p,a.extend)
  expect(p.feet[1].y).toBeLessThan(.19)
  expect(p.feet[1].y).toBeGreaterThan(.105)
  a.update('land',.025,.016)
  expect(a.planted).toBe(true)
  expect(a.update('jump',.07,.016)).toBe('jump')
  expect(a.planted).toBe(false)
  expect(a.extend).toBe(0)
  expect(a.update('idle',1.3,1)).toBe('idle')
  expect(a.planted).toBe(false)
 })
 it('plants both soles without extending the visible leg, at small and tall stature',()=>{
  for(const h of [1,5,92])for(const sportTop of [false,true]){
    const a=new Avatar(),cue=neutral(),profile={progress:h,sportTop}
    let t=0
    for(const [height,mode] of [[.07,'jump'],[.30,'jump'],[.91,'jump'],[.70,'jump'],[.23,'land'],[.12,'idle'],[.067,'idle'],[.032,'idle']] as const){
      a.root.position.y=height
      a.draw(1/60,t,{...cue,anim:mode},look,build,{},h,profile);t+=1/60
    }
    const limit=2*(.387+physiqueProportions(a.stature,build.legs,build.chest).legRise*.5)
    for(let i=0;i<2;i++){
      expect(a.pose.feet[i].y+a.root.position.y).toBeCloseTo(.105,8)
      expect(a.pose.hips[i].distanceTo(a.pose.feet[i])).toBeLessThan(limit+.002)
    }
    for(let i=0;i<14;i++){a.root.position.y=0;a.draw(1/60,t,cue,look,build,{},h,profile);t+=1/60}
    expect(a.pose.feet[0].y).toBeCloseTo(.105,3)
    a.dispose()
  }
 })
 it('switching to a mounted exercise cancels the ordinary touchdown and keeps the existing rail',()=>{
  const a=new Avatar()
  a.root.position.y=.12;a.draw(1/60,0,{...neutral(),anim:'jump'},look,build)
  a.root.position.y=.022;a.draw(1/60,.016,{...neutral(),anim:'land'},look,build)
  a.root.position.y=0;a.draw(1/60,.032,{...neutral(),exercise:8},look,build)
  expect(a.pullupReady).toBe(true)
  expect(a.pose.hands[0].y).toBeCloseTo(2.24,7)
  expect(a.pose.feet[0].y).toBeGreaterThan(.17)
  a.dispose()
 })
})
