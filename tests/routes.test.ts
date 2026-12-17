import { describe, it, expect } from 'vitest'
import { Vector3 } from 'three'
import { EXERCISES, LIFTABLES, HOME, ZONES, createRoomProgress, createPlayerProgress } from '../shared/rpg'
import { layout, scenery } from '../shared/world/layout'
import { nearest,slide } from '../src/player/movement'
import { validateDistance, defaultLook, position } from '../server/input'
import type { Anchor, GameAction, RoomState } from '../shared/types'

/** Grid flood on the actual colliders, followed by the same nearest-prompt and server gates players use.
 * Verifying catalog length alone would miss scenery with no usable interaction point. */
function prompts(anchors:Anchor[],slot:number,colliders:Parameters<typeof slide>[1]) {
  const spawn=position(slot)
  const steps=4,width=11*2*steps+1
  const p=new Vector3()
  const index=(x:number,z:number)=>(x+11)*steps+(z+11)*steps*width
  const queue=[index(spawn.x,spawn.z)], reached=new Uint8Array(width*width)
  const found=new Map<Anchor,Vector3>()
  for(let head=0;head<queue.length && found.size<anchors.length;head++){
    const i=queue[head]
    if(reached[i]) continue
    reached[i]=1
    const a=i%width,b=Math.floor(i/width)
    const x=a/steps-11,z=b/steps-11
    p.set(x,0,z)
    slide(p,colliders)
    if(Math.abs(p.x-x)+Math.abs(p.z-z)>1e-6) continue
    const near=nearest(p,anchors)
    if(near && !found.has(near)) found.set(near,p.clone())
    if(a>0)queue.push(i-1)
    if(a<width-1)queue.push(i+1)
    if(b>0)queue.push(i-width)
    if(b<width-1)queue.push(i+width)
  }
  return found
}

function command(a:Anchor):GameAction|undefined {
  switch(a.kind){
    case 'exercise':return {type:'train',exerciseId:Number(a.id)}
    case 'coop':return {type:'invite',objectId:Number(a.id)}
    case 'lift':return {type:'lift',objectId:Number(a.id)}
    case 'rest':return {type:'rest'}
  }
}

describe('World, controller and server share one set of interaction points',()=>{
  it('every item and exercise is placed, not just listed',()=>{
    const props=ZONES.flatMap(z=>layout(z.id))
    const ids=(...kinds:string[]) => new Set(props.filter(a=>kinds.includes(a.kind)).map(a=>Number(a.id)))
    expect(ids('lift','coop')).toEqual(new Set(LIFTABLES.map(a=>a.id)))
    expect(ids('exercise')).toEqual(new Set(EXERCISES.map(a=>a.id)))
    expect(ids('coop')).toEqual(new Set(ZONES.map(z=>z.challenge)))
    expect(ids('lift','coop').size).toBe(60)
    expect(ids('exercise').size).toBe(18)
    expect(ids('coop').size).toBe(12)
  })
  for(const z of [...ZONES,HOME]){
    it('can walk to all prompts from either spawn • zone '+z.id,()=>{
      const anchors=layout(z.id)
      const colliders=[...anchors,...scenery(z.id)]
      const room:RoomState={
        code:'ROUTES',players:[0,1].map(i=>({
          ...createPlayerProgress(), id:String(i), name:'Атлет '+i, pos:position(i), zone:z.id,
          yaw:Math.PI, anim:'idle', ready:true, online:true, look:defaultLook(i)
        })),
        world:createRoomProgress(), coop:null, tick:1,started:true, now:10,
      }
      room.world.unlocked=12
      room.world.gymLevel=10
      expect(anchors.filter(a=>a.kind==='exercise').map(a=>Number(a.id))).toEqual(z.exercises)
      for(const slot of [0,1]){
        const found=prompts(anchors,slot,colliders)
        expect(anchors.filter(p=>!found.has(p)).map(p=>p.label)).toEqual([])
        for(const [a,pos] of found){
          const act=command(a)
          if(!act) continue
          const player=room.players[slot]
          player.pos={x:pos.x,y:0,z:pos.z}
          expect(validateDistance(room,player,act),a.label).toBeUndefined()
        }
      }
    })
  }
})
