import { describe, it, expect } from 'vitest'
import { PixelBudget, detailSettings, sharpPixelRatio } from '../src/core/quality'

describe('Renderer budget', () => {
  it('uses physical pixel caps for ordinary and high-density displays', () => {
    const budget = new PixelBudget()
    for (const [w,h] of [[1366,768],[1920,1080],[2560,1440],[3840,2160]]) {
      const high = budget.ratio('high', w,h, 3)
      const low = budget.ratio('low', w,h, 3)
      expect(low * low * w*h).toBeLessThanOrEqual(1250001)
      expect(high * high * w*h).toBeLessThanOrEqual(4100001)
      expect(low).toBeLessThan(high)
      expect(high).toBeLessThanOrEqual(1.7)
    }
  })
  it('adapts slowly, recovers and ignores background timer gaps', () => {
    const budget = new PixelBudget()
    const ratio = () => budget.ratio('high', 1400, 900, 2)
    const max = ratio()
    budget.measure(5)
    expect(ratio()).toBe(max)
    for (let i=0;i<500;i++) budget.measure(1/20)
    const min=ratio()
    expect(min).toBeLessThan(max)
    expect(min).toBeGreaterThanOrEqual(.75)
    for(let i=0;i<120;i++) budget.measure(1/60)
    expect(ratio()).toBe(min)
    for(let i=0;i<6000;i++) budget.measure(1/60)
    expect(ratio()).toBe(max)
  })
  it('retains a bounded performance range on pixel-capped displays',()=>{
    for(const level of ['high','medium','low'] as const) {
      const budget=new PixelBudget()
      const current=()=>budget.ratio(level,3840,2160,1.5)
      const normal=current()
      for (let i=0;i<200;i++) budget.measure(1/18)
      expect(current()).toBeLessThan(normal)
      expect(current()).toBeGreaterThanOrEqual(normal*.55)
      // Six recovery windows of 7.5s, plus headroom for the first mixed sample.
      for (let i=0;i<5400;i++) budget.measure(1/90)
      expect(current()).toBe(normal)
    }
  })
  it('renders native at 1080p and on bounded HiDPI without unbounded GPU attachments',()=>{
    expect(sharpPixelRatio(1920,1080,1)).toBe(1)
    expect(sharpPixelRatio(960,540,2)).toBe(2)
    expect(sharpPixelRatio(3840,2160,2)).toBe(1)
    expect(sharpPixelRatio(7680,4320,2)).toBe(.5)
    expect(sharpPixelRatio(12000,160,1)*12000).toBeLessThanOrEqual(8192)
    expect(sharpPixelRatio(3000,800,2,2048)*3000).toBe(2048)
    expect(sharpPixelRatio(0,0,NaN)).toBe(1)
  })
  it('disables optional effects on low without overwriting user preference', () => {
    const settings={quality:'low' as const, sensitivity:1, effects:true, shake:false, music:0, sfx:0}
    expect(detailSettings(settings).effects).toBe(false)
    expect(settings.effects).toBe(true)
  })
})
