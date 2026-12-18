import {describe,expect,it} from 'vitest'
import {makePair} from '../../scripts/balance/sim'
import {objective} from '../../src/ui/coach'
import {strengthGoalPercent} from '../../src/ui/kit'
import {initialFilters,renderPage} from '../../src/ui/panels'

describe('show only real completion of a strength threshold',()=>{
  it('uses honest compact percentages right up to 100 and keeps detail on the map',()=>{
    expect(strengthGoalPercent(179.96/180)).toBe('99,98%')
    expect(strengthGoalPercent(179.96/180,true)).toBe('99,98%')
    expect(strengthGoalPercent(1-Number.EPSILON)).toBe('99,99%')
    expect(strengthGoalPercent(1-Number.EPSILON,true)).toBe('99,99%')
    expect(strengthGoalPercent(1)).toBe('100%')
    expect(strengthGoalPercent(1.02,true)).toBe('100%')
    expect(strengthGoalPercent(.81522)).toBe('82%')
    expect(strengthGoalPercent(.81522,true)).toBe('81,52%')
  })
  it('uses the same boundary in the actual objective and visible map rendering',()=>{
    const r=makePair(),[a,b]=r.players;r.world.teamReps=4
    a.power=b.power=89.98
    expect(objective(r,a,null)).toContain('<strong>99,98%</strong>')
    expect(renderPage('map',a,r,initialFilters)).toContain('<span>Мощь к цели</span><b class="sun">99,98%</b>')
    a.power=b.power=90
    expect(objective(r,a,null)).toContain('<strong>100%</strong>')
    expect(renderPage('map',a,r,initialFilters)).toContain('<span>Мощь к цели</span><b class="sun">100%</b>')
  })
})
