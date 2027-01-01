import RAPIER from '@dimforge/rapier3d-compat';
import {
  BOT_NAMES,
  CTF_TIME_LIMIT,
  GUARD_MAX,
  ROLE_ORDER,
  ROLE_STATS,
  SWING_DURATION,
  UNIT_FEET_OFFSET,
  UNIT_HALF_HEIGHT,
  UNIT_RADIUS,
  BOT_WAVE_INTERVAL,
} from '../config';
import type { MapData } from '../maps/types';
import type { MatchConfig, Role, SimState, Unit, UnitSpawnDef } from '../types';
import { createInitialFlags, returnFlagHome } from './ctf';
import { allocUnitId, removeOwnerSpears } from './helpers';
import { buildInteractables, releaseUnitInteractables, resetInteractables } from './interactables';

const TEAM_SPAWN_MAX_PER_ROW = 10;
const TEAM_SPAWN_SPACING_X = 2.2;
const TEAM_SPAWN_ROW_STEP_Z = 2.3;

function buildSpawnList(config: MatchConfig, map: MapData): UnitSpawnDef[] {
  const spawns: UnitSpawnDef[] = [];
  const playerRole: Role = config.playerRole ?? 'knight';
  const totalBlue = Math.max(1, config.blueCount);
  const blueFirstRowCols = Math.min(TEAM_SPAWN_MAX_PER_ROW, totalBlue);
  const playerIndex = Math.floor(blueFirstRowCols / 2);

  if (map.id === 'courtyard') {
    // Blue w zamku +Z (twarzą na -Z, prosto w dolinę i na zamek Red)
    const blueBotRoles: Role[] = ['spearman', 'archer', 'mage', 'knight'];
    let botIdx = 0;
    for (let i = 0; i < totalBlue; i++) {
      const row = Math.floor(i / TEAM_SPAWN_MAX_PER_ROW);
      const col = i % TEAM_SPAWN_MAX_PER_ROW;
      const colsInRow = Math.min(TEAM_SPAWN_MAX_PER_ROW, totalBlue - row * TEAM_SPAWN_MAX_PER_ROW);
      const x = (col - (colsInRow - 1) / 2) * TEAM_SPAWN_SPACING_X;
      const z = Math.min(61.5, 55.5 + row * TEAM_SPAWN_ROW_STEP_Z);
      if (i === playerIndex) {
        spawns.push({ team: 'blue', role: playerRole, x, z, isPlayer: true });
      } else {
        spawns.push({ team: 'blue', role: blueBotRoles[botIdx++ % blueBotRoles.length], x, z });
      }
    }

    // Red w zamku -Z (twarzą na +Z)
    const redBots = Math.max(1, config.redCount);
    if (redBots === 1) {
      spawns.push({ team: 'red', role: 'knight', x: 0, z: -43.0 });
    } else if (redBots === 2) {
      spawns.push({ team: 'red', role: 'knight', x: -1.4, z: -55.5 });
      spawns.push({ team: 'red', role: 'archer', x: 1.4, z: -55.5 });
    } else if (redBots === 3) {
      spawns.push({ team: 'red', role: 'knight', x: -2.2, z: -55.5 });
      spawns.push({ team: 'red', role: 'spearman', x: 0, z: -55.5 });
      spawns.push({ team: 'red', role: 'archer', x: 2.2, z: -55.5 });
    } else {
      for (let i = 0; i < redBots; i++) {
        const row = Math.floor(i / TEAM_SPAWN_MAX_PER_ROW);
        const col = i % TEAM_SPAWN_MAX_PER_ROW;
        const colsInRow = Math.min(TEAM_SPAWN_MAX_PER_ROW, redBots - row * TEAM_SPAWN_MAX_PER_ROW);
        const x = (col - (colsInRow - 1) / 2) * TEAM_SPAWN_SPACING_X;
        const z = Math.max(-61.5, -55.5 - row * TEAM_SPAWN_ROW_STEP_Z);
        spawns.push({ team: 'red', role: ROLE_ORDER[i % ROLE_ORDER.length], x, z });
      }
    }
    return spawns;
  }

  // Generic marker-based spawns (Blackmire & future maps)
  const bBase = map.markers.blueKingSpawn;
  const rBase = map.markers.redKingSpawn;
  const bDirLen = Math.hypot(rBase.x - bBase.x, rBase.z - bBase.z) || 1;
  const bFwdX = (rBase.x - bBase.x) / bDirLen;
  const bFwdZ = (rBase.z - bBase.z) / bDirLen;
  const bRightX = -bFwdZ;
  const bRightZ = bFwdX;

  const blueBotRoles: Role[] = ['spearman', 'archer', 'mage', 'knight'];
  let botIdx = 0;
  for (let i = 0; i < totalBlue; i++) {
    const row = Math.floor(i / TEAM_SPAWN_MAX_PER_ROW);
    const col = i % TEAM_SPAWN_MAX_PER_ROW;
    const colsInRow = Math.min(TEAM_SPAWN_MAX_PER_ROW, totalBlue - row * TEAM_SPAWN_MAX_PER_ROW);
    const lat = (col - (colsInRow - 1) / 2) * TEAM_SPAWN_SPACING_X;
    const back = 2.6 + row * TEAM_SPAWN_ROW_STEP_Z;
    const x = bBase.x + bRightX * lat - bFwdX * back;
    const z = bBase.z + bRightZ * lat - bFwdZ * back;
    if (i === playerIndex) {
      spawns.push({ team: 'blue', role: playerRole, x, z, isPlayer: true });
    } else {
      spawns.push({ team: 'blue', role: blueBotRoles[botIdx++ % blueBotRoles.length], x, z });
    }
  }

  const redBots = Math.max(1, config.redCount);
  for (let i = 0; i < redBots; i++) {
    const row = Math.floor(i / TEAM_SPAWN_MAX_PER_ROW);
    const col = i % TEAM_SPAWN_MAX_PER_ROW;
    const colsInRow = Math.min(TEAM_SPAWN_MAX_PER_ROW, redBots - row * TEAM_SPAWN_MAX_PER_ROW);
    const lat = (col - (colsInRow - 1) / 2) * TEAM_SPAWN_SPACING_X;
    const back = 2.6 + row * TEAM_SPAWN_ROW_STEP_Z;
    spawns.push({
      team: 'red',
      role: ROLE_ORDER[i % ROLE_ORDER.length],
      x: rBase.x - bRightX * lat + bFwdX * back,
      z: rBase.z - bRightZ * lat + bFwdZ * back,
    });
  }

  return spawns;
}

