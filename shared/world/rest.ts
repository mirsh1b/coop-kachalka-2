export const restAnchor={id:'rest',kind:'rest',x:-4.6,z:0,radius:.87,yaw:0,label:'Отдохнуть'} as const
const distance=(p:{x:number;z:number},x:number,z:number)=>Math.hypot(p.x-x,p.z-z)
export const nearRest=(p:{x:number;z:number})=>distance(p,restAnchor.x,restAnchor.z)<=restAnchor.radius+2.2
export const leftRest=(p:{x:number;y:number;z:number},start:{x:number;z:number})=>p.y>.25||distance(p,start.x,start.z)>.65||!nearRest(p)
