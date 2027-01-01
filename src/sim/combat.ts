import RAPIER from '@dimforge/rapier3d-compat';
import { notifyBotHit } from '../ai';
import {
  ARROW_GRAVITY,
  ARCHER_SHOT_SLOW_DURATION,
  ARCHER_VOLLEY_COOLDOWN,
  ARCHER_VOLLEY_DURATION,
  ARCHER_VOLLEY_SLOW_DURATION,
  ASSIST_WINDOW,
  BARREL_HEIGHT,
  BARREL_RADIUS,
  BLOCK_CONE_COS,
  BLOCK_KNOCKBACK_MULT,
  FIST_BLOCK_REDUCTION,
  FIST_BLOCK_SPEED_MULT,
  FIST_COOLDOWN,
  FIST_DAMAGE,
  FIST_GUARD_DAMAGE,
  FIST_RANGE,
  GUARD_BREAK_REGEN_DELAY,
  GUARD_BREAK_STUN,
  GUARD_MAX,
  GUARD_REGEN_DELAY,
  HITSTOP_BREAK,
  HITSTOP_HEAVY,
  HITSTOP_KILL,
  KNIGHT_CLEAVE_MIN_DOT,
  KNIGHT_DASH_DURATION,
  KNIGHT_DASH_HIT_RANGE,
  KNIGHT_DASH_KNOCKBACK,
  KNIGHT_SPECIAL_DAMAGE,
  KNIGHT_SPECIAL_STUN,
  MAGE_BOLT_KNOCKBACK,
  MAGE_BOLT_LIFE,
  MAGE_BOLT_RADIUS,
  MAGE_BOLT_SPLASH_RADIUS,
  MAGE_FROST_DAMAGE,
  MAGE_FROST_GRAVITY,
  MAGE_FROST_GUARD_DAMAGE,
  MAGE_FROST_KNOCKBACK,
  MAGE_FROST_LIFE,
  MAGE_FROST_RADIUS,
  MAGE_FROST_SPEED,
  MAGE_FROST_SPLASH_RADIUS,
  MAGIC_BOLT_GRAVITY,
  PLAYER_REGEN_DELAY,
  RESPAWN_TIME,
  ARROW_RADIUS,
  BOT_WAVE_MIN_WAIT,
  SPEAR_THROW_RADIUS,
  ROLE_STATS,
  SPEAR_GRAVITY,
  SPEAR_THRUST_HALF_WIDTH,
  SPEAR_THROW_DAMAGE,
  SPEAR_THROW_GUARD_DAMAGE,
  SPEAR_THROW_KNOCKBACK,
  SPEAR_THROW_LIFE,
  SPEAR_THROW_SPEED,
  SWING_DURATION,
  UNIT_CHEST_OFFSET,
  UNIT_FEET_OFFSET,
  UNIT_RADIUS,
} from '../config';
import type { CameraPose, Command, SimState, Unit, Vec3 } from '../types';
import { dropCarriedFlags } from './ctf';
import {
  allocKillNoticeId,
  emitFeedback,
  hasLineOfSight,
  removeOwnerSpears,
  spawnProjectile,
} from './helpers';
import {
  detonateBarrel,
  releaseUnitInteractables,
  type BarrelDamageHandler,
  type BarrelDamagePayload,
} from './interactables';

