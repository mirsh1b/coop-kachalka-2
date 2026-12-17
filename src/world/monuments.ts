import {BufferGeometry, Color, Float32BufferAttribute, Mesh, MeshLambertMaterial,Vector3} from 'three'
import {TAU} from './art'

/** One indexed silhouette would smooth the folds. Build a tiny faceted mesh
 * instead: staggered foothills, mineral bands and a broken snow line. */
export function monumentalPeak(){
  const n=14
  const bands=[
    [0,1.56,0,0],
    [.16,1.62,.02,.02],
    [.66,1.35,.032,-.045],
    [1.32,.93,-.15,.053],
    [1.87,.54,-.27,.1],
    [2.26,.29,-.405,.058]
  ]
  const rows=bands.map(([height,r,cx,cz],j)=>Array.from({length:n},(_,i)=>{
    const a=TAU*(i/n+.017*j)
    const ribs=1+.096*Math.sin(2*a+.41)+.157*Math.cos(3*a-.16)+.064*Math.sin(7*a+j*.9)
    const y=height+(j===0?0:Math.sin(4*a+j*.85)*.12+Math.cos(6*a)*.063)
    return new Vector3(cx+r*ribs*Math.sin(a),y,cz+r*ribs*.86*Math.cos(a))
  }))
  const positions:number[]=[], colors:number[]=[]
  const swatches=[
    [0x6a654c,0x67684e,0x737056],
    [0x6d7963,0x788360,0x89866b],
    [0x646676,0x787585,0x555f71],
    [0x838390,0x5d6576,0x9ca5aa,0xb7bdba],
    [0xc6d4d7,0xa9bbc3,0xdbe0d9,0x7d8f9e],
    [0xdce9e8,0xc3d0d5,0xf2eee6]
  ]
  const color=new Color(), face=new Vector3()
  function record(a:Vector3,b:Vector3,c:Vector3,seed:number,band:number){
    face.subVectors(b,a).cross(new Vector3().subVectors(c,a))
    const centroid=new Vector3().addVectors(a,b).add(c)
    const flip=band<0 ? face.y>0 : face.y<0&&face.x*centroid.x+face.z*centroid.z<0
    const [u,v]=flip?[c,b]:[b,c]
    const palette=swatches[Math.max(0,band)]
    color.setHex(palette[seed%palette.length]).multiplyScalar(.92+(seed%7)*.018)
    for(const point of [a,u,v]){
      positions.push(point.x,point.y,point.z);colors.push(color.r,color.g,color.b)
    }
  }
  for(let j=0;j<rows.length-1;j++)for(let i=0;i<n;i++){
    const k=(i+1)%n, a=rows[j][i],b=rows[j][k],c=rows[j+1][i],d=rows[j+1][k]
    record(a,b,c,3*i+5*j,j)
    record(b,d,c,7*i+2*j+2,j)
  }
  const apex=new Vector3(-.48,2.76,.11),base=new Vector3()
  for(let i=0;i<n;i++){
    const k=(i+1)%n
    record(rows[5][i],rows[5][k],apex,3+i,5)
    record(base,rows[0][k],rows[0][i],i,-1)
  }
  const geo=new BufferGeometry()
  geo.setAttribute('position',new Float32BufferAttribute(positions,3))
  geo.setAttribute('color',new Float32BufferAttribute(colors,3))
  geo.computeVertexNormals()
  const mesh=new Mesh(geo,new MeshLambertMaterial({vertexColors:true}))
  mesh.castShadow=mesh.receiveShadow=true
  return mesh
}
