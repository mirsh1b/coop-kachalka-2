/** Shared serializable progression contracts. IDs are stable (1-based), time is server ms. */
export type Muscle = 'arms' | 'legs' | 'chest' | 'back' | 'stamina' | 'speed'
export type Stats = Record<Muscle,number> & { mass:number; recovery:number; multiplier:number; luck:number; critChance:number; critMultiplier:number }
export type EquipmentSlot = 'head'|'shirt'|'gloves'|'belt'|'shorts'|'shoes'|'accessory'|'aura'|'trail'
export type EquipmentState = Partial<Record<EquipmentSlot,string>>
export type Specialization = 'builder'|'lifter'|'athlete'|'runner'|'lucky'|'coach'
export type Bonus = Muscle | 'strength' | 'xp' | 'training' | 'energy' | 'recovery' | 'economy' | 'luck' | 'critical' | 'coop' | 'power' | 'jump' | 'tempo' | 'streak' | 'discount' | 'endurance' | 'records' | 'gym' | 'quest' | 'rarity' | 'critDamage' | 'fatigue'
export interface InventoryItem {
  id:string; name:string; description:string; color:string; rarity:number
  zone:number; level:number; slot:EquipmentSlot; price:number; bonus:Bonus; value:number; set:string
}
export type TalentState = Record<string,number>
export interface TalentConfig {
  id:string; branch:string; icon:string; name:string; bonus:Bonus; value:number; cost:number; max:number; requires?:string
}
export interface PetConfig {
  id:string; name:string; bonus:Bonus; value:number; rarity:number; zone:number; price:number
}
export interface ExerciseConfig {
  id:number; name:string; muscles:Muscle[]; mechanic:'hold'|'timing'|'rhythm'|'move'|'sync'
  energy:number; reward:number; weight:number; zone:number
}
export interface LiftableConfig {
  id:number; name:string; zone:number; model:number; weight:number; required:number; muscles:Muscle[]
  reward:number; firstBonus:number; coop:boolean; teamOnly:boolean; giant:boolean
}
export interface ZoneConfig {
  id:number; name:string; objects:number[]; exercises:number[]; challenge:number; goal:string; required:number
  multiplier:number; income:number
}
export interface QuestState { completed:string[] }
export interface QuestConfig {
  id:string; name:string; zone:number; goal:number; kind:'story'|'side'|'achievement'; metric:string; reward:number
}
export interface CareerStats {
  reps:number; workouts:number; lifted:number; earned:number; assists:number; sync:number; purchases:number
  bestCombo:number; coopLifts:number; crits:number; perfect:number; records:number; contests:number
  exercises:Record<number,number>; objects:Record<number,number>; personal:Record<number,number>
}
/** Server-clock only, generated from the chosen weight or team mode. */
export interface TapRule { target:number;windowMs:number;minGapMs:number;maxGapMs:number }
export interface TapProgress { count:number;startedAt:number;expiresAt:number;lastTapAt:number;creditAt:number;mustTapBy:number }
export interface PressSet extends TapRule,TapProgress {
  kind:'train'|'lift';id:number;load?:1|2|3;lockOwned?:boolean
}
export type TapFailure='tapGap'|'tapWindow'|'tapEnergy'

