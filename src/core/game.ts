import { Scene } from 'three'
import { Network } from '../network'
import { createUI } from '../ui'
import { createWorld } from '../world'
import { createPlayers, createPreview } from '../player'
import type { Appearance, GameSettings, RoomState } from '../../shared/types'
import { layout } from '../../shared/world/layout'
import { createRoomProgress } from '../../shared/rpg'
import { detailSettings } from './quality'
import { makeDisplay } from './display'
import { fail, ready, show } from './veil'

type Overlay = ReturnType<typeof createUI>
const rival: Appearance = {skin:'#975036', hair:'#27172c', shirt:'#24cabc', shoes:'#f1e4ff', style:2, face:1, accessory:1}

/** The network is the sole source of gameplay state. Menu actors only exist until a room is entered. */
export function start(canvas: HTMLCanvasElement, root: HTMLElement, context: WebGL2RenderingContext) {
  const view = makeDisplay(canvas,context)
  const { camera } = view
  const demo:RoomState = {code:'', players:[], world:createRoomProgress(), coop:null, tick:0, now:0, started:false}
  let selfId = '', room:RoomState|null = null
  let look: Appearance
  let settings: GameSettings
  let ui: Overlay
  let scene = new Scene()
  let world: ReturnType<typeof createWorld>|undefined
  let players: ReturnType<typeof createPlayers>|undefined
  let preview: ReturnType<typeof createPreview>|undefined
  let activeZone=-1, activeId='', connected=false, closed=false
  let dirty = false
  let first = true, fromLoss = false
  let elapsed=0, previous=0, frameId=0
  let latestHUD=0
  // A lost canvas leaves the socket alive. Keep the HUD and physical controls
  // inactive until the first complete frame from the restored context.
  const inputGate=new AbortController()
  canvas.addEventListener('webglcontextlost',()=>{
    fromLoss=true
    root.inert=canvas.inert=true
  },{signal:inputGate.signal})
  window.addEventListener('keydown',event=>{
    if(!fromLoss || event.ctrlKey || event.altKey || event.metaKey) return
    // Do not swallow reload, browser shortcuts, or keyboard access to the retry control.
    if(event.code.startsWith('Key') || (event.code==='Space' && event.target!==document.getElementById('reload'))) {
      event.stopPropagation()
    }
  },{capture:true,signal:inputGate.signal})
  const net = new Network({
    reset() { players?.reset() },
    state(next,id) {
      room=next
      selfId=id
      dirty=true
    },
    status(on,ping) { connected=on; ui.ping(on?ping:-1) },
    notice(message,error) { ui.status(message,error) },
    events(events) { ui.events(events) },
    left() {
      room=null
      selfId=''
      dirty=false
      ui.leave()
    },
  })

  function configure(next: GameSettings) {
    settings=detailSettings(next)
    view.apply(settings)
    world?.settings(settings)
    players?.settings(settings)
  }

  ui=createUI(root,{
    create:(name,appearance)=>net.create(name,appearance),
    join:(name,code,appearance)=>net.join(code,name,appearance),
    hasSave:()=>net.canResume,
    inviteCode:()=>net.inviteCode,
    inviteURL:()=>net.inviteURL,
    ready:value=>net.ready(value),
    resume:()=>net.resume(),
    leave:()=>net.leave(),
    settings:configure,
    preview:value=>{look=value},
    look:value=>net.look(value),
    input:(x,z,jump)=>players?.input(x,z,jump),
    action:action=>net.action(action),
  })
  ui.ping(-1)

  function clearActors() {
    preview?.dispose()
    players?.dispose()
    players=undefined
    preview=undefined
    camera.clearViewOffset()
    camera.fov=52
    camera.updateProjectionMatrix()
    ui.nearby(null)
  }

  function switchTo(zone:number) {
    clearActors()
    if (zone!==activeZone) {
      world?.dispose()
      scene.clear()
      scene = new Scene()
      view.purge()
      world=createWorld(scene,zone,layout(zone),room)
      world.settings(settings)
      activeZone=zone
    }
    activeId=selfId
    if (selfId) {
      players = createPlayers(scene,camera,canvas,selfId,{
        move:({pos,yaw,anim})=>net.move(pos,yaw,anim),
        action:action=>net.action(action),
        interact:()=>ui.interact(),
        interactionBlocked:()=>closed||!connected||document.hidden||fromLoss||view.unavailable||ui.blocked(),
        training:()=>ui.training(),
        editing:()=>ui.editing(),
        nearby:anchor=>ui.nearby(anchor),
      })
      players.settings(settings)
    } else {
      preview=createPreview(scene,camera)
    }
  }

  function frame(t:number) {
    if (closed) return
    frameId=requestAnimationFrame(frame)
    if (view.unavailable || document.hidden) {
      previous=0
      fromLoss ||= view.unavailable
      return
    }
    const seconds = previous ? (t-previous)/1000 : 0
    const dt = Math.max(0, Math.min(.09, seconds))
    previous=t
    elapsed+=dt
    const zone=room?.players.find(p=>p.id===selfId)?.zone ?? 1
    try {
      const changed=zone!==activeZone || activeId!==selfId
      if (changed) {
        if (!first && zone!==activeZone) show('Переходим в другой зал…')
        switchTo(zone)
      }
      if (room && dirty && (changed || t-latestHUD>=50)) {
        ui.update(room,selfId)
        latestHUD=t
        dirty=false
      }
      if (room) players?.update(dt,elapsed,room,!connected || ui.blocked())
      else preview?.update(dt,elapsed,look,rival)
      world?.update(dt,elapsed,room ?? demo,room ? ui.training() : null,room ? selfId : undefined)
      view.render(scene, changed ? 0 : seconds)
      if (first || changed || fromLoss) {
        ready()
        first=false
        root.inert=canvas.inert=false
        fromLoss=false
      }
    } catch (error) {
      console.error(error)
      close()
      fail('Не удалось показать зал. Обновите страницу, чтобы восстановить игру.')
    }
  }

  function close() {
    if (closed) return
    closed=true
    inputGate.abort()
    root.inert=canvas.inert=false
    cancelAnimationFrame(frameId)
    net.destroy()
    clearActors()
    world?.dispose()
    ui.dispose()
    scene.clear()
    view.dispose()
  }
  frameId=requestAnimationFrame(frame)
  return close
}