export function computePlayerAimDir(state: SimState, cam: CameraPose): Vec3 {
  const p = state.player;
  const ox = p.x;
  const oy = p.y + UNIT_CHEST_OFFSET;
  const oz = p.z;

  const camToHead = Math.hypot(p.x - cam.pos.x, p.y + 1.15 - cam.pos.y, p.z - cam.pos.z);
  const sx = cam.pos.x + cam.dir.x * camToHead;
  const sy = cam.pos.y + cam.dir.y * camToHead;
  const sz = cam.pos.z + cam.dir.z * camToHead;

  const aimRay = new RAPIER.Ray({ x: sx, y: sy, z: sz }, cam.dir);
  const hit = state.world.castRay(
    aimRay,
    95,
    true,
    undefined,
    undefined,
    undefined,
    undefined,
    (col) => {
      const target = state.colliderToUnit.get(col.handle);
      if (!target) return true;
      return target.alive && target.team !== p.team;
    }
  );

  const hitDist = hit && hit.timeOfImpact > 1.2 ? hit.timeOfImpact : 50;
  const tx = sx + cam.dir.x * hitDist - ox;
  const ty = sy + cam.dir.y * hitDist - oy;
  const tz = sz + cam.dir.z * hitDist - oz;
  const len = Math.hypot(tx, ty, tz);
  if (len < 0.01) return cam.dir;
  return { x: tx / len, y: ty / len, z: tz / len };
}

export function computeCameraDistance(state: SimState, target: Vec3, dir: Vec3, maxDist: number): number {
  const camRay = new RAPIER.Ray(target, dir);
  const hitWall = state.world.castRay(camRay, maxDist, true, undefined, undefined, state.player.collider);
  return hitWall ? Math.max(0.6, hitWall.timeOfImpact - 0.3) : maxDist;
}

export function getBlockStats(u: Unit): { reduction: number; speedMult: number } {
  if (u.role === 'spearman' && !u.hasSpear) {
    return { reduction: FIST_BLOCK_REDUCTION, speedMult: FIST_BLOCK_SPEED_MULT };
  }
  const s = ROLE_STATS[u.role];
  return { reduction: s.blockReduction, speedMult: s.blockSpeedMult };
}

function isFromFront(target: Unit, threatDirX: number, threatDirZ: number): boolean {
  const len = Math.hypot(threatDirX, threatDirZ);
  if (len < 0.001) return true;
  const fx = -Math.sin(target.yaw);
  const fz = -Math.cos(target.yaw);
  return (fx * threatDirX + fz * threatDirZ) / len >= BLOCK_CONE_COS;
}

export interface DamageOptions {
  amount: number;
  guardDamage: number;
  knockX: number;
  knockZ: number;
  attackerId: number;
  threatDirX: number;
  threatDirZ: number;
  unblockable?: boolean;
  isHeavy?: boolean;
  stunDuration?: number;
  freezeDuration?: number;
  chillDuration?: number;
  chillBlockedDuration?: number;
}

export function createBarrelDamageHandler(state: SimState): BarrelDamageHandler {
  return (target: Unit, payload: BarrelDamagePayload) => {
    damageUnit(state, target, {
      amount: payload.damage,
      guardDamage: payload.guardDamage,
      // Pęd poziomy i pionowy ustawia detonateBarrel w launchVx/launchVz/kbY
      knockX: 0,
      knockZ: 0,
      attackerId: payload.attackerId ?? -1,
      threatDirX: payload.threatDirX,
      threatDirZ: payload.threatDirZ,
      unblockable: payload.unblockable,
      isHeavy: true,
    });
  };
}

