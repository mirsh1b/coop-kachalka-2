/** No pointer lock: opening a panel must never trap the cursor. */
type Keys = 'KeyW'|'KeyA'|'KeyS'|'KeyD'|'KeyF'|'KeyG'|'KeyE'|'Space'|'ShiftLeft'|'ShiftRight'
const codes = new Set<string>(['KeyW','KeyA','KeyS','KeyD','KeyF','KeyG','KeyE','Space','ShiftLeft','ShiftRight'])
function typing(target: EventTarget | null){
  return target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|SELECT|TEXTAREA)$/.test(target.tagName))
}
export class Controls {
  private listener = new AbortController()
  private keys = new Set<string>()
  private drag: number | null = null
  private lastX = 0
  private lastY = 0
  private stickX = 0
  private stickZ = 0
  private disabled = true
  sensitivity = 1
  /** Read-only presentation cue: a manual orbit or wheel owns the view. */
  cameraRevision=0
  yaw = 0
  pitch = .42
  zoom = 5.25
  jump = false
  gesture = ''
  private emote=0
  get x(){ return this.stickX + +this.down('KeyD') - +this.down('KeyA') }
  get z(){ return this.stickZ + +this.down('KeyW') - +this.down('KeyS') }
  get sprint(){ return this.down('ShiftLeft') || this.down('ShiftRight') }
  private down(code:Keys){return this.keys.has(code)}
  get blocked(){return this.disabled || typing(document.activeElement)}
  set blocked(v:boolean){
    if (v && !this.disabled) this.clear()
    this.disabled = v
  }
  input(x:number,z:number,jump=false){
    if (this.blocked) return
    this.stickX = x
    this.stickZ = z
    this.jump ||= jump
  }
  clear = ()=>{
    this.keys.clear()
    this.stickX = this.stickZ = 0
    this.jump = false
    this.gesture = ''
    if (this.drag !== null && this.canvas.hasPointerCapture(this.drag)) this.canvas.releasePointerCapture(this.drag)
    this.drag = null
  }
  constructor(private canvas:HTMLCanvasElement, interact:()=>void, interactionBlocked?:()=>boolean){
    const options = { signal:this.listener.signal }
    window.addEventListener('keydown', e=>{
      if(!codes.has(e.code) || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return
      // Escape can close a modal before the next rendered frame. Read the
      // current input gate so the first held direction is not lost in that gap.
      // The gate still rejects hidden/lost/unconnected scenes and opened menus.
      if(interactionBlocked ? interactionBlocked()||typing(document.activeElement) : this.blocked) return
      e.preventDefault()
      if(e.repeat) return
      this.keys.add(e.code)
      if(e.code==='KeyE') interact()
      if(e.code==='Space') this.jump=true
      if(e.code==='KeyF') this.gesture='flex'
      if(e.code==='KeyG'){
        this.gesture=['dance','joy','victory'][this.emote]
        this.emote=(this.emote+1)%3
      }
    },options)
    window.addEventListener('keyup', e=>this.keys.delete(e.code),options)
    window.addEventListener('blur', this.clear, options)
    canvas.addEventListener('webglcontextlost',this.clear,options)
    window.addEventListener('focusin', e=>{if(typing(e.target)) this.clear()}, options)
    document.addEventListener('visibilitychange', this.clear, options)
    canvas.addEventListener('contextmenu', e=>e.preventDefault(),options)
    canvas.addEventListener('pointerdown', e=>{
      if (this.blocked || this.drag!==null || (e.button!==2 && e.pointerType==='mouse')) return
      this.drag=e.pointerId
      this.lastX=e.clientX
      this.lastY=e.clientY
      canvas.setPointerCapture(e.pointerId)
    },options)
    canvas.addEventListener('pointermove', e=>{
      if (e.pointerId!==this.drag || this.blocked) return
      const scale=.005*this.sensitivity
      this.cameraRevision++
      this.yaw -= (e.clientX-this.lastX)*scale
      this.pitch = Math.max(.02,Math.min(1.24,this.pitch+(e.clientY-this.lastY)*scale))
      this.lastX=e.clientX
      this.lastY=e.clientY
    },options)
    canvas.addEventListener('lostpointercapture', e=>{
      if(e.pointerId===this.drag) this.drag=null
    },options)
    canvas.addEventListener('wheel',e=>{
      if (this.blocked || e.ctrlKey) return
      e.preventDefault()
      this.cameraRevision++
      this.zoom=Math.max(2.1,Math.min(9,this.zoom+Math.sign(e.deltaY)*.45))
    },{...options,passive:false})
  }
  dispose(){this.clear();this.listener.abort()}
}
