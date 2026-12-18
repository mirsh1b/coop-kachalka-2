import type { StationAdvice, WeightAdvice } from '../../shared/rpg/station-coach';
import { btn, esc, kg, n } from './kit';

function renderFit(key:'control'|'challenge',kind:string,value:WeightAdvice,current:number,picking:boolean){
  const name=kind+' · '+(value.kg>=1_000_000?n(value.kg):kg(value.kg))+' кг';
  const action=btn('weightAdvice:'+value.kg,name,'','plain',picking||current===value.kg);
  const sets=value.estimatedSets===null?'':' · ≈ '+n(value.estimatedSets)+' подх.';
  return '<div class="weight-coach-option" data-stable-work="weight-advice:'+key+'">'+action+'<small>'+(value.energy>0?'−':'')+n(value.energy)
    +' энергии · '+n(value.taps)+' наж.'+sets+'</small></div>';
}

export function weightCoach(advice:StationAdvice,current:number,picking:boolean,restHint:string,alreadyTired:boolean){
  if(advice.state==='rest')return alreadyTired?'':'<small class="weight-coach-rest">'+esc(restHint)+'</small>';
  if(advice.state!=='ready'||!advice.control&&!advice.challenge||!advice.challenge&&advice.control?.kg===current)return '';
  return '<aside class="weight-coach" aria-label="Тренер по весу"><small class="weight-coach-title">Совет тренера</small>'
    +'<div class="weight-coach-grid">'
    +(advice.control?renderFit('control','С запасом',advice.control,current,picking):'')
    +(advice.challenge?renderFit('challenge','На пределе',advice.challenge,current,picking):'')
    +'</div></aside>';
}
