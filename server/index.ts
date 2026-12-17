import { isIPv6 } from 'node:net'
import { makeServer } from './http'

declare const __GYM_PROD__: boolean
// The deployed JS bundle cannot turn into a source server, even with an accidental --dev.
const dev=typeof __GYM_PROD__==='undefined' && new URL(import.meta.url).pathname.endsWith('.ts') &&
  process.argv.includes('--dev')
const port=Number(process.env.PORT??3000)
if (!Number.isInteger(port) || port<0 || port>65535) throw new Error('Неверное значение PORT')
const host=process.env.HOST || (dev?'127.0.0.1':'0.0.0.0')
const server=await makeServer({dev,saveDir:process.env.SAVE_DIR||'saves'})
const bound=await server.listen(port,host)
const displayHost=host==='0.0.0.0' || host==='::' ? 'localhost' : isIPv6(host) ? '['+host+']' : host
console.log('КАЧАЛКА БОГОВ · '+(dev?'dev':'production')+' · http://'+displayHost+':'+bound)

let closing=false
const stop=async()=>{
  if (closing) return
  closing=true
  await server.close()
}
process.once('SIGINT',stop)
process.once('SIGTERM',stop)
