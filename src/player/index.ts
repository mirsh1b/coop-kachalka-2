import { PerspectiveCamera, Scene, Vector3 } from 'three'
import type { Appearance, Anchor, GameAction, GameSettings, Motion, PlayerState, RoomState } from '../../shared/types'
import { growth, GEAR, movement } from '../../shared/rpg'
import { layout, scenery, stage } from '../../shared/world/layout'
import { Avatar, novice, type Build, type Outfit } from './avatar'
import { Controls } from './controls'
import { Movement, nearest, deltaAngle, ease, railSpeed } from './movement'
import { Orbit, previewCamera } from './camera'
import { neutral } from './pose'
import type { PullupRailTarget } from './pull-up'
import { stationScale, weightOptions } from '../../shared/rpg/loadout'
import { CARDIO_GAP_MS, EXERCISES } from '../../shared/rpg'
import { RepFilm,repLength } from './rep-film'
import { LiftFilm } from './lift-film'
import {benchApproach,benchExitLength,pressBench,type BenchTarget,type BenchExit} from './bench-press'
import {levelFraction,targetStature,BARE_START,BARE_END} from './physique'
import { Props } from './props'
import { Nameplate } from './nameplate'
import { Field, Link } from './effects'
import { Companion } from './companion'
import { Contact } from './contact'
import {cardioLane} from '../world/cardio-visual'
import {restSeat} from '../world/rest-visual'
import {cardioAnchor,leftCardio} from '../../shared/world/cardio'

export interface PlayerHooks {
  move:(motion:Motion)=>void
  interact:()=>void
  interactionBlocked?:()=>boolean
  nearby:(a:Anchor|null)=>void
  action?:(action:GameAction)=>void
  training?:()=>Anchor|null
  editing?:()=>Appearance|null
}