export function damageUnit(state: SimState, target: Unit, opts: DamageOptions) {
  if (!target.alive) return;

  const wasBlocking = target.isBlocking;
  const frontBlock =
    !opts.unblockable &&
    target.isBlocking &&
    target.stunTimer <= 0 &&
    target.freezeTimer <= 0 &&
    isFromFront(target, opts.threatDirX, opts.threatDirZ);

  let finalDamage = opts.amount;
  let kbScale = 1.0;
  let brokeBlock = false;
  let appliedFreeze = false;

  if (frontBlock) {
    const bStats = getBlockStats(target);
    finalDamage = Math.max(1, Math.round(opts.amount * (1 - bStats.reduction)));
    kbScale = BLOCK_KNOCKBACK_MULT;
    target.guard = Math.max(0, target.guard - opts.guardDamage);
    target.guardRegenDelayTimer = GUARD_REGEN_DELAY;
    target.blockFlashTimer = 0.14;

    if (opts.chillBlockedDuration && opts.chillBlockedDuration > 0) {
      target.chillTimer = Math.max(target.chillTimer, opts.chillBlockedDuration);
    }

    if (target.guard <= 0) {
      target.isBlocking = false;
      target.stunTimer = Math.max(target.stunTimer, GUARD_BREAK_STUN);
      target.guardRegenDelayTimer = GUARD_BREAK_REGEN_DELAY;
      target.dashTimer = 0;
      brokeBlock = true;
    }
  } else {
    target.hitFlashTimer = 0.15;
    if (opts.unblockable) {
      if (wasBlocking) brokeBlock = true;
      target.guard = 0;
      target.isBlocking = false;
      target.guardRegenDelayTimer = GUARD_BREAK_REGEN_DELAY;
    }
    if (opts.stunDuration && opts.stunDuration > 0) {
      target.stunTimer = Math.max(target.stunTimer, opts.stunDuration);
      target.isBlocking = false;
      target.dashTimer = 0;
    }
    if (opts.freezeDuration && opts.freezeDuration > 0) {
      target.freezeTimer = Math.max(target.freezeTimer, opts.freezeDuration);
      target.isBlocking = false;
      target.dashTimer = 0;
      appliedFreeze = true;
    }
    if (opts.chillDuration && opts.chillDuration > 0) {
      target.chillTimer = Math.max(target.chillTimer, opts.chillDuration);
    }
  }

  target.hp = Math.max(0, target.hp - finalDamage);
  target.regenDelayTimer = PLAYER_REGEN_DELAY;
  target.kbX = opts.knockX * kbScale;
  target.kbZ = opts.knockZ * kbScale;
  target.kbTimer = 0.22;

  const attacker = state.units.find((u) => u.id === opts.attackerId);
  const attackerIsPlayer = Boolean(attacker?.isPlayer);
  const targetIsPlayer = target.isPlayer;
  const isKill = target.hp <= 0;

  if (attacker && attacker.team !== target.team) {
    target.recentDamagers.set(opts.attackerId, state.simTime);
  }

  emitFeedback(state, {
    kind: 'hit',
    x: target.x,
    y: target.y + UNIT_CHEST_OFFSET,
    z: target.z,
    team: target.team,
    role: target.role,
    amount: finalDamage,
    isBlocked: frontBlock,
    isHeavy: Boolean(opts.isHeavy),
    isFreeze: appliedFreeze,
    isKill,
    attackerIsPlayer,
    targetIsPlayer,
  });

  if (brokeBlock) {
    emitFeedback(state, {
      kind: 'guard_break',
      x: target.x,
      y: target.y + UNIT_CHEST_OFFSET,
      z: target.z,
      team: target.team,
      attackerIsPlayer,
      targetIsPlayer,
    });
    if (attackerIsPlayer || targetIsPlayer) {
      state.hitStopTimer = Math.max(state.hitStopTimer, HITSTOP_BREAK);
    }
  }

  if (isKill) {
    target.alive = false;
    target.animState = 'dead';
    target.isBlocking = false;
    target.stunTimer = 0;
    target.freezeTimer = 0;
    target.chillTimer = 0;
    target.dashTimer = 0;
    target.deaths++;
    target.attackSlowTimer = 0;
    target.carrierSpeedBoostTimer = 0;
    target.respawnTimer = target.isPlayer ? RESPAWN_TIME : BOT_WAVE_MIN_WAIT;
    releaseUnitInteractables(state, target);
    target.collider.setEnabled(false);
    target.body.setEnabled(false);

    removeOwnerSpears(state, target.id);
    if (target.team === 'blue') state.redKills++;
    else state.blueKills++;

    if (attacker && attacker.team !== target.team) {
      attacker.kills++;
      if (attacker.isPlayer) {
        state.killNotice = {
          id: allocKillNoticeId(),
          role: target.role,
          victimName: target.name,
        };
        state.hitStopTimer = Math.max(state.hitStopTimer, HITSTOP_KILL);
      }
    }

    emitFeedback(state, {
      kind: 'kill',
      x: target.x,
      y: target.y + UNIT_CHEST_OFFSET,
      z: target.z,
      team: target.team,
      role: target.role,
      attackerIsPlayer,
      targetIsPlayer,
    });

    for (const [damagerId, hitTime] of target.recentDamagers) {
      if (damagerId === opts.attackerId) continue;
      if (state.simTime - hitTime > ASSIST_WINDOW) continue;
      const damager = state.units.find((u) => u.id === damagerId);
      if (damager && damager.team !== target.team) {
        damager.assists++;
      }
    }
    target.recentDamagers.clear();

    dropCarriedFlags(state, target);
    return;
  }

  if ((attackerIsPlayer && (opts.isHeavy || appliedFreeze)) || (targetIsPlayer && appliedFreeze)) {
    state.hitStopTimer = Math.max(state.hitStopTimer, HITSTOP_HEAVY);
  }

  if (attacker && attacker.alive) {
    notifyBotHit(target, attacker);
  }
}

