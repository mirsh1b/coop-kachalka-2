import { BufferGeometry, Float32BufferAttribute } from 'three'
import {yuliaTop} from './feminine'

/** Retopologized ring meshes, built once per rig (not once per frame). The visible
 * asymmetry and front/back profile are part of the mesh, not a row of spheres. */
export type Section=readonly [height:number,width:number,depth:number,centerZ?:number]
function loft(sections:readonly Section[],sides:number,kind:'body'|'head'|'shoe'){
  const xyz:number[]=[], indices:number[]=[], shades:number[]=[]
  for(let r=0;r<sections.length;r++){
    const [y,rx,rz,cz=0]=sections[r]
    for(let i=0;i<sides;i++){
      const a=i/sides*Math.PI*2, x=Math.sin(a),z=Math.cos(a),u=Math.abs(x)
      let px=x*rx,pz=z*rz+cz,v=1
      if(kind==='body'){
        // Pectoral planes meet at the sternum; the lats taper into a higher back waist.
        const pec=Math.exp(-((y-.72)**2)/.025),ab=Math.exp(-((y-.39)**2)/.05)
        if(z>0){pz+=z*(pec*(.17*Math.sin(Math.PI*u)-.055*(1-u))+ab*(.035-.055*u));v-=pec*.042*(1-u)**6}
        else {pz-=(-z)*.075*pec*Math.sin(Math.PI*u);v-=(-z)*.04*pec*(1-u)**4}
        v-=(1-Math.abs(z))*.064
      }else if(kind==='head'){
        // Frontal planes and rounded mandible avoid the muzzle silhouette of nested spheres.
        if(z>0){pz+=z*.035*(1-u)*Math.sin(Math.PI*y);px*=1-.045*(1-y)*z}
        v-=.042*(1-y)*Math.max(0,z)
      }else if(kind==='shoe'){
        px*=1+.13*z;v-=.04*Math.max(0,-z)
      }
      xyz.push(px,y,pz)
      const warm=kind==='head'?Math.exp(-((y-.41)**2)/.024)*Math.max(0,z)*Math.sin(Math.PI*u):0
      shades.push(v,v-.065*warm,v-.095*warm)
    }
  }
  for(let j=0;j<sections.length-1;j++)for(let i=0;i<sides;i++){
    const a=j*sides+i,b=j*sides+(i+1)%sides,c=a+sides,d=b+sides
    indices.push(a,b,c,b,d,c)
  }
  // Small non-zero cap rings share vertices; nothing is left open under extreme poses.
  for(let i=1;i<sides-1;i++){indices.push(0,i+1,i);const n=(sections.length-1)*sides;indices.push(n,n+i,n+i+1)}
  const mesh=new BufferGeometry();mesh.setAttribute('position',new Float32BufferAttribute(xyz,3));mesh.setAttribute('color',new Float32BufferAttribute(shades,3));mesh.setIndex(indices);mesh.computeVertexNormals();return mesh
}
const bodySections: readonly Section[]=[[0,.55,.72,0],[.09,.75,.86,-.01],[.23,.7,.79,-.025],[.40,.73,.77,-.018],[.56,.84,.83,-.02],[.70,.96,.96,-.015],[.81,1,.96,-.02],[.90,.92,.78,-.045],[.968,.57,.60,-.03],[1,.34,.47,-.025]]
export const skullSections:readonly Section[]=[[0,.27,.39,.2],[.07,.54,.67,.10],[.16,.71,.79,.07],[.29,.87,.91,.025],[.46,.98,.98,0],[.61,1,1,-.005],[.75,.96,.96,-.015],[.88,.8,.82,0],[.96,.53,.58,0],[1,.15,.19,0]]
export const skull=()=>loft(skullSections,20,'head')
export const trainer=()=>loft([[0,.75,.91,.025],[.08,.96,.98,.025],[.18,1,1,.02],[.32,.95,.94,0],[.52,.87,.77,-.08],[.73,.79,.63,-.17],[.91,.73,.54,-.22],[1,.62,.47,-.22]],16,'shoe')

