import {Form,PI,TAU,graphite,ink,white,chrome,gold,type Tint} from './art'
import type {Stage} from './architecture'

function rackBike(b:Form,c:Tint){
  for(const x of [-.54,.55]){
    b.ring(x,.318,0,.303,.028,0x293535,0,0,16)
    for(let i=0;i<5;i++){
      const a=i*TAU/5;b.rod([x,.318,0],[x+.28*Math.sin(a),.318+.28*Math.cos(a),0],.007,0x8f9b9b,4)
    }
  }
  b.rod([-.54,.32,0],[-.16,.71,0],.032,c).rod([-.16,.71,0],[.04,.32,0],.029,c)
  b.rod([-.54,.32,0],[.04,.32,0],.027,c).rod([.04,.32,0],[.35,.72,0],.031,c)
  b.rod([-.16,.71,0],[.35,.72,0],.03,c).rod([.35,.72,0],[.55,.32,0],.027,chrome)
  b.cushion(-.165,.78,0,.26,.061,.14,ink).rod([.35,.71,0],[.313,.86,0],.023,chrome)
  b.box(.31,.86,0,.042,.04,.32,graphite)
}
function transitStop(m:Form,l:Form,x:number,z:number){
  m.at(x,0,z,b=>{
    for(const xx of [-1.77,1.77]){
      b.box(xx,1.28,-.45,.07,2.56,.082,0x425754)
      b.box(xx,.16,-.45,.152,.31,.16,0x889389)
    }
    b.box(0,2.56,-.11,4.14,.136,1.54,0x3f5855,0,.058)
    b.box(0,2.51,.64,4.22,.19,.085,0xc1aa83)
    for(const xx of [-1.14,0,1.14]){
      b.box(xx,1.34,-.468,1.075,1.685,.038,0x9caeaa)
      b.box(xx,1.08,-.438,1.08,.085,.037,0xdfc095)
      b.box(xx-.48,1.34,-.44,.042,1.68,.04,0xe3dbbd)
    }
    for(const xx of [-1.05,1.05])b.box(xx,.255,-.15,.095,.505,.28,graphite)
    for(let i=0;i<3;i++)b.box(0,.499,-.299+i*.132,2.92,.075,.121,0x8e7155)
    b.box(-1.677,1.49,-.397,.489,.699,.07,0x59716c).box(-1.677,1.49,-.352,.426,.611,.032,0xd3cba4)
    for(let i=0;i<4;i++)b.box(-1.695,1.685-i*.106,-.326,.297-(i%2)*.072,.026,.02,0x747c6c)
  })
  l.box(x+.96,2.44,z-.1,1.23,.03,.12,0xffddb5)
}
export function courtyardDetails(s:Stage){
  const m=s.structure,f=s.floor
  // Supporting objects never occupy the central route or a station's approach.
  transitStop(m,s.light,-5.24,-20.71)
  for(const xx of [7.28,7.88,8.48]){
    m.rod([xx-.22,.01,-15.99],[xx-.22,.63,-15.99],.038,0x789592)
    m.rod([xx-.22,.63,-15.99],[xx+.22,.63,-15.99],.038,0x789592)
    m.rod([xx+.22,.63,-15.99],[xx+.22,.01,-15.99],.038,0x789592)
  }
  m.at(7.43,0,-15.82,b=>rackBike(b,0x8c5349),.77)
  m.at(8.35,0,-15.94,b=>rackBike(b,0x486778),.95)
  // Recessed court gates and asymmetric stepped landings fit the fence line.
  for(const dir of [-1,1]){
    for(let i=0;i<3;i++)f.box(dir*10.0,.019+i*.052,-13.02-i*.325,2.12,.129+i*.059,.352,i%2?0xa9a89a:0xb8b8aa)
    f.box(dir*10,.253,-14.03,2.16,.274,.665,0xacae9f)
    for(const dx of [-.95,.95])m.rod([dir*10+dx,.574,-12.955],[dir*10+dx,.806,-14.26],.036,0x486875)
  }
  // Old enclosure notice and a warm apartment entrance break up the repeating facades.
  m.at(10.47,0,-20.02,b=>{
    b.box(0,1.13,0,2.22,2.26,1.41,0x918a74)
    b.box(0,2.34,0,2.45,.28,1.66,0x666d66)
    b.box(0,1.05,.719,1.384,2.05,.037,0x58716c)
    for(const d of [-1,1]){
      b.box(d*.331,1.42,.746,.592,.97,.033,0x839c9a)
      b.box(d*.095,1.01,.772,.041,.218,.048,0xcabfaa)
    }
    b.box(1.34,1.33,.244,.45,.64,.075,0xbfa77d)
    b.box(0,2.23,.536,2.52,.118,1.04,0x7d6858,0,.12)
  })
  for(const z of [-19.49,19.1]){
    for(const x of [-7.3,5.3]){
      f.box(x,.01,z,1.06,.025,.366,0x535f5b)
      for(let j=0;j<7;j++)f.box(x-.389+j*.132,.028,z,.026,.014,.261,0x868c7c)
    }
  }
}

