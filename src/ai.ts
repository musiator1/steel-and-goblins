import RAPIER from '@dimforge/rapier3d-compat';
import {
  AI_BODYGUARD_TARGET_WEIGHT,
  AI_BOT_ARCHER_SPREAD,
  AI_ESCORT_CHANCE_ARCHER,
  AI_ESCORT_CHANCE_KNIGHT,
  AI_ESCORT_CRUISE_SCALE,
  AI_ESCORT_MAX_COUNT,
  AI_ESCORT_RADIUS_MAX,
  AI_ESCORT_RADIUS_MIN,
  AI_ESCORT_REFRESH_MAX,
  AI_ESCORT_REFRESH_MIN,
  AI_FOCUS_MAX_TIME,
  AI_FOCUS_MIN_TIME,
  AI_PLAYER_FLAG_TARGET_WEIGHT,
  AI_PLAYER_TARGET_WEIGHT,
  AI_SWITCH_ON_HIT_BOT,
  AI_SWITCH_ON_HIT_PLAYER,
  ARROW_GRAVITY,
  FIST_RANGE,
  MAGE_FROST_GRAVITY,
  MAGE_FROST_LIFE,
  MAGE_FROST_SPEED,
  MAGIC_BOLT_GRAVITY,
  ROLE_STATS,
  SPEAR_GRAVITY,
  SPEAR_THROW_SPEED,
  UNIT_CHEST_OFFSET,
} from './config';
import type { Command, SimState, Unit } from './types';

