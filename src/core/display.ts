import { WebGLRenderer, PerspectiveCamera, Scene, PCFSoftShadowMap, SRGBColorSpace } from 'three'
import { PixelBudget, sharpPixelRatio } from './quality'
import type { GameSettings } from '../../shared/types'
import { show, ready, fail } from './veil'

export function makeDisplay(canvas: HTMLCanvasElement, context: WebGL2RenderingContext) {
  // Reuse the exact context negotiated at startup. The browser has already chosen the MSAA mode.
  const renderer = new WebGLRenderer({canvas, context, alpha:false, powerPreference:'high-performance'})
  renderer.outputColorSpace = SRGBColorSpace
  renderer.shadowMap.type = PCFSoftShadowMap
  const camera = new PerspectiveCamera(52, 1, .055, 200)
  const budget = new PixelBudget()
  const attachmentLimit=Math.min(context.getParameter(context.MAX_RENDERBUFFER_SIZE),context.getParameter(context.MAX_TEXTURE_SIZE))
  let quality:GameSettings['quality'] = 'medium'
  let sharp = false
  let lastWidth=0, lastHeight=0, lastPixel=0
  let lost = false
  let retryTimer:number|undefined
  let resizeTimer:number|undefined

  const resize = () => {
    const w = Math.max(1, canvas.clientWidth), h = Math.max(1, canvas.clientHeight)
    const pixel = sharp ? sharpPixelRatio(w,h,window.devicePixelRatio,attachmentLimit)
      : budget.ratio(quality,w,h,window.devicePixelRatio)
    if (Math.abs(lastPixel - pixel) < .001 && lastWidth===w && lastHeight===h) return
    lastWidth = w; lastHeight = h; lastPixel = pixel
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    renderer.setDrawingBufferSize(w, h, pixel)
  }
  // Keep the projection correct throughout a resize gesture. Only allocate new GPU
  // attachments after the browser has settled instead of once for every pixel moved.
  const scheduleResize = () => {
    const w=canvas.clientWidth,h=canvas.clientHeight
    if(!w || !h || lost) return
    if(camera.aspect!==w/h) {
      camera.aspect=w/h
      camera.updateProjectionMatrix()
    }
    window.clearTimeout(resizeTimer)
    resizeTimer=window.setTimeout(() => {
      resizeTimer=undefined
      if(!lost) resize()
    },110)
  }
  const onLoss = (e:Event) => {
    e.preventDefault()
    lost = true
    show('Восстанавливаем графику…')
    window.clearTimeout(retryTimer)
    retryTimer=window.setTimeout(()=> {
      if(lost) fail('Браузер потерял доступ к графике. Перезагрузите страницу и выберите «Продолжить игру».')
    },12000)
  }
  const onRestore = () => {
    lost=false
    window.clearTimeout(retryTimer)
    lastWidth=lastHeight=0
    resize()
    ready()
  }
  canvas.addEventListener('webglcontextlost', onLoss)
  canvas.addEventListener('webglcontextrestored', onRestore)
  const observer = new ResizeObserver(scheduleResize)
  observer.observe(canvas)
  window.addEventListener('resize', scheduleResize)
  resize()

  return {
    camera, renderer,
    get unavailable() { return lost },
    apply(settings:GameSettings) {
      renderer.shadowMap.enabled = settings.quality !== 'low'
      if (quality !== settings.quality || sharp !== !!settings.sharp) {
        quality=settings.quality
        sharp=!!settings.sharp
        budget.reset()
        if(!lost) resize()
      }
    },
    render(scene:Scene, seconds:number) {
      if (!sharp && resizeTimer===undefined && budget.measure(seconds)) resize()
      renderer.render(scene, camera)
    },
    purge() { renderer.renderLists.dispose() },
    dispose() {
      window.clearTimeout(retryTimer)
      window.clearTimeout(resizeTimer)
      observer.disconnect()
      window.removeEventListener('resize', scheduleResize)
      canvas.removeEventListener('webglcontextlost', onLoss)
      canvas.removeEventListener('webglcontextrestored', onRestore)
      renderer.dispose()
      renderer.forceContextLoss()
    }
  }
}
