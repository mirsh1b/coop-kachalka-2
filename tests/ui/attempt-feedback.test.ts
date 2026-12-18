import {describe,expect,it} from 'vitest';
import {createPlayerProgress,createRoomProgress} from '../../shared/rpg';
import {defaultLook} from '../../server/input';
import type {CoopActionState,GameEvent,PlayerState,RoomState} from '../../shared/types';
import {confirmedPressAt,contestRetry,keepContestRetry,retryContestReady} from '../../src/ui/attempt-feedback';

const player=(id:string):PlayerState=>({...createPlayerProgress(),id,name:id,zone:5,online:true,ready:true,
  look:defaultLook(0),anim:'idle',yaw:0,pos:{x:0,y:0,z:0}});
function current(){
  const a=player('a'),b=player('b'),world=createRoomProgress();world.unlocked=5;
  const room:RoomState={code:'RETRY1',started:true,coop:null,players:[a,b],world,now:50000,tick:7};
  const c:CoopActionState={kind:'contest',phase:'active',objectId:0,hostId:'a',zone:5,startsAt:20000,expiresAt:50000,
    progress:.2,target:12,sync:0,reps:{a:3,b:0},lastRep:{a:40500,b:0},contestId:3,scores:[],origins:{}};
  const event:GameEvent={type:'coop',message:'Каждому не хватило повторов',retryContest:{id:3,zone:5,attempt:20000}};
  return {a,b,room,event,c};
}
describe('explicit contest retries and acknowledged feedback',()=>{
  it('offers only an actual reported loss in the correct room with an eligible teammate',()=>{
    const {a,b,room,event,c}=current();
    const retry=contestRetry(event,room,a);
    expect(retry).toMatchObject({code:'RETRY1',zone:5,id:3,until:72000});
    expect(retryContestReady(retry,room,a)).toBe(true);
    expect(contestRetry({type:'coop',message:'Отменено'},room,a)).toBeUndefined();
    expect(contestRetry({...event,retryContest:{id:99,zone:5,attempt:20000}},room,a)).toBeUndefined();
    expect(contestRetry({...event,retryContest:{id:3,zone:5,attempt:90000}},room,a)).toBeUndefined();
    expect(retryContestReady(retry,{...room,coop:c},a)).toBe(false);
    expect(retryContestReady(retry,{...room,code:'OTHER1'},a)).toBe(false);
    expect(retryContestReady(retry,{...room,now:72000},a)).toBe(false);
    b.online=false;expect(retryContestReady(retry,room,a)).toBe(false);
    b.online=true;b.zone=2;expect(retryContestReady(retry,room,a)).toBe(false);
    b.zone=5;a.resting={startedAt:50000,x:0,z:0};
    expect(retryContestReady(retry,room,a)).toBe(false);
  });
  it('buffers a matching loss event until the newer no-session snapshot arrives, never across a different session',()=>{
    const {a,room,event,c}=current();
    const before={...room,now:49990,coop:c};
    const retry=contestRetry(event,before,a);
    expect(retry).toBeDefined();
    expect(retryContestReady(retry,before,a)).toBe(false);
    expect(keepContestRetry(retry!,before,a)).toBe(true);
    expect(retryContestReady(retry,room,a)).toBe(true);
    expect(keepContestRetry(retry!,{...room,coop:{...c,phase:'won'}},a)).toBe(false);
    expect(keepContestRetry(retry!,{...room,coop:{...c,contestId:4}},a)).toBe(false);
    expect(keepContestRetry(retry!,{...room,coop:{...c,startsAt:49000}},a)).toBe(false);
  });
  it('ignores the teammate and waits for authoritative partial or completed own input',()=>{
    const {a,b,room,c}=current();room.coop=c;
    const tap={count:2,startedAt:51000,lastTapAt:51200,creditAt:51200,mustTapBy:51900,expiresAt:52900};
    c.taps={[b.id]:tap};
    expect(confirmedPressAt(room,a)).toBe(40500);
    expect(confirmedPressAt(room,b)).toBe(51000);
    c.taps[a.id]=tap;expect(confirmedPressAt(room,a)).toBe(51000);
    c.taps={};c.lastRep[a.id]=52200;expect(confirmedPressAt(room,a)).toBe(52200);
  });
});