function randRange(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

// ---------- Lane / Waypoint Routing ----------

type LanePoint = readonly [number, number];

interface LaneDef {
  id: string;
  weight: number;
  // Ordered from Blue base -> Red base (automatically reversed when moving toward Blue)
  points: readonly LanePoint[];
  jitter: number;
}

interface BotRouteMemory {
  mapId: string;
  team: Unit['team'];
  laneId: string;
  lateralOffset: number;
  lastX: number;
  lastZ: number;
  wasCarrier: boolean;
}

const BLACKMIRE_LANES: readonly LaneDef[] = [
  {
    // Main dry timber boardwalk across SE shrine -> goblin village -> NW shrine
    id: 'bm_boardwalk_main',
    weight: 0.28,
    jitter: 1.0,
    points: [
      [-7, 44],
      [10, 38],
      [25, 19],
      [11, 8],
      [0, 0],
      [-11, -8],
      [-25, -19],
      [-10, -38],
      [7, -44],
    ],
  },
  {
    // West high ridge -> west pier into goblin village -> NW boardwalk
    id: 'bm_west_pier',
    weight: 0.18,
    jitter: 1.0,
    points: [
      [-24.5, 34],
      [-38, 34],
      [-45, 22],
      [-46, 0],
      [-29, 0],
      [-12, 0],
      [0, 0],
      [-11, -8],
      [-25, -19],
      [-10, -38],
      [7, -44],
    ],
  },
  {
    // SE boardwalk -> goblin village -> east pier -> east high ridge
    id: 'bm_east_pier',
    weight: 0.18,
    jitter: 1.0,
    points: [
      [-7, 44],
      [10, 38],
      [25, 19],
      [11, 8],
      [0, 0],
      [12, 0],
      [29, 0],
      [46, 0],
      [45, -22],
      [38, -34],
      [24.5, -34],
    ],
  },
  {
    // Full dry west ridge backdoor behind the enemy shrine
    id: 'bm_west_backdoor',
    weight: 0.13,
    jitter: 1.15,
    points: [
      [-24.5, 34],
      [-38, 34],
      [-45, 22],
      [-47, 0],
      [-42, -18],
      [-25, -19],
      [-10, -38],
      [7, -44],
    ],
  },
  {
    // Full dry east ridge backdoor behind the enemy shrine
    id: 'bm_east_backdoor',
    weight: 0.13,
    jitter: 1.15,
    points: [
      [-7, 44],
      [10, 38],
      [25, 19],
      [42, 18],
      [47, 0],
      [45, -22],
      [38, -34],
      [24.5, -34],
    ],
  },
  {
    // Occasional healing lagoon wading shortcut (10%) bypassing both barbicans
    id: 'bm_lagoon_shortcut',
    weight: 0.1,
    jitter: 1.35,
    points: [
      [-22.5, 33.4],
      [-6.3, 15.2],
      [0, 0],
      [6.3, -15.2],
      [22.5, -33.4],
    ],
  },
];

const COURTYARD_LANES: readonly LaneDef[] = [
  {
    // Main cobblestone road skirting both barbicans
    id: 'cv_mid_road',
    weight: 0.70,
    jitter: 1.3,
    points: [
      [6.5, 33],
      [0, 16],
      [0, 0],
      [0, -16],
      [-6.5, -33],
    ],
  },
  {
    // West forest flank: side castle breach -> ridge -> side castle breach
    id: 'cv_west_forest',
    weight: 0.15,
    jitter: 1.5,
    points: [
      [-22, 48],
      [-36, 26],
      [-36, 0],
      [-36, -26],
      [-22, -48],
    ],
  },
  {
    // East forest flank: side castle breach -> bridge -> side castle breach
    id: 'cv_east_ravine',
    weight: 0.15,
    jitter: 1.5,
    points: [
      [22, 48],
      [36, 26],
      [36, 0],
      [36, -26],
      [22, -48],
    ],
  },
];

const routeMemoryByState = new WeakMap<SimState, Map<number, BotRouteMemory>>();

function getActiveMapId(state: SimState): string {
  // Jeśli Twoje SimState przechowuje mapę/id mapy pod inną nazwą, zmień tylko tę funkcję.
  const s = state as SimState & { map?: { id?: string }; mapId?: string };
  return s.map?.id ?? s.mapId ?? '';
}

function getLanesForMap(mapId: string): readonly LaneDef[] | null {
  if (mapId === 'blackmire') return BLACKMIRE_LANES;
  if (mapId === 'courtyard' || mapId === 'citadel') return COURTYARD_LANES;
  return null;
}

function pickWeightedLane(lanes: readonly LaneDef[], avoidId?: string): LaneDef {
  let total = 0;
  for (const l of lanes) {
    if (avoidId && l.id === avoidId && lanes.length > 1) continue;
    total += l.weight;
  }
  let r = Math.random() * total;
  for (const l of lanes) {
    if (avoidId && l.id === avoidId && lanes.length > 1) continue;
    r -= l.weight;
    if (r <= 0) return l;
  }
  return lanes[0];
}

function getBotRouteMemory(
  state: SimState,
  u: Unit,
  mapId: string,
  lanes: readonly LaneDef[],
  isCarrier: boolean
): { lane: LaneDef; lateralOffset: number } {
  let table = routeMemoryByState.get(state);
  if (!table) {
    table = new Map<number, BotRouteMemory>();
    routeMemoryByState.set(state, table);
  }

  let mem = table.get(u.id);
  const respawned =
    mem !== undefined && Math.hypot(u.x - mem.lastX, u.z - mem.lastZ) > 18;
  const startedCarrying = mem !== undefined && isCarrier && !mem.wasCarrier;

  if (!mem || mem.mapId !== mapId || mem.team !== u.team || respawned || startedCarrying) {
    // On flag pickup, switch to a fresh flank/boardwalk route (avoiding the lagoon shortcut when possible)
    const preferredLanes =
      isCarrier && mapId === 'blackmire'
        ? lanes.filter((l) => l.id !== 'bm_lagoon_shortcut')
        : lanes;
    const chosen = pickWeightedLane(preferredLanes, mem?.laneId);
    mem = {
      mapId,
      team: u.team,
      laneId: chosen.id,
      lateralOffset: randRange(-chosen.jitter, chosen.jitter),
      lastX: u.x,
      lastZ: u.z,
      wasCarrier: isCarrier,
    };
    table.set(u.id, mem);
  } else {
    mem.lastX = u.x;
    mem.lastZ = u.z;
    mem.wasCarrier = isCarrier;
  }

  const lane = lanes.find((l) => l.id === mem!.laneId) ?? lanes[0];
  return { lane, lateralOffset: mem.lateralOffset };
}

function projectOntoPolyline(
  px: number,
  pz: number,
  pts: readonly LanePoint[]
): { segIdx: number; t: number; dist: number } {
  let bestSeg = 0;
  let bestT = 0;
  let bestDist = Infinity;

  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i];
    const [bx, bz] = pts[i + 1];
    const abx = bx - ax;
    const abz = bz - az;
    const lenSq = abx * abx + abz * abz;
    let t = 0;
    if (lenSq > 1e-6) {
      t = ((px - ax) * abx + (pz - az) * abz) / lenSq;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
    }
    const d = Math.hypot(px - (ax + abx * t), pz - (az + abz * t));
    if (d < bestDist) {
      bestDist = d;
      bestSeg = i;
      bestT = t;
    }
  }

  return { segIdx: bestSeg, t: bestT, dist: bestDist };
}

