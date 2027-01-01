import RAPIER from '@dimforge/rapier3d-compat';
import {
  ARROW_STUCK_MAX,
  ARROW_STUCK_LIFE,
  MAGE_FROST_CHILL_BLOCKED_DURATION,
  MAGE_FROST_CHILL_DURATION,
  MAGE_FROST_FREEZE_DURATION,
  SPEAR_AUTO_RETURN_TIME,
  SPEAR_PICKUP_DELAY,
  SPEAR_PICKUP_RADIUS,
  UNIT_CHEST_OFFSET,
  UNIT_HALF_HEIGHT,
  UNIT_RADIUS,
} from '../config';
import type { Projectile, SimState, Unit } from '../types';
import { createBarrelDamageHandler, damageUnit } from './combat';
import {
  allocFxId,
  allocSpearId,
  allocStuckArrowId,
  clampX,
  clampZ,
  emitFeedback,
  hasLineOfSight,
  removeOwnerSpears,
} from './helpers';
import { tryHitBarrelByHandle, tryHitBarrelsInSphere } from './interactables';

function explodeMagicBolt(
  state: SimState,
  p: Projectile,
  ex: number,
  ey: number,
  ez: number,
  directHitId: number | null
) {
  const groundY = state.map.getHeight(ex, ez);
  const blastY = Math.max(groundY + 0.25, ey);

  state.effects.push({
    id: allocFxId(),
    kind: 'magic_blast',
    team: p.team,
    x: ex,
    y: blastY,
    z: ez,
    maxRadius: p.splashRadius,
    age: 0,
    duration: 0.28,
  });

  emitFeedback(state, {
    kind: 'magic_blast',
    x: ex,
    y: blastY,
    z: ez,
    team: p.team,
    attackerIsPlayer: p.ownerId === state.player.id,
  });

  const spd = Math.hypot(p.vx, p.vz) || 1;
  const inDirX = -p.vx / spd;
  const inDirZ = -p.vz / spd;

  for (const target of state.units) {
    if (!target.alive || target.team === p.team) continue;
    const dx = target.x - ex;
    const dy = target.y - ey;
    const dz = target.z - ez;
    const dist = Math.hypot(dx, dz);
    if (dist > p.splashRadius || Math.abs(dy) > 2.4) continue;
    if (
      target.id !== directHitId &&
      !hasLineOfSight(
        state,
        ex,
        Math.max(groundY + 0.6, ey),
        ez,
        target.x,
        target.y + UNIT_CHEST_OFFSET,
        target.z
      )
    ) {
      continue;
    }
    const nx = dist > 0.001 ? dx / dist : p.vx / spd;
    const nz = dist > 0.001 ? dz / dist : p.vz / spd;
    damageUnit(state, target, {
      amount: p.damage,
      guardDamage: p.guardDamage,
      knockX: nx * p.knockback,
      knockZ: nz * p.knockback,
      attackerId: p.ownerId,
      threatDirX: target.id === directHitId ? inDirX : -nx,
      threatDirZ: target.id === directHitId ? inDirZ : -nz,
    });
  }

  tryHitBarrelsInSphere(
    state,
    ex,
    blastY,
    ez,
    p.splashRadius,
    p.team,
    p.ownerId,
    createBarrelDamageHandler(state)
  );
}

