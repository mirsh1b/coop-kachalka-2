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
  assert.equal(samples.length,39)
  for(const s of samples) {
    assert.equal(s.error,0,'WebGL error, zone '+s.zone)
    assert.ok(s.calls>0&&s.triangles>0,'Expected visible world')
    assert.deepEqual(s.retained,[0,0],'GPU allocations after disposal, zone '+s.zone)
  }
  console.log('39 смен сцены: объекты рендерера освобождены, ошибок WebGL нет.')
} finally {
  await browser.close()
}
