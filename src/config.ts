import type { MapId, MapOption, MatchConfig, ModeOption, Role, RoleStats } from './types';

export const FIXED_STEP = 1 / 60;
export const MAX_FRAME_TIME = 0.05;
export const JUMP_IMPULSE = 6.5;
export const RESPAWN_TIME = 3.0;
export const BOT_RESPAWN_MIN = 6.5; // sekundy
export const BOT_RESPAWN_MAX = 10.5; // sekundy
export const ARROW_GRAVITY = 2.0;
export const ARROW_RADIUS = 0.13;
export const SPEAR_THROW_RADIUS = 0.23;
export const ARROW_STUCK_LIFE = 5.5;
export const ARROW_STUCK_MAX = 24;
export const MAGIC_BOLT_GRAVITY = 0.6;
export const SPEAR_GRAVITY = 4.2;
export const SWING_DURATION = 0.24;

// Standard humanoid Rapier capsule dimensions (total height = 1.80 m)
// Future GLTF/Mixamo models sit at y = -UNIT_FEET_OFFSET so their feet touch the floor (y = 0)
export const UNIT_RADIUS = 0.45;
export const UNIT_HALF_HEIGHT = 0.45;
export const UNIT_FEET_OFFSET = UNIT_HALF_HEIGHT + UNIT_RADIUS; // 0.90 m
export const UNIT_CHEST_OFFSET = 0.35; // world ~1.25 m above floor when grounded
export const GROUND_RAY_LENGTH = UNIT_FEET_OFFSET + 0.16;

// Combat: directional block, guard meter, stun
export const GUARD_MAX = 100;
export const GUARD_REGEN_DELAY = 1.2;
export const GUARD_REGEN_RATE = 25;
export const GUARD_BREAK_STUN = 0.9;
export const GUARD_BREAK_REGEN_DELAY = 1.6;
export const BLOCK_HALF_ANGLE_DEG = 70; // 140° frontal cone
export const BLOCK_CONE_COS = Math.cos((BLOCK_HALF_ANGLE_DEG * Math.PI) / 180);
export const BLOCK_KNOCKBACK_MULT = 0.45;

// Class-specific combat constants
export const KNIGHT_CLEAVE_MIN_DOT = 0.25;
export const KNIGHT_SPECIAL_DAMAGE = 50;
export const KNIGHT_SPECIAL_STUN = 0.9;
export const KNIGHT_DASH_SPEED = 18.5;
export const KNIGHT_DASH_DURATION = 0.22; // ~4.07 m lunge
export const KNIGHT_DASH_HIT_RANGE = 2.35;
export const KNIGHT_DASH_KNOCKBACK = 8.5;

export const SPEAR_THRUST_HALF_WIDTH = 0.42; // added to UNIT_RADIUS
export const FIST_RANGE = 1.9;
export const FIST_DAMAGE = 12;
export const FIST_COOLDOWN = 0.42;
export const FIST_GUARD_DAMAGE = 8;
export const FIST_BLOCK_REDUCTION = 0.20;
export const FIST_BLOCK_SPEED_MULT = 0.75;
export const SPEAR_THROW_SPEED = 35;
export const SPEAR_THROW_LIFE = 1.2; // ~25 m max flight
export const SPEAR_THROW_DAMAGE = 70;
export const SPEAR_THROW_GUARD_DAMAGE = 45;
export const SPEAR_THROW_KNOCKBACK = 11.0;
export const SPEAR_PICKUP_RADIUS = 1.85;
export const SPEAR_PICKUP_DELAY = 0.25;
export const SPEAR_AUTO_RETURN_TIME = 5.0;

export const ARCHER_SHOT_SLOW_MULT = 0.65;
export const ARCHER_SHOT_SLOW_DURATION = 0.32;
export const ARCHER_VOLLEY_DURATION = 3.0;
export const ARCHER_VOLLEY_COOLDOWN = 0.34;
export const ARCHER_VOLLEY_SLOW_MULT = 0.70;
export const ARCHER_VOLLEY_SLOW_DURATION = 0.30;

export const MAGE_BOLT_LIFE = 0.74; // 19 m/s * 0.74 = ~14 m range
export const MAGE_BOLT_RADIUS = 0.26;
export const MAGE_BOLT_SPLASH_RADIUS = 2.6;
export const MAGE_BOLT_KNOCKBACK = 4.2;

export const MAGE_FROST_SPEED = 24;
export const MAGE_FROST_GRAVITY = 0.25;
export const MAGE_FROST_LIFE = 1.25; // ~30 m range
export const MAGE_FROST_RADIUS = 0.36;
export const MAGE_FROST_SPLASH_RADIUS = 3.6;
export const MAGE_FROST_DAMAGE = 28;
export const MAGE_FROST_GUARD_DAMAGE = 45;
export const MAGE_FROST_KNOCKBACK = 6.5;
export const MAGE_FROST_FREEZE_DURATION = 1.0;
export const MAGE_FROST_CHILL_DURATION = 3.2;
export const MAGE_FROST_CHILL_BLOCKED_DURATION = 1.8;
export const MAGE_FROST_CHILL_SPEED_MULT = 0.48;

