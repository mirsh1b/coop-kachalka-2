import express, { type RequestHandler } from 'express'
import { createServer } from 'node:http'
import { resolve, relative, isAbsolute, sep } from 'node:path'
import { Server } from 'socket.io'
import type { ClientEvents, ServerEvents } from '../shared/types'
import { bindRooms } from './rooms'
import { RoomStore } from './persistence'

declare const __GYM_PROD__: boolean

interface Options {
  saveDir: string
  dev?: boolean
  dist?: string
  idleMs?: number
  portableLobby?: RequestHandler
}

function contains(root:string,path:string) {
  const part=relative(root,path)
  return !part || (part!=='..' && !part.startsWith('..'+sep) && !isAbsolute(part))
}

export async function makeServer({saveDir, dev=false, dist='dist', idleMs, portableLobby}: Options) {
  const root=resolve(dist), directory=resolve(saveDir)
  if (contains(root,directory) || contains(resolve('public'),directory)) {
    throw new Error('SAVE_DIR не должен находиться в публичной папке')
  }
  const store=new RoomStore(directory)
  const app=express()
  app.disable('x-powered-by')
  app.use((_req,res,next)=>{
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Referrer-Policy','same-origin')
    next()
  })
  app.get('/healthz',(_req,res)=>{res.set('cache-control','no-store').json({ok:true})})
  if (portableLobby) app.get('/_gym/portable-lobby', portableLobby)
  else app.get('/_gym/portable-lobby', (_req,res)=>{res.set('cache-control','no-store').status(204).end()})
  const http=createServer(app)
  const io=new Server<ClientEvents,ServerEvents>(http,{
    serveClient:false,
    maxHttpBufferSize:8*1024,
    pingInterval:10_000,
    pingTimeout:15_000,
    allowRequest(req,done) {
      // Proxies should forward Host unchanged. Requests without Origin include same-site polling.
      const origin=req.headers.origin
      if (!origin) return done(null,true)
      try {
        const url=new URL(origin)
        done(null,['https:','http:'].includes(url.protocol) && url.host.toLowerCase()===req.headers.host?.toLowerCase())
      } catch {done(null,false)}
    }
  })
  let closeDev:(()=>Promise<void>)|undefined
  if (typeof __GYM_PROD__==='undefined' && dev) {
    const {createServer:createVite}=await import('vite')
    const vite=await createVite({
      server:{
        middlewareMode:true,hmr:{server:http},
        fs:{strict:true,deny:['.env','.env.*','*.{crt,pem}','**/.git/**','**/*.ggsave*','**/saves/**']}
      },
      appType:'spa'
    })
    app.use(vite.middlewares)
    closeDev=()=>vite.close()
  } else {
    app.use(express.static(root,{
      index:'index.html',dotfiles:'deny',
      setHeaders(res,file) {
        if (file.endsWith('.html')) res.setHeader('Cache-Control','no-cache')
        else if (file.includes(sep+'assets'+sep)) res.setHeader('Cache-Control','public,max-age=31536000,immutable')
      }
    }))
  }
  const rooms=bindRooms(io,store,idleMs)
  return {
    http,
    activeCount:rooms.activeCount,
    listen(port:number,host='127.0.0.1') {
      return new Promise<number>((resolve,reject)=>{
        http.once('error',reject)
        http.listen(port,host,()=>{
          http.off('error',reject)
          const address=http.address()
          if (!address || typeof address==='string') return reject(new Error('Не удалось определить порт'))
          resolve(address.port)
        })
      })
    },
    async close() {
      rooms.stop()
      await closeDev?.()
      await io.close()
    }
  }
}
