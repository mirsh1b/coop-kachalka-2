/** The held model's longest dimension, in scene metres. Keep mass, unlock
 * gates and display text in the RPG catalog. Silhouette/volume depend on the
 * shape of the real object, not a common length for every object of a tier. */
const soloSizes: Readonly<Record<number, number>> = {
  1:.48, 2:.60, 3:.67, 4:.80, 5:.65, 6:.80, 7:.84, 8:1.04,
  9:1.04, 10:1.26, 11:1.46, 12:1.53, 13:1.33, 14:1.18,
  17:1.64, 18:1.71, 19:1.84, 20:1.64, 21:1.68, 23:1.98, 24:2.07,
  26:2.23, 27:2.27, 28:2.38, 30:2.10, 31:2.19, 32:2.24, 33:2.51, 35:2.61,
  36:2.50, 37:2.75, 38:2.47, 40:2.66,
  42:1.99, 43:2.21, 44:2.25, 45:2.29, 47:2.96, 48:2.50,
  50:2.18, 51:2.52, 52:2.74, 53:2.04, 54:2.26, 55:3.31,
  57:2.40, 58:2.25, 59:2.47
}
export const isScaledSolo=(id:number)=>soloSizes[id]!==undefined
export function heldLiftSize(id:number){
  return soloSizes[id]??(id<=8?.575:id<17?.865:id<32?1.27:1.55)
}

export const shelfDeck=.476
export const shelfOffset=(id:number)=>id<=8?-.43:0

type Triplet=readonly [number,number,number]
export type LiftContact=Readonly<{
  size: Readonly<{x:number;y:number;z:number}>
  /** Centre of the AABB is the rig origin; bottom is distance to the lowest point. */
  bottom:number
  /** x/z datum of the two actual gripping surfaces relative to the rig centre. */
  hands:readonly [Triplet,Triplet]
  normals:readonly [Triplet,Triplet]
  cradle:boolean; span:number; pivot:number; lip:number; reach:number
  skids:Readonly<{x:number; halfDepth:number}>
}>

/** The same physical datums drive display, rail mesh and avatar cue. Bounds
 * are measured once, not approximated each frame by current animation state. */
export function liftContact(id:number,size:Readonly<{x:number;y:number;z:number}>,bottom=size.y*.5):LiftContact{
  const cradle=id>=4
  const span=cradle?.216:Math.max(.036,Math.min(.29,size.x*.47))
  const y=cradle?.038-bottom:Math.min(.026,size.y*.075)
  const lip=cradle?size.z*.5+.083:0
  const reach=Math.max(.47,.915+shelfOffset(id)-lip)
  const hands:readonly [Triplet,Triplet]=[[-span,y,-lip],[span,y,-lip]]
  const normals:readonly [Triplet,Triplet]=cradle?[[0,0,-1],[0,0,-1]]:[[-1,0,0],[1,0,0]]
  const skids={
    x:cradle?Math.min(size.x*.40,Math.max(span,size.x*.33)):0,
    halfDepth:cradle?Math.max(.093,size.z*.44):size.z*.50,
  }
  return {size,bottom,hands,normals,cradle,span,pivot:shelfDeck+bottom+y,lip,reach,skids}
}
/** The approach mesh remains full-sized and well above the arena. When engaged,
 * its rig moves behind the avatars: no hidden collider or scale jump. */
export type EpicLift=Readonly<{
  size:number; aimY:number; distance:number; pitch:number;
  backstage:number; approachDeck:number; activeDeck:number
}>
const monumental:Readonly<Record<number,EpicLift>>={
  39:{size:8.83,aimY:2.23,distance:11.5,pitch:.115,backstage:3.44,approachDeck:2.68,activeDeck:2.1},
  41:{size:9.33,aimY:2.28,distance:12.15,pitch:.114,backstage:2.43,approachDeck:2.61,activeDeck:1.97},
  46:{size:8.28,aimY:2.41,distance:12.6,pitch:.055,backstage:4.29,approachDeck:2.65,activeDeck:1.04},
  49:{size:6.82,aimY:2.33,distance:12.35,pitch:.092,backstage:3.21,approachDeck:2.72,activeDeck:2.06},
  56:{size:7.82,aimY:2.31,distance:12.5,pitch:-.046,backstage:3.12,approachDeck:2.71,activeDeck:1.63},
  60:{size:8.40,aimY:2.27,distance:12.8,pitch:-.097,backstage:3.76,approachDeck:2.74,activeDeck:1.80}
}
export const epicLift=(id:number):EpicLift|undefined=>monumental[id]

// The first carries need to feel like two-shoulder jobs already. Each
// non-celestial gate uses one silhouette at rest and on the moving rig.
const gateLengths:Readonly<Record<number,number>>={
  16:2.38,15:2.04,22:3.03,25:3.73,29:4.08,34:4.25
}
export function challengeSize(id:number){
  return epicLift(id)?.size??gateLengths[id]??(id<=8?1.02:id>=49?3.85:id>=38?3.62:id>=25?3.34:id>=22?2.63:1.66)
}
