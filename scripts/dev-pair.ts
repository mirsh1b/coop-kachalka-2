/**
 * Isolated development-only accelerated profiles; no runtime debug route or progress commands.
 * Two ordinary clients, one loopback-only process, disposable directory and separate browser storage.
 */
import { chromium, type Browser } from '@playwright/test'
import { createFixture,seedBrowser } from '../tests/network/fixture'
import { makeServer } from '../server/http'

const zone=Number(process.argv[2]??1)
if (!Number.isInteger(zone) || zone<1 || zone>12) {
  console.error('Укажите номер от 1 до 12: npm run dev:pair -- 3')
  process.exit(1)
}
const check=process.argv.includes('--check')
const fixture=createFixture(zone)
const server=await makeServer({saveDir:fixture.saveDir,dev:true})
let browser: Browser|undefined
let finish:()=>void=()=>{}
const done=new Promise<void>(resolve=>{finish=resolve})
for(const event of ['SIGINT','SIGTERM'])process.once(event,finish)

try {
  const port=await server.listen(0,'127.0.0.1')
  const executablePath=process.env.CHROMIUM_PATH
  browser=await chromium.launch({
    executablePath, headless:check,
    ignoreDefaultArgs:executablePath?['--disable-dev-shm-usage']:undefined,
    args:executablePath?['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']:undefined
  })
  browser.once('disconnected',finish)
  let remaining=2
  for(const ticket of fixture.tickets) {
    const context=await browser.newContext({viewport:{width:1366,height:768},deviceScaleFactor:check?.5:1})
    await context.addInitScript(seedBrowser,ticket)
    const page=await context.newPage()
    page.once('close',()=>{ if(--remaining===0)finish() })
    await page.goto('http://127.0.0.1:'+port)
    await page.locator('[data-do="resume"]').click({timeout:20000})
    await page.locator('.gu-profile').waitFor({timeout:20000})
  }
  console.log('Два тестовых профиля в зале №'+zone+'. Для выхода закройте оба окна.')
  if (!check) await done
} finally {
  await browser?.close()
  await server.close()
  fixture.cleanup()
}