function shuffledBotNames(): string[] {
  const pool = [...BOT_NAMES];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool;
}

function assignUnitNames(units: Unit[]) {
  const names = shuffledBotNames();
  let idx = 0;
  for (const u of units) {
    u.name = u.isPlayer ? 'You' : names[idx++ % names.length];
  }
}

function createUnit(state: SimState, def: UnitSpawnDef): Unit {
  const stats = ROLE_STATS[def.role];
  const spawnY = state.map.getHeight(def.x, def.z) + UNIT_FEET_OFFSET + 0.04;

  const body = state.world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(def.x, spawnY, def.z)
      .lockRotations()
  );
  const collider = state.world.createCollider(
    RAPIER.ColliderDesc.capsule(UNIT_HALF_HEIGHT, UNIT_RADIUS)
      .setFriction(0.0)
      .setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min)
      .setRestitution(0.0)
      .setRestitutionCombineRule(RAPIER.CoefficientCombineRule.Min),
    body
  );

  const unit: Unit = {
    id: allocUnitId(),
    name: def.isPlayer ? 'You' : 'Bot',
    team: def.team,
    role: def.role,
    pendingRole: null,
    isPlayer: Boolean(def.isPlayer),
    alive: true,
    hp: stats.maxHp,
    maxHp: stats.maxHp,
    guard: GUARD_MAX,
    maxGuard: GUARD_MAX,
    guardRegenDelayTimer: 0,
    isBlocking: false,
    stunTimer: 0,
    freezeTimer: 0,
    chillTimer: 0,
    specialCooldown: 0,
    specialMaxCooldown: stats.specialCooldown,
    specialActiveTimer: 0,
    attackSlowTimer: 0,
    carrierSpeedBoostTimer: 0,
    hasSpear: true,
    x: def.x,
    y: spawnY,
    z: def.z,
    yaw: def.team === 'blue' ? 0 : Math.PI,
    spawnX: def.x,
    spawnZ: def.z,
    kills: 0,
    deaths: 0,
    assists: 0,
    flags: 0,
    attackTimer: 0,
    swingTimer: 0,
    swingDuration: SWING_DURATION,
    attackComboStep: 0,
    animState: 'idle',
    speedNorm: 0,
    wasGrounded: true,
    hitFlashTimer: 0,
    blockFlashTimer: 0,
    respawnTimer: 0,
    regenDelayTimer: 0,
    recentDamagers: new Map(),
    focusTargetId: null,
    focusTimer: 0,
    followPlayer: false,
    escortTimer: 0,
    escortOrbitDir: Math.random() < 0.5 ? 1 : -1,
    escortFlipTimer: 2 + Math.random() * 4,
    escortFlipCooldown: 0,
    kbX: 0,
    kbY: 0,
    kbZ: 0,
    kbTimer: 0,
    launchVx: 0,
    launchVz: 0,
    launchTimer: 0,
    launchMaxTimer: 0,
    launchAirControl: 0,
    onLadderId: null,
    occupiedBallistaId: null,
    dashTimer: 0,
    dashDirX: 0,
    dashDirZ: 0,
    dashHitIds: new Set(),
    body,
    collider,
  };

  state.units.push(unit);
  state.colliderToUnit.set(collider.handle, unit);
  return unit;
}

