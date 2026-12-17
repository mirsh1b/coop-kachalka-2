export {arenaWalkRadius,constrainArenaXZ} from './bounds'
import type { Anchor } from '../types/index'
import {restAnchor} from './rest'
import {cardioAnchor} from './cardio'
import { EXERCISES, LIFTABLES, zoneById } from '../rpg/index'

// Keep a clear six metre carry lane between staging and the two player spawns.
export const stage = {x:0,z:-2,endZ:4} as const
const trainers = [[-3.6,4],[-8.9,3.8],[-8.9,0],[-8.9,-4],[-8.9,-8.6],[-8.9,8.3],[-5.1,-8.6],[-4.8,8.8]]
const pedestals = [[7.8,3.6],[8.9,0],[8.9,-4],[8.9,-8.6],[8.9,8.3],[5,-8.6]]
const fixtures:Anchor[] = [
  {id:'shop',kind:'shop',x:3.9,z:4,radius:.94,yaw:Math.PI,label:'Магазин'},
  {id:'portal',kind:'portal',x:0,z:-9,radius:1.04,yaw:0,label:'Карта мира'},
  restAnchor,
  {id:'contest',kind:'contest',x:4.7,z:-4.4,radius:.81,yaw:0,label:'Соревнования'},
  {id:'pet',kind:'pet',x:4.7,z:.05,radius:.69,yaw:0,label:'Питомцы'},
  {id:'quest',kind:'quest',x:-4.6,z:-4.4,radius:.85,yaw:0,label:'Задания'},
  {id:'gym',kind:'gym',x:1.9,z:9.1,radius:.93,yaw:Math.PI,label:'Свой зал'}
]
export function layout(zone:number):Anchor[] {
  const config=zoneById(zone)
  if(!config) return []
  const result:Anchor[]=[]
  for(const [i,id] of config.exercises.entries()){
    if(!trainers[i]) break
    const [x,z]=trainers[i]
    const item=EXERCISES.find(o=>o.id===id)
    if(item) result.push({kind:'exercise',id:String(id),x,z,radius:id===17||id===18?1.38:i===0?.85:1.02,yaw:0,label:item.name})
  }
  let spot=0
  for(const id of config.objects) {
    if(id===config.challenge) continue
    const item=LIFTABLES.find(o=>o.id===id)
    if(!item||!pedestals[spot]) continue
    const [x,z]=pedestals[spot++]
    result.push({kind:'lift',id:String(id),x,z,radius:.89,yaw:0,label:item.name})
  }
  if(config.challenge) result.push({id:String(config.challenge),kind:'coop',x:stage.x,z:stage.z,radius:.86,yaw:0,label:config.goal})
  if(zone===1)result.push({...cardioAnchor})
  return result.concat(fixtures.map(a=>({...a})))
}

// Non-interactive set dressing needs collision but must never win the E prompt.
// The miniature homes sit between station rows, leaving a through path on both sides.
export const cityLots=[-1,1].flatMap(d=>[-6.148,-2.131,1.874,5.878].map(z=>({
  house:{x:d*6.754,z,radius:.603},tree:{x:d*5.849,z:z+.086,radius:.178}
})))

export function scenery(zone:number):{x:number,z:number,radius:number}[] {
  if(zone===9)return cityLots.flatMap(l=>[l.house,l.tree])
  if(zone===3)return Array.from({length:4},(_,j)=>({x:-7.878+j*1.54,z:-10.866,radius:.487}))
  return []
}
