import {describe,expect,it} from 'vitest'
import {Vector3} from 'three'
import {StepSupport} from '../src/player/step-support'
const feet=()=>[new Vector3(-.135,.105,0),new Vector3(.135,.105,0)]
const inWorld=(v:Vector3, root:Vector3,yaw:number)=>new Vector3(
 root.x+Math.cos(yaw)*v.x+Math.sin(yaw)*v.z,root.y+v.y,
 root.z-Math.sin(yaw)*v.x+Math.cos(yaw)*v.z,
)

describe('world-space support during ordinary movement',()=>{
 it('holds the support heel while the root moves or changes yaw; preserves the swing leg and phase',()=>{
  for(const stature of [0,1.126]){
   const root=new Vector3(),f=new StepSupport()
   const initial=feet(), phase=.19
   f.update(initial,root,0,'run',phase,.016,stature)
   const old=inWorld(initial[0],root,0)
   root.set(.044,0,-.095)
   const frame=feet(), swing=frame[1].clone()
   f.update(frame,root,.25,'walk',phase+.22,.016,stature)
   expect(inWorld(frame[0],root,.25).distanceTo(old)).toBeLessThan(.00001)
   expect(frame[1]).toEqual(swing)
   const change=feet()
   f.update(change,root,.25,'run',phase+Math.PI,.016,stature)
   expect(change).toEqual(feet())
  }
 })
 it('leaves a straight brake identical and clears contact in jumps and teleports',()=>{
  const root=new Vector3(),f=new StepSupport()
  for(let i=0;i<18;i++){
   root.z=-i*.034
   const raw=feet()
   f.update(raw,root,0,i<7?'run':i<12?'walk':'idle',i*.18,.016,0)
   expect(raw).toEqual(feet())
  }
  const first=feet(),final=feet()
  f.update(first,root,0,'run',0,.016,0)
  root.z-=.12
  f.update(first,root,.26,'walk',.09,.016,0)
  expect(first[0].distanceTo(feet()[0])).toBeGreaterThan(.04)
  f.restore(first)
  expect(first).toEqual(feet())
  for(let i=0;i<12;i++)f.update(feet(),root,.26,'idle',.09,.016,0)
  f.update(final,root,.26,'idle',.09,.016,0)
  expect(final).toEqual(feet())
  f.update(first,root,0,'run',0,.016,0)
  root.y=.15
  f.update(final,root,0,'jump',0,.016,0)
  expect(final).toEqual(feet())
  root.set(8,0,-3)
  f.update(final,root,2.1,'walk',Math.PI,1,0)
  expect(final).toEqual(feet())
 })
 it('uses the actual hip reach and does not accumulate offsets between rendered steps',()=>{
  const root=new Vector3(), f=new StepSupport()
  const planted=feet(),hips=[new Vector3(-.133,.83,0),new Vector3(.133,.83,0)]
  const leg=.774
  f.update(planted,root,0,'run',0,.016,0,hips,leg)
  for(let i=1;i<=20;i++){
   root.z=-i*.073
   f.update(planted,root,i*.14,'run',0,.016,0,hips,leg)
   expect(planted[0].distanceTo(hips[0])).toBeLessThan(leg+.000001)
   f.restore(planted)
   expect(planted).toEqual(feet())
  }
 })
 it('does not cross a knee or force an unreachable old target on a 180-degree turn',()=>{
  for(const height of [0,1.126]){
   const f=new StepSupport(),root=new Vector3()
   f.update(feet(),root,0,'sprint',0,.016,height)
   root.z=-.61
   const turn=feet()
   f.update(turn,root,Math.PI,'run',.20,.016,height)
   expect(turn[0].x).toBeLessThanOrEqual(-.026)
   expect(turn[0].distanceTo(feet()[0])).toBeLessThanOrEqual(.311+height*.10)
   expect(turn[1]).toEqual(feet()[1])
  }
 })
})