function buildMapColliders(state: SimState, map: MapData) {
  const { world } = state;
  state.staticWallHandles.clear();

  // 1. Kolider terenu trimesh (z dokładnie tych samych buforów co siatka 3D)
  const terrainBody = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  const terrainCol = world.createCollider(
    RAPIER.ColliderDesc.trimesh(map.terrain.positions, map.terrain.indices).setFriction(0.0),
    terrainBody
  );
  state.staticWallHandles.add(terrainCol.handle);

  // 2. Prymitywne kolidery pod klocki, wieże, pnie drzew i głazy
  const staticBody = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  for (const b of map.boxes) {
    if (b.kind === 'road') continue;
    const desc = RAPIER.ColliderDesc.cuboid(b.sx / 2, b.sy / 2, b.sz / 2)
      .setTranslation(b.cx, b.cy, b.cz)
      .setFriction(0.0);
    if (b.rotY) {
      desc.setRotation({ x: 0, y: Math.sin(b.rotY / 2), z: 0, w: Math.cos(b.rotY / 2) });
    }
    const col = world.createCollider(desc, staticBody);
    state.staticWallHandles.add(col.handle);
  }
  for (const c of map.cylinders) {
    if (!c.collidable) continue;
    const col = world.createCollider(
      RAPIER.ColliderDesc.cylinder(c.height / 2, c.radius)
        .setTranslation(c.cx, c.cy, c.cz)
        .setFriction(0.0),
      staticBody
    );
    state.staticWallHandles.add(col.handle);
  }
  for (const t of map.trees) {
    if (!t.collidable) continue;
    const col = world.createCollider(
      RAPIER.ColliderDesc.cylinder(t.trunkHeight / 2, t.trunkRadius)
        .setTranslation(t.x, t.y + t.trunkHeight / 2, t.z)
        .setFriction(0.0),
      staticBody
    );
    state.staticWallHandles.add(col.handle);
  }
  for (const r of map.boulders) {
    const col = world.createCollider(
      RAPIER.ColliderDesc.ball(Math.min(r.sx, r.sz) * 0.42)
        .setTranslation(r.x, r.y, r.z)
        .setFriction(0.0),
      staticBody
    );
    state.staticWallHandles.add(col.handle);
  }
}

export async function createSimulation(
  initialConfig: MatchConfig,
  map: MapData
): Promise<SimState> {
  await RAPIER.init();
  const world = new RAPIER.World({ x: 0, y: -15, z: 0 });

  const state: SimState = {
    world,
    map,
    config: { ...initialConfig },
    units: [],
    player: null as unknown as Unit,
    projectiles: [],
    droppedSpears: [],
    stuckArrows: [],
    effects: [],
    flags: createInitialFlags(map),
    ladders: [],
    catapults: [],
    ballistas: [],
    barrels: [],
    barrelColliderToId: new Map(),
    interactPrompt: null,
    colliderToUnit: new Map(),
    staticWallHandles: new Set(),
    blueFlags: 0,
    redFlags: 0,
    blueKills: 0,
    redKills: 0,
    matchTimeLeft: CTF_TIME_LIMIT,
    isOvertime: false,
    matchPhase: 'playing',
    winner: null,
    events: [],
    feedbackEvents: [],
    hitStopTimer: 0,
    killNotice: null,
    simTime: 0,
    blueWaveTimer: BOT_WAVE_INTERVAL,
    redWaveTimer: BOT_WAVE_INTERVAL,
    manualPlayerRespawn: false,
  };

  buildMapColliders(state, map);
  buildInteractables(state, map);
  applyMatchConfig(state, initialConfig);
  return state;
}

export function setSimulationMap(state: SimState, map: MapData, config: MatchConfig) {
  state.units.length = 0;
  state.colliderToUnit.clear();
  state.world.free();
  state.world = new RAPIER.World({ x: 0, y: -15, z: 0 });
  state.map = map;
  state.flags = createInitialFlags(map);
  buildMapColliders(state, map);
  buildInteractables(state, map);
  applyMatchConfig(state, config);
}

