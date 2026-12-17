import { io, type Socket } from 'socket.io-client'
import type {
  RoomState, Position, Appearance, GameAction, GameEvent, ServerEvents, ClientEvents,
  Command, Ticket, Handshake, Motion, RoomPatch
} from '../../shared/types'

export type NetworkHooks = {
  state(room: RoomState, selfId: string): void
  notice(message: string, error?: boolean): void
  status(connected: boolean, pingMs: number): void
  events(events: GameEvent[]): void
  left(): void
  reset?(): void
}
const prefix='gym-of-gods:room:1:'
const normalize=(code:string)=>code.trim().toUpperCase()
const get=(key:string) => {
  try {return localStorage.getItem(prefix+key)??''} catch {return ''}
}
// Keep the first attempt recoverable even if its acknowledgement is lost on the wire.
function proof() {
  const bytes=crypto.getRandomValues(new Uint8Array(32))
  return btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replaceAll('=','')
}
const tokenFor=(code:string)=>/^[A-Z0-9]{6}$/.test(code)?get(code):''

// A tab stores only its last active code. A navigation or a copied invite is not a reload.
const activeKey=prefix+'active'
function setActive(code?:string) {
  try {
    if (code) sessionStorage.setItem(activeKey,code)
    else sessionStorage.removeItem(activeKey)
  } catch { /* Continue remains available with local storage alone. */ }
}
function reloadEntry(invite:string):Handshake|undefined {
  try {
    const code=sessionStorage.getItem(activeKey)
    setActive()
    const navigation=performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming|undefined
    if (navigation?.type!=='reload' || !code || (invite && invite!==code)) return
    const token=tokenFor(code)
    if (token) return {op:'resume',code,token}
  } catch { /* Never auto-enter on an ambiguous navigation. */ }
}

/** Auth credentials are private to the browser. Shared invitations contain only the room code. */
export class Network {
  private socket:Socket<ServerEvents,ClientEvents>
  private ticket?:Ticket
  private room?:RoomState
  private pending?:Handshake
  private entering=false
  private retries=0
  private lastMove?: Motion
  private lastSent=-Infinity
  private lastPing=0
  private timer:ReturnType<typeof setInterval>
  private closed=false
  private hooks:NetworkHooks

  constructor(hooks:NetworkHooks) {
    this.hooks=hooks
    this.pending=reloadEntry(this.inviteCode)
    const socket=this.socket=io({
      autoConnect:false,forceNew:true,reconnection:true,reconnectionDelay:500,reconnectionDelayMax:4000,
      transports:['websocket','polling'],tryAllTransports:true
    })
    socket.on('connect',()=>{
      if (this.ticket) {
        const {code,token}=this.ticket
        this.pending={op:'resume',code,token}
      }
      if (this.pending) this.sendEntry()
      else hooks.status(true,this.lastPing)
      this.ping()
    })
    socket.on('connect_error',()=>hooks.status(false,0))
    socket.on('disconnect',reason=>{
      this.entering=false
      hooks.status(false,0)
      if (!this.closed && reason==='io server disconnect') socket.connect()
    })
    socket.on('replaced',()=>{
      this.reset()
      hooks.notice('Персонаж открыт в другой вкладке',true)
    })
    socket.on('notice',message=>hooks.notice(message,true))
    socket.on('roundTrip',reply=>reply())
    socket.on('snapshot',room=>{
      if (room.code!==this.ticket?.code) return
      this.lastMove=undefined
      this.show(room)
      this.hooks.reset?.()
    })
    socket.on('patch',patch=>this.applyPatch(patch))
    socket.on('events',events=>{if (this.ticket) hooks.events(events)})
    socket.on('pose',pose=>{
      if (!this.room || !this.ticket) return
      const p=this.room.players.find(x=>x.id===pose.id)
      if (!p || p.zone!==pose.zone) return
      this.show({...this.room,players:this.room.players.map(x=>x===p?{...x,...pose}:x)})
    })
    socket.connect()
    this.timer=setInterval(()=>this.ping(),4000)
  }

  get inviteCode() {
    const code=normalize(new URLSearchParams(location.search).get('room')??'')
    return /^[A-Z0-9]{6}$/.test(code)?code:''
  }
  get inviteURL() {
    if (!this.ticket) return ''
    const url=new URL(location.pathname,location.origin)
    url.searchParams.set('room',this.ticket.code)
    return url.href
  }
  get selfId() {return this.ticket?.id??''}
  get canResume() {return !!tokenFor(get('latest'))}

