import type { GameSettings } from '../../shared/types'

type Detail = GameSettings['quality']
const presets = {
  low: {max: .9, pixels: 1250000, min: .62},
  medium: {max: 1.25, pixels: 2350000, min: .66},
  high: {max: 1.7, pixels: 4100000, min: .75},
}

// Allow native pixel density up through a single 4K framebuffer. Very large or
// very dense windows are capped to protect GPU memory, regardless of preset.
const MAX_SHARP_PIXELS = 3840 * 2160
const surfaceSize=(n:number)=>Number.isFinite(n)&&n>0?n:1
export function sharpPixelRatio(width:number,height:number,deviceRatio:number,attachmentLimit=8192) {
  const native=Number.isFinite(deviceRatio)&&deviceRatio>0?Math.min(deviceRatio,3):1
  const w=surfaceSize(width),h=surfaceSize(height)
  const max=Math.min(8192,surfaceSize(attachmentLimit))
  return Math.min(native,Math.sqrt(MAX_SHARP_PIXELS/(w*h)),max/w,max/h)
}

/** Change resolution only after a sustained change in frame times; never change simulation, camera or UI scale. */
export class PixelBudget {
  private used = 0
  private count = 0
  private spare = 0
  private factor = 1

  reset() {
    this.used = this.spare = this.count = 0
    this.factor = 1
  }

  measure(seconds:number): boolean {
    if (!(seconds > 0) || seconds > 1) return false
    this.used += seconds
    this.count++
    if (this.used < 2.5) return false
    const ms = this.used * 1000 / this.count
    this.used = this.count = 0
    const prev = this.factor
    if (ms > 24) {
      this.factor = Math.max(.56, this.factor - (ms > 38 ? .2 : .1))
      this.spare = 0
    } else if (ms < 18.5) {
      if (++this.spare >= 3) {
        this.factor = Math.min(1, this.factor + .08)
        this.spare = 0
      }
    } else this.spare = 0
    return Math.abs(prev - this.factor) > .001
  }

  ratio(level:Detail, width:number, height:number, deviceRatio:number) {
    const {max, pixels, min} = presets[level]
    const display = Math.max(.5, Math.min(deviceRatio || 1, max))
    const budget = Math.sqrt(pixels / Math.max(1, width * height))
    const native=Math.min(display, budget)
    // On a 4K monitor even the initial cap can be below the usual minimum ratio.
    // Keep room for another 20% reduction under sustained GPU pressure there.
    const floor=Math.min(min, native*.8)
    return Math.max(floor, native*this.factor)
  }
}

export function detailSettings(settings:GameSettings): GameSettings {
  return {...settings, effects: settings.effects && settings.quality !== 'low'}
}
