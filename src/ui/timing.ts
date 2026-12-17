import type {ExerciseConfig} from '../../shared/rpg';
import {effort} from '../../shared/rpg';
import {clamp} from './kit';

export type MeterMode=ExerciseConfig['mechanic']|'coop';

// The server checks a triangular clock for timing, but an interval since the last rep
// for rhythm. Align the green band [.35, .65] with its 1050–1450 ms acceptance window.
export function cursor(mode:MeterMode,now:number,last:number,paired:boolean,moving:boolean):number {
  if(mode==='rhythm')return last?clamp(.35+(now-last-1050)*.3/400):0;
  if(mode==='sync')return paired?.5:.05;
  if(mode==='move')return moving?.5:.05;
  if(mode==='coop')return Math.max(0,now-last)%1000/1000;
  return effort(now);
}
