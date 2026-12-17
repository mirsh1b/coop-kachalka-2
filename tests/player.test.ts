import { describe, expect, it } from 'vitest'
import { PerspectiveCamera, Scene, Vector3, type InstancedMesh } from 'three'
import { Field, Link } from '../src/player/effects'
import { createPlayerProgress, createRoomProgress, pushSpeed, ZONES } from '../shared/rpg'
import type { PlayerState, RoomState } from '../shared/types'
import { Avatar, novice } from '../src/player/avatar'
import { boom, Orbit } from '../src/player/camera'
import { layout, scenery } from '../shared/world/layout'
import { Contact } from '../src/player/contact'
import { Companion } from '../src/player/companion'
import { Props } from '../src/player/props'
import type { Controls } from '../src/player/controls'
import { Movement, nearest, slide, railSpeed } from '../src/player/movement'
import { joint, neutral } from '../src/player/pose'

const look={skin:'#f9a667',hair:'#392336',shirt:'#7434ef',shoes:'#faf7e6',style:0,face:0,accessory:0}
const titan={arms:1,legs:1,chest:1,back:1,mass:1}
function mockInput(){
  return {x:0,z:0,yaw:0,sprint:false,blocked:false,gesture:'',jump:false} as Controls
}
describe('player movement and camera',()=>{
  it('respects direction, normalizes diagonals, blocks movement and lands at every frame rate',()=>{
    for(const hz of [15,30,60,144]){
      const motor=new Movement()
      const keys=mockInput()
      Object.assign(keys,{x:1,z:1,sprint:true,jump:true})
      let peak=0
      for(let j=0;j<hz;j++){
        motor.update(1/hz,keys,[],false,1)
        peak=Math.max(peak,motor.pos.y)
      }
      expect(peak).toBeGreaterThan(1)
      expect(peak).toBeLessThan(1.16)
      expect(motor.pos.y).toBe(0)
      expect(motor.pos.length()).toBeGreaterThan(6.3)
      expect(motor.pos.length()).toBeLessThan(6.8)
      expect(motor.pos.x).toBeCloseTo(-motor.pos.z)
      const prev=motor.pos.clone()
      keys.blocked=true
      motor.update(1/hz,keys,[],false,1)
      expect(motor.pos.equals(prev)).toBe(true)
      Object.assign(keys,{blocked:false,x:0,z:1,yaw:Math.PI*.5})
      for(let j=0;j<hz;j++)motor.update(1/hz,keys,[],false,1)
      expect(motor.pos.x).toBeLessThan(prev.x)
      expect(motor.pos.z).toBeCloseTo(prev.z)
    }
  })
  it('does not send a drifting idle position after the last input',()=>{
    for(const hz of [18,60,144]){
      const keys=mockInput()
      const motor=new Movement()
      Object.assign(keys,{z:1,yaw:.91})
      for(let i=0;i<12;i++)motor.update(1/hz,keys,[],false,1)
      Object.assign(keys,{z:0})
      for(let i=0;i<hz&&motor.anim!=='idle';i++)motor.update(1/hz,keys,[],false,1)
      expect(motor.anim).toBe('idle')
      const parked=motor.pos.clone()
      for(let i=0;i<hz;i++)motor.update(1/hz,keys,[],false,1)
      expect(motor.pos.equals(parked)).toBe(true)
    }
  })
  it('advances inward-facing partners to the rail end with W regardless of camera',()=>{
    for(const slot of [0,1]){
      const motor=new Movement()
      const keys=mockInput()
      Object.assign(keys,{x:1,z:1,yaw:Math.PI/2})
      motor.reset(0,0,-2,0)
      for(let j=0;j<90;j++)motor.onRail(.02,keys,slot,-2,4,4.2)
      expect(motor.pos.z).toBe(4)
      expect(motor.pos.x).toBe(slot?1.2:-1.2)
      expect(motor.yaw).toBe(slot?-Math.PI/2:Math.PI/2)
      Object.assign(keys,{z:-1,blocked:true})
      motor.onRail(.1,keys,slot,-2,4,6.3)
      expect(motor.pos.z).toBe(4)
    }
  })
  it('uses the same team power for both push lanes but keeps individual carry speeds',()=>{
    const players=[.75,.25].map(share=>({...createPlayerProgress(),online:true,power:ZONES[2].required*share}))
    const room={players,world:createRoomProgress(),coop:{kind:'push',zone:3}} as RoomState
    const keys=mockInput()
    Object.assign(keys,{z:1})
    const speed=pushSpeed(room)
    for(const hz of [15,30,60,144]){
      for(const slot of [0,1]){
        const motor=new Movement()
        const personal=slot?1.5:1
        motor.reset(0,0,-2,0)
        let frames=0
        while(motor.pos.z<4&&frames<3*hz){
          motor.onRail(1/hz,keys,slot,-2,4,railSpeed(room,personal))
          frames++
        }
        expect(motor.pos.z).toBe(4)
        expect(Math.abs(frames/hz-6/speed)).toBeLessThanOrEqual(1/hz+1e-8)
      }
    }
    players[0].power*=3
    expect(railSpeed(room,1)).toBeGreaterThan(speed)
    room.coop!.kind='carry'
    expect(railSpeed(room,1)).toBeCloseTo(4.2)
    expect(railSpeed(room,1.5)).toBeCloseTo(6.3)
  })
  it('separates coincident colliders and selects edge distance, not just center',()=>{
    const p=new Vector3()
    const anchors=[{x:0,z:0,radius:1},{x:0,z:3,radius:.4}]
    slide(p,anchors)
    expect(p.z).toBeCloseTo(1.34)
    expect(nearest(p,anchors)).toBe(anchors[0])
    p.set(30,0,-12);slide(p,anchors)
    expect(p.toArray()).toEqual([11,0,-11])
    expect(nearest(p,anchors)).toBeNull()
  })
  it('separates decorative collision from interaction targets',()=>{
    for(const zone of [3,9]){
      const collision=scenery(zone)
      expect(collision.length).toBeGreaterThan(0)
      for(const fixture of collision){
        const body=new Vector3(fixture.x,0,fixture.z)
        slide(body,[fixture])
        expect(Math.hypot(body.x-fixture.x,body.z-fixture.z)).toBeGreaterThanOrEqual(fixture.radius+.339)
        expect(nearest(body,layout(zone))).not.toBe(fixture)
      }
    }
  })
  it('keeps camera inside the walls while passing the four corners',()=>{
    const camera=new Vector3()
    for(const x of [-11,11])for(const z of [-11,11])for(let i=0;i<36;i++){
      const target=new Vector3(x,1,z)
      boom(camera,target,i*Math.PI/18,.08,7,[])
      expect(Math.abs(camera.x)).toBeLessThan(11.56)
      expect(Math.abs(camera.z)).toBeLessThan(11.56)
      expect(camera.distanceTo(target)).toBeGreaterThan(1.65)
    }
  })
})