// Interactive map objects
export const LADDER_CLIMB_SPEED = 5.4;
export const LADDER_DESCEND_SPEED = 4.0;
export const LADDER_CLIMB_DOT_THRESHOLD = 0.35;
export const LADDER_DEFAULT_REACH = 1.05;
export const LADDER_DEFAULT_EXIT_FORWARD = 0.95;

export const CATAPULT_GRAVITY = 15.0; // zgodne z grawitacją świata Rapier
export const CATAPULT_INTERACT_RADIUS = 2.8;
export const CATAPULT_COOLDOWN = 14.0;
export const CATAPULT_ARC_HEIGHT = 12.0;
export const CATAPULT_AIR_CONTROL_SPEED = 4.5;
export const CATAPULT_ARM_ANIM_DURATION = 0.65;

export const BALLISTA_INTERACT_RADIUS = 2.5;
export const BALLISTA_SEAT_BACK = 1.15;
export const BALLISTA_MUZZLE_FORWARD = 1.25;
export const BALLISTA_MUZZLE_HEIGHT = 1.15;
export const BALLISTA_DEFAULT_YAW_HALF_ARC = Math.PI / 3; // +/- 60°
export const BALLISTA_ELEV_MIN = -0.6;
export const BALLISTA_ELEV_MAX = 0.42;
export const BALLISTA_RELOAD_TIME = 1.85;
export const BALLISTA_BOLT_SPEED = 56;
export const BALLISTA_BOLT_GRAVITY = 2.6;
export const BALLISTA_BOLT_LIFE = 1.6;
export const BALLISTA_BOLT_RADIUS = 0.24;
export const BALLISTA_BOLT_DAMAGE = 95;
export const BALLISTA_BOLT_GUARD_DAMAGE = GUARD_MAX;
export const BALLISTA_BOLT_KNOCKBACK = 13.0;

export const BARREL_RADIUS = 0.48;
export const BARREL_HEIGHT = 1.05;
export const BARREL_BLAST_RADIUS = 5.4;
export const BARREL_DAMAGE = 55;
export const BARREL_GUARD_DAMAGE = GUARD_MAX;
export const BARREL_KNOCKBACK_H = 11.5;
export const BARREL_KNOCKBACK_Y = 9.8;
export const BARREL_AIR_CONTROL_SPEED = 2.6;
export const BARREL_RESPAWN_TIME = 30.0;

// Player-only out-of-combat HP regeneration & kill assist window
export const PLAYER_REGEN_DELAY = 4.0;
export const PLAYER_REGEN_RATE = 10;
export const ASSIST_WINDOW = 8.0;

export const CAM_DIST = 5.5;
export const CAM_HEIGHT = 2.2;
export const TURN_SPEED = 2.4;
export const PITCH_SPEED = 1.6;
export const PITCH_MIN = -0.35;
export const PITCH_MAX = 1.1;

// Menu & match defaults
export const MIN_TEAM_SIZE = 1;
export const MAX_TEAM_SIZE = 20;

export const DEFAULT_MATCH_CONFIG: MatchConfig = {
  mode: 'ctf',
  mapId: 'courtyard',
  playerRole: 'knight',
  blueCount: 8,
  redCount: 8,
};

export const MODE_OPTIONS: ModeOption[] = [
  { id: 'ctf', label: 'Capture the Flag', available: true },
  { id: 'king', label: 'Protect the King', available: false, note: 'Soon' },
];

export const MAP_OPTIONS: MapOption[] = [
  { id: 'courtyard', label: 'Forest Valley', available: true },
  { id: 'blackmire', label: 'Blackmire', available: true },
  { id: 'citadel', label: 'Royal Citadel', available: true },
];

export const ROLE_DESCRIPTIONS: Record<Role, string> = {
  knight: 'Frontline shield fighter with a stun dash charge.',
  spearman: 'Long-reach thrust attacks and a heavy thrown spear.',
  archer: 'Ranged bowman with rapid Volley fire suppression.',
  mage: 'Explosive arcane bolts and a freezing Frost Orb.',
};

export const MAP_DESCRIPTIONS: Record<MapId, string> = {
  courtyard: 'Balanced forest valley between twin castle courtyards.',
  blackmire: 'Misty swamp basin with flanking paths around the central isle.',
  citadel: 'Fortified keep arena built for tight close-quarters clashes.',
};