function steerAlongLane(
  state: SimState,
  u: Unit,
  destX: number,
  destZ: number,
  isCarrier: boolean
): { x: number; z: number } {
  const directDist = Math.hypot(destX - u.x, destZ - u.z);
  if (directDist < 12.0) return { x: destX, z: destZ };

  const mapId = getActiveMapId(state);
  const lanes = getLanesForMap(mapId);
  if (!lanes || lanes.length === 0) return { x: destX, z: destZ };

  const { lane, lateralOffset } = getBotRouteMemory(state, u, mapId, lanes, isCarrier);
  const rawPts = lane.points;
  if (rawPts.length < 2) return { x: destX, z: destZ };

  // Orient polyline toward destination (works symmetrically for attack & flag return)
  const first = rawPts[0];
  const last = rawPts[rawPts.length - 1];
  const dStart = Math.hypot(destX - first[0], destZ - first[1]);
  const dEnd = Math.hypot(destX - last[0], destZ - last[1]);
  const pts = dStart < dEnd ? [...rawPts].reverse() : rawPts;

  const uProj = projectOntoPolyline(u.x, u.z, pts);
  const dProj = projectOntoPolyline(destX, destZ, pts);

  // Already at or past destination's progress along this lane -> head straight in
  if (uProj.segIdx > dProj.segIdx) return { x: destX, z: destZ };
  if (uProj.segIdx === dProj.segIdx && uProj.t >= dProj.t - 0.12) {
    return { x: destX, z: destZ };
  }

  // Pick next waypoint, never skipping the entry point if bot is still inside base
  let targetIdx: number;
  if (uProj.segIdx === 0 && uProj.t < 0.08 && Math.hypot(u.x - pts[0][0], u.z - pts[0][1]) > 4.2) {
    targetIdx = 0;
  } else {
    targetIdx = uProj.segIdx + 1;
    if (
      targetIdx < pts.length &&
      (uProj.t > 0.88 || Math.hypot(u.x - pts[targetIdx][0], u.z - pts[targetIdx][1]) < 4.2)
    ) {
      targetIdx++;
    }
  }

  if (targetIdx >= pts.length) return { x: destX, z: destZ };

  let [wx, wz] = pts[targetIdx];

  // Apply gentle persistent perpendicular offset so bots spread naturally along bridges/trails
  if (targetIdx > 0 && targetIdx < pts.length - 1) {
    const prev = pts[targetIdx - 1];
    const next = pts[targetIdx + 1];
    const dx = next[0] - prev[0];
    const dz = next[1] - prev[1];
    const len = Math.hypot(dx, dz) || 1;
    wx += (-dz / len) * lateralOffset;
    wz += (dx / len) * lateralOffset;
  }

  return { x: wx, z: wz };
}

function hasWallBetween(
  state: SimState,
  x1: number,
  y1: number,
  z1: number,
  x2: number,
  y2: number,
  z2: number
): boolean {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dz = z2 - z1;
  const dist = Math.hypot(dx, dy, dz);
  if (dist < 0.05) return false;
  const ray = new RAPIER.Ray(
    { x: x1, y: y1, z: z1 },
    { x: dx / dist, y: dy / dist, z: dz / dist }
  );
  const hit = state.world.castRay(
    ray,
    dist,
    true,
    undefined,
    undefined,
    undefined,
    undefined,
    (col) => state.staticWallHandles.has(col.handle)
  );
  return hit !== null;
}

