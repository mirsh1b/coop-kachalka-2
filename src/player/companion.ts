import { Vector3, type Scene } from 'three'
import { petLevel } from '../../shared/rpg'
import type { Anchor, PlayerState } from '../../shared/types'
import { ease, deltaAngle, slide } from './movement'
import { Shapes } from './shapes'

const coat=[0xf2a343,0xeb7632,0xa7643f,0xffcf40,0xb58158,0xb86939,0xfff6e1,0x423e60,0xeab238,0x60decb,0x6358ee,0x82c9de]
const cream=0xffeed2, charcoal=0x20203a, white=0xfffaf0, gold=0xffc239, coral=0xf5544d
function band(g:Shapes,c:number){
  g.rod(c,0,.057,0,.178,.043,.151)
  g.box(white,0,.058,.151,.064,.03,.008)
  g.box(coral,0,.058,.157,.028,.026,.008)
  g.push(.185,.044,-.026,0,0,.53)
  g.ball(c,0,0,0,.021,.064,.018)
  g.pop()
}
function eye(g:Shapes,s:number,blink:boolean,x=.063,y=.002,z=.136){
  g.ball(charcoal,s*x,y,z,.021,blink?.004:.031,.012)
  if(!blink)g.ball(white,s*x-.005,y+.009,z+.011,.007)
}
function ear(g:Shapes,s:number,c:number,inside:number){
  g.ball(c,s*.122,.113,-.021,.067,.067,.044)
  g.ball(inside,s*.122,.113,.002,.048,.048,.03)
}
function gymBell(g:Shapes,s:number){
  g.push(s*.186,.021,.097,0,0,Math.PI*.5)
  g.rod(cream,0,0,0,.012,.124)
  for(const d of [-1,1])g.rod(charcoal,0,d*.055,0,.034,.024)
  g.pop()
}
/** Hand-made silhouettes, matched to the stable PETS order (one-based). */
export function drawPet(g:Shapes,id:number,t:number,pace:number,level:number){
  const c=coat[id-1],bird=id===4,ape=id===6||id===8,air=id===10||id===11
  const agile=id===2||id===3||id===5
  const blink=Math.cos(t*2.7)>.984
  const bob=.011*Math.sin(t*5)+.028*pace*Math.abs(Math.sin(t*9)),walk=pace*Math.sin(t*9)
  g.begin()
  g.push(0,.222+bob+(air?.40+.046*Math.cos(t*3.1):0),0,0,0,walk*.06)
  if(id===11){
    g.ball(c,0,.026,0,.191,.19,.317)
    g.ball(cream,0,-.045,.055,.181,.137,.262)
    g.ball(c,0,.031,-.256,.112,.105,.167)
    for(const s of [-1,1]){
      g.push(s*.149,-.033,.06,0,s*.14,s*(.63*Math.cos(t*4.6)))
      g.ball(0x9b8cff,s*.05,0,0,.126,.041,.087)
      g.pop()
      g.push(s*.102,.083+.071*Math.sin(t*3.8),-.4,0,s*-.58)
      g.ball(c,0,0,0,.142,.037,.081)
      g.pop()
      eye(g,s,blink,.077,.037,.289)
      g.ball(0xff9a94,.115*s,.008,.241,.037,.014,.028)
    }
    for(let i=0;i<5;i++){
      const phase=(t*1.35+i*.2)%1
      g.ball(0xa6f1ff,.065*Math.sin(i*2.4)*phase,.172+phase*.198,0,.017*(1-phase)+.007)
    }
  }else{
    const biped=!agile&&!air
    const belly=ape?0xf7ba82:id===7?white:id===8?0x9489b8:id===12?0x21314b:cream
    g.ball(c,0,0,0,id===8?.215:.142,biped?.179:.141,agile?.218:.126)
    g.ball(belly,0,-.013,.051,.121,.137,.107)
    for(const s of [-1,1]){
      const limb=id===7?charcoal:c
      const step=s*walk
      if(!air){
        g.ball(bird?0xfb7b25:limb,.077*s,-.17+.035*step,.026+.075*step,.062,.047,.081)
        if(agile)g.ball(limb,.084*s,-.16-.038*step,-.117-.075*step,.049,.049,.05)
      }
      if(air){
        g.push(s*.123,.014,-.029,0,0,s*(.42+.47*Math.sin(t*5.91)))
        for(let i=0;i<3;i++)g.ball(i===1?0xabf0ff:0xf8fdff,s*(.129-.018*i),-.046*i,0,.135-.017*i,.049,.043)
        g.pop()
        g.ball(c,.128*s,-.087,.076,.056,.073,.046)
      }else if(!agile){
        const flex=.068*Math.sin(t*3.1)
        g.push(s*.153,.014,.025,-.18,0,s*-.26)
        g.ball(limb,0,0,0,ape?.078:.053,.081,.071)
        g.ball(limb,.014*s,.017+flex,.081,.05,.058,.052)
        g.pop()
        if(id===1||id===6||id===9){
          g.push(0,.041+flex,.043)
          gymBell(g,s)
          g.pop()
        }else if(id===12){
          g.rod(gold,s*.166,.024,.094,.054,.072)
          g.ball(charcoal,s*.164,.061,.099,.056)
        }
      } else {
        g.ball(limb,.087*s,-.111+.035*step,.133+.037*step,.049,.101,.055)
        g.ball(cream,.087*s,-.171+.035*step,.145+.037*step,.051,.044,.059)
      }
    }
    if(id===2||id===3||id===6||air){
      g.push(0,.012,-.174,-.36,0,.35*Math.sin(t*3.8))
      g.ball(c,0,.072,0,.034,.099,.039)
      g.ball(id===2?cream:c,0,.178,0,.035,.063,.04)
      g.pop()
    }
    if(id===3){
      g.rod(coral,0,.092,.098,.141,.04)
      g.rod(gold,0,.050,.258,.033,.028)
      g.ball(gold,0,.023,.255,.029)
    }
    if(id===12){
      g.push(0,0,-.113,.32)
      g.box(0x9e3be8,0,.012,0,.295,.324,.018)
      g.pop()
      g.box(gold,0,.025,.165,.075,.075,.026)
    }
    g.push(0,agile?.145:.214,agile?.171:.024,-.047+.056*Math.cos(t*2.35),.069*Math.sin(t*2.7))
    g.ball(c,0,0,0,id===5?.15:.167,.151,id===5?.171:.149)
    if(id===1||id===9){
      for(const s of [-1,1]){
        ear(g,s,c,0xffaa97)
        g.ball(cream,.063*s,-.043,.108,.073,.065,.046)
      }
      g.box(white,0,-.071,.177,.042,.053,.012)
      g.ball(0x743c36,0,-.034,.163,.025,.02,.018)
      if(id===1)band(g,0x5388d4)
    }else if(id===2){
      for(const s of [-1,1]){
        g.push(s*.109,.108,-.009,0,0,Math.PI*.25)
        g.box(c,0,0,0,.135,.135,.062)
        g.box(0xffbb95,0,0,.032,.087,.087,.022)
        g.pop()
        g.ball(cream,s*.037,-.048,.13,.048,.032,.023)
        for(let i=0;i<2;i++)g.box(cream,s*.124,-.026-.017*i,.122,.091,.006,.007)
      }
      g.ball(0x71322b,0,-.029,.154,.019)
      band(g,coral)
    }else if(id===3||id===5){
      for(const s of [-1,1]){
        if(id===5)ear(g,s,c,0x8e5732)
        else g.ball(0x713525,.151*s,.012,0,.067,.135,.051)
      }
      g.ball(id===5?0x9b6242:cream,0,-.054,.151,.086,.061,.084)
      g.ball(charcoal,0,-.027,.223,.037,.025,.016)
      if(id===3)g.ball(0xeb6071,0,-.103,.224,.029,.044,.014)
    }else if(id===4){
      g.ball(0xff841e,0,-.045,.139,.104,.037,.093)
      g.ball(c,.024,.137,.011,.036,.068,.035)
      g.push(0,.089,0,.05)
      g.rod(0x4ab4e6,0,0,0,.16,.031)
      g.pop()
    }else if(ape){
      for(const s of [-1,1]){
        ear(g,s,c,belly)
        g.ball(belly,s*.054,0,.114,.066,.071,.04)
        if(id===8)g.box(charcoal,.062*s,.042,.155,.113,.025,.022)
      }
      g.ball(belly,0,-.053,.152,.093,.05,.058)
      g.box(charcoal,0,-.058,.207,.062,.007,.01)
    }else if(id===7){
      for(const s of [-1,1]){
        ear(g,s,charcoal,charcoal)
        g.ball(charcoal,.068*s,-.002,.121,.046,.054,.03)
      }
      g.ball(charcoal,0,-.043,.145,.028,.018,.019)
    }else if(id===10){
      for(const s of [-1,1]){
        g.push(s*.084,.144,-.027,0,0,-s*.43)
        g.rod(gold,0,0,0,.022,.124)
        g.ball(cream,0,.061,0,.027)
        g.pop()
      }
      g.ball(cream,0,-.056,.125,.09,.055,.061)
      for(const s of [-1,1])g.ball(charcoal,s*.034,-.043,.179,.008)
    }else if(id===12){
      g.rod(gold,0,.069,0,.174,.059,.166)
      g.box(gold,0,.067,.156,.041,.134,.034)
      for(const s of [-1,1]){
        g.push(s*.166,.127,0,0,0,-.85*s)
        g.ball(white,0,0,0,.047,.107,.041)
        g.pop()
      }
    }
    for(const s of [-1,1])eye(g,s,blink,.062,.003,id===7||ape?.155:id===5?.164:.137)
    if(id===9||level===10){
      g.rod(gold,0,.15,0,.123,.051)
      for(let j=0;j<6;j++){
        g.push(0,.18,0,0,j*Math.PI/3)
        g.ball(gold,0,0,.098,.029,.054,.029)
        g.ball(j%2?white:0x79f7eb,0,.054,.098,.018)
        g.pop()
      }
    }
    g.pop()
  }
  g.pop()
  g.end()
}
const goal=new Vector3()
/** Pet state is purely visual. Unlocks, experience and bonuses are authoritative. */
export class Companion {
  private model?:Shapes
  private stride=0
  private facing=0
  constructor(private scene:Scene){}
  update(dt:number,t:number,p:PlayerState,position:Vector3,yaw:number,side:number,fixtures:Anchor[],team:boolean){
    if(!p.pet||team){
      if(this.model)this.model.root.visible=false
      return
    }
    const id=Number(p.pet.slice(3))
    if(!Number.isInteger(id)||id<1||id>12)return
    if(!this.model){
      this.model=new Shapes()
      this.model.root.name='Питомец'
      this.scene.add(this.model.root)
      this.model.root.visible=false
    }
    const root=this.model.root
    const level=petLevel(p.pets[p.pet]||0)
    const s=Math.sin(yaw),c=Math.cos(yaw)
    goal.set(position.x+side*.87*c-.7*s,0,position.z-side*.87*s-.7*c)
    slide(goal,fixtures)
    const distance=root.position.distanceTo(goal)
    if(!root.visible||distance>6){
      root.position.copy(goal)
      this.facing=yaw
    }else{
      const k=ease(4.5,dt)
      if(distance>.134){
        const angle=Math.atan2(goal.x-root.position.x,goal.z-root.position.z)
        this.facing+=deltaAngle(angle,this.facing)*k
        root.position.lerp(goal,k)
      }else this.facing+=deltaAngle(yaw,this.facing)*k
    }
    root.rotation.y=this.facing
    root.visible=true
    root.scale.setScalar(.78+.026*level)
    this.stride+=(Math.min(1,distance*2)-this.stride)*ease(8,dt)
    drawPet(this.model,id,t,this.stride,level)
  }
  dispose(){
    this.model?.dispose()
    this.model=undefined
  }
}
