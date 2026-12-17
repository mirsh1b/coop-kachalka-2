import { test, expect } from '@playwright/test'

// Run against the same built application, HTTP server and entry point as an ordinary player.
// The browser creates the context; this test never injects a renderer or a saved character.
test('Первый экран выдерживает смену размеров окна и повторную загрузку', async ({page})=>{
  const errors:string[]=[]
  page.on('pageerror', e=>errors.push(e.message))
  page.on('crash', ()=>errors.push('Сбой процесса вкладки'))
  page.on('response', r=>{if(r.status()>=400)errors.push(new URL(r.url()).pathname)})
  await page.goto('/')
  const title=page.getByLabel('Никнейм')
  const ready=async()=>{
    await expect(title).toBeVisible({timeout:20000})
    await expect(page.locator('#veil')).toBeHidden({timeout:16000})
  }
  await ready()
  for(const [width,height] of [[1366,768],[1920,1080],[2560,1440],[1366,768]]){
    await page.setViewportSize({width,height})
    await expect.poll(()=>page.evaluate(()=>{const c=document.querySelector<HTMLCanvasElement>('#game')!;return Math.abs(c.width/c.height-innerWidth/innerHeight)})).toBeLessThan(.01)
    const frame=await page.evaluate(async ()=>{
      for(let i=0;i<5;i++)await new Promise<void>(ok=>requestAnimationFrame(()=>ok()))
      const c=document.querySelector<HTMLCanvasElement>('#game')!
      const ctx=c.getContext('webgl2')
      const box=c.getBoundingClientRect()
      const inputs=Array.from(document.querySelectorAll<HTMLElement>('#ui button, #ui input')).filter(el=>el.offsetWidth)
      const offscreen=inputs.filter(el=>{
        const r=el.getBoundingClientRect()
        return r.left<-.5||r.top<-.5||r.right>innerWidth+.5||r.bottom>innerHeight+.5
      })
      return {
        size:[box.width,box.height],drawingBuffer:[c.width,c.height],
        active:!!ctx&&!ctx.isContextLost(),offscreen:offscreen.length,
      }
    })
    expect(frame.active).toBe(true)
    expect(frame.size).toEqual([width,height])
    expect(frame.drawingBuffer[0]).toBeGreaterThan(0)
    expect(frame.drawingBuffer[1]).toBeGreaterThan(0)
    expect(frame.offscreen).toBe(0)
  }
  for(let i=0;i<2;i++) {
    await page.reload()
    await ready()
  }
  expect(errors).toEqual([])
})

test('После восстановления WebGL управление снова доступно',async ({page})=>{
  await page.goto('/')
  const veil=page.locator('#veil')
  await expect(veil).toBeHidden({timeout:20000})
  const supported=await page.evaluate(()=>{
    const canvas=document.querySelector<HTMLCanvasElement>('#game')!
    const extension=canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')
    if(!extension)return false
    canvas.addEventListener('webglcontextlost',()=>setTimeout(()=>extension.restoreContext(),150),{once:true})
    extension.loseContext()
    return true
  })
  test.skip(!supported,'Проверочный API WebGL недоступен')
  await expect(veil).toBeHidden({timeout:16000})
  await expect.poll(()=>page.evaluate(()=>document.querySelector<HTMLCanvasElement>('#game')!.getContext('webgl2')?.isContextLost())).toBe(false)
  await page.locator('[data-do="panel:settings"]').click()
  await expect(page.locator('[data-do="quality:medium"]')).toBeVisible()
})
