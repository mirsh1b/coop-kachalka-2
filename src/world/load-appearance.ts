import * as T from 'three'
import {disposeObject,Form,chrome} from './art'

export type WeightKind='bar'|'stack'|'hand'|'dial'
interface WeightOptions { side?:-1|0|1;label?:boolean;start?:number;radius?:number }
export interface WeightBasis {base:number;step:number}
const format=new Intl.NumberFormat('ru-RU',{useGrouping:false,maximumFractionDigits:4})
const collarColors=[0x4a727b,0x457ba0,0x826493,0xc17b4b,0xa34b46,0xca9a49,0x9c6f55]
const stackTint=[0x6a9290,0x648f83,0x648a7b,0x719579,0x71977c,0x88996e,0x9f9e66,0xbe9a62]
const dummy=new T.Object3D()
const tint=new T.Color()
const platePalette=stackTint.map(hex=>new T.Color(hex))
const neutral=0x46525c
const active=0xf5c073

/** Tiny double-sided face etched into equipment, not another HUD widget. */
function makeDial(kind:WeightKind){
  if(typeof document==='undefined')return
  const cv=document.createElement('canvas')
  cv.width=256;cv.height=91
  const c=cv.getContext('2d')
  if(!c)return
  const map=new T.CanvasTexture(cv)
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=2
  map.addEventListener('dispose',()=>{cv.width=0;cv.height=0})
  const width=kind==='bar'?.427:kind==='hand'?.206:kind==='stack'?.415:.578
  const height=width*91/256
  const y=kind==='bar'?.237:kind==='hand'?.105:kind==='stack'?.922:0
  const z=kind==='bar'?.062:kind==='hand'?.04:kind==='stack'?.214:0
  const material=new T.MeshBasicMaterial({map})
  // Back face has its own UV winding, so the text is readable from the
  // second lane too. One mesh for both engraved faces; no extra draw for trim.
  const hw=width*.5, hh=height*.5,d=.013
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute([
    -hw,hh,d,hw,hh,d,-hw,-hh,d,hw,-hh,d,
    hw,hh,-d,-hw,hh,-d,hw,-hh,-d,-hw,-hh,-d
  ],3))
  geo.setAttribute('uv',new T.Float32BufferAttribute([0,1,1,1,0,0,1,0,0,1,1,1,0,0,1,0],2))
  geo.setIndex([0,2,1,2,3,1,4,6,5,6,7,5])
  const root=new T.Mesh(geo,material)
  root.position.set(kind==='stack'?-.522:0,y,z)
  root.rotation.x=-.14
  root.name='Вес • табличка на оборудовании'
  let prev=''
  return {root,update(kg:number,owner=''){
    const value=format.format(kg), key=value+'|'+owner
    if(key===prev)return
    prev=key
    c.fillStyle='#192725';c.fillRect(0,0,256,91)
    c.fillStyle='#4b615c';c.fillRect(1,1,254,89)
    c.fillStyle='#10231d';c.fillRect(5,5,246,81)
    c.fillStyle='#b8a47a';c.fillRect(8,72,240,2)
    c.fillStyle='#d9edbd';c.fillRect(12,13,7,9);c.fillRect(237,13,7,9)
    c.font='700 54px monospace';c.textBaseline='middle';c.textAlign='center'
    c.fillText(value+' кг',128,owner?36:43,218)
    if(owner){c.font='600 17px sans-serif';c.fillStyle='#beccab';c.fillText(owner,128,64,191)}
    map.needsUpdate=true
  }}
}

/** No second shaft is created: the visible loads can attach to exactly the
 * same existing bar, dumbbell, cable stack or stationary assembly. */
