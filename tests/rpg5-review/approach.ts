/** Public action inputs for existing reducer tests. Rewards always come from
 * the reducer's last confirmed set, not from a test-only progression path. */
import {applyAction,objectPreview,preview} from '../../shared/rpg'
import type {GameAction,PlayerState,RoomState} from '../../shared/types'

type Physical=Extract<GameAction,{type:'train'|'lift'}>
export function inputs(room:RoomState,p:PlayerState,action:Physical,start:number,step=235){
  const r=action.type==='train'?preview(p,action.exerciseId,action.load??1,room.world).pressRule:
    objectPreview(p,action.objectId,room.world).pressRule
  const gap=Math.max(step,(r?.minGapMs??0)+5)
  return Array.from({length:r?.target??1},(_,i)=>({
    p,at:start+i*gap,action:{...action,active:!!r||action.active},
  }))
}
export function confirmed(room:RoomState,p:PlayerState,action:Physical,start:number,step=235){
  const cells=inputs(room,p,action,start,step)
  const results=[]
  for(const pin of cells){
    const result=applyAction(room,p.id,pin.action,pin.at);results.push(result)
    if(!result.ok)break
  }
  return {result:results.at(-1)!,results,at:cells[results.length-1]!.at}
}