export function executeSpecial(state: SimState, u: Unit, cmd: Command) {
  if (u.specialCooldown > 0 || u.stunTimer > 0 || u.freezeTimer > 0) return;

  if (u.role === 'knight') {
    const stats = ROLE_STATS.knight;
    u.specialCooldown = stats.specialCooldown;
    u.specialMaxCooldown = stats.specialCooldown;
    u.isBlocking = false;
    u.dashTimer = KNIGHT_DASH_DURATION;
    u.dashDirX = -Math.sin(cmd.aimYaw);
    u.dashDirZ = -Math.cos(cmd.aimYaw);
    u.dashHitIds.clear();
    u.swingDuration = KNIGHT_DASH_DURATION + 0.1;
    u.swingTimer = u.swingDuration;
    u.attackTimer = 0.42;
    emitFeedback(state, {
      kind: 'dash_start',
      x: u.x,
      y: u.y - UNIT_FEET_OFFSET + 0.25,
      z: u.z,
      team: u.team,
      attackerIsPlayer: u.isPlayer,
    });
    return;
  }

  if (u.role === 'spearman') {
    if (!u.hasSpear) return;
    u.hasSpear = false;
    u.isBlocking = false;
    u.specialCooldown = ROLE_STATS.spearman.specialCooldown;
    u.swingDuration = 0.22;
    u.swingTimer = 0.22;
    u.attackTimer = 0.35;
    emitFeedback(state, {
      kind: 'spear_throw',
      x: u.x,
      y: u.y + UNIT_CHEST_OFFSET,
      z: u.z,
      team: u.team,
      attackerIsPlayer: u.isPlayer,
    });
    spawnProjectile(
      state,
      u,
      cmd,
      'thrown_spear',
      SPEAR_THROW_SPEED,
      SPEAR_THROW_DAMAGE,
      SPEAR_THROW_GUARD_DAMAGE,
      SPEAR_THROW_KNOCKBACK,
      SPEAR_THROW_RADIUS,
      SPEAR_GRAVITY,
      SPEAR_THROW_LIFE,
      0
    );
    return;
  }

  if (u.role === 'archer') {
    const stats = ROLE_STATS.archer;
    u.specialCooldown = stats.specialCooldown;
    u.specialMaxCooldown = stats.specialCooldown;
    u.specialActiveTimer = ARCHER_VOLLEY_DURATION;
    emitFeedback(state, {
      kind: 'volley_start',
      x: u.x,
      y: u.y + UNIT_CHEST_OFFSET,
      z: u.z,
      team: u.team,
      attackerIsPlayer: u.isPlayer,
    });
    return;
  }

  if (u.role === 'mage') {
    const stats = ROLE_STATS.mage;
    u.specialCooldown = stats.specialCooldown;
    u.specialMaxCooldown = stats.specialCooldown;
    u.isBlocking = false;
    u.swingDuration = 0.28;
    u.swingTimer = 0.28;
    u.attackTimer = 0.38;
    emitFeedback(state, {
      kind: 'cast_frost',
      x: u.x,
      y: u.y + UNIT_CHEST_OFFSET,
      z: u.z,
      team: u.team,
      attackerIsPlayer: u.isPlayer,
    });
    spawnProjectile(
      state,
      u,
      cmd,
      'frost_orb',
      MAGE_FROST_SPEED,
      MAGE_FROST_DAMAGE,
      MAGE_FROST_GUARD_DAMAGE,
      MAGE_FROST_KNOCKBACK,
      MAGE_FROST_RADIUS,
      MAGE_FROST_GRAVITY,
      MAGE_FROST_LIFE,
      MAGE_FROST_SPLASH_RADIUS
    );
  }
}

