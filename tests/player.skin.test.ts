import {describe,expect,it} from 'vitest'
import {Vector3} from 'three'
import {Skin} from '../src/player/skin'
import {trainedTorso} from '../src/player/contours'
import {torsoDetail} from '../src/player/muscle-detail'

describe('skin surface and its local detail',()=>{
  it('closes all four limbs and keeps skin coordinates on a real moving mesh',()=>{
    const skin=new Skin(), geo=skin.geometry
    const ix=geo.getIndex()!.array
    const edges=new Map<string,number>()
    for(let i=0;i<ix.length;i+=3)for(let j=0;j<3;j++){
      const a=ix[i+j],b=ix[i+(j+1)%3]
      const key=a<b?`${a}:${b}`:`${b}:${a}`
      edges.set(key,1+(edges.get(key)??0))
    }
    expect(new Set(edges.values())).toEqual(new Set([2]))
    const a=new Vector3(0,1.3,0),b=new Vector3(),tip=new Vector3()
    const pos=geo.getAttribute('position'),normal=geo.getAttribute('normal'),binding=geo.getAttribute('gymLimb')
    let bind:Float32Array|undefined
    const prior=new Vector3(),current=new Vector3(),center=new Vector3()
    const verts=pos.count/4,slot=2,from=slot*verts
    for(let frame=0;frame<53;frame++){
      const theta=.09+frame*.055
      b.copy(a).add(new Vector3(.42*Math.sin(theta),-.42*Math.cos(theta),.002))
      tip.copy(b).add(new Vector3(.18,.28,.126))
      skin.draw(slot,a,b,tip,.174,(frame%7)/6,.88)
      if(!bind)bind=new Float32Array(binding.array)
      expect(binding.array).toEqual(bind)
      for(let j=from;j<from+verts;j++){
        expect(Number.isFinite(pos.getX(j)+pos.getY(j)+pos.getZ(j))).toBe(true)
        const n=new Vector3().fromBufferAttribute(normal,j)
        expect(n.lengthSq()).toBeCloseTo(1,4)
      }
      const sides=20,row=from+sides*7
      center.fromBufferAttribute(pos,row).add(new Vector3().fromBufferAttribute(pos,row+sides/2)).multiplyScalar(.5)
      current.fromBufferAttribute(pos,row).sub(center).normalize()
      if(frame>0)expect(current.dot(prior)).toBeGreaterThan(.94)
      prior.copy(current)
    }
    skin.geometry.dispose()
  })

  it('grows chest, core and posterior mesh relief independently without changing skin binding',()=>{
    const geo=trainedTorso(),morph=torsoDetail(geo),p=geo.getAttribute('position'),n=geo.getAttribute('normal')
    const binding=geo.getAttribute('gymTorso'),fixed=new Float32Array(binding.array)
    morph(1,1,0,0,0)
    const base=new Float32Array(p.array)
    const max=(output:Float32Array,lo:number,hi:number,test:(z:number)=>boolean)=>{
      let sum=0
      for(let i=0;i<p.count;i++){
        const j=i*3,y=fixed[j+1]
        if(y>=lo&&y<=hi&&test(fixed[j+2]))sum=Math.max(sum,Math.abs(output[j+2]-base[j+2]))
      }
      return sum
    }
    morph(1,1,1,0,0);const chest=new Float32Array(p.array)
    morph(1,1,0,0,1);const core=new Float32Array(p.array)
    morph(1,1,0,1,0);const back=new Float32Array(p.array)
    expect(max(chest,.61,.90,z=>z>.1)).toBeGreaterThan(.13)
    expect(max(chest,.61,.90,z=>z<-.1)).toBe(0)
    expect(max(core,.14,.53,z=>z>.1)).toBeGreaterThan(.10)
    expect(max(back,.44,.82,z=>z<-.1)).toBeGreaterThan(.11)
    expect(binding.array).toEqual(fixed)
    for(let i=0;i<n.count;i++)expect(Number.isFinite(n.getX(i)+n.getY(i)+n.getZ(i))).toBe(true)
    geo.dispose()
  })
})