describe('presentation lifecycle',()=>{
  it('fades contact shadows on takeoff, suppresses the soles and frees geometry',()=>{
    const scene=new Scene()
    const shade=new Contact(scene)
    const actor=new Avatar()
    actor.draw(1,.4,neutral(),look,novice)
    shade.update(actor)
    const mesh=scene.children[0] as InstancedMesh
    const base=Array.isArray(mesh.material)?mesh.material[0]:mesh.material
    const grounded=base.opacity
    expect(mesh.count).toBe(3)
    expect(base.depthWrite).toBe(false)
    expect(grounded).toBeGreaterThan(.2)
    actor.root.position.y=1
    shade.update(actor)
    expect(base.opacity).toBeLessThan(grounded*.4)
    expect(mesh.count).toBe(1)
    expect(mesh.position.y).toBeLessThan(.03)
    actor.root.visible=false
    shade.update(actor)
    expect(mesh.visible).toBe(false)
    actor.dispose()
    shade.dispose()
    expect(scene.children).toHaveLength(0)
  })
  it('keeps the active athlete inside the camera at every station, including the second lane',()=>{
    const seen=new Set<number>()
    const props=new Props(new Scene())
    const body=new Vector3()
    const keys=mockInput()
    Object.assign(keys,{pitch:.4,zoom:5})
    for(let zone=0;zone<=12;zone++){
      const anchors=layout(zone)
      for(const fixture of anchors){
        if(fixture.kind!=='exercise'&&fixture.kind!=='lift')continue
        const camera=new PerspectiveCamera(52,16/9,.055,200)
        for(const actor of [0,1]){
          const cue=neutral()
          if(fixture.kind==='exercise'){
            cue.exercise=Number(fixture.id)
            seen.add(cue.exercise)
          }else cue.lift=Number(fixture.id)
          props.place(body,fixture,cue,actor,actor===1)
          const orbit=new Orbit(camera)
          orbit.follow(.02,keys,body,zone/12,anchors,false,fixture,0,false,0,undefined,false,0,props.pairCenter)
          camera.updateMatrixWorld()
          const target=body.clone()
          target.y+=[4,7,17].includes(cue.exercise)?.45:.94
          const center=target.project(camera)
          if(camera.position.distanceTo(body)<2||Math.abs(center.x)>.83||Math.abs(center.y)>.68||!Number.isFinite(center.z)){
            throw new Error('Station camera '+[zone,fixture.kind,fixture.id,actor,camera.position.distanceTo(body),center.x,center.y].join('/'))
          }
        }
      }
    }
    props.dispose()
    expect(seen.size).toBe(18)
  })
  it('shows both athletes above the progress bar throughout the final lift',()=>{
    const camera=new PerspectiveCamera(52,16/9,.055,200)
    const keys=mockInput()
    const orbit=new Orbit(camera)
    for(let i=0;i<=24;i++){
      const progress=i/24
      for(let j=0;j<12;j++)orbit.follow(1/60,keys,new Vector3(-1.2,0,-2),1,layout(12),true,undefined,60,false,0,undefined,false,progress)
      camera.updateMatrixWorld()
      for(const x of [-1.2,1.2]){
        const feet=new Vector3(x,0,-2).project(camera)
        expect(feet.y).toBeGreaterThan(-.41)
        expect(Math.abs(feet.x)).toBeLessThan(.5)
      }
      const top=new Vector3(0,5.45+progress*1.25,-4.04).project(camera)
      expect(top.y).toBeLessThan(.98)
    }
  })
  it('renders all twelve companions with one reusable rig and no leftover geometry',()=>{
    const scene=new Scene()
    const pet=new Companion(scene)
    const p={...createPlayerProgress()} as PlayerState
    const base=new Vector3(1,0,1)
    for(let n=1;n<=12;n++){
      p.pet='pet'+n
      p.pets[p.pet]=1e6
      for(let i=0;i<5;i++){
        base.x+=.04
        pet.update(.05,i/5,p,base,1,-1,[],false)
        expect(scene.children.length).toBe(1)
        const model=scene.children[0]
        expect(model.visible).toBe(true)
        for(const child of model.children){
          const mesh=child as InstancedMesh
          expect(mesh.count).toBeLessThanOrEqual(mesh.instanceMatrix.count)
          expect(mesh.instanceMatrix.array.every(Number.isFinite)).toBe(true)
        }
      }
    }
    pet.update(.1,2,p,base,1,-1,[],true)
    expect(scene.children[0].visible).toBe(false)
    pet.dispose()
    expect(scene.children).toHaveLength(0)
  })
})

