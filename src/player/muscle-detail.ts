import { BufferAttribute, type BufferGeometry } from 'three'
import { yuliaTop } from './feminine'

const sat=(n:number)=>Math.max(0,Math.min(1,n))
const gauss=(n:number,w:number)=>Math.exp(-n*n/w)

// All broad muscle planes are resolved in the actual mesh. These fixed
// coordinates belong to its rest surface, not to an animated world position.
export function torsoDetail(geo:BufferGeometry){
  const pos=geo.getAttribute('position'),base=new Float32Array(pos.array)
  // Ease the ring-to-ring slope at the original loft anchors. Keep the
  // extrema pinned so the athlete's height and authored shoulder fit stay put.
  let sides=1
  while(sides<pos.count&&base[sides*3+1]===base[1])sides++
  const meshBase=base.slice()
  if(sides>=8&&pos.count%sides===0)for(let i=sides;i<pos.count-sides;i++){
    const j=i*3,r=sides*3
    for(const axis of [0,2])meshBase[j+axis]=.54*base[j+axis]+.23*(base[j+axis-r]+base[j+axis+r])
  }
  const detail=new Float32Array(pos.count*6)
  geo.setAttribute('gymTorso',new BufferAttribute(base,3))
  for(let i=0;i<pos.count;i++){
    const j=i*3, px=meshBase[j], y=base[j+1], z=meshBase[j+2],x=Math.abs(px)
    const front=sat(z*2.15),back=sat(-z*2.0)
    const waisted=1-sat((y-.14)/.62),floor=waisted*waisted*(3-2*waisted)
    const sternum=gauss(x,.013)*gauss(y-.71,.030)
    const pec=gauss(x-.402,.092)*gauss(y-(.747-.031*x),.017)
    const border=gauss(y-(.625-.041*x+.075*x*x),.0032)*gauss(x-.47,.086)
    // The lines round and vary; no six identical rectangular abdominal tiles.
    const asym=(px<0?-.47:.53)*.014
    const lower=.61*gauss(x-.151,.023)*gauss(y-(.236-.061*x+asym),.0042)
    const middle=.92*gauss(x-.182,.025)*gauss(y-(.356+.061*x+asym),.0040)
    const upper=gauss(x-.206,.031)*gauss(y-(.471+.082*x-asym),.0051)
    const abs=lower+middle+upper
    const linea=gauss(x,.0049)*gauss(y-.390,.037)
    const ext=gauss(x-.535,.059)*gauss(y-(.206+x*.313),.015)
    const serratus=gauss(x-.635,.042)*
      (.66*gauss(y-(.425+.20*x),.0047)+.40*gauss(y-(.518+.164*x),.0044))
    const scapula=gauss(x-.508,.087)*gauss(y-(.737-.106*x),.023)
    const dorsal=gauss(x-.202,.033)*gauss(y-(.445+.24*x),.084)
    const spine=gauss(x,.0082)*gauss(y-.539,.097)
    const lat=gauss(y-(.617+.13*x),.054)*gauss(x-.625,.179)*sat((.28-z)*1.12)
    const k=6*i
    detail[k]=floor
    detail[k+1]=lat
    detail[k+2]=front*(.049*pec-.022*sternum+.027*abs+.015*ext-.012*linea)
      -back*(.043*scapula+.019*dorsal-.018*spine)
    detail[k+3]=front*(.194*pec-.023*border-.028*sternum)
    detail[k+4]=front*(.035*serratus)-back*(.107*scapula+.145*dorsal+.096*lat-.044*spine)
    detail[k+5]=front*(.160*abs+.113*ext+.076*serratus-.024*linea)
  }
  return (waist:number,depth:number,chest:number,back:number,core:number)=>{
    for(let i=0;i<pos.count;i++){
      const j=3*i,k=6*i,floor=detail[k],lat=detail[k+1]
      const dz=detail[k+2]+detail[k+3]*chest+detail[k+4]*back+detail[k+5]*core
      pos.setXYZ(i,meshBase[j]*(1+(waist-1)*floor+back*lat*.116),base[j+1],
        meshBase[j+2]*(1+(depth-1)*floor)+dz)
    }
    pos.needsUpdate=true
    geo.computeVertexNormals()
  }
}

export const reliefCommon=`
float gymStroke(float d, float w, float aa) {
  return 1.-smoothstep(w*.18, w+aa*.86, abs(d));
}
float gymEnds(float t, float lo, float hi) {
  return smoothstep(lo,lo+.09,t)*(1.-smoothstep(hi-.13,hi,t));
}
vec3 gymBump(vec3 norm, vec3 point, float height, float facing) {
  vec3 dx=dFdx(point), dy=dFdy(point);
  vec3 rx=cross(dy,norm), ry=cross(norm,dx);
  float area=dot(dx,rx)*facing;
  vec3 outNormal=abs(area)*norm-sign(area)*(rx*dFdx(height)+ry*dFdy(height));
  return dot(outNormal,outNormal)>1e-22 ? normalize(outNormal) : norm;
}
`