function pickEnemyTarget(u: Unit, state: SimState): Unit | null {
  const enemyFlag = state.flags.find((f) => f.team !== u.team);
  const ownFlag = state.flags.find((f) => f.team === u.team);
  const playerCarryingOwn =
    ownFlag?.status === 'carried' && ownFlag.carrierId === state.player.id;

  let best: Unit | null = null;
  let bestScore = Infinity;

  for (const e of state.units) {
    if (!e.alive || e.team === u.team) continue;
    const dist = Math.hypot(e.x - u.x, e.z - u.z);
    let score = dist;

    if (e.isPlayer) {
      const weight = playerCarryingOwn
        ? AI_PLAYER_FLAG_TARGET_WEIGHT
        : AI_PLAYER_TARGET_WEIGHT;
      score *= 1 / Math.max(0.15, weight);
    }
    if (enemyFlag?.status === 'carried' && enemyFlag.carrierId === e.id) {
      score *= 0.85;
    }
    if (ownFlag?.status === 'carried' && ownFlag.carrierId === e.id) {
      score *= 0.55;
    }
    if (e.role === 'archer' && u.role === 'knight') {
      score *= 0.78;
    }
    if (
      state.player.alive &&
      u.team === state.player.team &&
      Math.hypot(e.x - state.player.x, e.z - state.player.z) < 7
    ) {
      score *= 1 / AI_BODYGUARD_TARGET_WEIGHT;
    }

    if (score < bestScore) {
      bestScore = score;
      best = e;
    }
  }
  return best;
}

export function notifyBotHit(target: Unit, attacker: Unit) {
  if (target.isPlayer || !target.alive || target.team === attacker.team) return;
  const chance = attacker.isPlayer ? AI_SWITCH_ON_HIT_PLAYER : AI_SWITCH_ON_HIT_BOT;
  if (Math.random() < chance) {
    target.focusTargetId = attacker.id;
    target.focusTimer = randRange(AI_FOCUS_MIN_TIME, AI_FOCUS_MAX_TIME);
  }
}

function updateEscortState(u: Unit, state: SimState, dt: number) {
  if (u.team !== state.player.team || u.isPlayer || !state.player.alive) {
    u.followPlayer = false;
    return;
  }

  u.escortTimer -= dt;
  u.escortFlipCooldown = Math.max(0, u.escortFlipCooldown - dt);
  u.escortFlipTimer -= dt;
  if (u.escortFlipTimer <= 0 && u.escortFlipCooldown <= 0) {
    u.escortOrbitDir = -u.escortOrbitDir;
    u.escortFlipTimer = randRange(2.5, 5.5);
    u.escortFlipCooldown = 1.5;
  }

  if (u.escortTimer > 0) return;

  u.escortTimer = randRange(AI_ESCORT_REFRESH_MIN, AI_ESCORT_REFRESH_MAX);
  const currentEscorts = state.units.filter(
    (ally) => ally.alive && !ally.isPlayer && ally.team === u.team && ally.id !== u.id && ally.followPlayer
  ).length;

  if (currentEscorts >= AI_ESCORT_MAX_COUNT) {
    u.followPlayer = false;
    return;
  }

  const chance =
    u.role === 'knight'
      ? AI_ESCORT_CHANCE_KNIGHT
      : u.role === 'spearman'
        ? 0.45
        : AI_ESCORT_CHANCE_ARCHER;
  u.followPlayer = Math.random() < chance;
}

function steerAroundWalls(
  state: SimState,
  u: Unit,
  dirX: number,
  dirZ: number
): { x: number; z: number } {
  const rayOrigin = { x: u.x, y: u.y + UNIT_CHEST_OFFSET, z: u.z };
  const probe = (dx: number, dz: number, dist: number) =>
    state.world.castRay(
      new RAPIER.Ray(rayOrigin, { x: dx, y: 0, z: dz }),
      dist,
      true,
      undefined,
      undefined,
      undefined,
      undefined,
      (col) => state.staticWallHandles.has(col.handle)
    );

  if (!probe(dirX, dirZ, 3.0)) return { x: dirX, z: dirZ };

  const preferredSide = u.id % 2 === 0 ? 1 : -1;
  const angles = [0.55, 0.98, 1.42, 1.85]; // ~31°, 56°, 81°, 106°
  let bestDist = -1;
  let bestX = -dirZ * preferredSide;
  let bestZ = dirX * preferredSide;

  for (const ang of angles) {
    for (const side of [preferredSide, -preferredSide]) {
      const a = ang * side;
      const c = Math.cos(a);
      const s = Math.sin(a);
      const rx = dirX * c - dirZ * s;
      const rz = dirX * s + dirZ * c;
      const hit = probe(rx, rz, 4.2);
      if (!hit) return { x: rx, z: rz };
      if (hit.timeOfImpact > bestDist) {
        bestDist = hit.timeOfImpact;
        bestX = rx;
        bestZ = rz;
      }
    }
  }

  return { x: bestX, z: bestZ };
}