function explodeFrostOrb(
  state: SimState,
  p: Projectile,
  ex: number,
  ey: number,
  ez: number,
  directHitId: number | null
) {
  const groundY = state.map.getHeight(ex, ez);
  const blastY = Math.max(groundY + 0.18, ey);

  state.effects.push({
    id: allocFxId(),
    kind: 'frost_blast',
    team: p.team,
    x: ex,
    y: blastY,
    z: ez,
    maxRadius: p.splashRadius,
    age: 0,
    duration: 0.48,
  });

  emitFeedback(state, {
    kind: 'frost_blast',
    x: ex,
    y: Math.max(groundY + 0.25, ey),
    z: ez,
    team: p.team,
    attackerIsPlayer: p.ownerId === state.player.id,
  });

  const spd = Math.hypot(p.vx, p.vz) || 1;
  const inDirX = -p.vx / spd;
  const inDirZ = -p.vz / spd;

  for (const target of state.units) {
    if (!target.alive || target.team === p.team) continue;
    const dx = target.x - ex;
    const dy = target.y - ey;
    const dz = target.z - ez;
    const dist = Math.hypot(dx, dz);
    if (dist > p.splashRadius || Math.abs(dy) > 2.6) continue;
    if (
      target.id !== directHitId &&
      !hasLineOfSight(
        state,
        ex,
        Math.max(groundY + 0.6, ey),
        ez,
        target.x,
        target.y + UNIT_CHEST_OFFSET,
        target.z
      )
    ) {
      continue;
    }
    const isDirect = target.id === directHitId;
    const nx = dist > 0.001 ? dx / dist : p.vx / spd;
    const nz = dist > 0.001 ? dz / dist : p.vz / spd;
    damageUnit(state, target, {
      amount: isDirect ? p.damage : Math.round(p.damage * 0.65),
      guardDamage: isDirect ? p.guardDamage : Math.round(p.guardDamage * 0.65),
      knockX: nx * p.knockback,
      knockZ: nz * p.knockback,
      attackerId: p.ownerId,
      threatDirX: isDirect ? inDirX : -nx,
      threatDirZ: isDirect ? inDirZ : -nz,
      isHeavy: isDirect,
      freezeDuration: isDirect ? MAGE_FROST_FREEZE_DURATION : 0,
      chillDuration: MAGE_FROST_CHILL_DURATION,
      chillBlockedDuration: MAGE_FROST_CHILL_BLOCKED_DURATION,
    });
  }

  tryHitBarrelsInSphere(
    state,
    ex,
    blastY,
    ez,
    p.splashRadius,
    p.team,
    p.ownerId,
    createBarrelDamageHandler(state)
  );
}

function plantSpear(
  state: SimState,
  p: Projectile,
  x: number,
  y: number,
  z: number,
  pickupX: number,
  pickupZ: number
) {
  const cx = clampX(state, x);
  const cz = clampZ(state, z);
  const sy = Math.max(state.map.getHeight(cx, cz) + 0.25, y);

  emitFeedback(state, {
    kind: 'spear_stick',
    x: cx,
    y: sy,
    z: cz,
    attackerIsPlayer: p.ownerId === state.player.id,
  });

  const owner = state.units.find(
    (u) => u.id === p.ownerId && u.alive && u.role === 'spearman' && !u.hasSpear
  );
  if (!owner) return;

  const spd = Math.hypot(p.vx, p.vy, p.vz) || 1;
  removeOwnerSpears(state, p.ownerId);
  state.droppedSpears.push({
    id: allocSpearId(),
    ownerId: p.ownerId,
    team: p.team,
    x: cx,
    y: sy,
    z: cz,
    dirX: p.vx / spd,
    dirY: p.vy / spd,
    dirZ: p.vz / spd,
    pickupX: clampX(state, pickupX),
    pickupZ: clampZ(state, pickupZ),
    returnTimer: SPEAR_AUTO_RETURN_TIME,
    pickupDelay: SPEAR_PICKUP_DELAY,
  });
}

function plantStuckArrow(state: SimState, p: Projectile, x: number, y: number, z: number) {
  const spd = Math.hypot(p.vx, p.vy, p.vz) || 1;
  const dirX = p.vx / spd;
  const dirY = p.vy / spd;
  const dirZ = p.vz / spd;

  const fx = clampX(state, x);
  const fz = clampZ(state, z);
  const fy = Math.max(state.map.getHeight(fx, fz) + 0.14, y);

  emitFeedback(state, {
    kind: 'arrow_stick',
    x: fx,
    y: fy,
    z: fz,
    attackerIsPlayer: p.ownerId === state.player.id,
  });

  if (state.stuckArrows.length >= ARROW_STUCK_MAX) {
    state.stuckArrows.shift();
  }
  const ax = clampX(state, x - dirX * 0.22);
  const az = clampZ(state, z - dirZ * 0.22);
  state.stuckArrows.push({
    id: allocStuckArrowId(),
    team: p.team,
    x: ax,
    y: Math.max(state.map.getHeight(ax, az) + 0.14, y - dirY * 0.22),
    z: az,
    dirX,
    dirY,
    dirZ,
    life: ARROW_STUCK_LIFE,
    maxLife: ARROW_STUCK_LIFE,
  });
}

