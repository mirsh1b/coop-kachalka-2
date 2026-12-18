/** Canonical wire model. Coordinates: metres, +Y up, +Z forward; yaw in radians. All server times in ms. */
import type { RpgPlayer, RpgWorld, CoopActionState } from '../rpg/types';
export type * from '../rpg/types';
export type * from '../contracts/network';
export interface Appearance {
  skin: string; hair: string; shirt: string; shoes: string;
  style: number; face: number; accessory: number;
}
export interface GameSettings {
  quality: 'low'|'medium'|'high'; sharp?: true; sensitivity: number; shake: boolean; effects: boolean; music: number; sfx: number;
}
export interface Position { x: number; y: number; z: number }
export interface Movement extends Position { yaw: number; anim: string }
export interface PlayerState extends RpgPlayer {
  id: string; name: string; online: boolean; pingMs?: number; ready: boolean; look: Appearance;
  pos: Position; yaw: number; zone: number; anim: string;
}
export interface WorldState extends RpgWorld {}
export interface RoomState {
  code: string; players: PlayerState[]; world: WorldState; coop: CoopActionState|null;
  tick: number; now: number; started: boolean;
}
export interface Anchor {
  id: string; kind: 'exercise'|'lift'|'shop'|'rest'|'portal'|'coop'|'gym'|'contest'|'pet'|'quest'|'cardio';
  x: number; z: number; radius: number; yaw: number; label: string;
}