/** Relight the actual surface, not overlapping muscle bulges. Closely distributed
 * body sections give the abs, serratus and obliques enough mesh to cast a soft
 * highlight, while the shoulder/waist frame remains the same. */
const fineSections:readonly Section[]=Array.from({length:42},(_,i)=>{
  const y=i/41
  let j=0
  while(j<bodySections.length-2&&bodySections[j+1][0]<y)j++
  const a=bodySections[j],b=bodySections[j+1],t=(y-a[0])/(b[0]-a[0])
  return [y,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t,a[3]!+(b[3]!-a[3]!)*t]
})
export const trainedTorso=()=>loft(fineSections,48,'body')

export const athleteSurface=`
vec3 p=vGymFabric;
float y=p.y;
float u=abs(atan(p.x,p.z));
float x=abs(p.x);
float front=max(0.,cos(u));
float side=abs(sin(u));
float age=uGymTone;
float exert=uGymEffort;
float softened=max(.008, min(fwidth(y)*.78,.027));
float veinPath=.357+.040*sin(22.*y)+.019*cos(41.*y);
float vein=(1.-smoothstep(.007,.03+softened,abs(x-veinPath)))*
  smoothstep(.49,.54,y)*(1.-smoothstep(.784,.845,y))*smoothstep(.37,.84,front);
float tip=(1.-smoothstep(.007,.026+softened,abs(x-veinPath-(.765-y)*.51)))*
  smoothstep(.63,.665,y)*(1.-smoothstep(.721,.777,y))*smoothstep(.46,.79,front);
float obliqueCrease=(1.-smoothstep(.012,.065+softened,abs(y- (.268+.263*x))))*
  smoothstep(.44,.71,side)*smoothstep(.09,.40,front);
diffuseColor.rgb *= 1.-obliqueCrease*.064*(.34+age*.66);
diffuseColor.rgb = mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.61,.76,.70),
  (vein+tip*.69)*smoothstep(.32,.83,age)*(.16+.27*exert));
float gymCover=0.;
vec3 gymCloth=uGymTop;
${yuliaTop}
diffuseColor.rgb=mix(diffuseColor.rgb,gymCloth,gymCover);
`;

export const limbVascular=`
float t=vGymLimb.x;
float side=vGymLimb.y;
float wr=1.0-max(0.,cos((vGymLimb.z-.43)*3.14159))*.16;
float drawMask=smoothstep(.35,.91,vGymLimb.w);
float first=.48+.19*sin(4.8*t)+.07*cos(13.5*t);
float fore=-.48+.15*cos(6.5*t)+.028*sin(21.*t);
float fine=clamp(fwidth(side)*.70,.016,.085);
float branch=(1.-smoothstep(.011,.044+fine,abs(side-first+(.84-t)*.50)))*
    smoothstep(.4,.50,t)*(1.-smoothstep(.72,.86,t));
float v1=(1.-smoothstep(.017,.048+fine,abs(side-first)))*smoothstep(.21,.32,t)*
  (1.-smoothstep(.88,1.02,t));
float v2=(1.-smoothstep(.012,.038+fine,abs(side-fore)))*smoothstep(1.05,1.16,t)*
  (1.-smoothstep(1.78,1.92,t));
diffuseColor.rgb = mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.64,.79,.72),drawMask*wr*(v1+v2+branch*.62)*.53);
if(vGymLimb.w<-.6) {
  // Upper-leg fabric follows the same deforming surface as the muscles. No
  // second cylinder can poke through a flexed quadriceps or turn into holes.
  float soft=clamp(fwidth(t)*.55,.006,.035);
  float lowerEdge=.523+.021*vGymLimb.z;
  float coverage=1.-smoothstep(lowerEdge-soft,lowerEdge+soft,t);
  float trim=1.-smoothstep(.006,.026+soft,abs(t-(lowerEdge-.027)));
  float thread=1.-smoothstep(.01,.027+soft,abs(t-(lowerEdge-.064)));
  vec3 shorts=mix(uGymShorts*(.87+.13*wr),uGymPiping,trim*.91);
  shorts=mix(shorts,vec3(.72,.79,.81),thread*.54);
  diffuseColor.rgb=mix(diffuseColor.rgb,shorts,coverage);
}

`;
