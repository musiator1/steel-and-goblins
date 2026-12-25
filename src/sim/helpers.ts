import RAPIER from '@dimforge/rapier3d-compat';
import { FEEDBACK_MAX_EVENTS, UNIT_CHEST_OFFSET } from '../config';
import type { MapData } from '../maps/types';
import type { Command, EventTone, FeedbackEvent, Projectile, SimState, Team, Unit, Vec3 } from '../types';

let nextUnitId = 1;
let nextProjectileId = 1;
let nextSpearId = 1;
let nextStuckArrowId = 1;
let nextFxId = 1;
let nextEventId = 1;
let nextKillNoticeId = 1;
let nextFeedbackId = 1;

export const allocUnitId = () => nextUnitId++;
export const allocProjectileId = () => nextProjectileId++;
export const allocSpearId = () => nextSpearId++;
export const allocStuckArrowId = () => nextStuckArrowId++;
export const allocFxId = () => nextFxId++;
export const allocKillNoticeId = () => nextKillNoticeId++;

export function clampX(state: SimState, v: number): number {
  const b = state.map.markers.playableBounds;
  return Math.max(b.minX + 1.5, Math.min(b.maxX - 1.5, v));
}

export function clampZ(state: SimState, v: number): number {
  const b = state.map.markers.playableBounds;
  return Math.max(b.minZ + 1.5, Math.min(b.maxZ - 1.5, v));
}

export function getFlagHomePos(map: MapData, team: Team): Vec3 {
  return team === 'blue' ? map.markers.blueKingSpawn : map.markers.redKingSpawn;
}

export function getFlagHomeY(map: MapData, team: Team): number {
  const home = getFlagHomePos(map, team);
  return map.getHeight(home.x, home.z) + 0.3;
}

export function emitFeedback(state: SimState, ev: Omit<FeedbackEvent, 'id'>) {
  state.feedbackEvents.push({ ...ev, id: nextFeedbackId++ });
  if (state.feedbackEvents.length > FEEDBACK_MAX_EVENTS) {
    state.feedbackEvents.shift();
  }
}

export function pushEvent(state: SimState, text: string, tone: EventTone) {
  state.events.push({ id: nextEventId++, text, tone });
  if (state.events.length > 6) state.events.shift();
}

export function hasLineOfSight(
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
  if (dist < 0.05) return true;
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
  return hit === null;
}

export function removeOwnerSpears(state: SimState, ownerId: number) {
  for (let i = state.droppedSpears.length - 1; i >= 0; i--) {
    if (state.droppedSpears[i].ownerId === ownerId) {
      state.droppedSpears.splice(i, 1);
    }
  }
}

export function findClosestUnitInRadius(
  state: SimState,
  x: number,
  z: number,
  radius: number,
  filter: (u: Unit) => boolean
): Unit | null {
  let best: Unit | null = null;
  let bestDistSq = radius * radius;
  for (const u of state.units) {
    if (!u.alive || !filter(u)) continue;
    const dSq = (u.x - x) ** 2 + (u.z - z) ** 2;
    if (dSq <= bestDistSq) {
      bestDistSq = dSq;
      best = u;
    }
  }
  return best;
}

export function spawnProjectile(
  state: SimState,
  shooter: Unit,
  cmd: Command,
  kind: Projectile['kind'],
  speed: number,
  damage: number,
  guardDamage: number,
  knockback: number,
  radius: number,
  gravity: number,
  life: number,
  splashRadius: number
) {
  state.projectiles.push({
    id: allocProjectileId(),
    kind,
    ownerId: shooter.id,
    team: shooter.team,
    damage,
    guardDamage,
    knockback,
    radius,
    gravity,
    splashRadius,
    x: shooter.x + cmd.aimDirX * 0.78,
    y: shooter.y + UNIT_CHEST_OFFSET + cmd.aimDirY * 0.78,
    z: shooter.z + cmd.aimDirZ * 0.78,
    vx: cmd.aimDirX * speed,
    vy: cmd.aimDirY * speed,
    vz: cmd.aimDirZ * speed,
    life,
  });
}
