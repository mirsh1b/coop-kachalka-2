import { randomUUID, randomInt } from 'node:crypto'
import type { Server, Socket } from 'socket.io'
import type { ClientEvents, ServerEvents, RoomState, PlayerState, SaveData, Response, Welcome, Handshake, GameEvent, Command } from '../shared/types'
import { applyAction, createRoomProgress, createPlayerProgress, isGameAction, tick } from '../shared/rpg'
import { defaultLook, movePlayer, position, validLook, validName, validateDistance, takeSides } from './input'
import { digest, recover, roomCode, RoomStore, issueToken, validToken } from './persistence'
import { settlePair } from '../shared/rpg/pair'
import { diffRoom } from './sync'

type Client = Socket<ClientEvents,ServerEvents>
type Active = { data:SaveData; clients:Map<string,Client>; idleAt:number; savedAt:number }
type Binding = { active:Active; id:string }
const fail = (message:string):Response & {ok:false} => ({ok:false,message})
const unavailable = 'Сохранение недоступно. Попробуй ещё раз'
const unknownRoom = 'Комната не найдена. Проверь код'
const badInput = 'Некорректные данные'
function paused(p:PlayerState) {
  if(p.weightStation)p.weightStation=0
  if(p.weightLocked)p.weightLocked=false
  if(p.resting)p.resting=null
  if(p.restAssistFrom)p.restAssistFrom=0
  if(p.restAssistUntil)p.restAssistUntil=0
  if(p.cardio)p.cardio=null
  p.online=false
  p.ready=false
  p.pendingSync=null
  if(p.liftAttempt)p.liftAttempt=null
  if(p.pressSet)p.pressSet=null
  if(p.manualStreak)p.manualStreak=0
  p.pingMs=0
  p.anim='idle'
  p.pos.y=0
}
const channel = (code:string) => 'pair:'+code
const reasonable = (seq:unknown):seq is number => typeof seq==='number' && Number.isSafeInteger(seq) && seq>0
const addClock = (room:RoomState,now:number) => {room.now=now;room.tick++}
const logFailure = (err:unknown) => console.error('[gym]',err instanceof Error ? err.message : 'Ошибка обработки запроса')

function bucket(allow:number, duration:number) {
  let left=allow, at=Date.now()
  return () => {
    const now=Date.now()
    left=Math.min(allow,left+Math.max(0,now-at)*allow/duration)
    at=now
    if (left<1) return false
    left--
    return true
  }
}