// A soft colour change plus a tiny normal deflection, not a bright line
// drawn on top. Suppress sub-pixel paths instead of letting them flicker.
export const skinTorso=`
vec3 p=vGymFabric;
float y=p.y;
float u=abs(atan(p.x,p.z));
float x=abs(p.x);
float front=max(0.,cos(u));
float side=abs(sin(u));
float softened=max(.006,min(fwidth(y)*.78,.029));
float gymCover=0.;
vec3 gymCloth=uGymTop;
${yuliaTop}
vec3 r=vGymTorso;
float a=abs(r.x);
float aa=clamp(fwidth(a)*.56,.004,.046);
float visible=1.-smoothstep(.050,.13,fwidth(a));
float maturity=smoothstep(.43,.88,uGymTone);
float effort=uGymEffort;
float lean=smoothstep(.25,.55,r.z);
float asym=sign(r.x);
float chestLine=.303+.054*sin(r.y*13.+asym*.58)+.028*r.y;
float rootVein=gymStroke(a-chestLine,.024,aa)*gymEnds(r.y,.568,.847);
float fork=gymStroke(a-chestLine-(r.y-.615)*.67,.017,aa)*gymEnds(r.y,.615,.754);
float gymV=visible*maturity*lean*(1.-gymCover)*(rootVein+.58*fork)*(.37+.63*effort);
float gymHeat=maturity*(.025+.042*effort)*smoothstep(.13,.5,max(r.z,0.))*
  exp(-18.49*(r.y-.714)*(r.y-.714))*(1.-gymCover);
diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.09,.94,.88),gymHeat);
diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.72,.86,.82),min(.46,gymV*.49));
diffuseColor.rgb=mix(diffuseColor.rgb,gymCloth,gymCover);
float gymHeight=.00087*gymV;
`

export const skinLimbs=`
float t=vGymLimb.x;
float meta=abs(vGymLimb.w);
bool isLeg=meta>2.5;
float sideSign=sign(vGymLimb.w);
float dev=clamp((meta-(isLeg?3.:1.))/.7,0.,1.);
float a=atan(sideSign*vGymLimb.y,vGymLimb.z);
float width=fwidth(a);
float aa=clamp(width*.41,.018,.116);
float detailFade=1.-smoothstep(.235,.62,width);
float effort=uGymEffort;
float maturity=smoothstep(.34,.84,dev);
float topAngle=.39+.18*sin(5.5*t+sideSign*.32)+.067*cos(11.9*t);
float foreAngle=-.40+.16*cos(7.7*t+sideSign*.39)+.048*sin(18.9*t);
float stem=gymStroke(a-topAngle,.074,aa)*gymEnds(t,.16,.99);
float branch=gymStroke(a-topAngle-(t-.37)*1.31,.044,aa)*gymEnds(t,.369,.697);
float foreStem=gymStroke(a-foreAngle,.053,aa)*gymEnds(t,1.08,1.94);
float foreFork=gymStroke(a-foreAngle+(t-1.47)*.98,.036,aa)*gymEnds(t,1.47,1.82);
float shinAngle=.63+.098*sin(10.3*t+sideSign*.47)+.074*(t-1.);
float shin=gymStroke(a-shinAngle,.047,aa)*gymEnds(t,1.16,1.97);
float gymV=detailFade*maturity*(.39+.61*effort)*
  (isLeg?.52*shin:stem+.55*branch+.85*foreStem+.44*foreFork);
float soft=clamp(fwidth(t)*.55,.006,.035);
float lowerEdge=.523+.021*vGymLimb.z;
float coverage=isLeg?1.-smoothstep(lowerEdge-soft,lowerEdge+soft,t):0.;
gymV*=1.-coverage;
diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.73,.85,.82),min(.49,gymV*.50));
if(isLeg) {
  float trim=1.-smoothstep(.006,.026+soft,abs(t-(lowerEdge-.027)));
  float thread=1.-smoothstep(.01,.027+soft,abs(t-(lowerEdge-.064)));
  float wrap=1.-max(0.,cos((vGymLimb.z-.43)*3.14159))*.16;
  vec3 shorts=mix(uGymShorts*(.87+.13*wrap),uGymPiping,trim*.91);
  shorts=mix(shorts,vec3(.72,.79,.81),thread*.54);
  diffuseColor.rgb=mix(diffuseColor.rgb,shorts,coverage);
}
float gymHeight=.00091*gymV;
`