describe('jointed procedural avatar',()=>{
  it('solves a bent arm to a fixed hand position',()=>{
    const base=new Vector3(),tip=new Vector3(.1,.45,.04)
    const elbow=joint(new Vector3(),base,tip,.31,1,0,0)
    expect(elbow.distanceTo(base)).toBeCloseTo(.31)
    expect(elbow.distanceTo(tip)).toBeCloseTo(.31)
  })
  it('can grow arms and legs independently without scaling the rig root',()=>{
    const render=(build:typeof novice)=>{
      const actor=new Avatar()
      actor.draw(1/60,0,neutral(),look,build)
      const arms=actor.pose.hands[1].x
      const legs=actor.pose.feet[1].x
      expect(actor.root.scale.x).toBe(1)
      actor.dispose()
      return {arms,legs}
    }
    const a=render(novice),b=render({...novice,arms:1}),c=render({...novice,legs:1})
    expect(b.arms).toBeGreaterThan(a.arms)
    expect(b.legs).toBe(a.legs)
    expect(c.arms).toBe(a.arms)
    expect(c.legs).toBeGreaterThan(a.legs)
  })
  it('places each grip exactly on the bar, dip rails and shared handles',()=>{
    const actor=new Avatar()
    const c=neutral()
    for(const frame of [0,.5,1]){
      c.phase=frame
      c.coop=-1
      for(const id of [8,9,11]){
        c.exercise=id
        actor.draw(1,1,c,look,titan)
        const [left,right]=actor.pose.hands
        expect(left.x).toBeCloseTo(-right.x,5)
        expect(right.x).toBeCloseTo(id===8?.41:id===9?.38:.278,4)
        expect(left.y).toBeCloseTo(id===8?2.24:id===9?1.28:1.13,4)
      }
      c.exercise=0
      c.coop=frame
      actor.draw(1,1,c,look,titan)
      const grip=actor.pose.hands[0]
      expect(grip.y).toBeCloseTo(.78+1.25*frame,4)
      expect(1.2-grip.z).toBeCloseTo(.62,4)
    }
    actor.dispose()
  })
  it('reuses bounded effect batches, including divine sync, and disposes them',()=>{
    const scene=new Scene()
    const field=new Field(scene), link=new Link(scene)
    const p={...createPlayerProgress(),level:100} as PlayerState
    const room={now:1,world:{...createRoomProgress(),unionUntil:30000}} as RoomState
    const pos=new Vector3(),other=new Vector3(3,0,1)
    for(let i=0;i<120;i++){
      pos.x+=.014
      field.update(i/60,room,p,pos,{aura:'#f06534',trail:'#9534ef'},true)
      link.update(i/60,pos,other,true)
    }
    expect(scene.children.length).toBe(2)
    for(const object of scene.children){
      const mesh=object as InstancedMesh
      expect(mesh.count).toBeLessThanOrEqual(mesh.instanceMatrix.count)
      expect(mesh.instanceMatrix.array.every(Number.isFinite)).toBe(true)
    }
    field.dispose();link.dispose()
    expect(scene.children).toHaveLength(0)
  })
  it('emits finite transforms in fixed-size buffers and releases all meshes',()=>{
    const actor=new Avatar()
    const cue=neutral()
    for(const build of [novice,titan])for(let exercise=0;exercise<=18;exercise++){
      cue.exercise=exercise
      for(let i=0;i<=6;i++){
        cue.phase=i/6
        actor.draw(.1,i*.1,cue,{...look,style:i%5,face:i%3,accessory:i%4},build)
        for(const child of actor.root.children){
          const mesh=child as InstancedMesh
          if(mesh.count>mesh.instanceMatrix.count || !mesh.instanceMatrix.array.every(Number.isFinite)){
            throw new Error('Bad geometry at exercise '+exercise+' phase '+cue.phase)
          }
        }
      }
    }
    actor.dispose()
    expect(actor.root.children).toHaveLength(0)
  })
})