export function applyMatchConfig(state: SimState, config: MatchConfig) {
  state.config = { ...config };
  state.blueFlags = 0;
  state.redFlags = 0;
  state.blueKills = 0;
  state.redKills = 0;
  state.matchTimeLeft = CTF_TIME_LIMIT;
  state.isOvertime = false;
  state.matchPhase = 'playing';
  state.winner = null;
  state.projectiles.length = 0;
  state.droppedSpears.length = 0;
  state.stuckArrows.length = 0;
  state.effects.length = 0;
  state.events.length = 0;
  state.feedbackEvents.length = 0;
  state.hitStopTimer = 0;
  state.killNotice = null;
  state.simTime = 0;
  state.blueWaveTimer = BOT_WAVE_INTERVAL;
  state.redWaveTimer = BOT_WAVE_INTERVAL;

  for (const flag of state.flags) {
    returnFlagHome(state.map, flag);
  }

  for (const u of state.units) {
    state.world.removeRigidBody(u.body);
  }
  state.units.length = 0;
  state.colliderToUnit.clear();

  resetInteractables(state);

  for (const def of buildSpawnList(config, state.map)) {
    const u = createUnit(state, def);
    if (u.isPlayer) state.player = u;
  }
  assignUnitNames(state.units);
}

export function resetSimulation(state: SimState) {
  applyMatchConfig(state, state.config);
}

export function respawnUnit(state: SimState, u: Unit): boolean {
  if (state.matchPhase !== 'playing' || u.alive) return false;
  if (u.pendingRole && u.pendingRole !== u.role) {
    u.role = u.pendingRole;
    u.attackComboStep = 0;
    removeOwnerSpears(state, u.id);
  }
  u.pendingRole = null;

  releaseUnitInteractables(state, u);

  const stats = ROLE_STATS[u.role];
  const spawnY = state.map.getHeight(u.spawnX, u.spawnZ) + UNIT_FEET_OFFSET + 0.04;
  u.alive = true;
  u.hp = stats.maxHp;
  u.maxHp = stats.maxHp;
  u.guard = GUARD_MAX;
  u.guardRegenDelayTimer = 0;
  u.isBlocking = false;
  u.stunTimer = 0;
  u.freezeTimer = 0;
  u.chillTimer = 0;
  u.specialCooldown = 0;
  u.specialMaxCooldown = stats.specialCooldown;
  u.specialActiveTimer = 0;
  u.attackSlowTimer = 0;
  u.carrierSpeedBoostTimer = 0;
  u.hasSpear = true;
  u.kbTimer = 0;
  u.dashTimer = 0;
  u.dashHitIds.clear();
  u.attackTimer = 0.4;
  u.swingTimer = 0;
  u.hitFlashTimer = 0;
  u.blockFlashTimer = 0;
  u.regenDelayTimer = 0;
  u.respawnTimer = 0;
  u.animState = 'idle';
  u.speedNorm = 0;
  u.wasGrounded = true;
  u.recentDamagers.clear();
  u.focusTargetId = null;
  u.focusTimer = 0;
  u.followPlayer = false;
  u.escortTimer = 0;
  u.escortOrbitDir = Math.random() < 0.5 ? 1 : -1;
  u.escortFlipTimer = 2 + Math.random() * 4;
  u.escortFlipCooldown = 0;
  u.x = u.spawnX;
  u.y = spawnY;
  u.z = u.spawnZ;
  u.yaw = u.team === 'blue' ? 0 : Math.PI;
  u.body.setEnabled(true);
  u.body.setGravityScale(1.0, true);
  u.collider.setEnabled(true);
  u.body.setTranslation({ x: u.spawnX, y: spawnY, z: u.spawnZ }, true);
  u.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
  return true;
}

export function setUnitRespawnRole(state: SimState, unit: Unit, newRole: Role): boolean {
  if (state.matchPhase !== 'playing' || unit.alive) return false;
  unit.pendingRole = newRole;
  return true;
}

export function triggerPlayerRespawn(state: SimState): boolean {
  const p = state.player;
  if (!p || p.alive || p.respawnTimer > 0) return false;
  return respawnUnit(state, p);
}

export function switchUnitRole(state: SimState, unit: Unit, newRole: Role) {
  if (state.matchPhase !== 'playing' || !unit.alive || unit.role === newRole) return;
  const oldMax = unit.maxHp;
  const nextStats = ROLE_STATS[newRole];
  unit.role = newRole;
  unit.maxHp = nextStats.maxHp;
  unit.hp = Math.min(unit.maxHp, Math.max(1, Math.round((unit.hp / oldMax) * unit.maxHp)));
  unit.hasSpear = true;
  unit.specialCooldown = 0;
  unit.specialMaxCooldown = nextStats.specialCooldown;
  unit.specialActiveTimer = 0;
  unit.attackSlowTimer = 0;
  unit.dashTimer = 0;
  unit.dashHitIds.clear();
  unit.isBlocking = false;
  unit.attackComboStep = 0;
  removeOwnerSpears(state, unit.id);
}