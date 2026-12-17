/** Test-only tour. Combines the real display, player rig and world with deterministic profiles. */
import { Scene } from 'three'
import { createPlayers } from '../../src/player'
import { createWorld } from '../../src/world'
import { gameContext } from '../../src/core/graphics'
import { makeDisplay } from '../../src/core/display'
import { layout } from '../../shared/world/layout'
import { createPlayerProgress, createRoomProgress } from '../../shared/rpg'
import type { Appearance, RoomState, GameSettings } from '../../shared/types'
import { applyRoomFixture } from '../game/fixture'

async function tour() {
  const view = document.querySelector<HTMLCanvasElement>('#game')!
  const context=gameContext(view)
  if(!context) throw new Error('Включите поддержку WebGL 2')
  const display = makeDisplay(view,context)
  const {renderer,camera} = display
  const gl=renderer.getContext()
  const next=()=>new Promise<void>(resolve => requestAnimationFrame(()=>resolve()))
  const roomTemplate:RoomState={
    code:'CHECKS', started:true, now:Date.now(), tick:1, coop:null, world:createRoomProgress(),
    players:['a','b'].map((id,i)=>{
      const look:Appearance={skin:i?'#6c401e':'#c99970',hair:'#503218',shirt:i?'#df8120':'#3c64da',shoes:'#eff4f9',style:i,face:0,accessory:0}
      return {...createPlayerProgress(), id, name:'Атлет '+id, online:true, ready:true, anim:'idle', zone:1, look, yaw:Math.PI, pos:{x:i?1:-1,y:0,z:4}}
    })
  }
  const log = []
  for (const quality of ['low','high','low','high'] as const) {
    const settings:GameSettings={quality,sensitivity:1,effects:quality!=='low',shake:false,sfx:0,music:0}
    display.apply(settings)
    for (const zone of [1,2,3,4,5,6,7,8,9,10,11,12,0]) {
      const room=structuredClone(roomTemplate)
      const scene=new Scene()
      const start=performance.now()
      applyRoomFixture(room,zone||12)
      for (const p of room.players) p.zone=zone
      const world=createWorld(scene,zone,layout(zone),room)
      const players=createPlayers(scene,camera,view,'a',{move(){},interact(){},nearby(){}})
      world.settings(settings); players.settings(settings)
      const setup=performance.now()-start
      for(let f=0;f<3;f++) {
        await next()
        players.update(1/60,f/60,room,true)
        world.update(1/60,f/60,room)
        display.render(scene,1/60)
      }
      const {geometries,textures}=renderer.info.memory
      const {triangles,calls}=renderer.info.render
      const error=gl.getError()
      players.dispose()
      world.dispose()
      scene.clear()
      display.purge()
      log.push({quality,zone,shaderCache:renderer.info.programs?.length ?? -1,setup:Math.round(setup),geometries,textures,triangles,calls,error,
        retained:[renderer.info.memory.geometries,renderer.info.memory.textures]})
    }
  }
  display.dispose()
  return log
}
Object.assign(window, {tour})
export type Sample = Awaited<ReturnType<typeof tour>>[number]
