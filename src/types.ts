import type RAPIER from '@dimforge/rapier3d-compat';
import type { MapData } from './maps/types';

export type Team = 'blue' | 'red';
export type Role = 'knight' | 'spearman' | 'archer' | 'mage';
export type FlagStatus = 'home' | 'carried' | 'dropped';
export type MatchPhase = 'playing' | 'ended';
export type EventTone = 'blue' | 'red' | 'gold' | 'neutral';
export type GameMode = 'ctf' | 'king';
export type MapId = 'courtyard' | 'blackmire' | 'citadel';
export type ProjectileKind = 'arrow' | 'magic_bolt' | 'thrown_spear' | 'frost_orb' | 'ballista_bolt';
export type AnimState =
  | 'idle'
  | 'run'
  | 'jump'
  | 'attack'
  | 'block'
  | 'special'
  | 'stun'
  | 'freeze'
  | 'dead';

export interface MatchConfig {
  mode: GameMode;
  mapId: MapId;
  blueCount: number; // total Blue units (includes player)
  redCount: number;  // total Red units
  playerRole?: Role; // opcjonalne do czasu aktualizacji menu.ts; domyślnie 'knight'
}

export interface ModeOption {
  id: GameMode;
  label: string;
  available: boolean;
  note?: string;
}

export interface MapOption {
  id: MapId;
  label: string;
  available: boolean;
  note?: string;
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface Command {
  moveX: number;
  moveZ: number;
  jump: boolean;
  aimYaw: number;
  aimDirX: number;
  aimDirY: number;
  aimDirZ: number;
  attack: boolean;
  block: boolean;
  special: boolean;
  interact?: boolean; // opcjonalne do czasu aktualizacji main.ts
}

export interface RoleStats {
  label: string;
  specialLabel: string;
  maxHp: number;
  speed: number;
  attackRange: number;
  attackDamage: number;
  attackCooldown: number;
  preferredRange: number;
  projectileSpeed: number; // 0 = melee
  blockReduction: number;  // 0..1 frontal cone reduction
  blockSpeedMult: number;
  specialCooldown: number;
  guardHitDamage: number;
}

export interface UnitSpawnDef {
  team: Team;
  role: Role;
  x: number;
  z: number;
  isPlayer?: boolean;
}

export interface Unit {
  id: number;
  name: string;
  team: Team;
  role: Role;
  pendingRole: Role | null;
  isPlayer: boolean;
  alive: boolean;
  hp: number;
  maxHp: number;
  guard: number;
  maxGuard: number;
  guardRegenDelayTimer: number;
  isBlocking: boolean;
  stunTimer: number;
  freezeTimer: number;
  chillTimer: number;
  specialCooldown: number;
  specialMaxCooldown: number;
  specialActiveTimer: number;
  attackSlowTimer: number;
  carrierSpeedBoostTimer: number;
  hasSpear: boolean;
  x: number;
  y: number;
  z: number;
  yaw: number;
  spawnX: number;
  spawnZ: number;
  kills: number;
  deaths: number;
  assists: number;
  flags: number;
  attackTimer: number;
  swingTimer: number;
  swingDuration: number;
  attackComboStep: 0 | 1;
  animState: AnimState;
  speedNorm: number;
  hitFlashTimer: number;
  blockFlashTimer: number;
  respawnTimer: number;
  regenDelayTimer: number;
  recentDamagers: Map<number, number>;
  focusTargetId: number | null;
  focusTimer: number;
  followPlayer: boolean;
  escortTimer: number;
  escortOrbitDir: number;
  escortFlipTimer: number;
  escortFlipCooldown: number;
  kbX: number;
  kbY: number;
  kbZ: number;
  kbTimer: number;
  launchVx: number;
  launchVz: number;
  launchTimer: number;
  launchMaxTimer: number;
  launchAirControl: number;
  onLadderId: number | null;
  occupiedBallistaId: number | null;
  dashTimer: number;
  dashDirX: number;
  dashDirZ: number;
  dashHitIds: Set<number>;
  body: RAPIER.RigidBody;
  collider: RAPIER.Collider;
  wasGrounded: boolean;
}

export interface Projectile {
  id: number;
  kind: ProjectileKind;
  ownerId: number;
  team: Team;
  damage: number;
  guardDamage: number;
  knockback: number;
  radius: number;
  gravity: number;
  splashRadius: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
}

export interface DroppedSpear {
  id: number;
  ownerId: number;
  team: Team;
  x: number;
  y: number;
  z: number;
  dirX: number;
  dirY: number;
  dirZ: number;
  pickupX: number;
  pickupZ: number;
  returnTimer: number;
  pickupDelay: number;
}

export interface StuckArrow {
  id: number;
  team: Team;
  x: number;
  y: number;
  z: number;
  dirX: number;
  dirY: number;
  dirZ: number;
  life: number;
  maxLife: number;
}

export interface AreaEffectFx {
  id: number;
  kind: 'magic_blast' | 'frost_blast' | 'barrel_blast';
  team: Team;
  x: number;
  y: number;
  z: number;
  maxRadius: number;
  age: number;
  duration: number;
}

export interface GameFlag {
  team: Team;
  status: FlagStatus;
  homeX: number;
  homeZ: number;
  x: number;
  y: number;
  z: number;
  carrierId: number | null;
  returnTimer: number;
}

export interface LadderState {
  id: number;
  x: number;
  z: number;
  bottomY: number;
  topY: number;
  normalX: number;
  normalZ: number;
  halfWidth: number;
  reach: number;
  exitForward: number;
}

export interface CatapultState {
  id: number;
  team?: Team;
  x: number;
  y: number;
  z: number;
  facingYaw: number;
  landing: Vec3;
  arcHeight: number;
  cooldownDuration: number;
  cooldownTimer: number;
  armAnimTimer: number;
}

export interface BallistaState {
  id: number;
  team?: Team;
  x: number;
  y: number;
  z: number;
  baseYaw: number;
  yawHalfArc: number;
  yaw: number;
  pitch: number; // + = w górę (elewacja lufy)
  reloadDuration: number;
  reloadTimer: number;
  occupiedByUnitId: number | null;
}

export interface BarrelState {
  id: number;
  x: number;
  y: number;
  z: number;
  alive: boolean;
  respawnDuration: number;
  respawnTimer: number;
  collider: RAPIER.Collider | null;
}

export interface InteractPrompt {
  kind: 'catapult' | 'ballista_enter' | 'ballista_exit';
  label: string;
  key: string;
  blocked?: boolean;
}

export interface HudEvent {
  id: number;
  text: string;
  tone: EventTone;
}

export interface KillNotice {
  id: number;
  role: Role;
  victimName: string;
}

export interface SimState {
  world: RAPIER.World;
  map: MapData;
  config: MatchConfig;
  units: Unit[];
  player: Unit;
  projectiles: Projectile[];
  droppedSpears: DroppedSpear[];
  stuckArrows: StuckArrow[];
  effects: AreaEffectFx[];
  flags: GameFlag[];
  ladders: LadderState[];
  catapults: CatapultState[];
  ballistas: BallistaState[];
  barrels: BarrelState[];
  barrelColliderToId: Map<number, number>;
  interactPrompt: InteractPrompt | null;
  colliderToUnit: Map<number, Unit>;
  staticWallHandles: Set<number>;
  blueFlags: number;
  redFlags: number;
  blueKills: number;
  redKills: number;
  matchTimeLeft: number;
  isOvertime: boolean;
  matchPhase: MatchPhase;
  winner: Team | null;
  events: HudEvent[];
  killNotice: KillNotice | null;
  simTime: number;
  blueWaveTimer: number;
  redWaveTimer: number;
  feedbackEvents: FeedbackEvent[];
  hitStopTimer: number;
  manualPlayerRespawn: boolean;
}

export interface CameraPose {
  pos: Vec3;
  dir: Vec3;
}

export interface FlagMarker {
  id: 'blue' | 'red' | 'base';
  x: number;
  y: number;
  label: string;
  visible: boolean;
}

export type FeedbackKind =
  | 'swing'
  | 'dash_start'
  | 'spear_throw'
  | 'spear_stick'
  | 'spear_pickup'
  | 'shoot_arrow'
  | 'arrow_stick'
  | 'volley_start'
  | 'cast_bolt'
  | 'magic_blast'
  | 'cast_frost'
  | 'frost_blast'
  | 'catapult_launch'
  | 'ballista_enter'
  | 'ballista_exit'
  | 'ballista_fire'
  | 'barrel_explode'
  | 'hit'
  | 'guard_break'
  | 'kill'
  | 'jump'
  | 'land'
  | 'flag_pickup'
  | 'flag_drop'
  | 'flag_return'
  | 'flag_score'
  | 'match_end';

export interface FeedbackEvent {
  id: number;
  kind: FeedbackKind;
  x: number;
  y: number;
  z: number;
  team?: Team;
  role?: Role;
  amount?: number;
  isBlocked?: boolean;
  isHeavy?: boolean;
  isFreeze?: boolean;
  isKill?: boolean;
  attackerIsPlayer?: boolean;
  targetIsPlayer?: boolean;
  isVictory?: boolean;
}