// AI focus & chaos tuning (unit stats stay identical for player, allies, and enemies)
export const AI_BOT_ARCHER_SPREAD = 0.08;
export const AI_FOCUS_MIN_TIME = 1.6;
export const AI_FOCUS_MAX_TIME = 3.8;
export const AI_PLAYER_TARGET_WEIGHT = 0.35;
export const AI_PLAYER_FLAG_TARGET_WEIGHT = 0.85;
export const AI_BODYGUARD_TARGET_WEIGHT = 1.6;
export const AI_SWITCH_ON_HIT_BOT = 0.45;
export const AI_SWITCH_ON_HIT_PLAYER = 0.18;
export const AI_ESCORT_CHANCE_KNIGHT = 0.65;
export const AI_ESCORT_CHANCE_ARCHER = 0.25;
export const AI_ESCORT_REFRESH_MIN = 10;
export const AI_ESCORT_REFRESH_MAX = 16;
export const AI_ESCORT_MAX_COUNT = 1;
export const AI_ESCORT_RADIUS_MIN = 3.6;
export const AI_ESCORT_RADIUS_MAX = 5.8;
export const AI_ESCORT_CRUISE_SCALE = 0.62;

// Capture the Flag rules
export const CTF_SCORE_LIMIT = 3;
export const CTF_TIME_LIMIT = 240; // 4 minutes
export const CTF_AUTO_RETURN_TIME = 15;
export const CTF_CARRIER_SPEED_MULT = 0.92;
export const CTF_PICKUP_RADIUS = 1.75;
export const CTF_SCORE_RADIUS = 2.5;

export const BOT_NAMES: string[] = [
  'Aldric', 'Rowan', 'Kestrel', 'IronClad', 'Marek', 'Bram',
  'HawkEye', 'Gareth', 'Soren', 'Fletcher', 'Ashwood', 'Ronan',
  'OakShield', 'Valkor', 'Kaya', 'Luka', 'Bramble', 'Dante',
  'Toby99', 'Nox', 'Warden', 'ArrowFox', 'Halcyon', 'Pip',
  'Cedric', 'Oskar', 'Tarn', 'Vesper', 'Ewan', 'Milo',
  'Corvus', 'Harald', 'Bastian', 'Kira', 'Stellan', 'Jorah',
  'Fenrik', 'Borys', 'Sable', 'Torin', 'Gideon', 'Emil',
];

export const ROLE_ORDER: Role[] = ['knight', 'spearman', 'archer', 'mage'];

export const ROLE_STATS: Record<Role, RoleStats> = {
  knight: {
    label: 'Knight',
    specialLabel: 'DASH',
    maxHp: 120,
    speed: 7.0,
    attackRange: 2.8,
    attackDamage: 30,
    attackCooldown: 0.58,
    preferredRange: 1.9,
    projectileSpeed: 0,
    blockReduction: 0.75,
    blockSpeedMult: 0.55,
    specialCooldown: 9.0,
    guardHitDamage: 18,
  },
  spearman: {
    label: 'Spearman',
    specialLabel: 'THROW',
    maxHp: 100,
    speed: 7.2,
    attackRange: 4.3,
    attackDamage: 26,
    attackCooldown: 0.62,
    preferredRange: 3.4,
    projectileSpeed: 0,
    blockReduction: 0.45,
    blockSpeedMult: 0.65,
    specialCooldown: 0.6, // real cost is retrieving or waiting 5s for the spear
    guardHitDamage: 18,
  },
  archer: {
    label: 'Archer',
    specialLabel: 'VOLLEY',
    maxHp: 80,
    speed: 7.4,
    attackRange: 30,
    attackDamage: 20,
    attackCooldown: 0.72,
    preferredRange: 15,
    projectileSpeed: 38,
    blockReduction: 0.25,
    blockSpeedMult: 0.70,
    specialCooldown: 11.0,
    guardHitDamage: 14,
  },
  mage: {
    label: 'Mage',
    specialLabel: 'FROST',
    maxHp: 75,
    speed: 6.9,
    attackRange: 14,
    attackDamage: 22,
    attackCooldown: 0.85,
    preferredRange: 10.5,
    projectileSpeed: 19,
    blockReduction: 0.35,
    blockSpeedMult: 0.70,
    specialCooldown: 10.0,
    guardHitDamage: 28,
  },
};

// Game feel & feedback tuning
export const FEEDBACK_MAX_EVENTS = 64;
export const HITSTOP_KILL = 0.055;
export const HITSTOP_HEAVY = 0.045;
export const HITSTOP_BREAK = 0.05;
export const BASE_FOV = 65;
export const DASH_FOV = 71.5;

// Respawny falowe botów (gracz zostaje na RESPAWN_TIME = 3.0)
export const BOT_WAVE_INTERVAL = 9.0;        // sekundy między falami drużyny
export const BOT_WAVE_MIN_WAIT = 3.0;        // min. czas po śmierci; poniżej czeka na następną falę
export const BOT_WAVE_FLAG_AWAY_RATE = 0.78; // spowolnienie zegara fali obrońców (~11.5 s zamiast 9 s)

// Zryw prędkości po podniesieniu flagi
export const CTF_PICKUP_SPEED_MULT = 1.5;
export const CTF_PICKUP_SPEED_DURATION = 2.5;