function emptyCmd(yaw: number): Command {
  return {
    moveX: 0,
    moveZ: 0,
    jump: false,
    aimYaw: yaw,
    aimDirX: -Math.sin(yaw),
    aimDirY: 0,
    aimDirZ: -Math.cos(yaw),
    attack: false,
    block: false,
    special: false,
  };
}

export function computeBotCommand(u: Unit, state: SimState, dt: number): Command {
  if (u.stunTimer > 0 || u.freezeTimer > 0) return emptyCmd(u.yaw);

  updateEscortState(u, state, dt);

  u.focusTimer -= dt;
  let target =
    u.focusTargetId !== null
      ? state.units.find((e) => e.id === u.focusTargetId && e.alive && e.team !== u.team) ?? null
      : null;

  if (!target || u.focusTimer <= 0) {
    target = pickEnemyTarget(u, state);
    u.focusTargetId = target ? target.id : null;
    u.focusTimer = randRange(AI_FOCUS_MIN_TIME, AI_FOCUS_MAX_TIME);
  }

  const ownFlag = state.flags.find((f) => f.team === u.team)!;
  const enemyFlag = state.flags.find((f) => f.team !== u.team)!;
  const isCarrier = enemyFlag.status === 'carried' && enemyFlag.carrierId === u.id;

  const stats = ROLE_STATS[u.role];
  const meleeDisarmed = u.role === 'spearman' && !u.hasSpear;
  const effectiveRange = meleeDisarmed ? FIST_RANGE : stats.attackRange;

  // Priority 1: disarmed Spearman retrieves nearby dropped spear
  let moveTargetX: number | null = null;
  let moveTargetZ: number | null = null;
  let useLaneRouting = false;
  let moveScale = 1.0;

  if (meleeDisarmed) {
    const mySpear = state.droppedSpears.find((s) => s.ownerId === u.id);
    if (mySpear) {
      const ds = Math.hypot(mySpear.pickupX - u.x, mySpear.pickupZ - u.z);
      if (ds <= 16) {
        moveTargetX = mySpear.pickupX;
        moveTargetZ = mySpear.pickupZ;
      }
    }
  }

  // Priority 2: flag carrier runs home along a boardwalk / forest flank
  if (moveTargetX === null && isCarrier) {
    moveTargetX = ownFlag.homeX;
    moveTargetZ = ownFlag.homeZ;
    useLaneRouting = true;
  } else if (moveTargetX === null && ownFlag.status === 'dropped') {
    const distDrop = Math.hypot(ownFlag.x - u.x, ownFlag.z - u.z);
    if (distDrop < 16) {
      moveTargetX = ownFlag.x;
      moveTargetZ = ownFlag.z;
    }
  }

  // Priority 3: grab enemy flag when unassigned or close (using assigned lane from afar)
  if (
    moveTargetX === null &&
    enemyFlag.status !== 'carried' &&
    !u.followPlayer &&
    (u.id % 3 === 0 || Math.hypot(enemyFlag.x - u.x, enemyFlag.z - u.z) < 12)
  ) {
    moveTargetX = enemyFlag.x;
    moveTargetZ = enemyFlag.z;
    useLaneRouting = Math.hypot(enemyFlag.x - u.x, enemyFlag.z - u.z) >= 12;
  }

  // Priority 4: escort player if assigned
  if (moveTargetX === null && u.followPlayer && state.player.alive) {
    const distP = Math.hypot(state.player.x - u.x, state.player.z - u.z);
    const orbitR = (AI_ESCORT_RADIUS_MIN + AI_ESCORT_RADIUS_MAX) * 0.5;
    if (distP > orbitR + 2.5) {
      moveTargetX = state.player.x;
      moveTargetZ = state.player.z;
    } else if (distP > orbitR - 1.2) {
      const ang = Math.atan2(u.z - state.player.z, u.x - state.player.x) + u.escortOrbitDir * 0.85;
      moveTargetX = state.player.x + Math.cos(ang) * orbitR;
      moveTargetZ = state.player.z + Math.sin(ang) * orbitR;
      moveScale = AI_ESCORT_CRUISE_SCALE;
    }
  }

  // Aim & combat decisions
  let aimYaw = u.yaw;
  let aimDirX = -Math.sin(u.yaw);
  let aimDirY = 0;
  let aimDirZ = -Math.cos(u.yaw);
  let attack = false;
  let block = false;
  let special = false;

  let enemyDist = Infinity;
  let canSeeTarget = false;
  if (target) {
    const dx = target.x - u.x;
    const dz = target.z - u.z;
    enemyDist = Math.hypot(dx, dz);
    canSeeTarget = !hasWallBetween(
      state,
      u.x,
      u.y + UNIT_CHEST_OFFSET,
      u.z,
      target.x,
      target.y + UNIT_CHEST_OFFSET,
      target.z
    );

    if (canSeeTarget || enemyDist < 6) {
      aimYaw = Math.atan2(-dx, -dz);
      let dy = target.y - u.y;
      if (u.role === 'archer' || u.role === 'mage' || (u.role === 'spearman' && u.hasSpear)) {
        const projSpeed =
          u.role === 'spearman' ? SPEAR_THROW_SPEED : stats.projectileSpeed;
        const grav =
          u.role === 'archer'
            ? ARROW_GRAVITY
            : u.role === 'mage'
              ? MAGIC_BOLT_GRAVITY
              : SPEAR_GRAVITY;
        const flightTime = enemyDist / Math.max(1, projSpeed);
        dy += 0.5 * grav * flightTime * flightTime;
        const spread = u.role === 'archer' ? AI_BOT_ARCHER_SPREAD : 0.035;
        aimYaw += (Math.random() - 0.5) * spread;
      }

      const tx = -Math.sin(aimYaw) * enemyDist;
      const tz = -Math.cos(aimYaw) * enemyDist;
      const len3 = Math.hypot(tx, dy, tz) || 1;
      aimDirX = tx / len3;
      aimDirY = dy / len3;
      aimDirZ = tz / len3;
    }

    // Combat move fallback when no objective target overrides
    if (moveTargetX === null) {
      const desiredRange = meleeDisarmed ? 1.7 : stats.preferredRange;
      if (enemyDist > desiredRange + 0.6) {
        moveTargetX = target.x;
        moveTargetZ = target.z;
        // Stick to boardwalks / forest flanks until close enough (or with clear nearby LOS) to engage
        const activeMap = getActiveMapId(state);
        const engageDist = activeMap === 'blackmire' ? 13.0 : 14.0;
        if (enemyDist > engageDist && !(canSeeTarget && enemyDist <= 16.0)) {
          useLaneRouting = true;
        }
      } else if ((u.role === 'archer' || u.role === 'mage' || u.role === 'spearman') && enemyDist < desiredRange - 1.5) {
        const backX = enemyDist > 0.01 ? -dx / enemyDist : 0;
        const backZ = enemyDist > 0.01 ? -dz / enemyDist : 1;
        moveTargetX = u.x + backX * 4;
        moveTargetZ = u.z + backZ * 4;
      }
    }

    // Role-specific combat tactics
    if (u.role === 'knight') {
      if (
        u.specialCooldown <= 0 &&
        canSeeTarget &&
        enemyDist >= 3.0 &&
        enemyDist <= 6.2 &&
        (target.role === 'archer' || target.role === 'mage' || target.isBlocking || Math.random() < 0.04)
      ) {
        special = true;
      } else if (canSeeTarget && enemyDist <= effectiveRange * 0.96) {
        attack = true;
      } else if (
        canSeeTarget &&
        u.guard > 30 &&
        ((enemyDist > 3.2 && enemyDist < 18 && (target.role === 'archer' || target.role === 'mage')) ||
          (enemyDist < 4.5 && u.attackTimer > 0.14))
      ) {
        block = true;
      }
    } else if (u.role === 'spearman') {
      if (
        u.hasSpear &&
        u.specialCooldown <= 0 &&
        canSeeTarget &&
        enemyDist >= 6.8 &&
        enemyDist <= 18 &&
        Math.random() < 0.045
      ) {
        special = true;
      } else if (canSeeTarget && enemyDist <= effectiveRange * 0.96) {
        attack = true;
      } else if (
        canSeeTarget &&
        u.guard > 35 &&
        enemyDist < 5.0 &&
        u.attackTimer > 0.16 &&
        Math.random() < 0.45
      ) {
        block = true;
      }
    } else if (u.role === 'archer') {
      if (
        u.specialCooldown <= 0 &&
        u.specialActiveTimer <= 0 &&
        canSeeTarget &&
        enemyDist >= 5.5 &&
        enemyDist <= 22 &&
        Math.random() < 0.025
      ) {
        special = true;
      }
      if (canSeeTarget && enemyDist <= effectiveRange && enemyDist >= 2.2) {
        attack = true;
      } else if (canSeeTarget && enemyDist < 3.6 && u.guard > 30) {
        block = true;
      }
    } else if (u.role === 'mage') {
      const frostMaxRange = MAGE_FROST_SPEED * MAGE_FROST_LIFE;
      if (
        u.specialCooldown <= 0 &&
        canSeeTarget &&
        enemyDist >= 4.0 &&
        enemyDist <= frostMaxRange - 1.5
      ) {
        let nearbyEnemies = 0;
        for (const e of state.units) {
          if (!e.alive || e.team === u.team) continue;
          if (Math.hypot(e.x - target.x, e.z - target.z) <= 4.0) nearbyEnemies++;
        }
        const targetIsPriority =
          target.role === 'knight' ||
          (ownFlag.status === 'carried' && ownFlag.carrierId === target.id);
        const fireChance = nearbyEnemies >= 2 ? 0.08 : targetIsPriority ? 0.055 : 0.03;
        if (Math.random() < fireChance) {
          special = true;
          const ft = enemyDist / MAGE_FROST_SPEED;
          const fdy = target.y - u.y + 0.5 * MAGE_FROST_GRAVITY * ft * ft;
          const fyaw = Math.atan2(-dx, -dz) + (Math.random() - 0.5) * 0.03;
          const tx = -Math.sin(fyaw) * enemyDist;
          const tz = -Math.cos(fyaw) * enemyDist;
          const flen = Math.hypot(tx, fdy, tz) || 1;
          aimYaw = fyaw;
          aimDirX = tx / flen;
          aimDirY = fdy / flen;
          aimDirZ = tz / flen;
        }
      }
      if (!special) {
        if (canSeeTarget && enemyDist <= effectiveRange + 0.8) {
          attack = true;
        } else if (canSeeTarget && enemyDist < 5.5 && u.guard > 30 && u.attackTimer > 0.25) {
          block = true;
        }
      }
    }
  }

  // Convert desired world position into command-relative (moveX, moveZ)
  let moveX = 0;
  let moveZ = 0;
  if (moveTargetX !== null && moveTargetZ !== null) {
    if (useLaneRouting) {
      const wp = steerAlongLane(state, u, moveTargetX, moveTargetZ, isCarrier);
      moveTargetX = wp.x;
      moveTargetZ = wp.z;
    }

    const mdx = moveTargetX - u.x;
    const mdz = moveTargetZ - u.z;
    const mDist = Math.hypot(mdx, mdz);
    if (mDist > 0.65) {
      const steered = steerAroundWalls(state, u, mdx / mDist, mdz / mDist);
      const wx = steered.x;
      const wz = steered.z;

      if (!target || (!canSeeTarget && enemyDist > 6)) {
        aimYaw = Math.atan2(-wx, -wz);
        aimDirX = wx;
        aimDirY = 0;
        aimDirZ = wz;
      }

      const fx = -Math.sin(aimYaw);
      const fz = -Math.cos(aimYaw);
      const rx = Math.cos(aimYaw);
      const rz = -Math.sin(aimYaw);
      moveZ = (wx * fx + wz * fz) * moveScale;
      moveX = (wx * rx + wz * rz) * moveScale;
    }
  }

  return {
    moveX,
    moveZ,
    jump: false,
    aimYaw,
    aimDirX,
    aimDirY,
    aimDirZ,
    attack,
    block,
    special,
  };
}