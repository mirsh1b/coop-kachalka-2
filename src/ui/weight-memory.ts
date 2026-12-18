import type { GameEvent, RoomState } from '../../shared/types';
import { esc, kg } from './kit';

type CompletedWeights={lastKg:number;counts:Map<number,number>};
export type WeightMemory={lastKg:number;selectedCount:number};
const repsFormat=new Intl.NumberFormat("ru-RU",{maximumFractionDigits:0});

/** Personal notes for the current browser run, only from the server's paid
 * train events. Never reconstructed from a record, a selection or a streak. */
export class WeightHistory {
  private session='';
  private notes=new Map<number,CompletedWeights>();
  sync(room:RoomState,playerId:string){
    const session=room.code+'\u0000'+playerId+'\u0000'+room.world.prestige;
    if(this.session!==session){this.notes.clear();this.session=session}
  }
  clear(){this.notes.clear();this.session=''}
  record(room:RoomState,playerId:string,e:GameEvent){
    this.sync(room,playerId);
    const id=e.exerciseId??0,weight=e.amount??0;
    if(!room.started||e.type!=='train'||e.playerId!==playerId||!Number.isSafeInteger(id)||id<=0||
      !Number.isFinite(weight)||weight<=0)return;
    let note=this.notes.get(id);
    if(!note){note={lastKg:weight,counts:new Map()};this.notes.set(id,note)}
    note.lastKg=weight;
    note.counts.set(weight,(note.counts.get(weight)??0)+1);
  }
  get(exerciseId:number,selectedKg:number):WeightMemory|undefined{
    const note=this.notes.get(exerciseId);
    return note&&{lastKg:note.lastKg,selectedCount:note.counts.get(selectedKg)??0};
  }
}

export function weightMemoryHTML(note:WeightMemory|undefined,canRecall:boolean,picking:boolean){
  if(!note)return '';
  const mass=kg(note.lastKg)+' кг';
  return '<div class="weight-memory" data-stable-work="weight-memory" role="group" aria-label="Ваши повторы за сеанс">'
    +'<div class="weight-memory-copy"><small>Последний повтор: <b data-last-kg="'+note.lastKg+'">'+esc(mass)+'</b></small>'
    +'<small data-selected-reps="'+note.selectedCount+'">На выбранном весе: <b>'+repsFormat.format(note.selectedCount)+' повт.</b> за сеанс</small></div>'
    +(canRecall?'<button type="button" class="gb plain weight-recall" data-do="weightRecall" aria-label="Вернуть последний вес: '+
      esc(mass)+'" title="Только выбрать этот вес, без повтора" '+(picking?'disabled':'')+'>Вернуть</button>':'')+'</div>';
}
