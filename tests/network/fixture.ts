/** Offline test preparation only; no imports from the game or production server into this module. */
import { randomUUID } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { RoomStore, digest, issueToken } from '../../server/persistence'
import { defaultLook, position } from '../../server/input'
import { createPlayerProgress, createRoomProgress } from '../../shared/rpg'
import type { RoomState, Ticket } from '../../shared/types'
import { applyRoomFixture } from '../game/fixture'

export function createFixture(zone=1) {
  const saveDir=mkdtempSync(join(tmpdir(),'gym-qa-'))
  const store=new RoomStore(saveDir), code=store.allocate()
  const ticket=():Ticket=>({id:randomUUID(),token:issueToken(),seq:0,code})
  const tickets:[Ticket,Ticket]=[ticket(),ticket()]
  const room:RoomState={
    code,started:true,now:Date.now(),tick:1,coop:null,world:createRoomProgress(),
    players:tickets.map(({id},index)=>({
      ...createPlayerProgress(), id, name:index?'Юля':'Влад', online:false, ready:false,
      zone, anim:'idle', pos:position(index), yaw:Math.PI, look:defaultLook(index)
    }))
  }
  applyRoomFixture(room,zone)
  const slots=Object.fromEntries(tickets.map(t=>[t.id,{digest:digest(t.token),lastSeq:0}]))
  store.commit({version:1,room,slots})
  return {saveDir,code,tickets,cleanup:()=>rmSync(saveDir,{recursive:true,force:true})}
}

/** Use via context.addInitScript(seedBrowser,fixture.tickets[0]) before opening the game. */
export function seedBrowser(ticket:Ticket) {
  if (location.protocol!=='http:' && location.protocol!=='https:') return
  localStorage.setItem('gym-of-gods:room:1:latest',ticket.code)
  localStorage.setItem('gym-of-gods:room:1:'+ticket.code,ticket.token)
}
