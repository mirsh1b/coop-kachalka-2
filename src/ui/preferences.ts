import type { Appearance, GameSettings } from '../../shared/types';
import { clamp } from './kit';

export const defaultLook:Appearance={skin:'#d5976a',hair:'#392426',shirt:'#634aff',shoes:'#ffaf43',style:0,face:0,accessory:0};
export const guestLook:Appearance={skin:'#a96240',hair:'#322338',shirt:'#20bba5',shoes:'#faf2d9',style:2,face:1,accessory:1};
const defaults:GameSettings={quality:'medium',sensitivity:1,shake:true,effects:true,music:.17,sfx:.55};

// Local data may come from older builds or be disabled. Never spread unchecked fields into a packet.
function record(raw:string):Record<string,unknown>{
  try{
    const x:unknown=JSON.parse(raw);
    if(x&&typeof x==='object'&&!Array.isArray(x))return x as Record<string,unknown>;
  }catch{ /* an incomplete write is equivalent to no settings */ }
  return {};
}
export function readSettings(raw:string):GameSettings {
  const x=record(raw);
  const number=(k:'sensitivity'|'music'|'sfx',min:number,max:number)=>{
    const value=x[k];
    if(typeof value!=='number'||!Number.isFinite(value))return defaults[k];
    return Math.max(min,clamp(value,max));
  };
  return {
    quality:x.quality==='low'||x.quality==='medium'||x.quality==='high'?x.quality:defaults.quality,
    ...(x.sharp===true?{sharp:true as const}:{}),
    sensitivity:number('sensitivity',.25,2.5),
    shake:typeof x.shake==='boolean'?x.shake:defaults.shake,
    effects:typeof x.effects==='boolean'?x.effects:defaults.effects,
    music:number('music',0,1),sfx:number('sfx',0,1)
  };
}
export function readLook(raw:string,fallback=defaultLook):Appearance {
  const x=record(raw);
  function color(key:'skin'|'hair'|'shirt'|'shoes'){
    const v=x[key];
    return typeof v==='string'&&/^#[a-f0-9]{6}$/i.test(v)?v:fallback[key];
  }
  function option(key:'style'|'face'|'accessory',max:number){
    const v=x[key];
    return typeof v==='number'&&Number.isInteger(v)&&v>=0&&v<=max?v:fallback[key];
  }
  return {
    skin:color('skin'),hair:color('hair'),shirt:color('shirt'),shoes:color('shoes'),
    style:option('style',4),face:option('face',2),accessory:option('accessory',3)
  };
}
