import { PerspectiveCamera, Scene, Vector3 } from 'three'
import type { Appearance, Anchor, GameAction, GameSettings, Motion, PlayerState, RoomState } from '../../shared/types'
import { growth, GEAR, movement } from '../../shared/rpg'
import { layout, scenery, stage } from '../../shared/world/layout'
import { Avatar, novice, type Build, type Outfit } from './avatar'
import { Controls } from './controls'
import { Movement, nearest, deltaAngle, ease, railSpeed } from './movement'
import { Orbit, previewCamera } from './camera'
import { neutral } from './pose'
import { Props } from './props'
import { Nameplate } from './nameplate'
import { Field, Link } from './effects'
import { Companion } from './companion'
import { Contact } from './contact'

export interface PlayerHooks {
  move:(motion:Motion)=>void
  interact:()=>void
  nearby:(a:Anchor|null)=>void
  action?:(action:GameAction)=>void
  training?:()=>Anchor|null
  editing?:()=>Appearance|null
}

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
  private wasEditing=false
  private lastRecord=0
  cinematic=0
  contest=false
  exercise?:Anchor
  constructor(scene:Scene,remote:boolean){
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
    const base=pose.hip.y+.83*Math.cos(pose.pitch)
    this.label?.update(camera,p,this.pos,Math.max(base+.53,pose.hands[0].y+.26,pose.hands[1].y+.26))
  }
  update(dt:number,time:number,room:RoomState,p:PlayerState,slot:number,anchors:Anchor[],self:Movement|null,cooperative:boolean,effects:boolean,training?:Anchor|null,editing?:Appearance|null){
    const c=this.cue
    c.anim=self?.anim??p.anim
    c.exercise=c.lift=0
    c.coop=-1
    c.relay=false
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
    const station=training?.kind==='exercise'||training?.kind==='lift'?training:undefined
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
    }else if((station||training===undefined&&animateLast)&&(!isMoving(c.anim)||isLocomotor(primary))){
      // Stay at the station between repetitions, not back at the approach point.
      // Remote actors still use only confirmed server timestamps.
      c.exercise=station?(station.kind==='exercise'?Number(station.id):0):p.lastExercise
      c.lift=station?(station.kind==='lift'?Number(station.id):0):p.lastObject
      c.phase=animateLast&&c.exercise===p.lastExercise&&c.lift===p.lastObject?Math.min(1,this.age/.78):0
      this.exercise=anchors.find(a=>a.kind===(c.exercise?'exercise':'lift')&&a.id===String(c.exercise||c.lift))
      if(this.exercise){
        const a=this.exercise
        const partner=room.players[slot===0?1:0]
        const shared=!!partner&&partner.online&&partner.zone===p.zone&&partner.lastExercise===c.exercise&&
          partner.lastObject===c.lift&&room.now-partner.lastRep<1350
        if(shared&&partner&&(c.exercise===17||c.exercise===18)){
          c.link=slot===0?1:-1
          // Both ends share one phase, even when the network delivers reps a few frames apart.
          c.phase=Math.max(0,Math.min(1,(room.now-Math.max(p.lastRep,partner.lastRep))/780))
        }
        this.props.place(this.goal,a,c,slot,shared)
        facing=a.yaw
      }
    }else if(c.anim==='idle'){
      if(this.celebration>0)c.anim='victory'
      else if(p.energy<p.maxEnergy*.14)c.anim='tired'
    }
    if(isMoving(c.anim)||isLocomotor(c.exercise)||c.exercise===11){
      c.stride+=dt*(c.anim==='sprint'?15:c.anim==='walk'||c.exercise===11?8:12)
    }
    const snap=this.zone!==p.zone||this.pos.distanceToSquared(this.goal)>32||this.wasEditing!==preview
    this.wasEditing=preview
    this.zone=p.zone
    const weight=snap?1:ease(self?28:15,dt)
    this.pos.lerp(this.goal,weight)
    this.yaw+=deltaAngle(facing,this.yaw)*(snap?1:ease(18,dt))
    this.avatar.root.position.copy(this.pos)
    this.avatar.root.rotation.y=this.yaw
    this.avatar.root.visible=!editing||preview
    this.avatar.draw(snap?1:dt,time+slot*.49,c,preview?editing:p.look,this.build,preview?undefined:this.gear,preview?0:p.level)
    this.contact.update(this.avatar,c.exercise)
    this.props.update(this.avatar,c)
    this.field.update(time,room,p,this.pos,this.gear,effects&&!editing,c.anim)
    this.companion.update(dt,time,p,this.pos,this.yaw,slot?1:-1,anchors,cooperative||!!editing||!!this.exercise)
  }
  dispose(){this.contact.dispose();this.companion.dispose();this.field.dispose();this.label?.dispose();this.props.dispose();this.avatar.dispose()}
}
export function createPlayers(scene:Scene,camera:PerspectiveCamera,canvas:HTMLCanvasElement,selfId:string,hooks:PlayerHooks){
  const input=new Controls(canvas,()=>hooks.interact())
  const motor=new Movement()
  const orbit=new Orbit(camera)
  const link=new Link(scene)
  let effects=true,shake=true
  const figures=new Map<string,Figure>()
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
      const me=room.players.find(p=>p.id===selfId)
      if(!me)return
      const team=room.coop
      const busy=!!team&&team.zone===me.zone&&team.phase!=='invite'&&team.kind!=='marathon'&&team.kind!=='contest'
      input.blocked=blocked
      dt=Math.min(.1,Math.max(dt,0))
      if(resetRequested||me.zone!==zone||wasTeam!==busy){
        motor.reset(me.pos.x,me.pos.y,me.pos.z,me.yaw)
        anchors=layout(me.zone)
        collision=[...anchors,...scenery(me.zone)]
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
        motor.update(dt,input,collision,busy||treadmill,speed*(input.sprint?teamSprint:1),jump)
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
      for(let i=0;i<room.players.length;i++){
        const player=room.players[i]
        if(!player.online||player.zone!==zone)continue
        let fig=figures.get(player.id)
        if(!fig){fig=new Figure(scene,player.id!==selfId);figures.set(player.id,fig)}
        const local=player.id===selfId
        fig.update(dt,time,room,player,i,anchors,local?motor:null,busy,effects,local?training:undefined,editing)
        if(local&&editing)previewCamera(camera,false)
        else if(local) orbit.follow(dt,input,fig.pos,fig.build.mass,anchors,busy,fig.exercise,
          team?.objectId||0,team?.kind==='carry'||team?.kind==='push',fig.cinematic,
          fig.contest||['dance','flex','victory','joy'].includes(fig.cue.anim)?fig.yaw:undefined,
          shake,team?.progress,fig.props.pairCenter,partner?.pos)
      }
      link.update(time,figures.get(room.players[0]?.id)?.pos,figures.get(room.players[1]?.id)?.pos,!editing&&effects&&room.world.unionUntil>room.now)
      for(const player of room.players){
        if(player.id!==selfId)figures.get(player.id)?.badge(camera,player,busy||!!editing)
      }
    },
    dispose(){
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
        b.draw(dt,time+.78,cue,friend)
      }
      first.update(a)
      second.update(b)
    },
    dispose(){first.dispose();second.dispose();a.dispose();b.dispose()}
  }
}
