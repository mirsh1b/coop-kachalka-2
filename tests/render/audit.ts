import { chromium } from '@playwright/test'
import { build } from 'esbuild'
import { strict as assert } from 'node:assert'
import type { Sample } from './tour'

const bundle=await build({entryPoints:['tests/render/tour.ts'],bundle:true,format:'iife',write:false,platform:'browser',target:'es2022'})
const executablePath=process.env.CHROMIUM_PATH
const browser=await chromium.launch({
  executablePath,ignoreDefaultArgs:executablePath ? ['--disable-dev-shm-usage'] : undefined,
  args:executablePath ? ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] : undefined,
})
try {
  const page=await browser.newPage({viewport:{width:800,height:450}})
  const errors:string[]=[]
  page.on('pageerror', e=>errors.push(e.message))
  page.on('console', e=>{if(e.type()==='error')errors.push(e.text())})
  await page.setContent('<body style="margin:0"><canvas id="game" style="width:100vw;height:100vh"></canvas><div id="veil"><span id="hint"></span><button id="reload"></button></div></body>')
  await page.addScriptTag({content:bundle.outputFiles[0].text})
  const samples=await page.evaluate(()=>(window as unknown as {tour():Promise<Sample[]>}).tour())
  console.table(samples)
  assert.deepEqual(errors,[])
  assert.equal(samples.length,52)
  for(const s of samples) {
    assert.equal(s.error,0,'WebGL error, zone '+s.zone)
    assert.ok(s.calls>0&&s.triangles>0,'Expected visible world')
    assert.deepEqual(s.retained,[0,0],'GPU allocations after disposal, zone '+s.zone)
  }
  // Three retains a small global depth-program cache once shadows have been
  // drawn. After one pass at both quality levels, revisiting all scenes must not
  // retain more programs. Compare like-for-like geometry across both passes.
  const warmCache=samples[25].shaderCache
  for(let i=0;i<26;i++) {
    const a=samples[i], b=samples[i+26]
    assert.equal(b.shaderCache,warmCache,'unexpected shader retention')
    assert.deepEqual([b.geometries,b.textures,b.calls,b.triangles],[a.geometries,a.textures,a.calls,a.triangles])
  }
  const ranges=(key:'triangles'|'calls'|'setup'|'shaderCache')=>{
    const values=samples.map(v=>v[key]).sort((a,b)=>a-b)
    return {median:values[25],p95:values[49],max:values[51]}
  }
  console.log({triangles:ranges('triangles'),calls:ranges('calls'),setupMilliseconds:ranges('setup'),shaderCache:ranges('shaderCache')})
  console.log('52 смен сцены: объекты рендерера освобождены, ошибок WebGL нет.')
} finally {
  await browser.close()
}
