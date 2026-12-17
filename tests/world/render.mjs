/** Optional visual QA: node tests/world/render.mjs [1 2 ... 12 0] [--stages]. Requires Playwright Chromium.
 * No server, save game, external assets or development cheats. These are isolated stage renders. */
import {build} from 'esbuild'
import {chromium} from '@playwright/test'
import {mkdir,writeFile} from 'node:fs/promises'
import path from 'node:path'

const out=path.resolve('.scratch/world-shots')
const args=process.argv.slice(2)
const zones=args.filter(v=>v!=='--stages').map(Number)
if(zones.some(i=>!Number.isInteger(i)||i<0||i>12))throw new Error('Допустимые номера локаций: 0–12')
await mkdir(out,{recursive:true})
const bundle=await build({
  entryPoints:['tests/world/render-scene.ts'],
  write:false,bundle:true,format:'iife',target:'es2022',minify:true
})
const browser=await chromium.launch({
  executablePath:process.env.CHROMIUM_PATH||undefined,
  ignoreDefaultArgs:['--disable-dev-shm-usage'],
  args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']
})
try{
  const page=await browser.newPage({viewport:{width:1280,height:720}})
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text())})
  await page.addScriptTag({content:bundle.outputFiles[0].text})
  const frames=zones.length?zones.map(zone=>({zone})):
    [...Array.from({length:13},(_,zone)=>({zone})),{zone:0,level:10},
     ...[1,16,31,46].map(start=>({start}))]
  if(args.includes('--stages')){
    for(const phase of ['countdown','divine','won'])frames.push({zone:12,phase})
    for(const phase of ['carry','push'])frames.push({zone:5,phase})
  }
  for(const frame of frames) {
    const {image,after,draws,triangles}=await page.evaluate(opts=>window.worldShot(opts),frame)
    const key=frame.start?'models-'+frame.start:'zone-'+frame.zone+(frame.level?'-'+frame.level:'')+(frame.phase?'-'+frame.phase:'')
    if(after.children||after.geometries||after.textures||errors.length)
      throw new Error(key+': '+JSON.stringify({after,errors}))
    await writeFile(path.join(out,key+'.png'),Buffer.from(image,'base64'))
    console.log(key,draws+' draws',triangles+' triangles')
  }
  console.log('Кадры:',out)
}finally{
  await browser.close()
}
