export const cardioAnchor={id:'cardio',kind:'cardio',x:0,z:7.3,radius:.9,yaw:0,label:'Кардио'} as const
const distance=(p:{x:number;z:number},x:number,z:number)=>Math.hypot(p.x-x,p.z-z)
export const nearCardio=(p:{zone:number;pos:{x:number;y:number;z:number}})=>
  p.zone===1&&p.pos.y<=.25&&distance(p.pos,cardioAnchor.x,cardioAnchor.z)<=cardioAnchor.radius+2.2
export const leftCardio=(p:Parameters<typeof nearCardio>[0],start:{x:number;z:number})=>
  !nearCardio(p)||distance(p.pos,start.x,start.z)>.70