export function executeAttack(state: SimState, u: Unit, cmd: Command) {
  const stats = ROLE_STATS[u.role];
  u.attackComboStep = u.attackComboStep === 0 ? 1 : 0;

  if (u.role === 'archer') {
    const inVolley = u.specialActiveTimer > 0;
    u.attackTimer = inVolley ? ARCHER_VOLLEY_COOLDOWN : stats.attackCooldown;
    u.attackSlowTimer = inVolley ? ARCHER_VOLLEY_SLOW_DURATION : ARCHER_SHOT_SLOW_DURATION;
    emitFeedback(state, {
      kind: 'shoot_arrow',
      x: u.x,
      y: u.y + UNIT_CHEST_OFFSET,
      z: u.z,
      team: u.team,
      attackerIsPlayer: u.isPlayer,
    });
    spawnProjectile(
      state,
      u,
      cmd,
      'arrow',
      stats.projectileSpeed,
      stats.attackDamage,
      stats.guardHitDamage,
      3.5,
      ARROW_RADIUS,
      ARROW_GRAVITY,
      2.5,
      0
    );
    return;
  }

  if (u.role === 'mage') {
    u.attackTimer = stats.attackCooldown;
    u.swingDuration = 0.24;
    u.swingTimer = 0.24;
    emitFeedback(state, {
      kind: 'cast_bolt',
      x: u.x,
      y: u.y + UNIT_CHEST_OFFSET,
      z: u.z,
      team: u.team,
      attackerIsPlayer: u.isPlayer,
    });
    spawnProjectile(
      state,
      u,
      cmd,
      'magic_bolt',
      stats.projectileSpeed,
      stats.attackDamage,
      stats.guardHitDamage,
      MAGE_BOLT_KNOCKBACK,
      MAGE_BOLT_RADIUS,
      MAGIC_BOLT_GRAVITY,
      MAGE_BOLT_LIFE,
      MAGE_BOLT_SPLASH_RADIUS
    );
    return;
  }

  const fx = -Math.sin(cmd.aimYaw);
  const fz = -Math.cos(cmd.aimYaw);
  const onBarrelDmg = createBarrelDamageHandler(state);

  if (u.role === 'spearman') {
    const disarmed = !u.hasSpear;
    const range = disarmed ? FIST_RANGE : stats.attackRange;
    const damage = disarmed ? FIST_DAMAGE : stats.attackDamage;
    const guardDmg = disarmed ? FIST_GUARD_DAMAGE : stats.guardHitDamage;
    u.attackTimer = disarmed ? FIST_COOLDOWN : stats.attackCooldown;
    u.swingDuration = disarmed ? 0.16 : 0.26;
    u.swingTimer = u.swingDuration;

    emitFeedback(state, {
      kind: 'swing',
      x: u.x,
      y: u.y + UNIT_CHEST_OFFSET,
      z: u.z,
      role: u.role,
      isHeavy: false,
      attackerIsPlayer: u.isPlayer,
    });

    const halfWidth = disarmed ? 0.52 : SPEAR_THRUST_HALF_WIDTH;
    for (const target of state.units) {
      if (!target.alive || target.team === u.team) continue;
      const dx = target.x - u.x;
      const dy = target.y - u.y;
      const dz = target.z - u.z;
      if (Math.abs(dy) > 2.0) continue;

      const along = dx * fx + dz * fz;
      const perp = Math.abs(dx * -fz + dz * fx);
      if (along < -0.1 || along > range || perp > halfWidth + UNIT_RADIUS) continue;
      if (
        !hasLineOfSight(
          state,
          u.x,
          u.y + UNIT_CHEST_OFFSET,
          u.z,
          target.x,
          target.y + UNIT_CHEST_OFFSET,
          target.z
        )
      ) {
        continue;
      }

      const dist = Math.hypot(dx, dz) || 1;
      const nx = dx / dist;
      const nz = dz / dist;
      damageUnit(state, target, {
        amount: damage,
        guardDamage: guardDmg,
        knockX: nx * (disarmed ? 3.5 : 5.8),
        knockZ: nz * (disarmed ? 3.5 : 5.8),
        attackerId: u.id,
        threatDirX: -nx,
        threatDirZ: -nz,
      });
    }

    for (const barrel of state.barrels) {
      if (!barrel.alive) continue;
      const barrelCy = barrel.y + BARREL_HEIGHT * 0.5;
      const dx = barrel.x - u.x;
      const dy = barrelCy - u.y;
      const dz = barrel.z - u.z;
      if (Math.abs(dy) > 2.0) continue;

      const along = dx * fx + dz * fz;
      const perp = Math.abs(dx * -fz + dz * fx);
      if (along < -BARREL_RADIUS || along > range + BARREL_RADIUS || perp > halfWidth + BARREL_RADIUS) {
        continue;
      }
      if (!hasLineOfSight(state, u.x, u.y + UNIT_CHEST_OFFSET, u.z, barrel.x, barrelCy, barrel.z)) {
        continue;
      }
      detonateBarrel(state, barrel, u.team, u.id, onBarrelDmg);
    }
    return;
  }

  // Knight wide sword cleave
  u.attackTimer = stats.attackCooldown;
  u.swingDuration = SWING_DURATION;
  u.swingTimer = SWING_DURATION;

  emitFeedback(state, {
    kind: 'swing',
    x: u.x,
    y: u.y + UNIT_CHEST_OFFSET,
    z: u.z,
    role: u.role,
    isHeavy: true,
    attackerIsPlayer: u.isPlayer,
  });

  for (const target of state.units) {
    if (!target.alive || target.team === u.team) continue;
    const dx = target.x - u.x;
    const dy = target.y - u.y;
    const dz = target.z - u.z;
    const dist = Math.hypot(dx, dz);
    if (dist > stats.attackRange || Math.abs(dy) > 2.2) continue;

    const nx = dist > 0.001 ? dx / dist : fx;
    const nz = dist > 0.001 ? dz / dist : fz;
    if (fx * nx + fz * nz <= KNIGHT_CLEAVE_MIN_DOT) continue;
    if (
      !hasLineOfSight(
        state,
        u.x,
        u.y + UNIT_CHEST_OFFSET,
        u.z,
        target.x,
        target.y + UNIT_CHEST_OFFSET,
        target.z
      )
    ) {
      continue;
    }

    damageUnit(state, target, {
      amount: stats.attackDamage,
      guardDamage: stats.guardHitDamage,
      knockX: nx * 6.5,
      knockZ: nz * 6.5,
      attackerId: u.id,
      threatDirX: -nx,
      threatDirZ: -nz,
    });
  }

  for (const barrel of state.barrels) {
    if (!barrel.alive) continue;
    const barrelCy = barrel.y + BARREL_HEIGHT * 0.5;
    const dx = barrel.x - u.x;
    const dy = barrelCy - u.y;
    const dz = barrel.z - u.z;
    const dist = Math.hypot(dx, dz);
    if (dist > stats.attackRange + BARREL_RADIUS || Math.abs(dy) > 2.2) continue;

    const nx = dist > 0.001 ? dx / dist : fx;
    const nz = dist > 0.001 ? dz / dist : fz;
    if (fx * nx + fz * nz <= KNIGHT_CLEAVE_MIN_DOT) continue;
    if (!hasLineOfSight(state, u.x, u.y + UNIT_CHEST_OFFSET, u.z, barrel.x, barrelCy, barrel.z)) {
      continue;
    }
    detonateBarrel(state, barrel, u.team, u.id, onBarrelDmg);
  }
}

