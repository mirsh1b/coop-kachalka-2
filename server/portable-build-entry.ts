import { makeServer } from './http'
import { timingSafeEqual } from 'node:crypto'
import { networkInterfaces } from 'node:os'
import type { IncomingMessage, ServerResponse } from 'node:http'

declare const __GYM_REVISION__: string
const portableVersion='5.0.1'

const token = process.env.GYM_PORTABLE_TOKEN
const saveDir = process.env.GYM_PORTABLE_SAVE_DIR
const lockedPort=process.env.GYM_PORTABLE_PORT
if (!token || !/^[0-9a-f]{32}$/.test(token) || !saveDir) throw new Error('Запустите игру через «Играть.exe».')
const mode = process.env.GYM_PORTABLE_MODE === 'lan' ? 'lan' : 'local'
const server = await makeServer({saveDir, portableLobby(req,res) {
  res.set('Cache-Control','no-store')
  res.set('Cross-Origin-Resource-Policy','same-origin')
  if (req.socket.remoteAddress !== '127.0.0.1' || req.headers.host !== '127.0.0.1:'+port ||
      (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin')) {
    res.status(404).end()
    return
  }
  let interfaces: ReturnType<typeof networkInterfaces>={}
  if(mode==='lan')try{interfaces=networkInterfaces()}catch{/* show a clear no-adapter state without breaking the lobby */}
  const candidates = Object.entries(interfaces).flatMap(([name, list]) => {
    const radmin=/\bradmin\b/i.test(name)
    return (list ?? []).filter(i => {
      if (i.family !== 'IPv4' || i.internal) return false
      const [a,b]=i.address.split('.').map(Number)
      return (radmin&&a===26) || a===10 || (a===172 && b>=16 && b<=31) || (a===192 && b===168)
    }).map(i => ({
      address:i.address, name:radmin ? 'Radmin VPN' : name.slice(0,100), radmin,
      order:radmin ? 0 : /virtual|vethernet|vpn|vmware|virtualbox|tailscale|wsl|docker|tun|tap|hamachi|zerotier/i.test(name) ? 3 :
        /wi[- ]?fi|wlan|wireless|ethernet|беспровод/i.test(name) ? 1 : 2,
    }))
  })
  candidates.sort((a,b)=>a.order-b.order || a.name.localeCompare(b.name) || a.address.localeCompare(b.address))
  const unique=candidates.filter((i,n)=>candidates.findIndex(j=>j.address===i.address)===n)
  res.json({mode, links:unique.slice(0,16).map(i=>({origin:'http://'+i.address+':'+port, name:i.name, radmin:i.radmin}))})
}})
let stopping = false
async function stop() {
  if (stopping) return
  stopping = true
  process.stdin.pause()
  await server.close()
}
server.http.prependListener('request', (req:IncomingMessage,res:ServerResponse) => {
  if (req.url !== '/healthz' || req.socket.remoteAddress !== '127.0.0.1' ||
      !/^127\.0\.0\.1:[0-9]+$/.test(req.headers.host || '') ||
      req.headers.origin || req.headers['sec-fetch-site']) return
  const supplied = req.headers['x-gym-auth']
  if (typeof supplied!=='string' || !/^[0-9a-f]{32}$/.test(supplied) ||
      !timingSafeEqual(Buffer.from(supplied),Buffer.from(token))) return
  res.setHeader('X-Gym-Portable',token)
  res.setHeader('X-Gym-Version',portableVersion)
  if(typeof __GYM_REVISION__!=='undefined'&&/^[0-9a-f]{40}$/.test(__GYM_REVISION__))
    res.setHeader('X-Gym-Commit',__GYM_REVISION__)
  if (req.headers['x-gym-stop']==='1') res.once('finish',stop)
})
const host = mode === 'lan' ? '0.0.0.0' : '127.0.0.1'
const initial=lockedPort ? Number(lockedPort) : 3000
if (!Number.isInteger(initial)||initial<1||initial>65535) throw new Error('Неверный порт.')
let port: number
try { port = await server.listen(initial, host) }
catch (error) {
  if (lockedPort || (error as NodeJS.ErrnoException).code !== 'EADDRINUSE') throw error
  port = await server.listen(0, host)
}
process.stdin.once('end',stop)
process.stdin.resume()
process.once('SIGINT',stop)
process.once('SIGTERM',stop)
console.log('GYM_READY '+port)