export function createWeightVisual(kind:WeightKind,options:WeightOptions={}){
  const root=new T.Group()
  root.name='Рабочая нагрузка • '+kind
  const label=options.label===false?undefined:makeDial(kind)
  if(label)root.add(label.root)
  const max=kind==='bar'?7:kind==='stack'?8:kind==='hand'?4:0
  const sides=kind==='stack'?[0]:options.side?[options.side]:[-1,1]
  const geom=kind==='stack'?new T.BoxGeometry(.765,.066,.320):kind==='dial'?null:
    new T.CylinderGeometry(1,1,1,kind==='hand'?14:18,1,false)
  const load=geom?new T.InstancedMesh(geom,new T.MeshLambertMaterial({color:0xffffff}),max*sides.length):undefined
  if(load){
    load.name='Подвижные диски и секции нагрузки'
    load.frustumCulled=false
    load.instanceMatrix.setUsage(T.DynamicDrawUsage)
    load.castShadow=true;load.receiveShadow=true
    root.add(load)
  }
  let warmed=false,shown=0,display=0,lastTarget=0,bulk=0,displayBulk=0,targetBulk=0,goalKg=NaN,goalOwner='',goalRated=NaN,goalLift=NaN,pinY=-10,lastBase=NaN,lastStep=NaN
  // A thin, amber handle marks which plates move on a selectorized stack.
  const pin=kind==='stack'?new Form().rod([0,0,.159],[0,0,.269],.023,chrome,6)
    .cyl(0,0,.279,.043,.045,active,undefined,10,0,Math.PI/2).mesh(false):undefined
  if(pin)root.add(pin)
  function update(kg:number,ratedKg:number,dt:number,lift=0,owner='',basis?:WeightBasis){
    if(!Number.isFinite(kg)||kg<=0){root.visible=false;return}
    root.visible=true
    const weightChange=goalKg!==kg||goalRated!==ratedKg||lastBase!==(basis?.base??0)||lastStep!==(basis?.step??0)
    if(!weightChange&&goalOwner===owner&&goalLift===lift&&shown===lastTarget&&bulk===targetBulk)return
    root.userData.kg=kg
    root.userData.owner=owner
    if(weightChange){
      const ratio=kg/Math.max(.001,Number.isFinite(ratedKg)&&ratedKg>0?ratedKg:kg)
      if(basis&&basis.step>0){
        const index=Math.max(0,(kg-basis.base)/basis.step)
        const collars=Math.min(7,index)
        lastTarget=kind==='stack'?1+collars:max*collars/7
        // A shaft only has so many visible plate faces. Beyond seven,
        // update the actual density/width of the packed discs; the weight
        // and label continue all the way to the authoritative strength cap.
        targetBulk=1-Math.exp(-.213*Math.log1p(Math.max(0,index-7)/3))
      }else{
        lastTarget=Math.min(max,.25+max*Math.log1p(ratio*1.6)/Math.log(3.35))
        targetBulk=0
      }
      lastBase=basis?.base??0;lastStep=basis?.step??0
    }
    const target=lastTarget
    const init=!warmed
    const alpha=init||dt<=0?1:-Math.expm1(-12*dt)
    if(init)shown=target;else shown+=alpha*(target-shown)
    if(Math.abs(target-shown)<.0025)shown=target
    if(init)bulk=targetBulk
    else bulk+=alpha*(targetBulk-bulk)
    if(Math.abs(targetBulk-bulk)<.00015)bulk=targetBulk
    if(goalKg!==kg||goalOwner!==owner)label?.update(kg,owner)
    if(load&&(init||display!==shown||displayBulk!==bulk||weightChange||goalLift!==lift)){
      let slot=0
      const radius=options.radius??(kind==='hand'?.087:.223)
      const pitch=(kind==='hand'?.028:.049)*(1+bulk*.125)
      const start=options.start??(kind==='hand'?.103:.304)
      for(const side of sides)for(let i=0;i<max;i++){
        const fraction=T.MathUtils.clamp(shown-(kind==='stack'?max-1-i:i),0,1)
        if(kind==='stack'){
          dummy.position.set(0,(.072+bulk*.009)*i+.035+Math.max(0,lift)*fraction,0)
          dummy.rotation.set(0,0,0);dummy.scale.set(1+bulk*.067,1+bulk*.13,1+bulk*.037)
          tint.setHex(neutral).lerp(platePalette[i],fraction)
        }else{
          const r=radius*(.54+.46*Math.sqrt(fraction))*(1-i*.022)*(1+.29*bulk)
          dummy.position.set(side*(start+pitch*(i+.48*fraction)),0,0)
          dummy.rotation.set(0,0,Math.PI/2)
          dummy.scale.set(r,Math.max(.0005,pitch*(.82*fraction)),r)
          if(fraction<.005)dummy.scale.setScalar(.0004)
          tint.setHex(collarColors[i%collarColors.length]).multiplyScalar(1-.17*bulk)
        }
        dummy.updateMatrix()
        load.setMatrixAt(slot,dummy.matrix)
        load.setColorAt(slot++,tint)
      }
      load.instanceMatrix.needsUpdate=true
      load.instanceColor!.needsUpdate=true
      if(pin){
        const y=.035+(.072+bulk*.009)*Math.max(0,max-shown)
        pinY=init?y:pinY+alpha*(y-pinY)
        pin.position.y=pinY+.014+lift*.43
      }
    }
    goalKg=kg;goalOwner=owner;goalRated=ratedKg;goalLift=lift;display=shown;displayBulk=bulk;warmed=true
  }
  return {root,update,labelVisible:(show:boolean)=>{if(label)label.root.visible=show},dispose:()=>disposeObject(root)}
}
