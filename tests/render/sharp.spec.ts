import { test,expect } from '@playwright/test'
import { mkdtempSync,rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { makeServer } from '../../server/http'

test.use({viewport:{width:1366,height:768},deviceScaleFactor:1,reducedMotion:'reduce'})

test('fixed sharpness renders a native canvas without resizing the HUD or altering the visual preset',async({page})=>{
  const saveDir=mkdtempSync(join(tmpdir(),'gog-sharp-'))
  const server=await makeServer({saveDir})
  const errors:string[]=[]
  page.on('pageerror',error=>errors.push(error.message))
  const canvas=page.locator('#game')
  const buffer=()=>canvas.evaluate((c:HTMLCanvasElement)=>({w:c.width,h:c.height,cw:c.clientWidth,ch:c.clientHeight}))
  try{
    const port=await server.listen(0,'127.0.0.1')
    await page.goto('http://127.0.0.1:'+port)
    await page.locator('[data-do="panel:settings"]').click()
    await page.locator('[data-do="quality:low"]').click()
    await expect.poll(async()=>{const b=await buffer();return b.w<b.cw&&b.h<b.ch}).toBe(true)
    const a=await buffer()
    const scale=page.locator('[data-render-size]')
    await expect(scale).toHaveText(`Кадр 3D сейчас: ${a.w} × ${a.h} пикс.`)
    const control=page.getByRole('checkbox',{name:'Чёткий 3D без адаптивного снижения'})
    await control.check()
    await expect.poll(buffer).toEqual({w:a.cw,h:a.ch,cw:a.cw,ch:a.ch})
    await expect(page.locator('[data-do="quality:low"]')).toHaveClass(/picked/)
    await expect(scale).toHaveText(`Кадр 3D сейчас: ${a.cw} × ${a.ch} пикс.`)
    await page.setViewportSize({width:1152,height:648})
    await expect.poll(buffer).toEqual({w:1152,h:648,cw:1152,ch:648})
    await expect(scale).toHaveText('Кадр 3D сейчас: 1152 × 648 пикс.')
    await page.setViewportSize({width:1366,height:768})
    await expect.poll(buffer).toEqual({w:a.cw,h:a.ch,cw:a.cw,ch:a.ch})
    await page.keyboard.press('Escape')
    await page.reload()
    await page.locator('[data-do="panel:settings"]').click()
    await expect(control).toBeChecked()
    await expect.poll(buffer).toEqual({w:a.cw,h:a.ch,cw:a.cw,ch:a.ch})
    await control.uncheck()
    await expect.poll(async()=>{const b=await buffer();return b.w<b.cw&&b.h<b.ch}).toBe(true)
    expect(errors).toEqual([])
  }finally{
    await page.close().catch(()=>{})
    try{await server.close()}finally{rmSync(saveDir,{recursive:true,force:true})}
  }
})
