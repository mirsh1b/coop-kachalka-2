import { CanvasTexture, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace, type PerspectiveCamera,
  type Scene, type Vector3 } from 'three'
import type { PlayerState } from '../../shared/types'

/** One localised billboard, updated only when the teammate's nickname or level changes. */
export class Nameplate {
  private surface=document.createElement('canvas')
  private texture=new CanvasTexture(this.surface)
  private badge=new Mesh(new PlaneGeometry(1,1),new MeshBasicMaterial({
    map:this.texture, transparent:true, depthWrite:false, toneMapped:false
  }))
  private key=''
  constructor(scene:Scene){
    this.surface.width=640
    this.surface.height=120
    this.texture.colorSpace=SRGBColorSpace
    this.badge.name='Напарник'
    this.badge.renderOrder=2
    scene.add(this.badge)
  }
  private draw(p:PlayerState){
    const c=this.surface.getContext('2d')
    if(!c)return
    c.clearRect(0,0,640,120)
    c.font='700 54px system-ui, sans-serif'
    const title=p.name
    const width=Math.min(482,c.measureText(title).width)
    const span=width+133
    const left=320-span/2
    c.fillStyle='rgba(12,21,42,.94)'
    c.strokeStyle='#52ecd3'
    c.lineWidth=4
    c.beginPath()
    c.roundRect(left,4,span,84,38)
    c.fill();c.stroke()
    c.beginPath()
    c.moveTo(300,88);c.lineTo(340,88);c.lineTo(320,110);c.closePath()
    c.fillStyle='#52ecd3';c.fill()
    c.textAlign='left'; c.textBaseline='middle'
    c.fillStyle='#ffffff'
    c.fillText(title,left+18,44,width)
    c.fillStyle='#52ecd3'
    c.beginPath();c.roundRect(left+span-90,14,78,64,28);c.fill()
    c.textAlign='center'
    c.font='900 41px system-ui, sans-serif'
    c.fillStyle='#101e2b'
    c.fillText(String(p.level),left+span-51,45,68)
    this.texture.needsUpdate=true
  }
  hide(){this.badge.visible=false}
  update(camera:PerspectiveCamera,p:PlayerState,position:Vector3,height:number){
    const id=p.name+':'+p.level
    if(id!==this.key){ this.key=id; this.draw(p) }
    const b=this.badge
    b.position.copy(position)
    b.position.y+=height
    const distance=camera.position.distanceTo(b.position)
    b.visible=distance>1.17&&distance<21
    if(!b.visible)return
    b.quaternion.copy(camera.quaternion)
    const h=Math.min(.57,Math.max(.175,distance*.040))
    b.scale.set(h*640/120,h,1)
  }
  dispose(){
    this.badge.removeFromParent()
    this.texture.dispose()
    this.badge.geometry.dispose()
    this.badge.material.dispose()
  }
}

