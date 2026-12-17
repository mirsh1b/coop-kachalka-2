import {createHash} from 'node:crypto'
import {describe,it,expect} from 'vitest'
import * as T from 'three'
import {createWorld} from '../../src/world/index'
import {disposeObject} from '../../src/world/art'
import {makeLift} from '../../src/world/lift'
import {layout,stage} from '../../shared/world/layout'
import {createRoomProgress,LIFTABLES,ZONES} from '../../shared/rpg'
import type {CoopActionState,RoomState} from '../../shared/types'

function state():RoomState {
  return {code:'WORLD',players:[],world:createRoomProgress(),coop:null,tick:1,now:1000,started:true}
}
function action(zone:number,objectId:number,kind:CoopActionState['kind']):CoopActionState {
  return {zone,objectId,kind,phase:'active',hostId:'a',startsAt:10,expiresAt:31000,progress:0,target:5,
    sync:0,reps:{a:1,b:1},lastRep:{a:20,b:20},contestId:0,scores:[],origins:{}}
}
function fingerprint(root:T.Object3D) {
  const sha=createHash('sha256')
  root.traverse(obj=>{
    if(!(obj instanceof T.Mesh))return
    const g=obj.geometry
    for(const key of ['position','color']) {
      const attr=g.getAttribute(key)
      if(attr)sha.update(new Uint8Array(attr.array.buffer,attr.array.byteOffset,attr.array.byteLength))
    }
  })
  return sha.digest('hex')
}

describe('procedural gym scenes',()=>{
  it('creates a finite, nonempty, distinct model for every registered object',()=>{
    const seen=new Set<string>()
    for(const item of LIFTABLES){
      const o=makeLift(item.model,2)
      const size=new T.Box3().setFromObject(o,true).getSize(new T.Vector3())
      expect(Math.min(size.x,size.y,size.z),item.name).toBeGreaterThan(.005)
      expect(Math.max(size.x,size.y,size.z),item.name).toBeLessThan(2.24)
      expect(o.userData.halfHeight,item.name).toBeGreaterThan(0)
      seen.add(fingerprint(o))
      disposeObject(o)
    }
    expect(seen.size).toBe(60)
  })
  it('travels through every gate, tracks the co-op path, releases all world-owned meshes',()=>{
    const scene=new T.Scene(), room=state(), seen=new Set<string>()
    for(const z of ZONES) {
      const w=createWorld(scene,z.id,layout(z.id))
      const n=scene.getObjectByName('Предмет '+z.challenge)!
      const carry=[16,15,34].includes(z.challenge)
      room.coop=action(z.id,z.challenge,carry?'carry':z.id===12?'earth':'lift')
      w.update(.5,0,room)
      const before=n.position.clone()
      room.coop.progress=1
      w.update(.5,.5,room)
      if(carry)expect(n.position.z-before.z).toBeCloseTo(stage.endZ-stage.z,1)
      else expect(n.position.y-before.y).toBeGreaterThan(1.13)
      expect(new T.Box3().setFromObject(n,true).min.y).toBeGreaterThan(.85)
      seen.add(fingerprint(scene))
      const buffers=new Set<T.BufferGeometry>(),mats=new Set<T.Material>()
      scene.traverse(item=>{
        if(item instanceof T.Mesh||item instanceof T.Points) {
          const g:T.BufferGeometry=item.geometry
          buffers.add(g)
          g.addEventListener('dispose',()=>buffers.delete(g))
          const materials:T.Material[]=Array.isArray(item.material)?item.material:[item.material]
          for(const material of materials){
            mats.add(material)
            material.addEventListener('dispose',()=>mats.delete(material))
          }
        }
      })
      w.dispose()
      expect([buffers.size,mats.size,scene.children.length]).toEqual([0,0,0])
      expect(scene.fog).toBeNull()
      expect(scene.background).toBeNull()
    }
    expect(seen.size).toBe(12)
  },12000)
  it('moves weights from the stand to the local player through pauses, without hiding other stations',()=>{
    const zone=ZONES.find(z=>z.exercises.includes(4))!
    const anchors=layout(zone.id)
    const scene=new T.Scene(),room=state(),w=createWorld(scene,zone.id,anchors)
    const bench=anchors.find(a=>a.kind==='exercise'&&a.id==='4')!
    const shelf=anchors.find(a=>a.kind==='lift')!
    const bar=scene.getObjectByName('Снаряд на стойке 4')!
    const item=scene.getObjectByName('Предмет '+shelf.id)!
    w.update(1,1,room,bench)
    expect([bar.visible,item.visible]).toEqual([false,true])
    room.now+=5000
    w.update(1,6,room,bench)
    expect(bar.visible).toBe(false)
    w.update(1,7,room,shelf)
    expect([bar.visible,item.visible]).toEqual([true,false])
    w.update(1,8,room,null)
    expect([bar.visible,item.visible]).toEqual([true,true])
    w.dispose()
  })
  it('rebuilds the home gym on an upgrade, not on normal ticks, preserving quality',()=>{
    const scene=new T.Scene(),room=state(),w=createWorld(scene,0,layout(0))
    w.settings({quality:'low',sensitivity:1,effects:false,shake:false,music:0,sfx:0})
    const snapshots=new Set<string>()
    for(let i=1;i<=10;i++) {
      room.world.gymLevel=i
      w.update(.016,i,room)
      expect(scene.children.length).toBe(1)
      const current=scene.children[0]
      w.update(.016,i+.016,room)
      expect(scene.children[0]).toBe(current)
      current.traverse(obj=>{if(obj instanceof T.DirectionalLight)expect(obj.castShadow).toBe(false)})
      snapshots.add(fingerprint(current))
    }
    expect(snapshots.size).toBe(10)
    room.coop=action(0,0,'push')
    w.update(.5,11,room)
    expect(scene.getObjectByName('Платформа для толкания')).toBeDefined()
    room.coop=null
    w.update(.5,12,room)
    expect(scene.getObjectByName('Платформа для толкания')).toBeUndefined()
    w.dispose()
    expect(scene.children.length).toBe(0)
  },8000)
})