function testProjectileHitUnit(
  state: SimState,
  p: Projectile,
  dx: number,
  dy: number,
  dz: number,
  maxT: number
): { unit: Unit; t: number } | null {
  let bestUnit: Unit | null = null;
  let bestT = maxT;
  const xzLenSq = dx * dx + dz * dz;

  for (const u of state.units) {
    if (!u.alive || u.team === p.team) continue;

    let t = 0;
    if (xzLenSq > 1e-8) {
      t = ((u.x - p.x) * dx + (u.z - p.z) * dz) / xzLenSq;
      t = Math.max(0, Math.min(maxT, t));
    }

    const sx = p.x + dx * t;
    const sy = p.y + dy * t;
    const sz = p.z + dz * t;
    const clampedY = Math.max(u.y - UNIT_HALF_HEIGHT, Math.min(u.y + UNIT_HALF_HEIGHT, sy));
    const distSq = (sx - u.x) ** 2 + (sy - clampedY) ** 2 + (sz - u.z) ** 2;
    const hitR = UNIT_RADIUS + p.radius;

    if (distSq <= hitR * hitR && t <= bestT) {
      bestT = t;
      bestUnit = u;
    }
  }

  return bestUnit ? { unit: bestUnit, t: bestT } : null;
}

export function updateProjectiles(state: SimState, dt: number) {
  const onBarrelDmg = createBarrelDamageHandler(state);

  for (let i = state.projectiles.length - 1; i >= 0; i--) {
    const p = state.projectiles[i];
    p.vy -= p.gravity * dt;
    const dx = p.vx * dt;
    const dy = p.vy * dt;
    const dz = p.vz * dt;
    const stepDist = Math.hypot(dx, dy, dz);
    if (stepDist < 0.0001) {
      p.life -= dt;
      if (p.life <= 0) {
        if (p.kind === 'magic_bolt') {
          explodeMagicBolt(state, p, p.x, p.y, p.z, null);
        } else if (p.kind === 'frost_orb') {
          explodeFrostOrb(state, p, p.x, p.y, p.z, null);
        } else if (p.kind === 'thrown_spear') {
          plantSpear(state, p, p.x, state.map.getHeight(p.x, p.z) + 0.35, p.z, p.x, p.z);
        }
        state.projectiles.splice(i, 1);
      }
      continue;
    }

    const invDist = 1 / stepDist;
    const ray = new RAPIER.Ray(
      { x: p.x, y: p.y, z: p.z },
      { x: dx * invDist, y: dy * invDist, z: dz * invDist }
    );
    const envHit = state.world.castRayAndGetNormal(
      ray,
      stepDist,
      true,
      undefined,
      undefined,
      undefined,
      undefined,
      (col) => !state.colliderToUnit.has(col.handle)
    );

    const maxT = envHit ? envHit.timeOfImpact * invDist : 1.0;
    const unitHit = testProjectileHitUnit(state, p, dx, dy, dz, maxT);

    p.life -= dt;

    if (unitHit) {
      const hitX = p.x + dx * unitHit.t;
      const hitY = p.y + dy * unitHit.t;
      const hitZ = p.z + dz * unitHit.t;
      const spd = Math.hypot(p.vx, p.vz) || 1;
      const dirX = p.vx / spd;
      const dirZ = p.vz / spd;

      if (p.kind === 'magic_bolt') {
        explodeMagicBolt(state, p, hitX, hitY, hitZ, unitHit.unit.id);
      } else if (p.kind === 'frost_orb') {
        explodeFrostOrb(state, p, hitX, hitY, hitZ, unitHit.unit.id);
      } else {
        damageUnit(state, unitHit.unit, {
          amount: p.damage,
          guardDamage: p.guardDamage,
          knockX: dirX * p.knockback,
          knockZ: dirZ * p.knockback,
          attackerId: p.ownerId,
          threatDirX: -dirX,
          threatDirZ: -dirZ,
          isHeavy: p.kind === 'thrown_spear' || p.kind === 'ballista_bolt',
        });
        if (p.kind === 'thrown_spear') {
          const sx = hitX + dirX * 0.35;
          const sz = hitZ + dirZ * 0.35;
          plantSpear(state, p, sx, state.map.getHeight(sx, sz) + 0.35, sz, sx, sz);
        }
      }
      state.projectiles.splice(i, 1);
      continue;
    }

    if (envHit) {
      const hitX = p.x + dx * maxT;
      const hitY = p.y + dy * maxT;
      const hitZ = p.z + dz * maxT;
      const n = envHit.normal;
      const hitBarrel = tryHitBarrelByHandle(
        state,
        envHit.collider.handle,
        p.team,
        p.ownerId,
        onBarrelDmg
      );

      if (p.kind === 'magic_bolt') {
        explodeMagicBolt(state, p, hitX + n.x * 0.25, hitY + n.y * 0.25, hitZ + n.z * 0.25, null);
      } else if (p.kind === 'frost_orb') {
        explodeFrostOrb(state, p, hitX + n.x * 0.25, hitY + n.y * 0.25, hitZ + n.z * 0.25, null);
      } else if (p.kind === 'thrown_spear') {
        const sy = hitBarrel ? state.map.getHeight(hitX, hitZ) + 0.35 : hitY;
        plantSpear(state, p, hitX, sy, hitZ, hitX + n.x * 0.75, hitZ + n.z * 0.75);
      } else if (p.kind === 'arrow') {
        if (!hitBarrel) {
          plantStuckArrow(state, p, hitX, hitY, hitZ);
        }
      } else if (p.kind === 'ballista_bolt') {
        if (!hitBarrel) {
          emitFeedback(state, {
            kind: 'arrow_stick',
            x: hitX,
            y: hitY,
            z: hitZ,
            isHeavy: true,
            attackerIsPlayer: p.ownerId === state.player.id,
          });
        }
      }
      state.projectiles.splice(i, 1);
      continue;
    }

    if (p.life <= 0) {
      if (p.kind === 'magic_bolt') {
        explodeMagicBolt(state, p, p.x + dx, p.y + dy, p.z + dz, null);
      } else if (p.kind === 'frost_orb') {
        explodeFrostOrb(state, p, p.x + dx, p.y + dy, p.z + dz, null);
      } else if (p.kind === 'thrown_spear') {
        const sx = p.x + dx;
        const sz = p.z + dz;
        plantSpear(state, p, sx, state.map.getHeight(sx, sz) + 0.35, sz, sx, sz);
      }
      state.projectiles.splice(i, 1);
      continue;
    }

    p.x += dx;
    p.y += dy;
    p.z += dz;
  }
}

