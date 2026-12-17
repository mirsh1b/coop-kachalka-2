/** Offline fixture for browser/network QA. Not imported by the application.
 * Real two players must still agree to the challenge, move and repeat it. */
import type {RoomState} from '../../shared/types'
import {MUSCLES,ZONES,GEAR,PETS,xpRequired,updatePower} from '../../shared/rpg'

export function applyRoomFixture(room:RoomState,zone:number):void {
  const z=ZONES[zone-1]
  if(!z)throw new RangeError('Fixture zone must be 1..12')
  const w=room.world
  w.unlocked=zone
  w.completed=ZONES.slice(0,zone-1).map(z=>z.id)
  w.friendship=Math.min(30,zone*3)
  w.championship=zone>=5
  w.gymLevel=Math.min(10,zone)
  w.mars=zone===12
  w.fund=z.income*20000
  w.playTime=zone*540000; w.nextEvent=w.playTime+420000
  w.won=false; w.wonAt=0; w.divineSync=false
  room.coop=null
  for (const p of room.players){
    p.zone=zone; p.money=z.income*30000
    p.level=Math.min(100,zone*9); p.xp=0; p.xpNext=xpRequired(p.level)
    p.talentPoints=p.level-1; p.talents={}; p.lastRep=0
    p.stats.mass=48+zone*13
    for(const k of MUSCLES)p.stats[k]=z.required*.115
    if(zone>=3){
      p.inventory=GEAR.filter(g=>g.zone===zone).map(g=>g.id)
      for (const gear of GEAR.filter(g=>g.zone===zone))p.equipment[gear.slot]=gear.id
      p.pet=PETS[zone-1].id; p.pets[p.pet]=600
    }
    updatePower(p,w)
    p.energy=p.maxEnergy
  }
}
