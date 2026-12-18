import { test, expect } from '@playwright/test'
import { createFixture,seedBrowser } from '../network/fixture'
import { makeServer } from '../../server/http'
import { zoneById } from '../../shared/rpg'

// Exercise the actual production UI + renderer lifecycle with a disposable unlocked profile.
// No debugging API, time acceleration, synthetic clicks injected into the app or ongoing room edits.
test.use({ trace:'off', video:'off', screenshot:'off' })
test('Карта: все переходы, повторный вход и восстановление сцены', async ({ browser }) => {
  const fixture = createFixture(12)
  const server = await makeServer({saveDir:fixture.saveDir})
  const client = await browser.newContext({
    viewport:{width:1366,height:768}, reducedMotion:'reduce',
    deviceScaleFactor:process.env.CHROMIUM_PATH ? .5 : 1,
  })
  const errors:string[]=[]
  try {
    const port = await server.listen(0,'127.0.0.1')
    await client.addInitScript(seedBrowser,fixture.tickets[0])
    await client.addInitScript(()=>{
      if(location.protocol==='http:') localStorage.setItem('gog.ui.settings',JSON.stringify({quality:'low'}))
    })
    const page=await client.newPage()
    page.on('pageerror', e=>errors.push(e.message))
    page.on('crash', ()=>errors.push('Сбой процесса вкладки'))
    page.on('response', r=>{if(r.status()>=400)errors.push(new URL(r.url()).pathname)})
    await page.goto('http://127.0.0.1:'+port)
    const button=(cmd:string)=>page.locator('[data-do="'+cmd+'"]').first()
    const active=async (id:number)=>{
      await expect(page.locator('.gu-zone')).toContainText(zoneById(id).name,{timeout:16000})
      await expect(page.locator('#veil')).toBeHidden({timeout:15000})
      await expect(page.locator('#game')).toHaveCount(1)
      await expect(page.locator('.gu-profile')).toHaveCount(1)
      await expect(page.locator('.modal')).toHaveCount(0)
      const health=await page.evaluate(()=>{
        const gl=document.querySelector<HTMLCanvasElement>('#game')!.getContext('webgl2')
        return !!gl && !gl.isContextLost() && gl.getError()===gl.NO_ERROR
      })
      expect(health).toBe(true)
      if(process.env.GYM_DIAG) console.log('Зал',id,await page.evaluate(()=>({nodes:document.getElementsByTagName('*').length, heap:Math.round(((performance as Performance & {memory?:{usedJSHeapSize:number}}).memory?.usedJSHeapSize ?? 0)/1048576)})))
    }
    await button('resume').click()
    await active(12)
    for (const id of [1,2,3,4,5,6,7,8,9,10,11,12,0,1]) {
      await page.keyboard.press('KeyM')
      // The HUD now also offers the next hall, but this test uses the Map.
      await page.locator('.modal [data-do="do:travel:'+id+'"]').click()
      await active(id)
    }
    for (let i=0;i<2;i++) {
      await page.keyboard.press('Escape')
      await button('leave').click()
      await expect(page.getByLabel('Никнейм')).toBeVisible()
      await button('resume').click()
      await active(1)
    }
    await page.reload()
    await active(1)
    expect(errors).toEqual([])
  } finally {
    await client.close().catch(()=>{})
    try { await server.close() } finally { fixture.cleanup() }
  }
})
