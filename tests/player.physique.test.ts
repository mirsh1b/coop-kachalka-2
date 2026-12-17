import {describe,expect,it} from 'vitest'
import {BARE_START,BARE_FIVE,BARE_END,FINAL_VISUAL_LEVEL,levelFraction,targetStature,physiqueProportions} from '../src/player/physique'

describe('presentational growth, independent of strength',()=>{
  it('starts under two metres, targets 2.15 at level 5 and tops out near three late',()=>{
    expect(targetStature(1)).toBeCloseTo(1.874,9)
    expect(targetStature(5)).toBeCloseTo(2.15,9)
    expect(targetStature(FINAL_VISUAL_LEVEL)).toBeCloseTo(3,9)
    expect(targetStature(100)).toBeCloseTo(3,9)
    expect(targetStature(NaN)).toBe(BARE_START)
  })
  it('interpolates XP without a level-up pop and steepens over late progression',()=>{
    const epsilon=1e-4
    expect((targetStature(5)-targetStature(5-epsilon))/epsilon).toBeCloseTo(
      (targetStature(5+epsilon)-targetStature(5))/epsilon,4)
    expect(targetStature(80)-targetStature(70)).toBeGreaterThan(targetStature(40)-targetStature(30))
    expect(levelFraction(4,503,800)).toBeCloseTo(4.62875,8)
    for(let i=1.25;i<=FINAL_VISUAL_LEVEL;i+=.25)expect(targetStature(i)).toBeGreaterThan(targetStature(i-.25))
  })
  it('distributes total height across independently shaped limbs, head and torso',()=>{
    const extra=BARE_END-BARE_START
    const a=physiqueProportions(extra,1,0),b=physiqueProportions(extra,0,1)
    expect(a.legRise).toBeGreaterThan(b.legRise)
    expect(a.torsoRise).toBeLessThan(b.torsoRise)
    for(const shape of [a,b])expect(shape.legRise+shape.torsoRise+(shape.headScale-1)*.236).toBeCloseTo(extra,8)
    expect(BARE_FIVE<BARE_END).toBe(true)
  })
})