export interface CardioSession {
  startedAt:number;expiresAt:number;activeUntil:number;lastTapAt:number;taps:number
  x:number;z:number;interrupted?:true
}
export interface RpgPlayer {
  /** Activity window is transient; only completed active milliseconds persist as skill. */
  cardio?:CardioSession|null
  cardioMs?:number
  stats:Stats; level:number; xp:number; xpNext:number; money:number; energy:number; maxEnergy:number; power:number
  talentPoints:number; talents:TalentState; equipment:EquipmentState; inventory:string[]; spec:Specialization|null
  pet:string|null; pets:Record<string,number>; quests:QuestState; achievements:string[]; title:string
  record:number; combo:number; totals:CareerStats; fatigue:Partial<Record<Muscle,number>>
  /** Server-clock only. Absent in older saves; a new session never resumes a partial effort. */
  liftAttempt?: {objectId:number;taps:number;target:number;startedAt:number;expiresAt:number;lastTapAt:number;creditAt?:number;maxGapMs?:number;mustTapBy?:number}|null
  liftRetryAt?: number
  /** Partial ordinary heavy work is not career progress; never resume it across connections. */
  pressSet?:PressSet|null
  manualStreak?:number
  /** Persisted deadline for delayed passive recovery. Old saves omit it. */
  exertionUntil?: number
  /** Selected kilograms persist per station family; transient use and lock clear on stop/reconnect. */
  stationWeights?: Record<number,number>
  weightStation?: number
  weightLocked?: boolean
  lastWeight?: number
  resting?: {startedAt:number;x:number;z:number;interrupted?:true}|null
  /** Optional aid to an already active rest; the timestamp never refills energy by itself. */
  restAssistUntil?: number
  restAssistFrom?: number
  pendingSync:{exerciseId:number;load:1|2|3;active:boolean;at:number;x:number;z:number;quality?:number}|null
  lastRep:number; lastExercise:number; lastLoad:number; lastObject:number; lastActivity:number
  abilityUntil:number; abilityReady:number; supportReady:number; boostedUntil:number; lastSync:number
}
export interface RpgWorld {
  /** Optional, authoritative room-level cooperative progression. */
  pairProgress?:{version:1; base:Record<Muscle,number>;legacy:Record<Muscle,number>[]; power:number;liftScores:Record<string,number>;combinedPower?:number;combinedLiftScores?:Record<string,number>;specializations?:Specialization[];budget:number;level:number;xp:number;talents:TalentState}
  unlocked:number; completed:number[]; friendship:number; friendshipXp:number; teamRecords:Record<number,number>
  gymLevel:number; fund:number; playTime:number; lastTick:number; won:boolean; wonAt:number
  eventId:number; eventUntil:number; nextEvent:number; teamReps:number; coopLifts:number; prestige:number
  championship:boolean; mars:boolean; divineSync:boolean; unionUntil:number; unionReady:number
  bestScores:Record<number,number>; prestigeVote:string|null; seed:number
}
export type CoopKind = 'lift'|'carry'|'push'|'marathon'|'contest'|'earth'
export interface CoopActionState {
  kind:CoopKind; phase:'invite'|'countdown'|'active'|'divine'|'won'; objectId:number; hostId:string; zone:number
  startsAt:number; expiresAt:number; progress:number; target:number; sync:number
  reps:Record<string,number>; lastRep:Record<string,number>; contestId:number; scores:number[]
  origins:Record<string,{x:number;z:number}>
  /** Ephemeral tournament details; bestAttempts uses the same score units as scores[]. */
  bestAttempts?:number[]; handoffs?:number; baton?:string
  divineStartPairs?:number
  /** Ephemeral press series, separate from the completed reps/payments ledger. */
  tapRule?:TapRule; taps?:Record<string,TapProgress>
  repQuality?:Record<string,number>; syncConsumed?:Record<string,number>
  spottedBy?:Record<string,true>
}
export type GameAction =
  | {type:'train'; exerciseId:number; load?:1|2|3; active?:boolean}
  | {type:'lift'; objectId:number; active?:boolean}
  | {type:'setWeight'; exerciseId:number; weight:number|null}
  | {type:'cardioStart'|'cardioStep'|'cardioStop'}
  | {type:'strain'; objectId:number}
  | {type:'invite'; objectId:number}
  | {type:'rep';startsAt?:number}
  | {type:'spotTap';startsAt:number}
  | {type:'accept'|'cancel'|'stop'|'assist'|'share'|'boost'|'ability'|'union'|'teleport'|'rest'|'marathon'|'push'|'resetTalents'|'upgradeGym'|'prestige'|'cancelPrestige'}
  | {type:'travel'; zone:number}
  | {type:'buy'|'equip'|'sell'|'unequip'; itemId:string}
  | {type:'talent'; talentId:string}
  | {type:'specialize'; spec:Specialization}
  | {type:'pet'; petId:string}
  | {type:'donate'; amount:number}
  | {type:'contest'; contestId:number}
export interface GameEvent {
  type:'train'|'lift'|'level'|'reward'|'rest'|'cardio'|'buy'|'equip'|'record'|'quest'|'achievement'|'coop'|'unlock'|'victory'|'event'|'ability'|'travel'|'prestige'|'error'
  playerId?:string; message:string; money?:number; xp?:number; critical?:boolean; perfect?:boolean
  exerciseId?:number; objectId?:number; zone?:number; amount?:number; itemId?:string
  reason?:TapFailure
  /** A timed tournament actually ended without rewards. UI only, never persisted. */
  retryContest?:{id:number;zone:number;attempt:number}
}
export interface ActionResult {ok:boolean; message?:string; events:GameEvent[]}
