/** Optional CPU profile: node --expose-gc --import tsx tests/world/profile.ts
 * Measures procedural buffers, not framerate or GPU VRAM. No timing threshold:
 * building all 13 areas, including the home upgrade, depends on the local CPU.
 * Garbage collection and printing are excluded from the per-round timings.
 */
import * as T from 'three'
import {createWorld} from '../../src/world'
import {layout} from '../../shared/world/layout'
import {createRoomProgress} from '../../shared/rpg'
const scene=new T.Scene()
const sample=()=>Object.fromEntries(Object.entries(process.memoryUsage()).map(([k,v])=>[k,(v/1048576).toFixed(2)]))
function trial(zone:number) {
  const t=performance.now()
  const w=createWorld(scene,zone,layout(zone))
  const state={world:createRoomProgress(),players:[],coop:null,code:'QA',tick:0,now:0,started:false}
  if(zone===0)state.world.gymLevel=10
  w.update(1,2.15,state)
  let bytes=0,verts=0
  scene.traverse(n=>{
    if(n instanceof T.Mesh||n instanceof T.Points){
      const geo=n.geometry
      for(const a of Object.values(geo.attributes) as T.BufferAttribute[])bytes+=a.array.byteLength
      bytes+=geo.index?.array.byteLength??0
      verts+=geo.attributes.position.count
    }
  })
  const ms=performance.now()-t
  w.dispose()
  if(scene.children.length)throw Error('После выгрузки остались объекты в зале '+zone)
  return {zone,ms:+ms.toFixed(2),MiB:+(bytes/1048576).toFixed(3),verts}
}
const times:number[]=[]
let peak=0
for(let n=0;n<9;n++){
  const start=performance.now()
  const zones=Array.from({length:13},(_,zone)=>trial(zone))
  const ms=performance.now()-start
  times.push(ms)
  peak=Math.max(peak,...zones.map(z=>z.MiB))
  if(n===0)console.table(zones)
  const pre=sample()
  global.gc?.();global.gc?.()
  const post=sample()
  console.log('Круг',n+1,'мс:',ms.toFixed(1),'куча до/после (МиБ):',pre.heapUsed,post.heapUsed,
    'буферы до/после (МиБ):',pre.arrayBuffers,post.arrayBuffers,'RSS (МиБ):',post.rss)
}
console.log('Медиана круга (мс):',times.sort((a,b)=>a-b)[4].toFixed(1),'пик геометрий зала (МиБ):',peak)