// Backward-compatible with v3 room snapshots; partial attempts exist only on the server.
type PartialLift={objectId:number;taps:number;target:number;expiresAt:number}
const isLocomotor=(exercise:number)=>exercise===10||exercise===15||exercise===16
const isMoving=(anim:string)=>anim==='walk'||anim==='run'||anim==='sprint'||anim==='jump'
class Figure {
  readonly avatar=new Avatar()
  readonly pos=new Vector3()
  readonly goal=new Vector3()
  readonly cue=neutral()
  yaw=0
  zone=-1
  build:Build=novice
  gear:Outfit={}
  private gearId=''
  private repFilm=new RepFilm()
  private pullupRail:PullupRailTarget={x:0,y:0,z:0,yaw:0}
  private previousPullup?:Anchor
  private readonly benchTarget:BenchTarget={x:0,y:0,z:0,yaw:0,primary:true}
  private benchEnd?:BenchExit
  private benchKg=0
  private benchWasOn=false
  get cameraExercise(){return this.exercise??(this.avatar.pullupDismounting?this.previousPullup:undefined)}
  private linkedStamp=0
  private linkedAge=0
  private linkedLength=.85
  private basisTick=-1
  private basisStation=0
  private basisKg=0
  private basisStep=0
  private restMix=0
  private anchorSeat?:Anchor
  private liftFilm=new LiftFilm()
  private wasLift=0
  private rep=-1
  private age=0
  readonly props:Props
  private label?:Nameplate
  private field:Field
  private companion:Companion
  private contact:Contact
  private celebration=0
  private shownVictory=false
  private growthTick=-1
  private progress=1
  private wasEditing=false
  private lastRecord=0
  cinematic=0
  contest=false
  exercise?:Anchor
  constructor(scene:Scene,remote:boolean){
    this.avatar.root.name=remote?'Напарник (3D)':'Игрок (3D)'
    this.props=new Props(scene)
    this.field=new Field(scene)
    this.companion=new Companion(scene)
    this.contact=new Contact(scene)
    if(remote)this.label=new Nameplate(scene)
    scene.add(this.avatar.root)
  }
  badge(camera:PerspectiveCamera,p:PlayerState,hidden:boolean){
    if(hidden){this.label?.hide();return}
    const pose=this.avatar.pose
    const base=pose.hip.y+(.83+this.avatar.torsoRise)*Math.cos(pose.pitch)
    this.label?.update(camera,p,this.pos,Math.max(base+.53,pose.hands[0].y+.26,pose.hands[1].y+.26))
  }
  update(dt:number,time:number,room:RoomState,p:PlayerState,slot:number,anchors:Anchor[],self:Movement|null,cooperative:boolean,effects:boolean,training?:Anchor|null,editing?:Appearance|null,benchLane?:0|1){
    const c=this.cue
    c.anim=self?.anim??p.anim
    c.exercise=c.lift=0
    c.risk=c.liftHeight=c.effort=c.contact=c.stationKg=c.ratedKg=c.rest=undefined
    c.coop=-1
    c.relay=false
    c.pullupRail=undefined
    c.benchTarget=c.benchActive=c.benchExit=undefined
    this.contest=false
    c.link=0
    c.load=p.lastLoad||1
    c.sync=p.lastSync?Math.max(0,1-(room.now-p.lastSync)/590):0
    this.cinematic=Math.max(0,this.cinematic-dt)
    if(this.lastRecord!==p.record){
      if(this.lastRecord>0)this.cinematic=1
      this.lastRecord=p.record
    }
    this.exercise=undefined
    const yaw=self?.yaw??p.yaw
    if(self)this.goal.copy(self.pos)
    else this.goal.set(p.pos.x,p.pos.y,p.pos.z)
    let facing=yaw
    if(this.rep!==p.lastRep){
      this.rep=p.lastRep
      this.age=Math.max(0,(room.now-this.rep)*.001)
    }else this.age+=dt
    if(this.growthTick!==room.tick){
      this.growthTick=room.tick
      this.build=growth(p)
      this.progress=levelFraction(p.level,p.xp,p.xpNext)
    }
    const victory=room.coop?.phase==='won'
    if(victory&&!this.shownVictory)this.celebration=room.coop?.kind==='earth'?10.1:5.25
    this.shownVictory=victory
    this.celebration=Math.max(0,this.celebration-dt)
    const id=Object.values(p.equipment).join('|')
    if(id!==this.gearId){
      this.gearId=id
      this.gear={}
      for(const item of GEAR) if(p.equipment[item.slot]===item.id){
        this.gear[item.slot]=item.color
        if(item.slot==='head')this.gear.hatStyle=item.zone>=10?'crown':item.zone===4?'cap':'band'
        if(item.slot==='shoes')this.gear.shoeStyle=item.zone===2?'slippers':item.zone===7?'winged':undefined
      }
    }
    const preview=!!editing&&!!self
    const confirmedRest=(p as PlayerState&{resting?:{startedAt:number;x:number;z:number;interrupted?:true}|null}).resting
    const visualRest=!!confirmedRest&&!confirmedRest.interrupted&&!editing&&!cooperative&&!isMoving(c.anim)
    if(this.zone!==p.zone){this.restMix=0;this.anchorSeat=undefined}
    this.restMix+=(Number(visualRest)-this.restMix)*ease(visualRest?4.7:8.5,dt)
    if(this.restMix<.002)this.restMix=0
    if(visualRest&&!this.anchorSeat)this.anchorSeat=anchors.find(a=>a.kind==='rest'&&Math.hypot(a.x-confirmedRest!.x,a.z-confirmedRest!.z)<3.8)
    if(!visualRest && !this.restMix)this.anchorSeat=undefined
    const raw=(p as PlayerState&{liftAttempt?:PartialLift|null}).liftAttempt
    const risk=raw&&raw.taps>0&&raw.target>0&&raw.expiresAt>room.now?raw:undefined
    const stationId=training?.kind==='lift'?+training.id:0
    const canShow=!editing&&!cooperative&&(this.zone<0||this.zone===p.zone)
    if(!canShow||training?.kind==='exercise')this.liftFilm.reset()
    const fit=canShow&&training?.kind!=='exercise'
    if(this.wasLift&&!stationId&&training!==undefined)this.liftFilm.release()
    this.wasLift=stationId
    const valid=fit&&this.rep>0&&this.age<.60?p.lastObject:0
    const carriedId=stationId||risk?.objectId||valid||this.liftFilm.id
    this.liftFilm.update(dt,fit?stationId:0,fit?risk?.objectId||0:0,risk?risk.taps/risk.target:0,valid,this.rep,Math.min(1,(carriedId-1)/49))
    const film=fit?this.liftFilm.id:0
    const seated=this.restMix>0&&!!this.anchorSeat
    const remoteStation=!self&&!isMoving(c.anim)&&p.weightStation?p.weightStation:0
    const station=training?.kind==='exercise'?training:film?anchors.find(a=>a.kind==='lift'&&+a.id===film):
      remoteStation?anchors.find(a=>a.kind==='exercise'&&+a.id===remoteStation):undefined
    const animateLast=this.rep>0 && this.age<(p.lastExercise?1.35:1.12) && (p.lastExercise||p.lastObject)
    const primary=station?.kind==='exercise'?Number(station.id):p.lastExercise
    if(editing){
      // A local turntable; no position, appearance or equipment is written to the network.
      c.anim='idle'
      if(preview){
        this.goal.set(0,0,4)
        facing=.045+.24*Math.sin(time*.85)
      }
    }else if(cooperative && room.coop){
      const team=room.coop
      const moving=team.kind==='carry'||team.kind==='push'
      c.coop=moving?(team.kind==='push'?.144:.288):team.progress
      this.goal.set(slot===0?-1.2:1.2,0,stage.z+(moving?(stage.endZ-stage.z)*team.progress:0))
      facing=slot===0?Math.PI/2:-Math.PI/2
      c.anim=moving&&c.anim==='walk'?'walk':'idle'
    }else if(room.coop?.kind==='contest'&&room.coop.phase==='active'&&!isMoving(c.anim)){
      const team=room.coop
      const n=team.reps[p.id]||0
      const elapsed=(room.now-(team.lastRep[p.id]||0))/690
      this.contest=true
      c.anim='idle'
      c.phase=Math.min(1,Math.max(0,elapsed))
      // Demonstrate actual counted attempts, without changing authoritative
      // coordinates or inventing a second competitive timer.
      c.load=team.contestId===1?3:2
      if(team.contestId===3){
        c.relay=true
        if(n&&elapsed<1)c.anim='run'
      }else if(team.contestId===6)c.exercise=[2,5,6][Math.max(0,n-1)%3]
      else c.exercise=team.contestId===1?6:2
    }else if(p.cardio && !p.cardio.interrupted && !leftCardio(p,p.cardio) && !isMoving(c.anim)){
      // The treadmill runs only while the server accepts the cadence.
      // Saved/world motion is untouched; walking away immediately regains the usual pose.
      c.anim=p.cardio.lastTapAt && room.now<p.cardio.lastTapAt+CARDIO_GAP_MS?'run':'idle'
      const lane=cardioLane(cardioAnchor,slot)
      this.goal.set(lane.x,lane.y,lane.z)
      this.exercise=cardioAnchor
      facing=lane.yaw
    }else if((station||training===undefined&&animateLast)&&(!isMoving(c.anim)||isLocomotor(primary)||film>0)){
      // Stay at the station between repetitions, not back at the approach point.
      // Remote actors still use only confirmed server timestamps.
      c.exercise=station?(station.kind==='exercise'?Number(station.id):0):p.lastExercise
      c.lift=station?(station.kind==='lift'?Number(station.id):0):p.lastObject
      c.phase=animateLast&&c.exercise===p.lastExercise&&c.lift===p.lastObject?Math.min(1,this.age/.78):0
      if(c.lift){
        if(!film)c.lift=0
        else {
          c.liftHeight=this.liftFilm.height;c.phase=this.liftFilm.phase;c.effort=this.liftFilm.effort;c.contact=this.liftFilm.contact
          if(this.liftFilm.beat==='straining')c.risk=this.liftFilm.effort
          c.anim='idle'
        }
      }
      this.exercise=anchors.find(a=>a.kind===(c.exercise?'exercise':'lift')&&a.id===String(c.exercise||c.lift))
      if(this.exercise){
        const a=this.exercise
        const partner=room.players[slot===0?1:0]
        const shared=!!partner&&partner.online&&partner.zone===p.zone&&((c.exercise>0&&partner.weightStation===c.exercise)||
          (partner.lastExercise===c.exercise&&partner.lastObject===c.lift&&room.now-partner.lastRep<1350))
        if(shared&&partner&&(c.exercise===17||c.exercise===18)){
          c.link=slot===0?1:-1
        }
        const bodyGrowth=Math.max(this.avatar.stature,partner?targetStature(levelFraction(partner.level,partner.xp,partner.xpNext))-BARE_START:0)
        const broad=Math.min(1,Math.max(0,(bodyGrowth-.22)/(BARE_END-BARE_START-.22)))
        this.props.place(this.goal,a,c,slot,shared,broad*broad*(3-2*broad),benchLane)
        facing=a.yaw
        if(c.exercise===4){
          const bench=this.benchTarget
          bench.x=this.goal.x;bench.y=this.goal.y;bench.z=this.goal.z;bench.yaw=facing
          bench.primary=Math.abs(bench.x-a.x)<.12
          c.benchTarget=bench
        }
        if(c.exercise===8){
          const rail=this.pullupRail
          rail.x=this.goal.x;rail.y=this.goal.y;rail.z=this.goal.z;rail.yaw=facing
          c.pullupRail=rail
          this.previousPullup=a
        }
      }
    }else if(c.anim==='idle'){
      if(this.celebration>0)c.anim='victory'
      else if(p.energy<p.maxEnergy*.14)c.anim='tired'
    }
    if(seated&&!editing&&!cooperative&&!c.exercise&&!c.lift){
      const seat=this.anchorSeat!,blend=this.restMix*this.restMix*(3-2*this.restMix)
      // Do not touch the motor or a saved coordinate. Walking interrupts the
      // blend; a server acknowledgement, not pressing E, begins sitting.
      const spot=restSeat(seat,slot)
      this.goal.x+=(spot.x-this.goal.x)*blend
      this.goal.z+=(spot.z-this.goal.z)*blend
      facing+=deltaAngle(spot.yaw,facing)*blend
      c.rest=blend
    }
    if(c.exercise===4&&c.benchTarget){
      this.benchWasOn=true;this.benchEnd=undefined
    }else if(this.benchWasOn){
      const onBench=!c.exercise&&!c.lift&&!editing&&!cooperative&&!seated&&this.zone===p.zone
      if(onBench&&this.avatar.benchPressReady){
        if(!this.benchEnd){
          const [l,r]=this.avatar.pose.hands
          this.benchEnd={time:0,y:(l.y+r.y)/2,z:(l.z+r.z)/2,held:this.avatar.holdingBenchBar}
        }
        // A genuine walk is free after the short return to the cradle; the
        // server and the motor have already been released by the usual E.
        const end=this.benchEnd
        if(end.time<benchExitLength(end)&&(!isMoving(c.anim)||(end.held&&end.time<.225))){
          const bench=this.benchTarget
          c.benchTarget=bench;c.benchExit=end;c.exercise=4
          this.goal.set(bench.x,bench.y,bench.z);facing=bench.yaw
          end.time+=Math.min(.075,Math.max(0,dt))
        }else {this.benchWasOn=false;this.benchEnd=undefined}
      }else {this.benchWasOn=false;this.benchEnd=undefined}
    }
    if(c.benchTarget){
      const place=1-this.avatar.benchPlacement
      this.goal.x+=(c.benchTarget.x<0?1:-1)*benchApproach.x*place
      this.goal.z+=benchApproach.z*place
    }
    const ex=c.exercise
    if(ex&&(this.basisStation!==ex||this.basisTick!==room.tick)){
      const opt=weightOptions(p,ex,room.world)
      this.basisKg=opt.minKg||Math.max(.1,Math.round(EXERCISES[ex-1].weight*stationScale(p.zone||room.world.unlocked)*10)/10)
      this.basisStep=opt.step
      this.basisTick=room.tick;this.basisStation=ex
    }
    const base=ex?this.basisKg:0
    const chosen=ex?(p.stationWeights?.[ex]??(p.weightStation===ex&&p.weightLocked&&p.lastExercise===ex?p.lastWeight:undefined)??base):0
    // An accepted rep can arrive while the avatar is still approaching the
    // rail. Reserve its film then start the full motion as the hands connect.
    const filmDt=(ex===8&&c.pullupRail&&!this.avatar.pullupReady)||
      (ex===4&&c.benchTarget&&!this.avatar.benchPressReady)?0:dt
    this.repFilm.update(filmDt,c.benchExit?0:ex,chosen,base,this.rep,p.lastExercise,p.lastWeight??0,this.age<.57,.95)
    if(ex&&!this.contest){
      if(ex===4)c.benchActive=!c.benchExit&&this.repFilm.active
      c.ratedKg=base;c.stationKg=c.benchExit&&this.benchKg?this.benchKg:this.repFilm.kg||chosen;c.loadStep=this.basisStep;c.owner=p.name
      if(ex===4&&!c.benchExit)this.benchKg=c.stationKg
      if(c.link){
        const mate=room.players[slot?0:1]
        const stamp=Math.max(p.lastExercise===ex?p.lastRep:0,mate?.lastExercise===ex?mate.lastRep:0)
        if(this.linkedStamp!==stamp){
          this.linkedStamp=stamp
          this.linkedAge=Math.max(0,(room.now-stamp)*.001)
          this.linkedLength=repLength(Math.max(c.stationKg,mate?.lastExercise===ex?mate.lastWeight||0:0),base)
        }else this.linkedAge+=dt
        // Both athletes sample the same authoritative start, then animate on
        // presentation time between network snapshots, not in discrete ticks.
        c.phase=stamp?Math.min(1,this.linkedAge/this.linkedLength):0
      }else {this.linkedStamp=0;c.phase=this.repFilm.phase}
    }
    if(isMoving(c.anim)||isLocomotor(c.exercise)||c.exercise===11){
      c.stride+=dt*(c.anim==='sprint'?15:c.anim==='walk'||c.exercise===11?8:12)
    }
    const landing=!!this.previousPullup&&this.zone===p.zone&&!editing&&!c.exercise&&!c.lift&&c.coop<0&&!(c.rest??0)&&
      (c.anim==='idle'||c.anim==='tired')&&(this.avatar.pullupReady||this.avatar.pullupDismounting)
    if(landing)facing=this.previousPullup!.yaw
    const snap=this.zone!==p.zone||this.pos.distanceToSquared(this.goal)>32||this.wasEditing!==preview
    this.wasEditing=preview
    this.zone=p.zone
    const weight=snap?1:ease(landing?8:self?28:15,dt)
    this.pos.lerp(this.goal,weight)
    this.yaw+=deltaAngle(facing,this.yaw)*(snap?1:ease(18,dt))
    this.avatar.root.position.copy(this.pos)
    this.avatar.root.rotation.y=this.yaw
    this.avatar.root.visible=!editing||preview
    this.avatar.draw(snap?1:dt,time+slot*.49,c,preview?editing:p.look,this.build,preview?undefined:this.gear,preview?0:p.level,
      {progress:this.progress,sportTop:slot===1})
    this.contact.update(this.avatar,this.exercise?.kind==='cardio'?10:c.exercise)
    this.props.update(this.avatar,c,dt)
    this.field.update(time,room,p,this.pos,this.gear,effects&&!editing,c.anim)
    this.companion.update(dt,time,p,this.pos,this.yaw,slot?1:-1,anchors,cooperative||!!editing||!!this.exercise)
  }
  dispose(){this.contact.dispose();this.companion.dispose();this.field.dispose();this.label?.dispose();this.props.dispose();this.avatar.dispose()}
}
export function createPlayers(scene:Scene,camera:PerspectiveCamera,canvas:HTMLCanvasElement,selfId:string,hooks:PlayerHooks){
  const input=new Controls(canvas,()=>hooks.interact(),hooks.interactionBlocked)
  const motor=new Movement()
  const orbit=new Orbit(camera)
  const link=new Link(scene)
  let effects=true,shake=true
  const figures=new Map<string,Figure>()
  const displayedWeights=new Set<number>()
  const benchBars={mainPress:false,mainRackY:Number(pressBench.rackY),mainOccupant:''}
  // Bench placement is a visual reservation, not the strength/weight lock.
  const occupiedPressLanes=new Map<string,0|1>()
  scene.userData.playerLiftDisplays=displayedWeights
  scene.userData.playerBenchBars=benchBars
  let zone=-1,lastAnchor:Anchor|null=null
  let anchors:Anchor[]=[]
  let collision:ReturnType<typeof scenery>=[]
  let accumulated=0
  let wasTeam=false
  let resetRequested=false
  let speed=1,jump=1,teamSprint=1
  return {
    reset:()=>{resetRequested=true;input.clear()},
    input:(x:number,z:number,leap=false)=>input.input(x,z,leap),
    sensitivity:(scale:number)=>{input.sensitivity=scale},
    settings:(settings:GameSettings)=>{
      input.sensitivity=settings.sensitivity
      effects=settings.effects&&settings.quality!=='low'
      shake=settings.shake
    },
    update(dt:number,time:number,room:RoomState,blocked:boolean){
      benchBars.mainOccupant=''
      const me=room.players.find(p=>p.id===selfId)
      if(!me)return
      displayedWeights.clear();benchBars.mainPress=false;benchBars.mainRackY=pressBench.rackY
      const team=room.coop
      const busy=!!team&&team.zone===me.zone&&team.phase!=='invite'&&team.kind!=='marathon'&&team.kind!=='contest'
      input.blocked=blocked
      dt=Math.min(.1,Math.max(dt,0))
      if(me.zone!==zone||wasTeam!==busy)occupiedPressLanes.clear()
      if(resetRequested||me.zone!==zone||wasTeam!==busy){
        motor.reset(me.pos.x,me.pos.y,me.pos.z,me.yaw)
        anchors=layout(me.zone)
        collision=[...anchors,...scenery(me.zone),...((scene.userData.worldLoadCollision as ReturnType<typeof scenery>|undefined)??[])]
        zone=me.zone
        wasTeam=busy
        resetRequested=false
      }
      accumulated+=dt
      if(accumulated>=.05){
        const rate=movement(me,room.world)
        teamSprint=room.players.some(p=>p.id!==me.id&&p.online&&p.zone===me.zone)?rate.sprint:1
        speed=rate.speed
        jump=rate.jump
      }
      const editing=hooks.editing?.()
      const training=busy?null:hooks.training?.()
      const advancing=busy&&team?.phase==='active'&&(team.kind==='carry'||team.kind==='push')
      if(advancing)motor.onRail(dt,input,room.players.indexOf(me),stage.z,stage.endZ,railSpeed(room,speed))
      else {
        const lane=training?.kind==='exercise'?isLocomotor(Number(training.id)):
          training===undefined&&isLocomotor(me.lastExercise)&&room.now-me.lastRep<1350
        const treadmill=!busy&&lane&&input.z>0&&input.x===0
        motor.update(dt,input,collision,busy||treadmill,speed*(input.sprint?teamSprint:1),jump,me.zone)
        if(treadmill)motor.anim='run'
      }
      if(accumulated>=.05&&(!busy||advancing)){
        accumulated%=.05
        const {x,y,z}=motor.pos
        hooks.move({pos:{x,y,z},yaw:motor.yaw,anim:motor.anim})
      }
      const close=busy?null:nearest(motor.pos,anchors)
      if(close!==lastAnchor){ lastAnchor=close; hooks.nearby(close) }
      for(const [id,fig] of figures)if(!room.players.some(p=>p.id===id&&p.zone===zone&&p.online)){
        fig.dispose()
        figures.delete(id)
      }
      const partner=room.players.find(p=>p.id!==selfId&&p.online&&p.zone===zone)
      const connectedHere=(p:PlayerState)=>!busy&&p.zone===zone&&p.online
      const benchConfirmed=(p:PlayerState)=>connectedHere(p)&&(p.weightStation===4||
        (p.lastExercise===4&&p.lastRep>0&&room.now-p.lastRep<1350))
      const benchReturning=(p:PlayerState)=>connectedHere(p)&&!!figures.get(p.id)?.cue.benchTarget
      for(const id of occupiedPressLanes.keys()){
        const p=room.players.find(other=>other.id===id)
        if(!p||(!benchConfirmed(p)&&!benchReturning(p)))occupiedPressLanes.delete(id)
      }
      const mainFree=()=>![...occupiedPressLanes.values()].includes(0)
      // Keep incumbents through the entire approach and return. Confirmed
      // snapshots reserve a free lane before a local-only, still pending E.
      for(const p of room.players){
        if(benchConfirmed(p)&&!occupiedPressLanes.has(p.id))occupiedPressLanes.set(p.id,mainFree()?0:1)
      }
      const pendingBench=training?.kind==='exercise'&&training.id==='4'?(mainFree()?0:1):undefined
      for(let i=0;i<room.players.length;i++){
        const player=room.players[i]
        if(!player.online||player.zone!==zone)continue
        let fig=figures.get(player.id)
        if(!fig){fig=new Figure(scene,player.id!==selfId);figures.set(player.id,fig)}
        const local=player.id===selfId
        fig.update(dt,time,room,player,i,anchors,local?motor:null,busy,effects,local?training:undefined,editing,
          occupiedPressLanes.get(player.id)??(local?pendingBench:undefined))
        if(fig.cue.benchTarget?.primary){
          if(!benchBars.mainOccupant)benchBars.mainOccupant=player.id
          benchBars.mainRackY=Math.max(benchBars.mainRackY,fig.avatar.benchRackHeight)
          if(fig.avatar.holdingBenchBar)benchBars.mainPress=true
        }
        if(local&&editing)previewCamera(camera,false)
        else if(local) orbit.follow(dt,input,fig.pos,fig.build.mass,anchors,busy,fig.cameraExercise,
          team?.objectId||0,team?.kind==='carry'||team?.kind==='push',fig.cinematic,
          fig.contest||((fig.cue.rest??0)>.46)||['dance','flex','victory','joy'].includes(fig.cue.anim)?fig.yaw:undefined,
          shake,team?.progress,fig.props.pairCenter,partner?.pos,fig.avatar.stature,me.zone)
      }
      link.update(time,figures.get(room.players[0]?.id)?.pos,figures.get(room.players[1]?.id)?.pos,!editing&&effects&&room.world.unionUntil>room.now)
      for(const player of room.players){
        if(player.id!==selfId)figures.get(player.id)?.badge(camera,player,busy||!!editing)
      }
    },
    dispose(){
      displayedWeights.clear()
      if(scene.userData.playerLiftDisplays===displayedWeights)delete scene.userData.playerLiftDisplays
      if(scene.userData.playerBenchBars===benchBars)delete scene.userData.playerBenchBars
      input.dispose()
      link.dispose()
      for(const f of figures.values())f.dispose()
      figures.clear()
    },
  }
}

export function createPreview(scene:Scene,camera:PerspectiveCamera){
  const a=new Avatar(),b=new Avatar(),cue=neutral()
  const first=new Contact(scene),second=new Contact(scene)
  scene.add(a.root,b.root)
  return {
    update(dt:number,time:number,look:Appearance,friend?:Appearance){
      previewCamera(camera,!!friend)
      a.root.position.set(friend?-.57:0,0,4)
      a.root.rotation.y=.27+.17*Math.sin(time*.81)
      cue.anim=time%8>6.2?'flex':'idle'
      a.draw(dt,time,cue,look)
      b.root.visible=!!friend
      if(friend){
        b.root.position.set(.57,0,4)
        b.root.rotation.y=-.28+.09*Math.sin(time*.65)
        cue.anim=time%10<2.1?'dance':'idle'
        b.draw(dt,time+.78,cue,friend,novice,{},0,{progress:1,sportTop:true})
      }
      first.update(a)
      second.update(b)
    },
    dispose(){first.dispose();second.dispose();a.dispose();b.dispose()}
  }
}