  create(name:string,look?:Appearance) {this.enter({op:'create',name,look,proof:proof()})}
  join(code:string,name:string,look?:Appearance) {
    const key=normalize(code)
    // An invite reopened on the same browser should not consume the other player's seat.
    if (tokenFor(key)) return this.resume(key)
    this.enter({op:'join',code:key,name,look,proof:proof()})
  }
  resume(code?:string) {
    const saved=normalize(code || get('latest')),token=tokenFor(saved)
    if (!token) return this.hooks.notice('На этом устройстве нет сохранения комнаты',true)
    this.enter({op:'resume',code:saved,token})
  }
  ready(value=true) {this.command({op:'ready',value})}
  action(action:GameAction) {this.command({op:'action',action})}
  look(look:Appearance) {this.command({op:'look',look})}
  move(pos:Position,yaw:number,anim:string) {
    if (this.closed || !this.socket.connected || !this.ticket || !this.room || this.pending || this.entering) return
    const now=performance.now(), elapsed=now-this.lastSent, last=this.lastMove
    if (elapsed < 48) return
    if (last && elapsed<1000 && last.anim===anim && Math.abs(yaw-last.yaw)<.002 &&
        Math.hypot(last.pos.x-pos.x,last.pos.y-pos.y,last.pos.z-pos.z)<.002) return
    const player=this.room.players.find(p=>p.id===this.selfId)
    if (!player) return
    this.lastSent=now
    this.lastMove={pos:{x:pos.x,y:pos.y,z:pos.z},yaw,anim}
    this.socket.volatile.emit('move',{...this.lastMove,zone:player.zone})
  }
  leave() {
    // Drop the transport; unlike a command buffered across reconnect, a leave cannot eject a new slot.
    this.reset()
    this.socket.disconnect()
    if (!this.closed) this.socket.connect()
  }
  destroy() {
    this.closed=true
    clearInterval(this.timer)
    this.socket.removeAllListeners()
    this.socket.disconnect()
  }

  private show(room:RoomState) {
    this.room=room
    this.hooks.state(room,this.selfId)
  }
  private applyPatch(patch:RoomPatch) {
    const room=this.room
    if (!room || !this.ticket || patch.tick<=room.tick) return
    const next={...room,...patch,players:room.players,world:room.world}
    if (patch.world) next.world={...room.world,...patch.world}
    if (patch.players) next.players=room.players.map(p=>{
      const delta=patch.players!.find(change=>change.id===p.id)
      return delta?{...p,...delta}:p
    })
    this.show(next)
    if (patch.players?.some(p=>p.id===this.selfId && p.pos)) {
      this.lastMove=undefined
      this.hooks.reset?.()
    }
  }
  private ping() {
    if (!this.socket.connected) return
    const start=performance.now(),connection=this.socket.id
    this.socket.timeout(3000).emit('pingTime',err=>{
      if (err || this.closed || !this.socket.connected || this.socket.id!==connection) return
      this.lastPing=Math.round(performance.now()-start)
      // A transport ping can succeed before the saved room/identity is bound.
      // Keep game input offline until the current room snapshot has been applied.
      if (!this.pending && !this.entering) this.hooks.status(true,this.lastPing)
    })
  }
  private reset() {
    setActive()
    this.ticket=undefined
    this.room=undefined
    this.pending=undefined
    this.entering=false
    this.lastMove=undefined
    this.hooks.left()
  }
  private enter(input:Handshake) {
    if (this.closed || this.ticket || this.pending) return
    this.retries=0
    this.pending=input
    if (this.socket.connected) this.sendEntry()
    else this.socket.connect()
  }
  private sendEntry() {
    const request=this.pending
    if (!request || this.entering) return
    this.entering=true
    this.socket.timeout(8000).emit('enter',request,(error,reply)=>{
      if (this.closed || request!==this.pending) return
      this.entering=false
      if (error && !this.socket.connected) return
      if (error && this.retries++===0) {
        this.socket.disconnect().connect()
        return
      }
      this.retries=0
      this.pending=undefined
      if (error || !reply.ok) {
        if (this.ticket) this.reset()
        this.hooks.notice(error?'Нет ответа от сервера':!reply.ok?reply.message:'Ошибка подключения',true)
        if (error) this.socket.disconnect().connect()
        else if(this.socket.connected) this.hooks.status(true,this.lastPing)
        return
      }
      const {ticket,room}=reply
      this.ticket=ticket
      this.lastMove=undefined
      try {
        localStorage.setItem(prefix+ticket.code,ticket.token)
        localStorage.setItem(prefix+'latest',ticket.code)
        setActive(ticket.code)
      } catch {
        this.hooks.notice('Память браузера недоступна: после обновления связь с персонажем потеряется',true)
      }
      this.show(room)
      this.hooks.reset?.()
      this.hooks.status(true,this.lastPing)
    })
  }
  private command(cmd:Command) {
    const ticket=this.ticket
    if (this.closed || !ticket || this.pending || this.entering || !this.socket.connected) return
    const seq=++ticket.seq
    this.socket.timeout(7000).emit('command',{seq,cmd},(error,reply)=>{
      if (this.closed || ticket!==this.ticket) return
      if (error) {
        // Rehydrate from a fresh authoritative snapshot, not an optimistic repeated purchase.
        if (this.socket.connected) this.socket.disconnect().connect()
        return
      }
      if (!reply.ok) this.hooks.notice(reply.message,true)
      else if (reply.message) this.hooks.notice(reply.message)
    })
  }
}
