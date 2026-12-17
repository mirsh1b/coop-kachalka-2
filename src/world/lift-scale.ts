/** World-space silhouettes are independent of simulated mass / eligibility.
 * Keep established small equipment intact; scale only selected late objects. */
const soloSizes:Readonly<Record<number,number>>={38:2.31,40:2.48,47:2.51,55:3.18}
export const isScaledSolo=(id:number)=>soloSizes[id]!==undefined
export function heldLiftSize(id:number){
  return soloSizes[id]??(id===1?.44:id===2?.49:id===3?.54:id<9?.575:id<17?.865:id<32?1.27:1.55)
}

export const shelfDeck=.476
export const shelfOffset=(id:number)=>id<=8?-.43:0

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
  56:{size:7.82,aimY:2.31,distance:12.5,pitch:.025,backstage:3.12,approachDeck:2.71,activeDeck:1.63},
  60:{size:8.40,aimY:2.27,distance:12.8,pitch:-.009,backstage:3.76,approachDeck:2.74,activeDeck:1.80}
}
export const epicLift=(id:number):EpicLift|undefined=>monumental[id]
