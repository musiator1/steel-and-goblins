import RAPIER from '@dimforge/rapier3d-compat';
import {
  BALLISTA_BOLT_DAMAGE,
  BALLISTA_BOLT_GRAVITY,
  BALLISTA_BOLT_GUARD_DAMAGE,
  BALLISTA_BOLT_KNOCKBACK,
  BALLISTA_BOLT_LIFE,
  BALLISTA_BOLT_RADIUS,
  BALLISTA_BOLT_SPEED,
  BALLISTA_DEFAULT_YAW_HALF_ARC,
  BALLISTA_ELEV_MAX,
  BALLISTA_ELEV_MIN,
  BALLISTA_INTERACT_RADIUS,
  BALLISTA_MUZZLE_FORWARD,
  BALLISTA_MUZZLE_HEIGHT,
  BALLISTA_RELOAD_TIME,
  BALLISTA_SEAT_BACK,
  BARREL_AIR_CONTROL_SPEED,
  BARREL_BLAST_RADIUS,
  BARREL_DAMAGE,
  BARREL_GUARD_DAMAGE,
  BARREL_HEIGHT,
  BARREL_KNOCKBACK_H,
  BARREL_KNOCKBACK_Y,
  BARREL_RADIUS,
  BARREL_RESPAWN_TIME,
  CATAPULT_AIR_CONTROL_SPEED,
  CATAPULT_ARC_HEIGHT,
  CATAPULT_ARM_ANIM_DURATION,
  CATAPULT_COOLDOWN,
  CATAPULT_GRAVITY,
  CATAPULT_INTERACT_RADIUS,
  LADDER_CLIMB_DOT_THRESHOLD,
  LADDER_CLIMB_SPEED,
  LADDER_DEFAULT_EXIT_FORWARD,
  LADDER_DEFAULT_REACH,
  LADDER_DESCEND_SPEED,
  UNIT_FEET_OFFSET,
} from '../config';
import type { MapData } from '../maps/types';
import type {
  BallistaState,
  BarrelState,
  CatapultState,
  Command,
  LadderState,
  SimState,
  Team,
  Unit,
} from '../types';
import { isCarryingAnyFlag } from './ctf';
import { allocFxId, allocProjectileId, emitFeedback, hasLineOfSight, pushEvent } from './helpers';