export function cargoApron(s:Stage,zone:number){
  const m=s.structure
  if(zone===6){
    // Catwalk with conduit and hose reel, set beyond reach against the factory.
    m.at(0,.05,-20.2,b=>{
      b.box(0,1.37,0,10.64,.214,1.03,0x696b65)
      for(const x of [-4.84,-2.36,0,2.36,4.84]){
        b.box(x,.683,0,.2,1.36,.249,0x42515a)
        b.rod([x,1.46,.401],[x,2.37,.401],.045,0xbd964d)
      }
      b.rod([-4.89,2.37,.401],[4.89,2.37,.401],.045,0xd8ad52)
      b.rod([-4.89,1.96,.401],[4.89,1.96,.401],.033,0xb79452)
      for(const h of [.59,.91])b.rod([-5.27,h,0],[5.27,h,0],.12,0x926b59)
    })
  }else if(zone===7){
    // Mobile passenger stairs, a work cart, tapered chocks and a windsock.
    m.at(7.8,0,-17.8,b=>{
      for(const d of [-1,1]){
        for(const z of [-1.09,1.26])b.cyl(d*.54,.225,z,.198,.13,ink,undefined,10,PI/2)
        b.rod([d*.49,.87,-1.27],[d*.49,2.5,1.03],.044,0xbfc4ba)
      }
      for(let i=0;i<8;i++){
        b.box(0,.215+i*.226,-1.24+i*.316,1.19,.137,.351,0xa9b6b5)
        b.box(0,.288+i*.226,-1.39+i*.316,1.19,.025,.038,0xeac077)
      }
      b.box(0,1.83,1.37,1.18,.13,.61,graphite)
    },-.46)
    m.at(13.45,0,-11.72,b=>{
      b.cyl(0,2.08,0,.061,4.16,chrome)
      b.box(0,.055,0,.49,.11,.48,graphite)
      for(let j=0;j<4;j++)b.cyl(.17+j*.29,4.06-j*.06,0,.253-j*.042,.334,j%2?white:0xcc7850,.21-j*.041,10,PI/2+.18)
    })
  }else if(zone===8){
    // Rope laid on the outer dock; wood fenders & rubber tyres lie below the playing surface.
    for(const d of [-1,1]){
      m.at(d*12.23,-.27,-5.02,b=>{
        for(let j=0;j<3;j++)b.ring(d*.05,.03+j*.071,0,.331+j*.008,.038,0xa28b62,PI/2,0,14)
        b.cyl(0,.05,0,.113,.64,0x544e49)
        b.rod([0,.31,0],[d*.07,-.29,1.32],.022,0xb8a47f)
      })
      for(let i=0;i<3;i++)m.box(d*12.14,-.38,-8.7+i*1.43,.27,1.02,.089,0x725743)
    }
  }
}
