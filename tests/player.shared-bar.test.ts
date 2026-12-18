import { describe,expect,it } from 'vitest'
import { Avatar } from '../src/player/avatar'
import { neutral } from '../src/player/pose'
import { teamLaneHalf,teamBarHalf } from '../src/world/stations'

const look={skin:'#dba884',hair:'#352719',shirt:'#556044',shoes:'#fff',style:0,face:0,accessory:0}
const builds=[
 {arms:1,legs:1,chest:1,back:1,mass:1},
 {arms:.91,legs:0,chest:1,back:1,mass:1},
 {arms:.13,legs:.14,chest:.14,back:.17,mass:.18},
]
function offset(p:number){
 const span=Math.min(1,p/.408)
 const t=p<=.408?span:(1-p)/.592
 return .663+1.262*t*t*(3-2*t)
}
describe('paired bar with two differently sized athletes',()=>{
 it('keeps hands on one joined steel shaft while fitting both long and short bodies',()=>{
  for(const [heightA,heightB] of [[92,92],[1,92],[5,92],[45,5],[92,1]]){
   for(let j=0;j<builds.length;j++){
    const ath=[new Avatar(),new Avatar()]
    for(let f=0;f<=40;f++){
     const phase=f/40,t=f/60
     for(let i=0;i<2;i++){
      const a=ath[i],link=i?-1:1,progress=i?heightB:heightA
      const cue={...neutral(),exercise:18,link,phase}
      a.root.position.set(-link*teamLaneHalf,.083,0)
      a.draw(1,t,cue,look,builds[(j+i)%builds.length],{},progress,{progress,sportTop:i===1})
      const pose=a.pose, reach=2*(.315+a.stature*.177)
      const half=.5*teamBarHalf,mid=a.root.position.x-link*(teamBarHalf-2*teamLaneHalf)*.5
      expect(mid+link*half).toBeCloseTo(0,9)
      expect(pose.hands[0].y).toBeCloseTo(offset(phase),6)
      expect(pose.hands[1].y).toBeCloseTo(offset(phase),6)
      for(let h=0;h<2;h++){
       expect(pose.hands[h].distanceTo(pose.shoulders[h])/reach).toBeLessThan(1.004)
       expect(pose.hands[h].z).toBeCloseTo(.422,7)
       expect(pose.feet[h].y).toBeCloseTo(.105,7)
      }
     }
     expect(ath[0].pose.hands[1].y).toBeCloseTo(ath[1].pose.hands[0].y,7)
    }
    for(const a of ath)a.dispose()
   }
  }
 })
})
