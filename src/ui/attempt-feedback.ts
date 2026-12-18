import type {GameEvent,PlayerState,RoomState} from '../../shared/types';
import {CONTESTS} from '../../shared/rpg';

export function confirmedPressAt(room:RoomState,p:PlayerState):number{
  return Math.max(p.lastRep??0,room.coop?.lastRep[p.id]??0,
    room.coop?.taps?.[p.id]?.startedAt??0,p.pressSet?.startedAt??0,p.liftAttempt?.startedAt??0);
}

export type ContestRetry={id:number;zone:number;attempt:number;code:string;until:number;message:string};
/** Only a reported server-side loss can offer another invitation. A cancel,
 * a reload, a won session, or a missed snapshot cannot create one. */
export function contestRetry(e:GameEvent,room:RoomState,p:PlayerState):ContestRetry|undefined{
  const r=e.retryContest;
  if(e.type!=='coop'||!r||!Number.isSafeInteger(r.id)||!CONTESTS[r.id-1]||
    !Number.isSafeInteger(r.attempt)||r.attempt<1||r.attempt>=room.now||r.zone!==p.zone||!room.started)return;
  const offer={...r,code:room.code,until:room.now+22000,message:e.message};
  return keepContestRetry(offer,room,p)?offer:undefined;
}
export function keepContestRetry(r:ContestRetry,room:RoomState,p:PlayerState|undefined):boolean{
  const c=room.coop;
  // The event can reach the UI in the same rendered frame as the older active
  // snapshot; do not show it until the authoritative ending frame is visible.
  return Boolean(p&&room.code===r.code&&p.zone===r.zone&&room.started&&room.now<r.until&&
    (!c||c.phase==='active'&&c.startsAt===r.attempt&&c.zone===r.zone&&c.contestId===r.id));
}
export function retryContestReady(r:ContestRetry|undefined,room:RoomState,p:PlayerState):boolean{
  return Boolean(r&&r.code===room.code&&r.zone===p.zone&&room.world.unlocked>=5&&room.now<r.until&&
    p.online&&!p.resting&&!p.cardio&&room.started&&!room.coop&&
    room.players.some(peer=>peer.id!==p.id&&peer.online&&peer.zone===r.zone));
}
