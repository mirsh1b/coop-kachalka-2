import * as T from 'three'

/** These are real world-space meshes, not a sky card. Put their full
 * circumference past the gameplay cell, with mag-rails coupling the motion
 * to the foreground grips. The entire body stays outside walkable bounds. */
export type DeepLift=Readonly<{
  magnification:number; distance:number; restY:number; riseScale:number;
}>
const orbits:Readonly<Record<number,DeepLift>>={
  56:{magnification:6.10,distance:68.7,restY:18.6,riseScale:4.32},
  60:{magnification:17.20,distance:144.50,restY:17.50,riseScale:8.20}
}
export const deepLift=(id:number):DeepLift|undefined=>orbits[id]

export function lightDeepCargo(cargo:T.Group){
  cargo.traverse(obj=>{
    if(!(obj instanceof T.Mesh))return
    const list=Array.isArray(obj.material)?obj.material:[obj.material]
    // Atmosphere never falls through the little local mist volume; turn
    // off the distant shadow without touching the stage's own fixtures.
    for(const material of list)if('fog' in material)material.fog=false
    obj.castShadow=false;obj.receiveShadow=false
  })
}

export function makeTether(){
  const root=new T.Group()
  root.name='Луч передачи опоры'
  root.visible=false
  const to=new T.Vector3(),from=new T.Vector3(),dir=new T.Vector3(),up=new T.Vector3(0,1,0)
  const coat=new T.CylinderGeometry(.56,.064,1,8,1,true)
  const core=new T.CylinderGeometry(.262,.031,1,8,1,true)
  const glow=new T.MeshBasicMaterial({color:0x34dce7,transparent:true,opacity:.27,depthWrite:false,side:T.DoubleSide,fog:false,blending:T.AdditiveBlending})
  const pulse=new T.MeshBasicMaterial({color:0xb8fcfb,transparent:true,opacity:.78,depthWrite:false,side:T.DoubleSide,fog:false,blending:T.AdditiveBlending})
  const beams=[-1,1].map(side=>{
    const actor=new T.Group(),shell=new T.Mesh(coat,glow),heart=new T.Mesh(core,pulse)
    actor.add(shell,heart);root.add(actor)
    return {side,actor,shell}
  })
  return {
    root,
    sync(show:boolean,x:number,y:number,z:number,target:T.Group,fx:boolean,strength:number){
      root.visible=show
      if(!show)return
      const r=target.userData.halfHeight
      for(const {side,actor,shell} of beams){
        from.set(x+side*.57,y+.018,z)
        // The beam lands on the visible near/lower quarter of the globe,
        // not an invisible endpoint below the horizon or behind the sphere.
        to.set(target.position.x+side*r*.215,target.position.y-r*.676,target.position.z+r*.687)
        dir.subVectors(to,from)
        const length=dir.length()
        if(length<.1){root.visible=false;return}
        actor.position.copy(from).lerp(to,.5)
        actor.quaternion.setFromUnitVectors(up,dir.multiplyScalar(1/length))
        actor.scale.set(1,length,1)
        shell.visible=fx
      }
      pulse.opacity=.64+strength*.26
      glow.opacity=.185+strength*.145
    }
  }
}
