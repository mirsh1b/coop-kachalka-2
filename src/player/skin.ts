import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Quaternion, Sphere, Vector3 } from 'three'

// Four limbs, one dynamic draw. Rings on either side of the joint share a
// surface and normals: there is no capped pipe or separate kneecap to detach.
const T=[-.16,-.09,0,.07,.17,.29,.44,.60,.77,.88,.97,1.04,1.12,1.23,1.38,1.54,1.72,1.87,2]
const arm=[.07,.70,.98,1.08,1.11,1.12,1.06,.96,.78,.70,.70,.73,.82,.92,.89,.77,.65,.56,.52]
const leg=[.20,.76,.94,1.14,1.22,1.21,1.12,.99,.84,.73,.73,.72,.72,.80,.85,.77,.61,.53,.49]
const gauss=(n:number,w:number)=>Math.exp(-n*n/w)
const sat=(n:number)=>Math.min(1,Math.max(0,n))
const upperPeak=T.map(t=>gauss(t-.405,.086)),deltoid=T.map(t=>gauss(t-.08,.038))
const forePeak=T.map(t=>gauss(t-1.355,.067)),quad=T.map(t=>gauss(t-.383,.102))
const calfPeak=T.map(t=>gauss(t-1.415,.060)),distal=T.map(t=>sat((t-1.54)/.45))
const hinges=T.map(t=>gauss(t-1,.026))
const N=20,verts=T.length*N,si=Array.from({length:N},(_,j)=>Math.sin(j*Math.PI*2/N)),co=Array.from({length:N},(_,j)=>Math.cos(j*Math.PI*2/N))
const ab=new Vector3(),bc=new Vector3(),tan=new Vector3(),prevTan=new Vector3(),ctr=new Vector3()
const right=new Vector3(),front=new Vector3(),inner=new Vector3(),ref=new Vector3(),A=new Vector3(),B=new Vector3(),turn=new Quaternion()
export class Skin {
  readonly geometry=new BufferGeometry()
  private pos=new BufferAttribute(new Float32Array(4*verts*3),3).setUsage(DynamicDrawUsage)
  private norm=new BufferAttribute(new Float32Array(4*verts*3),3).setUsage(DynamicDrawUsage)
  private color=new BufferAttribute(new Float32Array(4*verts*3),3).setUsage(DynamicDrawUsage)
  private vein=new BufferAttribute(new Float32Array(4*verts*4),4).setUsage(DynamicDrawUsage)
  private frame=Array.from({length:4},()=>({front:new Vector3(0,0,1),tangent:new Vector3(0,-1,0),ready:false}))
  constructor(){
    const ix:number[]=[]
    for(let n=0;n<4;n++)for(let r=0;r<T.length-1;r++)for(let j=0;j<N;j++){
      const a=n*verts+r*N+j,b=n*verts+r*N+(j+1)%N;ix.push(a,b,a+N,b,b+N,a+N)
    }
    for(let n=0;n<4;n++)for(let k=1;k<N-1;k++){
      const cap=n*verts,tip=cap+(T.length-1)*N
      ix.push(cap,cap+k+1,cap+k,tip,tip+k,tip+k+1)
    }
    this.geometry.setAttribute('position',this.pos);this.geometry.setAttribute('normal',this.norm);this.geometry.setAttribute('color',this.color);this.geometry.setAttribute('gymLimb',this.vein);this.geometry.setIndex(ix)
    this.geometry.boundingSphere=new Sphere(new Vector3(0,1.1,0),3.7)
  }
  draw(slot:number,a:Vector3,j:Vector3,b:Vector3,radius:number,effort:number,development=0){
    const upper=slot>=2,w=upper?arm:leg,side=slot%2?1:-1
    ab.subVectors(j,a);bc.subVectors(b,j)
    const l1=Math.max(.001,ab.length()),l2=Math.max(.001,bc.length())
    const bend=sat((1-ab.dot(bc)/(l1*l2))*.5)
    const contract=bend*(.30+.70*effort)
    inner.copy(bc).multiplyScalar(1/l2).addScaledVector(ab,-1/l1).normalize()
    A.copy(j).addScaledVector(ab,-.20);B.copy(j).addScaledVector(bc,.20)
    const frame=this.frame[slot],begin=slot*verts
    const signed=side*((upper?1:3)+.7*development)
    for(let i=0;i<T.length;i++){
      const t=T[i],blend=sat((t-.8)/.4)
      if(t<.8){ctr.copy(a).addScaledVector(ab,t);tan.copy(ab)}
      else if(t>1.2){ctr.copy(j).addScaledVector(bc,t-1);tan.copy(bc)}
      else {
        const v=1-blend;ctr.copy(A).multiplyScalar(v*v).addScaledVector(j,2*v*blend).addScaledVector(B,blend*blend)
        tan.copy(ab).multiplyScalar(v).addScaledVector(bc,blend)
      }
      if(tan.lengthSq()<1e-8)tan.copy(i>0?prevTan:frame.tangent)
      tan.normalize()
      // Blend the skin collar underneath the torso rather than exposing the
      // endpoint of a separate pipe. Shoulder and hands stay at their authored joints.
      if(upper)ctr.x-=side*radius*(.37+.20*development)*sat((.255-t)/.41)
      if(i===0){
        // Move the seam with the physical arm, including through a horizontal
        // reach. A projected-axis switch made every vein jump on that frame.
        front.copy(frame.front)
        if(frame.ready)front.applyQuaternion(turn.setFromUnitVectors(frame.tangent,tan))
        ref.set(0,0,1).addScaledVector(tan,-tan.z)
        const looking=ref.lengthSq()
        if(looking>.0001){
          ref.normalize()
          if(!frame.ready)front.copy(ref)
          else front.lerp(ref,(.025+.075*looking)*looking)
        }
        front.addScaledVector(tan,-front.dot(tan)).normalize()
        if(front.lengthSq()<.1)front.set(0,-tan.z,tan.y).normalize()
        if(front.lengthSq()<.1)front.set(-tan.y,tan.x,0).normalize()
        frame.front.copy(front);frame.tangent.copy(tan);frame.ready=true
      }else {
        front.applyQuaternion(turn.setFromUnitVectors(prevTan,tan))
        front.addScaledVector(tan,-front.dot(tan)).normalize()
      }
      right.crossVectors(front,tan).normalize()
      prevTan.copy(tan)
      const foreTaper=upper?.076*development*forePeak[i]:0
      const r=radius*w[i]*(1-(upper?.32:.27)*distal[i]*development-foreTaper)
      const hinge=hinges[i]
      for(let k=0;k<N;k++){
        const c=co[k],s=si[k],lateral=c*side,forward=Math.max(0,s),rear=Math.max(0,-s)
        const longBicep=forward*sat(.79+.49*lateral)
        const triceps=rear*sat(.70-.49*lateral)
        const forearm=rear*.16+forward*sat(.65-.48*lateral)*.20
        const rectus=forward*sat(.88+.34*lateral),vastus=forward*sat(.47-.62*lateral)
        const calf=rear*sat(.88-.43*lateral)
        const shape=upper
          ? deltoid[i]*(.15*Math.abs(c)+.068*forward)+upperPeak[i]*(.21*longBicep+.13*triceps)+forePeak[i]*forearm
          : quad[i]*(.16*rectus+.124*vastus+.032*rear)+calfPeak[i]*.214*calf
        const flex=upper?upperPeak[i]*.106*longBicep+forePeak[i]*.019*rear:quad[i]*.035*rectus+calfPeak[i]*.037*calf
        const px=right.x*c*.96+front.x*s*1.02, py=right.y*c*.96+front.y*s*1.02,pz=right.z*c*.96+front.z*s*1.02
        const fold=hinge*Math.max(0,inner.x*px+inner.y*py+inner.z*pz)*bend
        const surface=(1+development*shape+contract*flex-.052*fold)*r
        const dest=begin+i*N+k
        this.vein.setXYZW(dest,t,c,s,signed)
        this.pos.setXYZ(dest,ctr.x+px*surface,ctr.y+py*surface,ctr.z+pz*surface)
        const tint=1-.12*fold-.028*hinge
        this.color.setXYZ(dest,tint,tint-.022*hinge,tint-.032*hinge)
      }
    }
    // Analytic finite differences of the deformed rings give the actual
    // shoulder, calf and elbow planes a highlight, not painted shadow bands.
    const coords=this.pos.array,normals=this.norm.array
    for(let i=0;i<T.length;i++){
      const row=begin+i*N,prev=begin+Math.max(0,i-1)*N,next=begin+Math.min(T.length-1,i+1)*N
      for(let k=0;k<N;k++){
        const d=(row+k)*3, l=(row+(k+N-1)%N)*3, r=(row+(k+1)%N)*3
        const hi=(next+k)*3,lo=(prev+k)*3
        const ax=coords[r]-coords[l],ay=coords[r+1]-coords[l+1],az=coords[r+2]-coords[l+2]
        const bx=coords[hi]-coords[lo],by=coords[hi+1]-coords[lo+1],bz=coords[hi+2]-coords[lo+2]
        const nx=ay*bz-az*by,ny=az*bx-ax*bz,nz=ax*by-ay*bx
        const length=nx*nx+ny*ny+nz*nz
        if(length>1e-14){
          const inv=1/Math.sqrt(length);normals[d]=nx*inv;normals[d+1]=ny*inv;normals[d+2]=nz*inv
        }else {normals[d]=co[k];normals[d+1]=0;normals[d+2]=si[k]}
      }
    }
  }
  flush(){this.pos.needsUpdate=this.norm.needsUpdate=this.color.needsUpdate=this.vein.needsUpdate=true}
}
