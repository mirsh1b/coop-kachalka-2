import {describe,expect,it} from 'vitest';
import {defaultLook, guestLook, readLook, readSettings} from '../../src/ui/preferences';

describe('Сохранённые настройки и внешность',()=>{
  it('спокойно открывается с повреждёнными, устаревшими или пустыми данными',()=>{
    for(const raw of ['','{','null','"dark"','[]','{}','[false]','0','{"old":1,"__proto__":{}}']){
      expect(readSettings(raw)).toEqual({quality:'medium',sensitivity:1,shake:true,effects:true,music:.17,sfx:.55});
      expect(readLook(raw)).toEqual(defaultLook);
      expect(readLook(raw,guestLook)).toEqual(guestLook);
    }
    const raw='{"quality":["low"],"effects":"no","shake":0,"sfx":2,"music":-2,"sensitivity":1e309}';
    expect(readSettings(raw)).toEqual({quality:'medium',sensitivity:1,shake:true,effects:true,music:0,sfx:1});
  });
  it('оставляет только поддерживаемые значения',()=>{
    expect(readSettings('{"sensitivity":-5}').sensitivity).toBe(.25);
    expect(readSettings('{"sensitivity":12}').sensitivity).toBe(2.5);
    const valid={quality:'high',sensitivity:.92,shake:false,effects:false,music:0,sfx:.23};
    expect(readSettings(JSON.stringify({...valid,unrelated:13}))).toEqual(valid);
    expect(readSettings(JSON.stringify({...valid,sharp:true}))).toEqual({...valid,sharp:true});
    expect(readSettings(JSON.stringify({...valid,sharp:'true'}))).toEqual(valid);
    expect(readSettings(JSON.stringify({...valid,sharp:false}))).toEqual(valid);
    const stale={skin:'#008cba',hair:['#d34591'],shirt:'red;',shoes:'#fff',style:5,face:1.5,accessory:-1};
    expect(readLook(JSON.stringify(stale))).toEqual({...defaultLook,skin:'#008cba'});
    const look={...guestLook,style:4,face:2,accessory:3};
    expect(readLook(JSON.stringify({...look,unrelated:13}))).toEqual(look);
  });
});