/** All game commands are serial on this process. State is committed before the ack or reward is sent. */
export function bindRooms(io:Server<ClientEvents,ServerEvents>,store:RoomStore, idleMs=120_000) {
  const active=new Map<string,Active>()
  const entrants=new Map<string,{until:number; take:()=>boolean}>()
  // Covers a lost first acknowledgement: retrying the same high-entropy proof
  // must not create another room or consume the partner's seat.
  const opening=new Map<string,{code:string;until:number}>()
  let shuttingDown=false

  function publish(live:Active,before:RoomState,events:GameEvent[] = []) {
    const room=live.data.room
    const peers=io.to(channel(room.code))
    peers.emit('patch',diffRoom(before,room))
    if (events.length) peers.emit('events',events)
  }
  function persist(live:Active,data:SaveData,now:number) {
    store.commit(data)
    live.data=data
    live.savedAt=now
  }

  function enter(socket:Client,input:Handshake,bind:(b:Binding)=>void):Welcome {
    const now=Date.now()
    if (!input || !['create','join','resume'].includes(input.op)) return fail(badInput)
    const proof=input.op==='resume'?input.token:input.proof
    if (proof!==undefined && !validToken(proof)) return fail(badInput)
    const previousCode=input.op==='create' && proof ? opening.get(digest(proof))?.code : undefined
    const code=input.op==='create'?(previousCode??store.allocate()):input.code
    if (!roomCode(code)) return fail(unknownRoom)
    const live=active.get(code)
    const data:SaveData|undefined=live?structuredClone(live.data):input.op==='create'&&!previousCode?
      {version:1,room:{code,players:[],world:createRoomProgress(randomInt(1,0x100000000)),coop:null,now,tick:0,started:false},slots:{}}:
      store.load(code)
    if (!data) return fail(unknownRoom)
    const room=data.room
    if (!live || !live.clients.size) {
      room.players.forEach(paused)
      room.coop=null
      room.world.prestigeVote=null
      room.world.lastTick=now
    }
    let player:PlayerState,token:string
    const match=proof?recover(data,proof):undefined
    if (match && proof) {
      player=match
      token=proof
    } else {
      if (input.op==='resume' || previousCode) return fail('Не удалось восстановить игрока на этом устройстве')
      const slot=room.players.length
      if (slot>=2) return fail('Оба места в комнате заняты')
      const name=validName(input.name)
      if (!name) return fail('Нужен ник от 1 до 18 символов: буквы, цифры, пробел, . _ -')
      if (input.look!==undefined && !validLook(input.look)) return fail('Проверь настройки внешности')
      player={...createPlayerProgress(), id:randomUUID(), name, online:true,ready:false,
        look:input.look??defaultLook(slot), pos:position(slot), yaw:Math.PI, anim:'idle',zone:1}
      token=proof??issueToken()
      room.players.push(player)
      data.slots[player.id]={digest:digest(token),lastSeq:0}
    }
    if(player.weightStation)player.weightStation=0
    if(player.weightLocked)player.weightLocked=false
    if(player.resting)player.resting=null
    if(player.restAssistFrom)player.restAssistFrom=0
    if(player.restAssistUntil)player.restAssistUntil=0
    if(player.cardio)player.cardio=null
    if(player.liftAttempt)player.liftAttempt=null
    if(player.pressSet)player.pressSet=null
    if(player.manualStreak)player.manualStreak=0
    player.pendingSync=null
    if(room.coop?.taps)delete room.coop.taps[player.id]
    player.online=true
    if (room.started) player.ready=true
    addClock(room,now)
    const current=live??{data,clients:new Map<string,Client>(),idleAt:0,savedAt:0}
    settlePair(data)
    persist(current,data,now)
    active.set(code,current)
    if (input.op==='create' && proof) opening.set(digest(proof),{code,until:now+120_000})
    const id=player.id,previous=current.clients.get(id)
    current.clients.set(id,socket)
    current.idleAt=0
    bind({active:current,id})
    if (previous && previous!==socket) {
      previous.emit('replaced')
      previous.disconnect(true)
    }
    socket.to(channel(code)).emit('snapshot',room)
    socket.join(channel(code))
    return {ok:true,ticket:{code,id,token,seq:data.slots[id].lastSeq},room}
  }

  function command({active:live,id}:Binding,seq:number,cmd:Command):Response {
    const before=live.data.room,now=Date.now()
    if (!reasonable(seq) || !cmd || typeof cmd!=='object') return fail(badInput)
    const last=live.data.slots[id].lastSeq
    if (seq<=last) return {ok:true}
    if (seq-last>10_000) return fail('Устаревшее действие. Переподключись')
    const data=structuredClone(live.data), room=data.room
    const player=room.players.find(p=>p.id===id)!
    let events:GameEvent[]=[], message:string|undefined
    addClock(room,now)
    switch (cmd.op) {
      case 'ready':
        if (typeof cmd.value!=='boolean') return fail(badInput)
        if (room.started) return {ok:true}
        player.ready=cmd.value
        if (room.players.length===2 && room.players.every(p=>p.online&&p.ready)) {
          room.started=true
          room.world.lastTick=now
        }
        break
      case 'look':
        if (!validLook(cmd.look)) return fail('Проверь настройки внешности')
        player.look=cmd.look
        break
      case 'action': {
        if (!room.started) return fail('Начните игру вдвоём: оба игрока должны быть готовы')
        const action=cmd.action
        if (!isGameAction(action)) return fail(badInput)
        const denied=validateDistance(room,player,action)
        if (denied) return fail(denied)
        if (action.type==='accept' && room.coop &&
            (room.coop.objectId || room.coop.kind==='push' || room.coop.kind==='carry')) takeSides(room)
        const result=applyAction(room,id,action,now)
        if (!result.ok) return fail(result.message??'Действие недоступно')
        events=result.events
        message=result.message
        room.players.forEach((p,index)=>{
          if (p.zone!==before.players[index].zone && action.type!=='teleport') {
            p.pos=position(index);p.anim='idle';p.yaw=Math.PI
          }
        })
        break
      }
      default:return fail(badInput)
    }
    data.slots[id].lastSeq=seq
    // Transient attempts do not fsync for each input. A credited interval or
    // lift is committed before ACK/publication; reconnect discards partial effort.
    const onlyEffort=cmd.op==='action' && !events.length && (
      (cmd.action.type==='strain' && !!player.liftAttempt)
      || ((cmd.action.type==='cardioStart'||cmd.action.type==='cardioStep') && !!player.cardio)
      || cmd.action.type==='train'||cmd.action.type==='lift'
      || (cmd.action.type==='rep' && before.coop?.lastRep[id]===room.coop?.lastRep[id]))
    settlePair(data,before,!onlyEffort&&cmd.op==='action'?cmd.action:undefined,id)
    if(onlyEffort)live.data=data
    else persist(live,data,now)
    publish(live,before,events)
    return {ok:true,message}
  }

  function release({active:live,id}:Binding,socket:Client) {
    if (live.clients.get(id)!==socket) return
    const now=Date.now(),room=live.data.room
    socket.leave(channel(room.code))
    live.clients.delete(id)
    if (!live.clients.size) live.idleAt=now
    paused(room.players.find(p=>p.id===id)!)
    for (const p of room.players) p.pendingSync=null
    const interrupted=room.coop && room.coop.phase!=='won'
    if (interrupted || !live.clients.size) room.coop=null
    room.world.prestigeVote=null
    addClock(room,now)
    try {persist(live,live.data,now)} catch (error) {
      logFailure(error)
      io.to(channel(room.code)).emit('notice',unavailable)
    }
    io.to(channel(room.code)).emit('snapshot',room)
    if (interrupted) io.to(channel(room.code)).emit('events',[{
      type:'coop',message:'Напарник отключился. Когда он вернётся, начните попытку заново.'
    }])
  }

  io.on('connection',socket=>{
    let binding:Binding|undefined,lastMotion=0
    const throttle=bucket(25,1_000), entryLimit=bucket(8,10_000), pings=bucket(5,1_000)
    const bound=()=>binding && binding.active.clients.get(binding.id)===socket ? binding : undefined
    socket.on('enter',(req,done)=>{
      if (typeof done!=='function') return
      if (shuttingDown) return done(fail('Сервер перезапускается'))
      if (binding) return done(fail('Сначала покинь текущую комнату'))
      const address=socket.handshake.address, now=Date.now()
      let guard=entrants.get(address)
      if (!guard || guard.until<=now) {
        guard={until:now+60_000,take:bucket(100,60_000)}
        entrants.set(address,guard)
      }
      if (!entryLimit() || !guard.take()) return done(fail('Слишком много попыток. Подожди немного'))
      try {done(enter(socket,req,b=>{binding=b;lastMotion=Date.now()-55}))}
      catch (error) {logFailure(error); done(fail(unavailable))}
    })
    socket.on('command',(req,done)=>{
      if (typeof done!=='function') return
      const b=bound()
      if (!b || shuttingDown) return done(fail('Сначала подключись к комнате'))
      if (!throttle()) return done(fail('Слишком частые действия'))
      try {done(command(b,req?.seq,req?.cmd))}
      catch (error) {logFailure(error);done(fail(unavailable))}
    })
    socket.on('move',input=>{
      const b=bound(),now=Date.now(),dt=now-lastMotion
      if (!b || dt<33) return
      const room=b.active.data.room,p=room.players.find(p=>p.id===b.id)!
      if (movePlayer(room,p,input,dt)) {
        lastMotion=now
        socket.to(channel(room.code)).volatile.emit('pose',{id:p.id,pos:p.pos,yaw:p.yaw,anim:p.anim,zone:p.zone})
      }
    })
    let measuredAt=0
    socket.on('pingTime',done=>{
      if (typeof done!=='function' || !pings()) return
      done()
      const start=Date.now(), target=bound()
      if (!target || start-measuredAt<2500) return
      measuredAt=start
      // Only a server-clock round trip determines sync tolerance, not a client-provided number.
      socket.timeout(2500).emit('roundTrip',err=>{
        if (err || bound()!==target) return
        const player=target.active.data.room.players.find(p=>p.id===target.id)
        const rtt=Math.min(400,Math.max(0,Date.now()-start))
        if (player) player.pingMs=player.pingMs? Math.round(.6*player.pingMs+.4*rtt):rtt
      })
    })
    const clear=()=>{if (binding) release(binding,socket); binding=undefined}
    socket.on('leave',done=>{clear(); if(typeof done==='function') done()})
    socket.on('disconnect',clear)
  })

  const timer=setInterval(()=>{
    const now=Date.now()
    for (const [key,record] of opening) if (record.until<=now) opening.delete(key)
    for (const [ip,gate] of entrants) if (gate.until<=now) entrants.delete(ip)
    for (const [code,live] of active) {
      if (!live.clients.size) {
        if (now-live.idleAt>=idleMs) active.delete(code)
        continue
      }
      if (!live.data.room.started) continue
      try {
        const before=live.data.room, data=structuredClone(live.data)
        addClock(data.room,now)
        const events=tick(data.room,now)
        settlePair(data,before)
        if (events.length || now-live.savedAt>=10_000) persist(live,data,now)
        else live.data=data
        publish(live,before,events)
      } catch (error) {
        logFailure(error)
        io.to(channel(code)).emit('notice',unavailable)
      }
    }
  },250)
  timer.unref()
  return {
    activeCount:()=>active.size,
    stop() {
      shuttingDown=true
      clearInterval(timer)
      for (const live of active.values()) {
        for (const socket of live.clients.values()) socket.disconnect(true)
      }
    }
  }
}