export function updateKnightDashHits(state: SimState, u: Unit) {
  let hitAny = false;
  for (const target of state.units) {
    if (!target.alive || target.team === u.team || u.dashHitIds.has(target.id)) continue;
    const dx = target.x - u.x;
    const dy = target.y - u.y;
    const dz = target.z - u.z;
    const dist = Math.hypot(dx, dz);
    if (dist > KNIGHT_DASH_HIT_RANGE || Math.abs(dy) > 2.0) continue;

    const nx = dist > 0.001 ? dx / dist : u.dashDirX;
    const nz = dist > 0.001 ? dz / dist : u.dashDirZ;
    if (dist > 1.25 && u.dashDirX * nx + u.dashDirZ * nz < 0.1) continue;
    if (
      !hasLineOfSight(
        state,
        u.x,
        u.y + UNIT_CHEST_OFFSET,
        u.z,
        target.x,
        target.y + UNIT_CHEST_OFFSET,
        target.z
      )
    ) {
      continue;
    }

    u.dashHitIds.add(target.id);
    hitAny = true;
    damageUnit(state, target, {
      amount: KNIGHT_SPECIAL_DAMAGE,
      guardDamage: GUARD_MAX,
      knockX: u.dashDirX * KNIGHT_DASH_KNOCKBACK,
      knockZ: u.dashDirZ * KNIGHT_DASH_KNOCKBACK,
      attackerId: u.id,
      threatDirX: -nx,
      threatDirZ: -nz,
      unblockable: true,
      isHeavy: true,
      stunDuration: KNIGHT_SPECIAL_STUN,
    });
  }

  const onBarrelDmg = createBarrelDamageHandler(state);
  for (const barrel of state.barrels) {
    if (!barrel.alive) continue;
    const barrelCy = barrel.y + BARREL_HEIGHT * 0.5;
    const dx = barrel.x - u.x;
    const dy = barrelCy - u.y;
    const dz = barrel.z - u.z;
    const dist = Math.hypot(dx, dz);
    if (dist > KNIGHT_DASH_HIT_RANGE + BARREL_RADIUS || Math.abs(dy) > 2.0) continue;

    const nx = dist > 0.001 ? dx / dist : u.dashDirX;
    const nz = dist > 0.001 ? dz / dist : u.dashDirZ;
    if (dist > 1.25 && u.dashDirX * nx + u.dashDirZ * nz < 0.1) continue;
    if (!hasLineOfSight(state, u.x, u.y + UNIT_CHEST_OFFSET, u.z, barrel.x, barrelCy, barrel.z)) {
      continue;
    }

    detonateBarrel(state, barrel, u.team, u.id, onBarrelDmg);
    hitAny = true;
    if (!u.alive || u.dashTimer <= 0) break;
  }

  if (hitAny && u.dashTimer > 0) {
    u.dashTimer = Math.min(u.dashTimer, 0.045);
  }
}