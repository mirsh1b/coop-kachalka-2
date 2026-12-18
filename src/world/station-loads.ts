import {Group,MathUtils,Object3D} from 'three'
import {EXERCISES} from '../../shared/rpg'
import {stationScale,weightOptions} from '../../shared/rpg/loadout'
import type {Anchor,PlayerState,RoomState} from '../../shared/types'
import {createWeightVisual,type WeightKind,type WeightBasis} from './load-appearance'
import {dipDial,teamLaneHalf} from './stations'

type PlayerWeight=PlayerState&{
  weightStation?:number;stationWeights?:Record<number,number>;lastWeight?:number
}
type Support={
  kind:WeightKind;x?:number;y:number;z:number;yaw?:number;
  /** A stationary free bar has the same lifetime as the rack representation. */
  separate?:true
}
const placements:Readonly<Record<number,Support>>={
  1:{kind:'dial',y:1.027,z:.249,x:.15},
  2:{kind:'dial',y:.908,z:.249,x:.16},
  3:{kind:'dial',y:.908,z:.249,x:.16},
  4:{kind:'bar',y:.94,z:-.306,separate:true},
  5:{kind:'bar',y:1.46,z:-.306,separate:true},
  6:{kind:'bar',y:.26,z:-.306,separate:true},
  7:{kind:'dial',y:.119,z:.747},
  8:{kind:'dial',y:.931,z:.102,x:.81},
  9:{kind:'dial',...dipDial},
 10:{kind:'dial',y:1.319,z:.610},
 11:{kind:'dial',y:1.33,z:.681},
 12:{kind:'stack',y:.173,z:-.485},
 13:{kind:'stack',y:.173,z:-.485},
 14:{kind:'dial',y:.274,z:.748},
 15:{kind:'dial',y:.258,z:.578},
 16:{kind:'stack',y:.281,z:.088},
 17:{kind:'bar',y:.94,z:-.306,separate:true},
 18:{kind:'dial',y:.693,z:-.462}
}
interface Entry {
  a:Anchor; id:number; dial:ReturnType<typeof createWeightVisual>;
  plates?:ReturnType<typeof createWeightVisual>; shaft?:Object3D
  playerId?:string; stage?:number; selected?:number; rated:number; kg:number; basis?:WeightBasis
}
export function attachStationLoads(parent:Group){
  const entries:Entry[]=[]
  return {
    add(a:Anchor,shaft?:Object3D){
      const id=+a.id,s=placements[id]
      if(!s)return
      const origin=new Group()
      origin.position.set(a.x,0,a.z);origin.rotation.y=a.yaw
      origin.name='Настройка тренажёра '+id
      const dial=createWeightVisual(s.separate?'dial':s.kind)
      dial.root.position.set(s.x??0,s.separate?Math.max(.49,s.y+.293):s.y,s.separate?s.z+.167:s.z)
      if(s.yaw!==undefined)dial.root.rotation.y=s.yaw
      const row:Entry={a,id,dial,shaft,rated:0,kg:0}
      if(s.separate){
        row.plates=createWeightVisual(s.kind,{label:false,start:id===17?teamLaneHalf+.75:.639,radius:id===17?.265:.214})
        row.plates.root.position.set(0,s.y,s.z)
        origin.add(row.plates.root)
      }
      origin.add(dial.root)
      parent.add(origin)
      entries.push(row)
    },
    update(dt:number,room:RoomState,zone:number,training?:Anchor|null,localId?:string,mainPressId?:string){
      const [a,b]=room.players as PlayerWeight[]
      const local=(a?.id===localId?a:b?.id===localId?b:undefined)
      const stage=zone===0?room.world.unlocked:zone
      const usable=(p:PlayerWeight|undefined):p is PlayerWeight=>!!p&&p.zone===zone&&p.online
      const primaryPress=a?.id===mainPressId?a:b?.id===mainPressId?b:undefined
      const engaged=(p:PlayerWeight|undefined,id:number)=>usable(p)&&(p.weightStation===id||
        (p.lastExercise===id&&p.lastRep>0&&room.now-p.lastRep<1260))
      for(const row of entries){
        const id=row.id
        const localWorking=local&&usable(local)&&(local.weightStation===id||
          (training?.kind==='exercise'&&Number(training.id)===id))
        const guest=engaged(a,id)?a:engaged(b,id)?b:undefined
        // On this station the main and second rack are different physical objects.
        // Use the rendered main occupant, not whichever athlete owns the camera.
        const main=id===4&&usable(primaryPress)?primaryPress:undefined
        const current=main??(localWorking?local:guest??(usable(local)?local:usable(a)?a:usable(b)?b:undefined))
        const owner=main?.name??(current&&(localWorking||guest===current)?current.name:'')
        const selected=current?.stationWeights?.[id]
        const baseline=EXERCISES[id-1]?.weight??0
        if(row.playerId!==current?.id||row.stage!==stage||row.selected!==selected){
          row.stage=stage;row.playerId=current?.id;row.selected=selected
          const weights=current?weightOptions(current,id,room.world):undefined
          const base=current?Math.max(.1,Math.round(baseline*stationScale(stage)*10)/10):baseline
          row.basis=weights?.step?{base,step:weights.step}:undefined
          row.rated=weights?.maxKg??base*2
          row.kg=selected??base
        }
        let lift=0
        if(current&&id===current.lastExercise&&current.lastRep>0){
          const elapsed=room.now-current.lastRep
          if(elapsed>=0&&elapsed<1030)lift=.13*Math.sin(Math.PI*MathUtils.clamp(elapsed/1030,0,1))
        }
        const confirmed=current?.lastExercise===id&&current.lastRep>0&&room.now-current.lastRep<1030?current.lastWeight:undefined
        if(id===4&&row.shaft&&row.plates){
          row.plates.root.position.y=row.shaft.position.y
          row.dial.root.position.y=row.shaft.position.y+.293
        }
        row.dial.update(confirmed??row.kg,row.rated,dt,lift,owner,row.basis)
        const viewer=usable(local)?local:current
        row.dial.labelVisible((!row.plates||row.shaft?.visible!==false)&&(!!owner||!!viewer&&Math.hypot(viewer.pos.x-row.a.x,viewer.pos.z-row.a.z)<7.8))
        if(row.plates){
          const attached=row.shaft?.visible!==false
          if(attached)row.plates.update(row.kg,row.rated,dt,0,'',row.basis)
          else row.plates.root.visible=false
        }
      }
    }
  }
}
