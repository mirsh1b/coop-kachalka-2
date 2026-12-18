import {describe,expect,it} from 'vitest'
import {Avatar} from '../src/player/avatar'
import {neutral} from '../src/player/pose'

const look={skin:'#dba884',hair:'#352719',shirt:'#556044',shoes:'#fff',style:0,face:0,accessory:0}
const profiles=[
 {arms:.85,legs:.91,chest:.77,back:.85,mass:.82},
 {arms:.91,legs:1,chest:0,back:.84,mass:.9},
 {arms:.13,legs:.14,chest:.14,back:.17,mass:.18},
]
describe('the deadlift bar tracks the actual athlete',()=>{
 it('preserves the lowest grip and keeps the moving bar reachable and level for both rigs',()=>{
  for(const progress of [1,5,45,92])for(const sportTop of [false,true])for(const build of profiles){
   const a=new Avatar(), cue={...neutral(),exercise:6},profile={progress,sportTop}
   let apex=.23
   for(let i=0;i<=30;i++){
    const phase=i/30
    a.draw(1,i/60,{...cue,phase},look,build,{},progress,profile)
    const p=a.pose, left=p.hands[0],right=p.hands[1]
    expect(left.y).toBeCloseTo(right.y,7)
    if(i===0||i===30)expect(left.y).toBeCloseTo(.235,3)
    for(let h=0;h<2;h++)expect(p.shoulders[h].distanceTo(p.hands[h])/(2*(.315+a.stature*.177))).toBeLessThan(1.008)
    apex=Math.max(apex,left.y)
   }
   expect(apex).toBeGreaterThan(progress===92?1.08:.77)
   a.dispose()
  }
 })
})