let nextInteractId = 1;
function allocInteractId(): number {
  return nextInteractId++;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function wrapAngle(a: number): number {
  let out = a % (Math.PI * 2);
  if (out > Math.PI) out -= Math.PI * 2;
  if (out < -Math.PI) out += Math.PI * 2;
  return out;
}

export interface BarrelDamagePayload {
  damage: number;
  guardDamage: number;
  threatDirX: number;
  threatDirZ: number;
  unblockable: boolean;
  attackerId: number | null;
  attackerTeam: Team;
}

export type BarrelDamageHandler = (target: Unit, payload: BarrelDamagePayload) => void;

export function buildInteractables(state: SimState, map: MapData) {
  state.ladders = (map.ladders ?? []).map((def): LadderState => {
    const nLen = Math.hypot(def.normalX, def.normalZ) || 1;
    return {
      id: allocInteractId(),
      x: def.x,
      z: def.z,
      bottomY: def.bottomY,
      topY: def.topY,
      normalX: def.normalX / nLen,
      normalZ: def.normalZ / nLen,
      halfWidth: def.halfWidth,
      reach: def.reach ?? LADDER_DEFAULT_REACH,
      exitForward: def.exitForward ?? LADDER_DEFAULT_EXIT_FORWARD,
    };
  });

  state.catapults = (map.catapults ?? []).map((def): CatapultState => ({
    id: allocInteractId(),
    team: def.team,
    x: def.x,
    y: def.y,
    z: def.z,
    facingYaw: def.facingYaw,
    landing: { ...def.landing },
    arcHeight: def.arcHeight ?? CATAPULT_ARC_HEIGHT,
    cooldownDuration: def.cooldown ?? CATAPULT_COOLDOWN,
    cooldownTimer: 0,
    armAnimTimer: 0,
  }));

  state.ballistas = (map.ballistas ?? []).map((def): BallistaState => ({
    id: allocInteractId(),
    team: def.team,
    x: def.x,
    y: def.y,
    z: def.z,
    baseYaw: def.baseYaw,
    yawHalfArc: def.yawHalfArc ?? BALLISTA_DEFAULT_YAW_HALF_ARC,
    yaw: def.baseYaw,
    pitch: 0,
    reloadDuration: def.reloadTime ?? BALLISTA_RELOAD_TIME,
    reloadTimer: 0,
    occupiedByUnitId: null,
  }));

  state.barrelColliderToId.clear();
  const barrelDefs = map.explosiveBarrels ?? [];
  const barrelBody =
    barrelDefs.length > 0
      ? state.world.createRigidBody(RAPIER.RigidBodyDesc.fixed())
      : null;

  state.barrels = barrelDefs.map((def): BarrelState => {
    const id = allocInteractId();
    let collider: RAPIER.Collider | null = null;
    if (barrelBody) {
      collider = state.world.createCollider(
        RAPIER.ColliderDesc.cylinder(BARREL_HEIGHT / 2, BARREL_RADIUS)
          .setTranslation(def.x, def.y + BARREL_HEIGHT / 2, def.z)
          .setFriction(0.0),
        barrelBody
      );
      // Celowo NIE dodajemy do staticWallHandles, żeby hasLineOfSight nie traktował beczek jak murów
      state.barrelColliderToId.set(collider.handle, id);
    }
    return {
      id,
      x: def.x,
      y: def.y,
      z: def.z,
      alive: true,
      respawnDuration: def.respawnTime ?? BARREL_RESPAWN_TIME,
      respawnTimer: 0,
      collider,
    };
  });

  state.interactPrompt = null;
}

export function resetInteractables(state: SimState) {
  for (const c of state.catapults) {
    c.cooldownTimer = 0;
    c.armAnimTimer = 0;
  }
  for (const b of state.ballistas) {
    b.yaw = b.baseYaw;
    b.pitch = 0;
    b.reloadTimer = 0;
    b.occupiedByUnitId = null;
  }
  for (const barrel of state.barrels) {
    barrel.alive = true;
    barrel.respawnTimer = 0;
    barrel.collider?.setEnabled(true);
  }
  for (const u of state.units) {
    u.onLadderId = null;
    u.occupiedBallistaId = null;
    u.kbY = 0;
    u.launchVx = 0;
    u.launchVz = 0;
    u.launchTimer = 0;
    u.launchMaxTimer = 0;
    u.launchAirControl = 0;
  }
  state.interactPrompt = null;
}

export function releaseUnitInteractables(state: SimState, u: Unit) {
  if (u.occupiedBallistaId !== null) {
    const b = state.ballistas.find((x) => x.id === u.occupiedBallistaId);
    if (b && b.occupiedByUnitId === u.id) {
      b.occupiedByUnitId = null;
    }
    u.occupiedBallistaId = null;
  }
  u.onLadderId = null;
  u.kbY = 0;
  u.launchVx = 0;
  u.launchVz = 0;
  u.launchTimer = 0;
  u.launchMaxTimer = 0;
  u.launchAirControl = 0;
}

export function launchPlayerFromCatapult(state: SimState, u: Unit, c: CatapultState): boolean {
  if (!u.isPlayer || c.cooldownTimer > 0) return false;
  if (c.team && c.team !== u.team) return false;
  if (isCarryingAnyFlag(state, u.id)) {
    pushEvent(state, 'Drop the flag before using a catapult!', 'neutral');
    return false;
  }

  const startX = c.x;
  const startY = c.y + UNIT_FEET_OFFSET + 0.35;
  const startZ = c.z;
  const targetX = c.landing.x;
  const targetY = c.landing.y + UNIT_FEET_OFFSET;
  const targetZ = c.landing.z;

  const apexY = Math.max(startY, targetY) + Math.max(4, c.arcHeight);
  const hUp = apexY - startY;
  const hDown = apexY - targetY;
  const vy = Math.sqrt(2 * CATAPULT_GRAVITY * hUp);
  const tUp = vy / CATAPULT_GRAVITY;
  const tDown = Math.sqrt((2 * hDown) / CATAPULT_GRAVITY);
  const flightTime = Math.max(0.5, tUp + tDown);

  releaseUnitInteractables(state, u);
  u.body.setTranslation({ x: startX, y: startY, z: startZ }, true);
  u.x = startX;
  u.y = startY;
  u.z = startZ;

  u.kbX = 0;
  u.kbZ = 0;
  u.kbTimer = 0;
  u.kbY = vy;
  u.launchVx = (targetX - startX) / flightTime;
  u.launchVz = (targetZ - startZ) / flightTime;
  u.launchMaxTimer = flightTime + 0.6;
  u.launchTimer = u.launchMaxTimer;
  u.launchAirControl = CATAPULT_AIR_CONTROL_SPEED;
  u.dashTimer = 0;
  u.isBlocking = false;
  u.wasGrounded = false;

  c.cooldownTimer = c.cooldownDuration;
  c.armAnimTimer = CATAPULT_ARM_ANIM_DURATION;

  emitFeedback(state, {
    kind: 'catapult_launch',
    x: c.x,
    y: c.y + 1.0,
    z: c.z,
    team: u.team,
    attackerIsPlayer: true,
  });
  return true;
}

export function exitBallista(state: SimState, u: Unit): boolean {
  if (u.occupiedBallistaId === null) return false;
  const b = state.ballistas.find((x) => x.id === u.occupiedBallistaId);
  if (b && b.occupiedByUnitId === u.id) {
    b.occupiedByUnitId = null;
  }
  u.occupiedBallistaId = null;
  emitFeedback(state, {
    kind: 'ballista_exit',
    x: u.x,
    y: u.y,
    z: u.z,
    targetIsPlayer: u.isPlayer,
  });
  return true;
}

function enterBallista(state: SimState, u: Unit, b: BallistaState): boolean {
  if (!u.isPlayer || b.occupiedByUnitId !== null) return false;
  u.onLadderId = null;
  u.dashTimer = 0;
  u.isBlocking = false;
  u.launchTimer = 0;
  u.launchVx = 0;
  u.launchVz = 0;
  u.occupiedBallistaId = b.id;
  b.occupiedByUnitId = u.id;
  emitFeedback(state, {
    kind: 'ballista_enter',
    x: b.x,
    y: b.y + 1.0,
    z: b.z,
    team: b.team,
    targetIsPlayer: true,
  });
  return true;
}

function findNearestBallista(state: SimState, u: Unit): BallistaState | null {
  let best: BallistaState | null = null;
  let bestDistSq = BALLISTA_INTERACT_RADIUS * BALLISTA_INTERACT_RADIUS;
  for (const b of state.ballistas) {
    if (b.occupiedByUnitId !== null) continue;
    if (Math.abs(u.y - UNIT_FEET_OFFSET - b.y) > 2.2) continue;
    const dx = u.x - b.x;
    const dz = u.z - b.z;
    const dSq = dx * dx + dz * dz;
    if (dSq <= bestDistSq) {
      bestDistSq = dSq;
      best = b;
    }
  }
  return best;
}

function findNearestCatapult(state: SimState, u: Unit): CatapultState | null {
  let best: CatapultState | null = null;
  let bestDistSq = CATAPULT_INTERACT_RADIUS * CATAPULT_INTERACT_RADIUS;
  for (const c of state.catapults) {
    if (c.team && c.team !== u.team) continue;
    if (Math.abs(u.y - UNIT_FEET_OFFSET - c.y) > 2.2) continue;
    const dx = u.x - c.x;
    const dz = u.z - c.z;
    const dSq = dx * dx + dz * dz;
    if (dSq <= bestDistSq) {
      bestDistSq = dSq;
      best = c;
    }
  }
  return best;
}

export function tryInteractWithNearby(
  state: SimState,
  u: Unit
): 'ballista_enter' | 'catapult_launch' | null {
  if (!u.isPlayer || !u.alive) return null;

  const ballista = findNearestBallista(state, u);
  if (ballista && enterBallista(state, u, ballista)) {
    return 'ballista_enter';
  }

  const catapult = findNearestCatapult(state, u);
  if (catapult && launchPlayerFromCatapult(state, u, catapult)) {
    return 'catapult_launch';
  }

  return null;
}

export function updateOccupiedBallista(
  state: SimState,
  u: Unit,
  cmd: Command,
  allowFire: boolean
): boolean {
  const b = state.ballistas.find((x) => x.id === u.occupiedBallistaId);
  if (!b) {
    u.occupiedBallistaId = null;
    return false;
  }

  const yawDiff = clamp(wrapAngle(cmd.aimYaw - b.baseYaw), -b.yawHalfArc, b.yawHalfArc);
  b.yaw = b.baseYaw + yawDiff;

  const rawElev = Math.asin(clamp(cmd.aimDirY, -1, 1));
  b.pitch = clamp(rawElev, BALLISTA_ELEV_MIN, BALLISTA_ELEV_MAX);

  const fx = -Math.sin(b.yaw);
  const fz = -Math.cos(b.yaw);
  const seatX = b.x - fx * BALLISTA_SEAT_BACK;
  const seatY = b.y + UNIT_FEET_OFFSET;
  const seatZ = b.z - fz * BALLISTA_SEAT_BACK;

  u.body.setTranslation({ x: seatX, y: seatY, z: seatZ }, true);
  u.x = seatX;
  u.y = seatY;
  u.z = seatZ;
  u.yaw = b.yaw;
  u.isBlocking = false;
  u.speedNorm = 0;

  if (allowFire && cmd.attack && b.reloadTimer <= 0) {
    const cosP = Math.cos(b.pitch);
    const dirX = fx * cosP;
    const dirY = Math.sin(b.pitch);
    const dirZ = fz * cosP;

    const mx = b.x + dirX * BALLISTA_MUZZLE_FORWARD;
    const my = b.y + BALLISTA_MUZZLE_HEIGHT;
    const mz = b.z + dirZ * BALLISTA_MUZZLE_FORWARD;

    state.projectiles.push({
      id: allocProjectileId(),
      kind: 'ballista_bolt',
      ownerId: u.id,
      team: u.team,
      damage: BALLISTA_BOLT_DAMAGE,
      guardDamage: BALLISTA_BOLT_GUARD_DAMAGE,
      knockback: BALLISTA_BOLT_KNOCKBACK,
      radius: BALLISTA_BOLT_RADIUS,
      gravity: BALLISTA_BOLT_GRAVITY,
      splashRadius: 0,
      x: mx,
      y: my,
      z: mz,
      vx: dirX * BALLISTA_BOLT_SPEED,
      vy: dirY * BALLISTA_BOLT_SPEED,
      vz: dirZ * BALLISTA_BOLT_SPEED,
      life: BALLISTA_BOLT_LIFE,
    });

    b.reloadTimer = b.reloadDuration;
    u.swingTimer = 0.24;
    u.swingDuration = 0.24;
    emitFeedback(state, {
      kind: 'ballista_fire',
      x: mx,
      y: my,
      z: mz,
      team: u.team,
      attackerIsPlayer: u.isPlayer,
    });
  }

  return true;
}

export interface LadderStepResult {
  active: boolean;
  vx: number;
  vy: number;
  vz: number;
  climbingUp: boolean;
}

function isInsideLadderZone(l: LadderState, u: Unit): { inside: boolean; feetY: number; frontDist: number } {
  const feetY = u.y - UNIT_FEET_OFFSET;
  const relX = u.x - l.x;
  const relZ = u.z - l.z;
  const frontDist = relX * l.normalX + relZ * l.normalZ;
  const sideDist = relX * -l.normalZ + relZ * l.normalX;
  const inside =
    Math.abs(sideDist) <= l.halfWidth + 0.25 &&
    frontDist >= -0.25 &&
    frontDist <= l.reach &&
    feetY >= l.bottomY - 0.35 &&
    feetY <= l.topY + 0.15;
  return { inside, feetY, frontDist };
}

export function updateLadderForPlayer(
  state: SimState,
  u: Unit,
  cmd: Command,
  grounded: boolean,
  velY: number
): LadderStepResult {
  if (!u.isPlayer || state.ladders.length === 0) {
    return { active: false, vx: 0, vy: 0, vz: 0, climbingUp: false };
  }

  const fx = -Math.sin(cmd.aimYaw);
  const fz = -Math.cos(cmd.aimYaw);
  const rx = Math.cos(cmd.aimYaw);
  const rz = -Math.sin(cmd.aimYaw);
  let wishX = fx * cmd.moveZ + rx * cmd.moveX;
  let wishZ = fz * cmd.moveZ + rz * cmd.moveX;
  const wishMag = Math.hypot(wishX, wishZ);
  if (wishMag > 1) {
    wishX /= wishMag;
    wishZ /= wishMag;
  }

  let activeLadder: LadderState | null = null;
  if (u.onLadderId !== null) {
    const current = state.ladders.find((l) => l.id === u.onLadderId) ?? null;
    if (current && isInsideLadderZone(current, u).inside) {
      activeLadder = current;
    } else {
      u.onLadderId = null;
    }
  }

  if (!activeLadder) {
    for (const l of state.ladders) {
      const check = isInsideLadderZone(l, u);
      if (!check.inside) continue;
      // Wektor "w stronę drabiny" (przeciwny do normalnej wystającej ze ściany)
      const intoWallDot = wishX * -l.normalX + wishZ * -l.normalZ;
      const climbingIn = wishMag > 0.15 && intoWallDot > LADDER_CLIMB_DOT_THRESHOLD;
      // Pozwala też złapać drabinę spadając w dół przy licu ściany (bez wciskania klawisza)
      const catchingDrop = !grounded && velY < -0.5 && check.feetY > l.bottomY + 0.4;
      if (climbingIn || catchingDrop) {
        activeLadder = l;
        u.onLadderId = l.id;
        break;
      }
    }
  }

  if (!activeLadder) {
    return { active: false, vx: 0, vy: 0, vz: 0, climbingUp: false };
  }

  const { feetY } = isInsideLadderZone(activeLadder, u);
  const intoWallDot = wishX * -activeLadder.normalX + wishZ * -activeLadder.normalZ;

  // Odchodzenie od drabiny (np. S gdy stoi plecami / D gdy drabina po lewej) odczepia gracza
  if (wishMag > 0.15 && intoWallDot < -LADDER_CLIMB_DOT_THRESHOLD) {
    u.onLadderId = null;
    return { active: false, vx: 0, vy: 0, vz: 0, climbingUp: false };
  }

  // Wchodzenie w górę — dowolny klawisz kierujący w stronę drabiny (W, A, D)
  if (wishMag > 0.15 && intoWallDot > LADDER_CLIMB_DOT_THRESHOLD) {
    if (feetY >= activeLadder.topY - 0.12) {
      const exitX = activeLadder.x - activeLadder.normalX * activeLadder.exitForward;
      const exitY = activeLadder.topY + UNIT_FEET_OFFSET + 0.06;
      const exitZ = activeLadder.z - activeLadder.normalZ * activeLadder.exitForward;
      u.body.setTranslation({ x: exitX, y: exitY, z: exitZ }, true);
      u.x = exitX;
      u.y = exitY;
      u.z = exitZ;
      u.onLadderId = null;
      return { active: true, vx: 0, vy: 0, vz: 0, climbingUp: false };
    }
    return { active: true, vx: 0, vy: LADDER_CLIMB_SPEED, vz: 0, climbingUp: true };
  }

  // Zejście na sam dół i brak ruchu w stronę drabiny -> płynne odczepienie na podłożu
  if (grounded && feetY <= activeLadder.bottomY + 0.12) {
    u.onLadderId = null;
    return { active: false, vx: 0, vy: 0, vz: 0, climbingUp: false };
  }

  // Nic nie robiąc na drabinie -> płynne zsuwanie się w dół
  return { active: true, vx: 0, vy: -LADDER_DESCEND_SPEED, vz: 0, climbingUp: false };
}

export function detonateBarrel(
  state: SimState,
  startBarrel: BarrelState,
  detonatorTeam: Team,
  sourceUnitId: number | null,
  onDamageUnit?: BarrelDamageHandler
): number {
  if (!startBarrel.alive) return 0;

  const queue: BarrelState[] = [startBarrel];
  let explodedCount = 0;

  while (queue.length > 0) {
    const barrel = queue.shift()!;
    if (!barrel.alive) continue;

    barrel.alive = false;
    barrel.respawnTimer = barrel.respawnDuration;
    barrel.collider?.setEnabled(false);
    explodedCount++;

    const cx = barrel.x;
    const cy = barrel.y + BARREL_HEIGHT * 0.55;
    const cz = barrel.z;

    state.effects.push({
      id: allocFxId(),
      kind: 'barrel_blast',
      team: detonatorTeam,
      x: cx,
      y: cy,
      z: cz,
      maxRadius: BARREL_BLAST_RADIUS,
      age: 0,
      duration: 0.42,
    });

    emitFeedback(state, {
      kind: 'barrel_explode',
      x: cx,
      y: cy,
      z: cz,
      team: detonatorTeam,
      isHeavy: true,
    });

    // Odrzut dotyczy WSZYSTKICH (w tym drużyny detonującej i w powietrze), obrażenia tylko przeciwników
    for (const u of state.units) {
      if (!u.alive) continue;
      const dx = u.x - cx;
      const dz = u.z - cz;
      const dy = u.y - cy;
      const dist = Math.hypot(dx, dy, dz);
      if (dist > BARREL_BLAST_RADIUS) continue;

      const hDist = Math.hypot(dx, dz);
      const nx = hDist > 0.05 ? dx / hDist : -Math.sin(u.yaw + Math.PI);
      const nz = hDist > 0.05 ? dz / hDist : -Math.cos(u.yaw + Math.PI);
      const falloff = 1 - 0.35 * (dist / BARREL_BLAST_RADIUS);

      releaseUnitInteractables(state, u);
      u.kbX = 0;
      u.kbZ = 0;
      u.kbTimer = 0;
      u.kbY = Math.max(u.kbY, BARREL_KNOCKBACK_Y * falloff);
      u.launchVx = nx * BARREL_KNOCKBACK_H * falloff;
      u.launchVz = nz * BARREL_KNOCKBACK_H * falloff;
      u.launchMaxTimer = 0.85;
      u.launchTimer = u.launchMaxTimer;
      u.launchAirControl = u.isPlayer ? BARREL_AIR_CONTROL_SPEED : 0;
      u.dashTimer = 0;
      u.wasGrounded = false;

      if (u.team !== detonatorTeam && onDamageUnit) {
        // Płaskie obrażenia w całym promieniu (do ew. spadku od odległości: Math.round(BARREL_DAMAGE * falloff))
        onDamageUnit(u, {
          damage: BARREL_DAMAGE,
          guardDamage: BARREL_GUARD_DAMAGE,
          threatDirX: -nx, // od celu W STRONĘ wybuchu (konwencja combat.ts)
          threatDirZ: -nz,
          unblockable: true,
          attackerId: sourceUnitId,
          attackerTeam: detonatorTeam,
        });
      }
    }

    // Reakcja łańcuchowa: sąsiednie beczki dziedziczą drużynę i sprawcę
    for (const other of state.barrels) {
      if (!other.alive) continue;
      const dist = Math.hypot(other.x - cx, other.y - barrel.y, other.z - cz);
      if (dist <= BARREL_BLAST_RADIUS) {
        queue.push(other);
      }
    }
  }

  return explodedCount;
}

export function tryHitBarrelByHandle(
  state: SimState,
  colliderHandle: number,
  detonatorTeam: Team,
  sourceUnitId: number | null,
  onDamageUnit?: BarrelDamageHandler
): boolean {
  const id = state.barrelColliderToId.get(colliderHandle);
  if (id === undefined) return false;
  const barrel = state.barrels.find((b) => b.id === id);
  if (!barrel || !barrel.alive) return false;
  detonateBarrel(state, barrel, detonatorTeam, sourceUnitId, onDamageUnit);
  return true;
}

export function tryHitBarrelsInSphere(
  state: SimState,
  x: number,
  y: number,
  z: number,
  radius: number,
  detonatorTeam: Team,
  sourceUnitId: number | null,
  onDamageUnit?: BarrelDamageHandler
): number {
  const originY = Math.max(state.map.getHeight(x, z) + 0.6, y);
  let triggered = 0;
  for (const barrel of state.barrels) {
    if (!barrel.alive) continue;
    const barrelCy = barrel.y + BARREL_HEIGHT * 0.5;
    const dist = Math.hypot(barrel.x - x, barrelCy - y, barrel.z - z);
    if (dist > radius + BARREL_RADIUS) continue;
    if (!hasLineOfSight(state, x, originY, z, barrel.x, barrelCy, barrel.z)) continue;
    triggered += detonateBarrel(state, barrel, detonatorTeam, sourceUnitId, onDamageUnit);
  }
  return triggered;
}

export function updateInteractables(state: SimState, dt: number) {
  for (const c of state.catapults) {
    if (c.cooldownTimer > 0) c.cooldownTimer = Math.max(0, c.cooldownTimer - dt);
    if (c.armAnimTimer > 0) c.armAnimTimer = Math.max(0, c.armAnimTimer - dt);
  }

  for (const b of state.ballistas) {
    if (b.reloadTimer > 0) b.reloadTimer = Math.max(0, b.reloadTimer - dt);
    if (b.occupiedByUnitId !== null) {
      const op = state.units.find((u) => u.id === b.occupiedByUnitId);
      if (!op || !op.alive || op.occupiedBallistaId !== b.id) {
        b.occupiedByUnitId = null;
      }
    }
  }

  for (const barrel of state.barrels) {
    if (barrel.alive) continue;
    barrel.respawnTimer = Math.max(0, barrel.respawnTimer - dt);
    if (barrel.respawnTimer <= 0) {
      barrel.alive = true;
      barrel.collider?.setEnabled(true);
    }
  }
}

export function computeInteractPrompt(state: SimState) {
  const p = state.player;
  if (!p || !p.alive || state.matchPhase !== 'playing') {
    state.interactPrompt = null;
    return;
  }

  if (p.occupiedBallistaId !== null) {
    state.interactPrompt = { kind: 'ballista_exit', label: 'Exit Ballista', key: 'E' };
    return;
  }

  const ballista = findNearestBallista(state, p);
  if (ballista) {
    state.interactPrompt = { kind: 'ballista_enter', label: 'Use Ballista', key: 'E' };
    return;
  }

  const catapult = findNearestCatapult(state, p);
  if (catapult) {
    if (isCarryingAnyFlag(state, p.id)) {
      state.interactPrompt = {
        kind: 'catapult',
        label: 'Drop flag first',
        key: 'E',
        blocked: true,
      };
      return;
    }
    if (catapult.cooldownTimer > 0) {
      state.interactPrompt = {
        kind: 'catapult',
        label: `Reloading ${Math.ceil(catapult.cooldownTimer)}s`,
        key: 'E',
        blocked: true,
      };
      return;
    }
    state.interactPrompt = { kind: 'catapult', label: 'Launch!', key: 'E' };
    return;
  }

  state.interactPrompt = null;
}