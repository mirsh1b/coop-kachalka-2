import {createHash} from 'node:crypto'
import {describe,it,expect} from 'vitest'
import * as T from 'three'
import {createWorld} from '../../src/world/index'
import {disposeObject,Form} from '../../src/world/art'
import {makeLift} from '../../src/world/lift'
import {epicLift,heldLiftSize,shelfOffset} from '../../src/world/lift-scale'
import {deepLift} from '../../src/world/deep-lift'
import {createWeightVisual} from '../../src/world/load-appearance'
import {weightOptions} from '../../shared/rpg/loadout'
import {layout,stage,arenaWalkRadius,constrainArenaXZ} from '../../shared/world/layout'
import {createRoomProgress,createPlayerProgress,LIFTABLES,ZONES} from '../../shared/rpg'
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
  it('bakes exact-sized batches, keeps dark colours and does not wrap large indices',()=>{
    const b=new Form()
    for(let i=0;i<2800;i++)b.box(i,0,0,.7,1,.6,0x14182f)
    const mesh=b.mesh(),g=mesh.geometry,p=g.getAttribute('position'),n=g.getAttribute('normal')
    const c=g.getAttribute('color')
    expect(p.count).toBe(67200)
    expect(g.index?.array).toBeInstanceOf(Uint32Array)
    expect(g.index?.getX(g.index.count-1)).toBeGreaterThan(65535)
    expect(n.count).toBe(p.count)
    expect(new T.Vector3().fromBufferAttribute(n,0).length()).toBeCloseTo(1,4)
    expect(new T.Color(c.getX(0),c.getY(0),c.getZ(0)).getHex()).toBe(0x14182f)
    const other=b.box(0,0,0,1,1,1,0xffffff).mesh(false,false)
    expect(other.geometry.getAttribute('position').count).toBe(24)
    expect(other.geometry.index?.array).toBeInstanceOf(Uint16Array)
    expect(p.count).toBe(67200)
    disposeObject(mesh)
    disposeObject(other)
  })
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
      const b=new T.Box3().setFromObject(n,true)
      if(deepLift(z.challenge))expect(b.max.z).toBeLessThan(-40)
      else expect(b.min.y).toBeGreaterThan(.85)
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
  it('suspends Earth above the prompt, seats it on the rail and switches the finale by shared phase',()=>{
    const scene=new T.Scene(),room=state(),w=createWorld(scene,12,layout(12))
    room.now=1800000000000
    const earth=scene.getObjectByName('Предмет 60')!
    const field=scene.getObjectByName('Поле левитации')!
    const halo=scene.getObjectByName('Солнечный венец')!
    w.update(1,20,room)
    expect(earth.position.z).toBeLessThan(-130)
    expect(new T.Box3().setFromObject(earth,true).getSize(new T.Vector3()).x).toBeGreaterThan(91)
    const restY=earth.position.y
    expect([field.visible,halo.visible]).toEqual([true,false])
    const actionState=room.coop=action(12,60,'earth')
    actionState.phase='countdown'
    w.update(1,21,room)
    const deck=scene.getObjectByName('Несущая платформа')!
    expect(deck.visible).toBe(true)
    expect(deck.position.y).toBeCloseTo(.78+epicLift(60)!.activeDeck-.13,2)
    expect(earth.position.y).toBeGreaterThan(restY+4.4)
    expect(scene.getObjectByName('Луч передачи опоры')?.visible).toBe(true)
    expect([field.visible,halo.visible]).toEqual([false,false])
    actionState.phase='divine'
    actionState.progress=.68
    w.update(1,22,room)
    expect(halo.visible).toBe(true)
    actionState.phase='won'
    actionState.progress=1
    w.update(1,23,room)
    expect(earth.position.y).toBeGreaterThan(restY+12.4)
    expect(halo.visible).toBe(true)
    w.settings({quality:'low',sensitivity:1,effects:false,shake:false,music:0,sfx:0})
    w.update(.033,23.033,room)
    expect(halo.visible).toBe(false)
    expect(earth.visible).toBe(true)
    w.dispose()
  })
  it('fits late showcase states in the unchanged arena, keeps cargo and athletes distinct and matches held silhouettes',()=>{
    for(const z of ZONES.filter(z=>epicLift(z.challenge))){
      const id=z.challenge, spec=epicLift(id)!, anchors=layout(z.id)
      const scene=new T.Scene(), room=state(), w=createWorld(scene,z.id,anchors,room)
      const body=scene.getObjectByName('Предмет '+id)!
      w.update(1,20,room)
      const scale=body.scale.clone()
      const box=new T.Box3()
      box.setFromObject(body,true)
      const deep=deepLift(id)
      if(deep)expect(box.max.z).toBeLessThan(-40)
      else expect(box.min.y).toBeGreaterThan(2.37)
      expect(Math.max(...box.getSize(new T.Vector3()).toArray())).toBeGreaterThan(6.6)
      const c=room.coop=action(z.id,id,id===60?'earth':'lift')
      for(const progress of [0,.5,1]){
        c.progress=progress
        w.update(1,23+progress,room)
        expect(body.scale.toArray()).toEqual(scale.toArray())
        box.setFromObject(body,true)
        if(deep){
          expect(box.min.z).toBeGreaterThan(-222)
          expect(box.max.z).toBeLessThan(-40)
          expect(body.position.y).toBeCloseTo(deep.restY+(.78+1.25*progress)*deep.riseScale,1)
        }else{
          expect(box.min.z).toBeGreaterThan(-11.45)
          expect(box.max.z).toBeLessThan(9)
          expect(box.min.x).toBeGreaterThan(-11)
          expect(box.max.x).toBeLessThan(11)
          expect(box.max.z<=stage.z-.40||box.min.y>2.39, 'zone '+z.id+', progress '+progress).toBe(true)
        }
        const top=scene.getObjectByName('Несущая платформа')!
        expect(top.visible).toBe(true)
        if(!deep)expect(body.position.y-body.userData.halfHeight-top.position.y).toBeCloseTo(.13,3)
      }
      for(const a of anchors.filter(a=>a.kind==='lift')){
        const id=Number(a.id), shelf=scene.getObjectsByProperty('name','Предмет '+id).find(n=>n.position.x===a.x&&n.position.z===a.z+shelfOffset(id))!
        const prop=makeLift(id,heldLiftSize(id))
        expect(shelf.scale.toArray()).toEqual(prop.scale.toArray())
        expect(shelf.rotation.y).toBe(0)
        disposeObject(prop)
      }
      w.dispose()
    }
  })
  it('reflects gym weights by actor and per station, with one stable batch while stepping plates',()=>{
    const scene=new T.Scene(), zone=3, room=state(), anchors=layout(zone)
    type Weighted=RoomState['players'][number]&{weightStation:number;stationWeights:Record<number,number>}
    const makePlayer=(id:string,label:string,station:number,kg:number)=>{
      return {...createPlayerProgress(), id,name:label,online:true,ready:true,zone,anim:'idle',pos:{x:0,y:0,z:0},yaw:0,
        weightStation:station,stationWeights:{[station]:kg}} as Weighted
    }
    const a=makePlayer('a','Тест А',4,13.5),b=makePlayer('b','Тест Б',6,52.3)
    room.players=[a,b]
    const wa=weightOptions(a,4,room.world).options, wb=weightOptions(b,6,room.world).options, wc=weightOptions(b,4,room.world).options
    a.stationWeights[4]=wa[0]!.kg; b.stationWeights[6]=wb[1]!.kg
    const w=createWorld(scene,zone,anchors,room)
    w.update(1,1,room,null,a.id)
    const at=(id:number)=>scene.getObjectByName('Настройка тренажёра '+id)!
    const dial=(id:number)=>at(id).getObjectByName('Рабочая нагрузка • dial')!
    expect(dial(4).userData).toEqual({kg:wa[0]!.kg,owner:a.name})
    expect(dial(6).userData).toEqual({kg:wb[1]!.kg,owner:b.name})
    const bar=at(4).getObjectByName('Подвижные диски и секции нагрузки') as T.InstancedMesh
    const initial=Array.from(bar.instanceMatrix.array)
    a.stationWeights[4]=wa[3]!.kg
    w.update(.18,1.18,room,null,a.id)
    expect(dial(4).userData.kg).toBe(wa[3]!.kg)
    expect(at(4).getObjectByName('Подвижные диски и секции нагрузки')).toBe(bar)
    expect(Array.from(bar.instanceMatrix.array)).not.toEqual(initial)
    expect(dial(6).userData.kg).toBe(wb[1]!.kg)
    b.weightStation=4;b.stationWeights[4]=wc[2]!.kg
    w.update(.14,1.32,room,null,b.id)
    expect(dial(4).userData).toEqual({kg:wc[2]!.kg,owner:b.name})
    w.update(.15,1.47,room,null,a.id)
    expect(dial(4).userData).toEqual({kg:wa[3]!.kg,owner:a.name})
    w.dispose()
    expect(scene.children).toHaveLength(0)
    const hand=createWeightVisual('hand',{side:1,label:false})
    hand.update(8,12,.1)
    expect((hand.root.children[0] as T.InstancedMesh).count).toBe(4)
    hand.dispose()
  })
  it('packs more visible mass without clipping the shaft when the selected weight passes seven plates',()=>{
    const bar=createWeightVisual('bar',{label:false,start:.639,radius:.214})
    const inst=bar.root.children[0] as T.InstancedMesh
    const basis={base:10,step:5}
    bar.update(45,180,.2,0,'',basis)
    const v45=Array.from(inst.instanceMatrix.array)
    bar.update(50,180,1,0,'',basis)
    const v50=Array.from(inst.instanceMatrix.array)
    bar.update(55,180,1,0,'',basis)
    const v55=Array.from(inst.instanceMatrix.array)
    expect(v45).not.toEqual(v50)
    expect(v50).not.toEqual(v55)
    expect(bar.root.userData.kg).toBe(55)
    for(let i=0;i<inst.count;i++)expect(Math.abs(v55[i*16+12])).toBeLessThan(1.02)
    bar.dispose()
  })
  it('keeps the original square and gives both late promenades supported outer ring space',()=>{
    for(const zone of [1,9,10])expect(constrainArenaXZ({x:28,z:-18},zone)).toEqual({x:11,z:-11})
    for(const zone of [11,12]){
      const r=arenaWalkRadius(zone),scene=new T.Scene(),room=state()
      const anchors=layout(zone),w=createWorld(scene,zone,anchors,room)
      const ray=new T.Raycaster()
      const down=new T.Vector3(0,-1,0)
      w.update(1,1,room);scene.updateMatrixWorld(true)
      expect(r).toBeGreaterThan(Math.sqrt(242))
      expect(constrainArenaXZ({x:-11,z:11},zone)).toEqual({x:-11,z:11})
      for(let i=0;i<144;i++){
        const a=i/144*Math.PI*2
        const c=constrainArenaXZ({x:25*Math.cos(a),z:25*Math.sin(a)},zone)
        expect(Math.hypot(c.x,c.z)).toBeCloseTo(r,4)
        ray.set(new T.Vector3(c.x,.43,c.z),down)
        const hit=ray.intersectObjects(scene.children,true)[0]
        expect(hit?.point.y).toBeGreaterThan(-.10)
        expect(hit?.point.y).toBeLessThan(.087)
      }
      // The centre-to-entrance run is still on the same six-metre rail.
      expect(anchors.find(a=>a.kind==='coop')).toMatchObject({x:stage.x,z:stage.z})
      const approaching=anchors.find(a=>a.kind==='portal')!
      expect(approaching.z).toBe(-9)
      w.dispose()
    }
  })
  it('stages the contest crate and trolley even in the home gym, restoring the zone goal after each event',()=>{
    for(const zone of [0,1,7,12]){
      const scene=new T.Scene(),room=state(),w=createWorld(scene,zone,layout(zone))
      const id=ZONES.find(z=>z.id===zone)?.challenge
      for(const kind of ['carry','push'] as const){
        const name=kind==='carry'?'Турнирный груз':'Платформа для толкания'
        const c=room.coop=action(zone,0,kind)
        c.contestId=kind==='carry'?4:5
        w.update(1,1,room)
        if(id)expect(scene.getObjectByName('Предмет '+id)).toBeUndefined()
        const prop=scene.getObjectByName(name)!
        const start=prop.position.clone()
        c.progress=1
        w.update(1,2,room)
        expect(prop.position.z-start.z).toBeCloseTo(6,2)
        expect(new T.Box3().setFromObject(prop).min.y).toBeGreaterThan(-.01)
        room.coop=null
        w.update(1,3,room)
        expect(scene.getObjectByName(name)).toBeUndefined()
        if(id)expect(scene.getObjectByName('Предмет '+id)).toBeDefined()
      }
      w.dispose()
    }
  })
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
  it('removes only the remote lifter’s shelf copy until the confirmed effort expires',()=>{
    const zone=1,scene=new T.Scene(),room=state(),w=createWorld(scene,zone,layout(zone))
    const p:RoomState['players'][number]={...createPlayerProgress(),id:'remote',name:'Атлет',ready:true,online:true,
      zone,pos:{x:0,y:0,z:0},yaw:0,anim:'idle',look:{skin:'#c99970',hair:'#503218',shirt:'#3c64da',shoes:'#eff4f9',style:0,face:0,accessory:0}}
    room.players.push(p); const held=scene.getObjectByName('Предмет 2')!, other=scene.getObjectByName('Предмет 1')!
    try {
      p.liftAttempt={objectId:2,taps:1,target:22,startedAt:1000,expiresAt:4200,lastTapAt:1000}
      w.update(.016,1,room,null); expect([held.visible,other.visible]).toEqual([false,true])
      p.zone=2; w.update(.016,1.016,room,null); expect(held.visible).toBe(true)
      p.zone=1; room.now=4200; w.update(.016,4.2,room,null); expect(held.visible).toBe(true)
      p.liftAttempt=null; room.now=1500; w.update(.016,1.5,room,null); expect(held.visible).toBe(true)
    } finally {w.dispose()}
  })
  it('keeps background traffic off the playable arena on first low-quality entry',()=>{
    const scene=new T.Scene(),room=state(),w=createWorld(scene,9,layout(9))
    w.settings({quality:'low',sensitivity:1,effects:false,shake:false,music:0,sfx:0})
    w.update(.016,.016,room)
    const roads:T.Object3D[]=[]
    scene.traverse(n=>{if(n.name==='Уличный поток')roads.push(n)})
    expect(roads).toHaveLength(4)
    const playable=new T.Box3(new T.Vector3(-11,0,-11),new T.Vector3(11,5,11))
    const points=roads.map(o=>o.position.clone())
    for(const obj of roads)expect(new T.Box3().setFromObject(obj).intersectsBox(playable)).toBe(false)
    w.update(.05,19,room)
    roads.forEach((road,i)=>expect(road.position.equals(points[i])).toBe(true))
    w.settings({quality:'high',sensitivity:1,effects:true,shake:false,music:0,sfx:0})
    w.update(.05,20,room)
    roads.forEach((road,i)=>expect(road.position.equals(points[i])).toBe(false))
    w.dispose()
  })
  it('enters an upgraded team gym directly without rebuilding on the first update',()=>{
    const scene=new T.Scene(),room=state()
    room.world.gymLevel=10
    const w=createWorld(scene,0,layout(0),room)
    const shell=scene.children[0]
    expect(scene.getObjectByName('Снаряд на стойке 4')).toBeDefined()
    w.update(.016,.016,room)
    expect(scene.children[0]).toBe(shell)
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
