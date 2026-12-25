import RAPIER from '@dimforge/rapier3d-compat';
import { computeBotCommand } from '../ai';
import {
  ARCHER_SHOT_SLOW_MULT,
  ARCHER_VOLLEY_SLOW_MULT,
  CTF_CARRIER_SPEED_MULT,
  GROUND_RAY_LENGTH,
  GUARD_MAX,
  GUARD_REGEN_RATE,
  JUMP_IMPULSE,
  KNIGHT_DASH_SPEED,
  MAGE_FROST_CHILL_SPEED_MULT,
  PLAYER_REGEN_RATE,
  ROLE_STATS,
  UNIT_FEET_OFFSET,
} from '../config';
import type { AnimState, Command, SimState } from '../types';
import { executeAttack, executeSpecial, getBlockStats, updateKnightDashHits } from './combat';
import { isCarryingAnyFlag, updateFlagsAndTimer } from './ctf';
import { emitFeedback } from './helpers';
import { updateAreaEffects, updateDroppedSpears, updateProjectiles, updateStuckArrows } from './projectiles';

export function stepSimulation(state: SimState, playerCmd: Command, dt: number) {
  if (state.matchPhase !== 'playing') return;
  if (state.hitStopTimer > 0) {
    state.hitStopTimer = Math.max(0, state.hitStopTimer - dt);
    return;
  }
  state.simTime += dt;

  for (const u of state.units) {
    if (!u.alive) {
      u.respawnTimer -= dt;
      if (u.respawnTimer <= 0) {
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
        u.hasSpear = true;
        u.kbTimer = 0;
        u.dashTimer = 0;
        u.dashHitIds.clear();
        u.attackTimer = 0.4;
        u.swingTimer = 0;
        u.hitFlashTimer = 0;
        u.blockFlashTimer = 0;
        u.regenDelayTimer = 0;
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
        u.body.setEnabled(true);
        u.collider.setEnabled(true);
        u.body.setTranslation({ x: u.spawnX, y: spawnY, z: u.spawnZ }, true);
        u.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      }
      continue;
    }

    if (u.attackTimer > 0) u.attackTimer = Math.max(0, u.attackTimer - dt);
    if (u.swingTimer > 0) u.swingTimer = Math.max(0, u.swingTimer - dt);
    if (u.hitFlashTimer > 0) u.hitFlashTimer = Math.max(0, u.hitFlashTimer - dt);
    if (u.blockFlashTimer > 0) u.blockFlashTimer = Math.max(0, u.blockFlashTimer - dt);
    if (u.stunTimer > 0) u.stunTimer = Math.max(0, u.stunTimer - dt);
    if (u.freezeTimer > 0) u.freezeTimer = Math.max(0, u.freezeTimer - dt);
    if (u.chillTimer > 0) u.chillTimer = Math.max(0, u.chillTimer - dt);
    if (u.specialCooldown > 0) u.specialCooldown = Math.max(0, u.specialCooldown - dt);
    if (u.specialActiveTimer > 0) u.specialActiveTimer = Math.max(0, u.specialActiveTimer - dt);
    if (u.attackSlowTimer > 0) u.attackSlowTimer = Math.max(0, u.attackSlowTimer - dt);

    if (u.guardRegenDelayTimer > 0) {
      u.guardRegenDelayTimer = Math.max(0, u.guardRegenDelayTimer - dt);
    } else if (u.guard < u.maxGuard) {
      u.guard = Math.min(u.maxGuard, u.guard + GUARD_REGEN_RATE * dt);
    }

    if (u.isPlayer) {
      if (u.regenDelayTimer > 0) u.regenDelayTimer = Math.max(0, u.regenDelayTimer - dt);
      if (u.regenDelayTimer <= 0 && u.hp < u.maxHp) {
        u.hp = Math.min(u.maxHp, u.hp + PLAYER_REGEN_RATE * dt);
      }
    }

    const vel = u.body.linvel();
    const groundRay = new RAPIER.Ray({ x: u.x, y: u.y, z: u.z }, { x: 0, y: -1, z: 0 });
    const grounded =
      state.world.castRay(groundRay, GROUND_RAY_LENGTH, true, undefined, undefined, u.collider) !== null;

    if (!u.wasGrounded && grounded && vel.y < -3.0) {
      emitFeedback(state, {
        kind: 'land',
        x: u.x,
        y: u.y - UNIT_FEET_OFFSET + 0.08,
        z: u.z,
        targetIsPlayer: u.isPlayer,
      });
    }
    u.wasGrounded = grounded;

    let vx = 0;
    let vy = vel.y;
    let vz = 0;

    let kbVx = 0;
    let kbVz = 0;
    if (u.kbTimer > 0) {
      u.kbTimer = Math.max(0, u.kbTimer - dt);
      const decay = u.kbTimer / 0.22;
      kbVx = u.kbX * decay;
      kbVz = u.kbZ * decay;
    }

    if (u.stunTimer > 0 || u.freezeTimer > 0) {
      u.isBlocking = false;
      u.dashTimer = 0;
      vx = kbVx;
      vz = kbVz;
    } else if (u.dashTimer > 0) {
      u.isBlocking = false;
      u.dashTimer = Math.max(0, u.dashTimer - dt);
      vx = u.dashDirX * KNIGHT_DASH_SPEED + kbVx * 0.2;
      vz = u.dashDirZ * KNIGHT_DASH_SPEED + kbVz * 0.2;
      updateKnightDashHits(state, u);
    } else {
      const cmd = u.isPlayer ? playerCmd : computeBotCommand(u, state, dt);
      const stats = ROLE_STATS[u.role];
      u.yaw = cmd.aimYaw;

      if (cmd.special && u.specialCooldown <= 0) {
        executeSpecial(state, u, cmd);
      }

      if (u.dashTimer > 0) {
        vx = u.dashDirX * KNIGHT_DASH_SPEED;
        vz = u.dashDirZ * KNIGHT_DASH_SPEED;
      } else {
        u.isBlocking = cmd.block && u.guard > 0;
        if (!u.isBlocking && cmd.attack && u.attackTimer <= 0) {
          executeAttack(state, u, cmd);
        }

        let speed = stats.speed;
        if (isCarryingAnyFlag(state, u.id)) speed *= CTF_CARRIER_SPEED_MULT;
        if (u.isBlocking) speed *= getBlockStats(u).speedMult;
        if (u.chillTimer > 0) speed *= MAGE_FROST_CHILL_SPEED_MULT;
        if (grounded) {
          const feetY = u.y - UNIT_FEET_OFFSET;
          const wh = state.map.waterHazard;
          if (wh && feetY < wh.surfaceY + 0.04) {
            speed *= wh.speedMult;
            if (wh.healPerSec > 0 && u.hp < u.maxHp) {
              u.hp = Math.min(u.maxHp, u.hp + wh.healPerSec * dt);
            }
          } else if (state.map.swamps) {
            for (const s of state.map.swamps) {
              if (feetY > s.maxY) continue;
              const nx = (u.x - s.x) / s.rx;
              const nz = (u.z - s.z) / s.rz;
              if (nx * nx + nz * nz <= 1.0) {
                speed *= s.speedMult;
                break;
              }
            }
          }
        }
        if (u.role === 'archer' && u.attackSlowTimer > 0) {
          speed *= u.specialActiveTimer > 0 ? ARCHER_VOLLEY_SLOW_MULT : ARCHER_SHOT_SLOW_MULT;
        }

        const fx = -Math.sin(cmd.aimYaw);
        const fz = -Math.cos(cmd.aimYaw);
        const rx = Math.cos(cmd.aimYaw);
        const rz = -Math.sin(cmd.aimYaw);

        let dx = fx * cmd.moveZ + rx * cmd.moveX;
        let dz = fz * cmd.moveZ + rz * cmd.moveX;
        const len = Math.hypot(dx, dz);
        if (len > 1) {
          dx /= len;
          dz /= len;
        }

        vx = dx * speed + kbVx;
        vz = dz * speed + kbVz;
        if (cmd.jump && grounded) {
          vy = JUMP_IMPULSE;
          emitFeedback(state, {
            kind: 'jump',
            x: u.x,
            y: u.y - UNIT_FEET_OFFSET + 0.08,
            z: u.z,
            targetIsPlayer: u.isPlayer,
          });
        }
      }
    }

    u.body.setLinvel({ x: vx, y: vy, z: vz }, true);
    u.speedNorm = Math.hypot(vx - kbVx, vz - kbVz);

    let anim: AnimState = 'idle';
    if (u.freezeTimer > 0) anim = 'freeze';
    else if (u.stunTimer > 0) anim = 'stun';
    else if (u.dashTimer > 0) anim = 'special';
    else if (u.swingTimer > 0) anim = 'attack';
    else if (u.isBlocking) anim = 'block';
    else if (!grounded) anim = 'jump';
    else if (u.speedNorm > 0.35) anim = 'run';
    u.animState = anim;
  }

  state.world.step();

  for (const u of state.units) {
    if (!u.alive) continue;
    const pos = u.body.translation();
    u.x = pos.x;
    u.y = pos.y;
    u.z = pos.z;
  }

  updateProjectiles(state, dt);
  updateDroppedSpears(state, dt);
  updateStuckArrows(state, dt);
  updateAreaEffects(state, dt);
  updateFlagsAndTimer(state, dt);
}