export function updateDroppedSpears(state: SimState, dt: number) {
  for (let i = state.droppedSpears.length - 1; i >= 0; i--) {
    const s = state.droppedSpears[i];
    const owner = state.units.find(
      (u) => u.id === s.ownerId && u.alive && u.role === 'spearman' && !u.hasSpear
    );
    if (!owner) {
      state.droppedSpears.splice(i, 1);
      continue;
    }

    s.pickupDelay = Math.max(0, s.pickupDelay - dt);
    s.returnTimer -= dt;

    if (s.returnTimer <= 0) {
      owner.hasSpear = true;
      state.droppedSpears.splice(i, 1);
      continue;
    }

    if (s.pickupDelay <= 0) {
      const dist = Math.hypot(owner.x - s.pickupX, owner.z - s.pickupZ);
      if (dist <= SPEAR_PICKUP_RADIUS) {
        owner.hasSpear = true;
        owner.specialCooldown = Math.max(owner.specialCooldown, 0.5);
        emitFeedback(state, {
          kind: 'spear_pickup',
          x: owner.x,
          y: owner.y + 0.2,
          z: owner.z,
          targetIsPlayer: owner.isPlayer,
        });
        state.droppedSpears.splice(i, 1);
      }
    }
  }
}

export function updateStuckArrows(state: SimState, dt: number) {
  for (let i = state.stuckArrows.length - 1; i >= 0; i--) {
    const a = state.stuckArrows[i];
    a.life -= dt;
    if (a.life <= 0) state.stuckArrows.splice(i, 1);
  }
}

export function updateAreaEffects(state: SimState, dt: number) {
  for (let i = state.effects.length - 1; i >= 0; i--) {
    const fx = state.effects[i];
    fx.age += dt;
    if (fx.age >= fx.duration) state.effects.splice(i, 1);
  }
}