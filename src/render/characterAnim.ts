import * as THREE from 'three';
import type { Unit } from '../types';
import type { CharacterRig } from './characterModels';

export interface CharacterAnimState {
  phase: number;
  ladderPhase: number;
  prevX: number;
  prevY: number;
  prevZ: number;
  prevYaw: number;
  vx: number;
  vy: number;
  vz: number;
  localFwdVel: number;
  localRightVel: number;
  prevSpeed: number;
  smoothFwd: number;
  smoothRight: number;
  smoothVy: number;
  smoothSlope: number;
  yawRate: number;
  smoothAccel: number;
  prevAlive: boolean;
  prevGrounded: boolean;
  prevHasSpear: boolean;
  prevAttackTimer: number;
  prevSwingTimer: number;
  prevSpecialCooldown: number;
  prevHitFlash: number;
  prevBlockFlash: number;
  prevLaunchTimer: number;
  prevOnLadder: boolean;
  prevOnBallista: boolean;
  prevStunTimer: number;
  prevDashTimer: number;
  landTimer: number;
  landDur: number;
  landIntensity: number;
  landOneKnee: boolean;
  rollTimer: number;
  rollDur: number;
  stopTimer: number;
  recoilTimer: number;
  recoilSide: number;
  recoilFwd: number;
  blockImpactTimer: number;
  lastBlockHitAge: number;
  stunElapsed: number;
  throwTimer: number;
  throwDur: number;
  spearPickupTimer: number;
  spearPickupDur: number;
  shotTimer: number;
  shotDur: number;
  shotAge: number;
  frostTimer: number;
  frostDur: number;
  volleyFlourish: number;
  ballistaRecoilTimer: number;
  ballistaReloadTimer: number;
  swingTailTimer: number;
  swingTailDur: number;
  lastSwingStep: number;
  lastSwingWasRiposte: boolean;
  lastSwingWasJump: boolean;
  activeSwingIsRiposte: boolean;
  activeSwingIsJump: boolean;
  visualComboStep: 0 | 1 | 2;
  comboResetTimer: number;
  catapultFlightAge: number;
  wasCatapultLaunch: boolean;
  barrelTumbleAngleX: number;
  barrelTumbleAngleZ: number;
  barrelRecoverTimer: number;
  fidgetCooldown: number;
  fidgetTimer: number;
  fidgetDur: number;
  deathTimer: number;
  deathDir: number;
  deathFwd: number;
  deathRight: number;
  deathMode: 'back' | 'front' | 'left' | 'right';
  idleSeed: number;
}

// Timing & physics references matching config.ts (zero extra import coupling)
const DEATH_FALL_DUR = 0.48;
const DEATH_LINGER_DUR = 0.49;
const DEATH_SINK_DUR = 0.40;
const DEATH_TOTAL_DUR = DEATH_FALL_DUR + DEATH_LINGER_DUR + DEATH_SINK_DUR;

const BALLISTA_RELOAD_REF = 1.85;
const CATAPULT_AIR_CTRL_THRESHOLD = 3.8; // catapult = 4.5, barrel = 2.6 or 0
const COMBO_WINDOW_MELEE = 1.18;
const COMBO_WINDOW_MAGE = 1.28;
const SWING_TAIL_DUR = 0.20;
const RIPOSTE_WINDOW = 0.48;
const RECOIL_DUR = 0.16;
const BLOCK_IMPACT_DUR = 0.16;
const SPEAR_PICKUP_DUR = 0.28;
const ROLL_DUR = 0.38;
const BARREL_RECOVER_DUR = 0.36;
const LAND_MIN_VY = 2.8; // avoids micro-hop squats on stairs (matches audio land threshold ~3.0)
const TELEPORT_DIST_SQ = 16.0; // > 4 m single-step jump resets finite-difference vel
const TELEPORT_DY = 3.5;

const BOW_HALF_H = 0.54;
const BOW_REST_Y = 0.16;
const BOW_ARROW_HALF = 0.44;
const TWO_PI = Math.PI * 2;

const _colRed = new THREE.Color('#ff3333');
const _colBlue = new THREE.Color('#93c5fd');
const _colGold = new THREE.Color('#fbbf24');
const _colFreeze = new THREE.Color('#7dd3fc');
const _colChill = new THREE.Color('#38bdf8');
const _colWhite = new THREE.Color('#e0f2fe');
const _colCyan = new THREE.Color('#22d3ee');

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function easeOutCubic(t: number): number {
  const f = 1 - clamp01(t);
  return 1 - f * f * f;
}

function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function easeOutBack(t: number): number {
  const x = clamp01(t);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

function easeOutBounceCollapse(t: number): number {
  const x = clamp01(t);
  if (x < 0.78) {
    const k = x / 0.78;
    return k * k;
  }
  const b = (x - 0.78) / 0.22;
  return 1.0 - Math.sin(b * Math.PI) * 0.085;
}

function wrapAngle(a: number): number {
  let r = (a + Math.PI) % TWO_PI;
  if (r < 0) r += TWO_PI;
  return r - Math.PI;
}

function damp(cur: number, target: number, lambda: number, dt: number): number {
  if (dt <= 0) return cur;
  return cur + (target - cur) * (1 - Math.exp(-lambda * dt));
}

function toLocalXZ(wx: number, wz: number, yaw: number): [number, number] {
  // Simulation facing is (-sin(yaw), -cos(yaw)); right is (cos(yaw), -sin(yaw))
  const s = Math.sin(yaw);
  const c = Math.cos(yaw);
  return [wx * -s + wz * -c, wx * c + wz * -s];
}

function nextFidgetCooldown(seed: number, phaseTick: number): number {
  const h = Math.sin(seed * 17.31 + phaseTick * 9.73) * 0.5 + 0.5;
  return 4.2 + h * 3.8;
}

export function createCharacterAnimState(u: Unit): CharacterAnimState {
  const seed = (u.id * 0.91) % 6.28;
  return {
    phase: (u.id * 1.73) % TWO_PI,
    ladderPhase: (u.id * 1.19) % TWO_PI,
    prevX: u.x,
    prevY: u.y,
    prevZ: u.z,
    prevYaw: u.yaw,
    vx: 0,
    vy: 0,
    vz: 0,
    localFwdVel: 0,
    localRightVel: 0,
    prevSpeed: u.speedNorm,
    smoothFwd: 0,
    smoothRight: 0,
    smoothVy: 0,
    smoothSlope: 0,
    yawRate: 0,
    smoothAccel: 0,
    prevAlive: u.alive,
    prevGrounded: u.wasGrounded,
    prevHasSpear: u.hasSpear,
    prevAttackTimer: u.attackTimer,
    prevSwingTimer: u.swingTimer,
    prevSpecialCooldown: u.specialCooldown,
    prevHitFlash: u.hitFlashTimer,
    prevBlockFlash: u.blockFlashTimer,
    prevLaunchTimer: u.launchTimer,
    prevOnLadder: u.onLadderId !== null,
    prevOnBallista: u.occupiedBallistaId !== null,
    prevStunTimer: u.stunTimer,
    prevDashTimer: u.dashTimer,
    landTimer: 0,
    landDur: 0.22,
    landIntensity: 0,
    landOneKnee: false,
    rollTimer: 0,
    rollDur: ROLL_DUR,
    stopTimer: 0,
    recoilTimer: 0,
    recoilSide: 1,
    recoilFwd: 1,
    blockImpactTimer: 0,
    lastBlockHitAge: 99,
    stunElapsed: 0,
    throwTimer: 0,
    throwDur: 0.36,
    spearPickupTimer: 0,
    spearPickupDur: SPEAR_PICKUP_DUR,
    shotTimer: 0,
    shotDur: 0.36,
    shotAge: 99,
    frostTimer: 0,
    frostDur: 0.48,
    volleyFlourish: 0,
    ballistaRecoilTimer: 0,
    ballistaReloadTimer: 0,
    swingTailTimer: 0,
    swingTailDur: SWING_TAIL_DUR,
    lastSwingStep: 0,
    lastSwingWasRiposte: false,
    lastSwingWasJump: false,
    activeSwingIsRiposte: false,
    activeSwingIsJump: false,
    visualComboStep: 0,
    comboResetTimer: 0,
    catapultFlightAge: 0,
    wasCatapultLaunch: false,
    barrelTumbleAngleX: 0,
    barrelTumbleAngleZ: 0,
    barrelRecoverTimer: 0,
    fidgetCooldown: nextFidgetCooldown(seed, 1),
    fidgetTimer: 0,
    fidgetDur: 0.72,
    deathTimer: 0,
    deathDir: u.id % 2 === 0 ? 1 : -1,
    deathFwd: -1,
    deathRight: 0,
    deathMode: 'back',
    idleSeed: seed,
  };
}

export function resetCharacterAnimState(anim: CharacterAnimState, u: Unit) {
  anim.prevX = u.x;
  anim.prevY = u.y;
  anim.prevZ = u.z;
  anim.prevYaw = u.yaw;
  anim.vx = 0;
  anim.vy = 0;
  anim.vz = 0;
  anim.localFwdVel = 0;
  anim.localRightVel = 0;
  anim.prevSpeed = u.speedNorm;
  anim.smoothFwd = 0;
  anim.smoothRight = 0;
  anim.smoothVy = 0;
  anim.smoothSlope = 0;
  anim.yawRate = 0;
  anim.smoothAccel = 0;
  anim.prevAlive = u.alive;
  anim.prevGrounded = u.wasGrounded;
  anim.prevHasSpear = u.hasSpear;
  anim.prevAttackTimer = u.attackTimer;
  anim.prevSwingTimer = u.swingTimer;
  anim.prevSpecialCooldown = u.specialCooldown;
  anim.prevHitFlash = u.hitFlashTimer;
  anim.prevBlockFlash = u.blockFlashTimer;
  anim.prevLaunchTimer = u.launchTimer;
  anim.prevOnLadder = u.onLadderId !== null;
  anim.prevOnBallista = u.occupiedBallistaId !== null;
  anim.prevStunTimer = u.stunTimer;
  anim.prevDashTimer = u.dashTimer;
  anim.landTimer = 0;
  anim.landIntensity = 0;
  anim.landOneKnee = false;
  anim.rollTimer = 0;
  anim.stopTimer = 0;
  anim.recoilTimer = 0;
  anim.blockImpactTimer = 0;
  anim.lastBlockHitAge = 99;
  anim.stunElapsed = 0;
  anim.throwTimer = 0;
  anim.spearPickupTimer = 0;
  anim.shotTimer = 0;
  anim.shotAge = 99;
  anim.frostTimer = 0;
  anim.volleyFlourish = 0;
  anim.ballistaRecoilTimer = 0;
  anim.ballistaReloadTimer = 0;
  anim.swingTailTimer = 0;
  anim.activeSwingIsRiposte = false;
  anim.activeSwingIsJump = false;
  anim.lastSwingWasRiposte = false;
  anim.lastSwingWasJump = false;
  anim.visualComboStep = 0;
  anim.comboResetTimer = 0;
  anim.catapultFlightAge = 0;
  anim.wasCatapultLaunch = false;
  anim.barrelTumbleAngleX = 0;
  anim.barrelTumbleAngleZ = 0;
  anim.barrelRecoverTimer = 0;
  anim.fidgetCooldown = nextFidgetCooldown(anim.idleSeed, 1);
  anim.fidgetTimer = 0;
  anim.deathTimer = 0;
}

function updateBowString(rig: CharacterRig, drawAmt: number, twangOffset = 0) {
  if (!rig.bowStringUpper || !rig.bowStringLower || !rig.nockedArrow) return;
  const basePull = clamp01(drawAmt) * 0.36;
  const pull = clamp(basePull + twangOffset, -0.075, 0.44);
  const len = Math.hypot(BOW_HALF_H, pull);
  const ang = Math.atan2(pull, BOW_HALF_H);

  rig.bowStringUpper.position.set(0, BOW_REST_Y + pull * 0.5, -BOW_HALF_H * 0.5);
  rig.bowStringUpper.scale.set(1, 1, len);
  rig.bowStringUpper.rotation.x = -ang;

  rig.bowStringLower.position.set(0, BOW_REST_Y + pull * 0.5, BOW_HALF_H * 0.5);
  rig.bowStringLower.scale.set(1, 1, len);
  rig.bowStringLower.rotation.x = ang;

  rig.nockedArrow.position.set(0, BOW_REST_Y + basePull - BOW_ARROW_HALF, 0);
}

function setRootDefault(rig: CharacterRig) {
  rig.root.position.set(0, 0, 0);
  rig.root.rotation.set(0, 0, 0);
  rig.root.scale.set(1, 1, 1);
  rig.hips.scale.set(1, 1, 1);
}

function resetRigAfterRespawn(rig: CharacterRig) {
  setRootDefault(rig);
  rig.hips.position.set(0, rig.baseHipsY, 0);
  rig.hips.rotation.set(0, 0, 0);
  rig.spine.rotation.set(0, 0, 0);
  rig.headPivot.rotation.set(0, 0, 0);
  rig.leftLeg.rotation.set(0, 0, 0);
  rig.rightLeg.rotation.set(0, 0, 0);
  if (rig.capePivot) rig.capePivot.rotation.set(0, 0, 0);
  if (rig.frontSkirtPivot) rig.frontSkirtPivot.rotation.set(0, 0, 0);
  if (rig.backSkirtPivot) rig.backSkirtPivot.rotation.set(0, 0, 0);
  rig.leftItemMount.rotation.set(rig.baseMountL[0], rig.baseMountL[1], rig.baseMountL[2]);
  rig.rightItemMount.rotation.set(rig.baseMountR[0], rig.baseMountR[1], rig.baseMountR[2]);
}

export function updateCharacterAnimation(
  rig: CharacterRig,
  anim: CharacterAnimState,
  u: Unit,
  simTime: number,
  simDt: number,
  renderDt: number,
  isMenu: boolean,
  isFar: boolean
): boolean {
  // --- DEATH TRANSITION & DIRECTIONAL COLLAPSE ---
  if (!u.alive) {
    if (anim.prevAlive) {
      anim.prevAlive = false;
      anim.deathTimer = 0;
      anim.throwTimer = 0;
      anim.spearPickupTimer = 0;
      anim.shotTimer = 0;
      anim.frostTimer = 0;
      anim.rollTimer = 0;
      anim.barrelRecoverTimer = 0;
      anim.swingTailTimer = 0;
      anim.ballistaRecoilTimer = 0;
      anim.ballistaReloadTimer = 0;
      rig.teamMat.emissive.copy(_colRed);
      rig.teamMat.emissiveIntensity = 0.72;

      // Wrap any mid-spin/roll angles before collapsing so hips settle cleanly
      rig.hips.rotation.x = wrapAngle(rig.hips.rotation.x);
      rig.hips.rotation.y = wrapAngle(rig.hips.rotation.y);
      rig.hips.rotation.z = wrapAngle(rig.hips.rotation.z);

      const hasKb = Math.abs(u.kbX) + Math.abs(u.kbZ) > 0.35;
      const hasLaunch = Math.abs(u.launchVx) + Math.abs(u.launchVz) > 0.35;
      const impX = hasKb ? u.kbX : hasLaunch ? u.launchVx : anim.vx;
      const impZ = hasKb ? u.kbZ : hasLaunch ? u.launchVz : anim.vz;
      const [lFwd, lRight] = toLocalXZ(impX, impZ, u.yaw);
      const mag = Math.hypot(lFwd, lRight);
      if (mag > 0.6) {
        anim.deathFwd = lFwd / mag;
        anim.deathRight = lRight / mag;
      } else {
        anim.deathFwd = anim.deathDir > 0 ? -0.9 : 0.9;
        anim.deathRight = anim.deathDir * 0.35;
      }
      if (Math.abs(anim.deathRight) > Math.abs(anim.deathFwd) * 1.15) {
        anim.deathMode = anim.deathRight >= 0 ? 'right' : 'left';
      } else {
        anim.deathMode = anim.deathFwd >= 0 ? 'front' : 'back';
      }
    }

    if (rig.barrierMesh) rig.barrierMesh.visible = false;
    if (rig.slashArc) rig.slashArc.visible = false;
    if (rig.playerRing) rig.playerRing.visible = false;
    rig.stunRing.visible = false;
    rig.iceCageMesh.visible = false;

    anim.deathTimer += renderDt;
    if (anim.deathTimer >= DEATH_TOTAL_DUR) {
      return false;
    }

    const rawFall = clamp01(anim.deathTimer / DEATH_FALL_DUR);
    const fallT = easeOutBounceCollapse(rawFall);
    const sinkT =
      anim.deathTimer > DEATH_FALL_DUR + DEATH_LINGER_DUR
        ? clamp01((anim.deathTimer - DEATH_FALL_DUR - DEATH_LINGER_DUR) / DEATH_SINK_DUR)
        : 0;
    const kneel = Math.sin(clamp01(rawFall / 0.45) * Math.PI) * 0.25;

    // Settle hips cleanly out of any mid-roll/spin pose
    rig.hips.position.x = damp(rig.hips.position.x, 0, 18, renderDt);
    rig.hips.position.y = damp(rig.hips.position.y, rig.baseHipsY - kneel * 0.35, 18, renderDt);
    rig.hips.position.z = damp(rig.hips.position.z, 0, 18, renderDt);
    rig.hips.rotation.x = damp(rig.hips.rotation.x, 0, 20, renderDt);
    rig.hips.rotation.y = damp(rig.hips.rotation.y, 0, 20, renderDt);
    rig.hips.rotation.z = damp(rig.hips.rotation.z, 0, 20, renderDt);
    rig.hips.scale.set(1, 1, 1);

    let rootRx = 0;
    let rootRy = 0;
    let rootRz = 0;
    let rootX = 0;
    let rootY = 0;
    let rootZ = 0;

    if (anim.deathMode === 'back') {
      // +Rx tips +Y toward +Z (backward onto back)
      rootRx = fallT * 1.50;
      rootRz = fallT * anim.deathDir * 0.18;
      rootRy = fallT * anim.deathDir * 0.22;
      rootY = fallT * 0.14 - sinkT * 0.52;
      rootZ = fallT * 0.22;
      rig.spine.rotation.set(fallT * 0.16, 0, 0);
      rig.headPivot.rotation.set(fallT * 0.24, fallT * anim.deathDir * 0.35, 0);
      rig.leftArm.rotation.set(fallT * 0.92, 0, -fallT * 1.15);
      rig.rightArm.rotation.set(fallT * 0.72, 0, fallT * 1.28);
      rig.leftElbow.rotation.set(0.35 + fallT * 0.25, 0, 0);
      rig.rightElbow.rotation.set(0.28 + fallT * 0.18, 0, 0);
      rig.leftLeg.rotation.set(-fallT * 0.12 + kneel * 0.9, 0, -0.18);
      rig.rightLeg.rotation.set(fallT * 0.22, 0, 0.16);
      rig.leftKnee.rotation.set(-0.22 - kneel * 1.6, 0, 0);
      rig.rightKnee.rotation.set(-0.38 - fallT * 0.18, 0, 0);
    } else if (anim.deathMode === 'front') {
      // Knee buckle then faceplant forward (-Rx tips +Y toward -Z)
      const faceT = easeOutCubic(clamp01((rawFall - 0.18) / 0.82));
      rootRx = -faceT * 1.52;
      rootRz = faceT * anim.deathDir * 0.14;
      rootRy = faceT * anim.deathDir * 0.16;
      rootY = faceT * 0.15 - sinkT * 0.52;
      rootZ = -faceT * 0.20;
      rig.spine.rotation.set(-kneel * 1.4 - faceT * 0.08, 0, 0);
      rig.headPivot.rotation.set(-faceT * 0.15, faceT * anim.deathDir * 0.65, 0);
      rig.leftArm.rotation.set(faceT * 1.45, 0, -fallT * 0.85);
      rig.rightArm.rotation.set(faceT * 0.55, 0, fallT * 0.98);
      rig.leftElbow.rotation.set(0.55 + faceT * 0.45, 0, 0);
      rig.rightElbow.rotation.set(0.40 + faceT * 0.25, 0, 0);
      rig.leftLeg.rotation.set(kneel * 1.1 - faceT * 0.10, 0, -0.15);
      rig.rightLeg.rotation.set(-faceT * 0.26, 0, 0.18);
      rig.leftKnee.rotation.set(-kneel * 1.8 - 0.22, 0, 0);
      rig.rightKnee.rotation.set(-0.32 - faceT * 0.22, 0, 0);
    } else {
      // Left (-X => +Rz) or right (+X => -Rz) side collapse
      const s = anim.deathMode === 'right' ? 1 : -1;
      rootRz = -s * fallT * 1.46;
      rootRy = s * fallT * 0.42;
      rootRx = fallT * 0.18;
      rootX = s * fallT * 0.14;
      rootY = fallT * 0.16 - sinkT * 0.52;
      rig.spine.rotation.set(0.08 * fallT, -s * fallT * 0.25, -s * fallT * 0.12);
      rig.headPivot.rotation.set(0.12 * fallT, s * fallT * 0.40, s * fallT * 0.22);
      rig.leftArm.rotation.set(fallT * 0.52, 0, -fallT * (s > 0 ? 1.10 : 0.42));
      rig.rightArm.rotation.set(fallT * 0.72, 0, fallT * (s > 0 ? 0.38 : 1.18));
      rig.leftElbow.rotation.set(0.42 + fallT * 0.3, 0, 0);
      rig.rightElbow.rotation.set(0.35 + fallT * 0.3, 0, 0);
      rig.leftLeg.rotation.set(fallT * 0.26, 0, -0.12);
      rig.rightLeg.rotation.set(-fallT * 0.16, 0, 0.12);
      rig.leftKnee.rotation.set(-0.35 - fallT * 0.35, 0, 0);
      rig.rightKnee.rotation.set(-0.22 - fallT * 0.25, 0, 0);
    }

    rig.root.rotation.set(rootRx, rootRy, rootRz);
    rig.root.position.set(rootX, rootY, rootZ);
    rig.root.scale.setScalar(Math.max(0.01, 1 - sinkT * 0.25));
    if (rig.capePivot) {
      rig.capePivot.rotation.x = damp(rig.capePivot.rotation.x, -fallT * 0.18, 12, renderDt);
      rig.capePivot.rotation.z = damp(rig.capePivot.rotation.z, 0, 12, renderDt);
    }
    rig.teamMat.emissiveIntensity = Math.max(0, 0.72 * (1 - anim.deathTimer / 0.28));
    return true;
  }

  // --- HANDLE RESPAWN ---
  if (!anim.prevAlive) {
    resetCharacterAnimState(anim, u);
    resetRigAfterRespawn(rig);
  }

  setRootDefault(rig);

  const onLadder = !isMenu && u.onLadderId !== null;
  const onBallista = !isMenu && u.occupiedBallistaId !== null;
  const isLaunched = !isMenu && u.launchTimer > 0;
  const isCatapultFlight = isLaunched && u.launchAirControl >= CATAPULT_AIR_CTRL_THRESHOLD;
  const isBarrelFlight = isLaunched && !isCatapultFlight;

  // --- DETECT SIMULATION EVENTS & KINEMATICS ---
  if (!isMenu && simDt > 0) {
    const safeDt = Math.max(0.008, simDt);
    const dx = u.x - anim.prevX;
    const dy = u.y - anim.prevY;
    const dz = u.z - anim.prevZ;
    const distSq = dx * dx + dz * dz;
    const isTeleport = !isLaunched && (distSq > TELEPORT_DIST_SQ || Math.abs(dy) > TELEPORT_DY);

    if (isTeleport) {
      anim.vx = 0;
      anim.vy = 0;
      anim.vz = 0;
      anim.localFwdVel = 0;
      anim.localRightVel = 0;
      anim.yawRate = 0;
      anim.smoothAccel = 0;
    } else {
      anim.vx = dx / safeDt;
      anim.vy = dy / safeDt;
      anim.vz = dz / safeDt;
      const [lf, lr] = toLocalXZ(anim.vx, anim.vz, u.yaw);
      anim.localFwdVel = lf;
      anim.localRightVel = lr;
      const dYaw = wrapAngle(u.yaw - anim.prevYaw);
      anim.yawRate = damp(anim.yawRate, clamp(dYaw / safeDt, -9, 9), 12, simDt);
      const rawAccel = (u.speedNorm - anim.prevSpeed) / safeDt;
      anim.smoothAccel = damp(anim.smoothAccel, clamp(rawAccel, -28, 28), 10, simDt);
    }

    anim.prevX = u.x;
    anim.prevY = u.y;
    anim.prevZ = u.z;
    anim.prevYaw = u.yaw;
    anim.prevSpeed = u.speedNorm;

    anim.smoothFwd = damp(anim.smoothFwd, anim.localFwdVel, 14, simDt);
    anim.smoothRight = damp(anim.smoothRight, anim.localRightVel, 14, simDt);
    anim.smoothVy = damp(anim.smoothVy, anim.vy, 14, simDt);

    // Terrain/stair slope estimation when grounded and moving
    const horizSpd = Math.hypot(anim.smoothFwd, anim.smoothRight);
    const rawSlope =
      u.wasGrounded && !onLadder && !onBallista && horizSpd > 0.65
        ? clamp(anim.smoothVy / Math.max(1.8, horizSpd), -1.0, 1.0)
        : 0;
    anim.smoothSlope = damp(anim.smoothSlope, rawSlope, 9, simDt);

    // Sharp deceleration brake crouch
    if (
      u.wasGrounded &&
      !onLadder &&
      !onBallista &&
      anim.smoothAccel < -14 &&
      u.speedNorm < 2.2 &&
      anim.stopTimer <= 0
    ) {
      anim.stopTimer = 0.22;
    }

    // Track catapult flight vs barrel blast flight
    if (isCatapultFlight) {
      anim.catapultFlightAge += simDt;
      anim.wasCatapultLaunch = true;
    } else if (!isLaunched && anim.prevLaunchTimer > 0) {
      if (anim.wasCatapultLaunch) {
        const horiz = Math.hypot(anim.localFwdVel, anim.localRightVel);
        if (horiz > 3.2 && anim.localFwdVel > 2.0) {
          anim.rollDur = ROLL_DUR;
          anim.rollTimer = ROLL_DUR;
        } else {
          anim.landDur = 0.34;
          anim.landTimer = 0.34;
          anim.landIntensity = 1.0;
          anim.landOneKnee = true;
        }
        anim.wasCatapultLaunch = false;
      } else {
        anim.barrelRecoverTimer = BARREL_RECOVER_DUR;
      }
      anim.catapultFlightAge = 0;
    } else if (!isLaunched) {
      anim.catapultFlightAge = 0;
    }

    // Barrel airborne tumble integration
    if (isBarrelFlight) {
      const [lf, lr] = toLocalXZ(u.launchVx, u.launchVz, u.yaw);
      const tumbleSpdX = (lf >= 0 ? -1 : 1) * (6.2 + (u.id % 3) * 1.4);
      const tumbleSpdZ = (lr >= 0 ? -1 : 1) * (4.4 + ((u.id + 1) % 3) * 1.1);
      anim.barrelTumbleAngleX += tumbleSpdX * simDt;
      anim.barrelTumbleAngleZ += tumbleSpdZ * simDt;
    } else {
      anim.barrelTumbleAngleX = wrapAngle(anim.barrelTumbleAngleX);
      anim.barrelTumbleAngleZ = wrapAngle(anim.barrelTumbleAngleZ);
    }

    // Grounded jump/drop landing absorption (ignores tiny stair micro-hops)
    if (
      !anim.prevGrounded &&
      u.wasGrounded &&
      !onLadder &&
      !onBallista &&
      anim.prevLaunchTimer <= 0 &&
      Math.abs(anim.vy) > LAND_MIN_VY
    ) {
      const impact = clamp01(Math.abs(anim.vy) / 11.5);
      if (anim.rollTimer <= 0 && anim.barrelRecoverTimer <= 0) {
        anim.landIntensity = Math.max(0.28, impact);
        anim.landOneKnee = Math.abs(anim.vy) > 9.2;
        anim.landDur = anim.landOneKnee ? 0.32 : 0.20;
        anim.landTimer = anim.landDur;
      }
    }
    anim.prevGrounded = u.wasGrounded;
    anim.prevLaunchTimer = u.launchTimer;

    // Directional hit recoil
    if (u.hitFlashTimer > anim.prevHitFlash + 0.04) {
      anim.recoilTimer = RECOIL_DUR;
      const [kFwd, kRight] = toLocalXZ(u.kbX, u.kbZ, u.yaw);
      if (Math.hypot(kFwd, kRight) > 0.35) {
        anim.recoilSide = kRight >= 0 ? 1 : -1;
        anim.recoilFwd = kFwd >= 0 ? 1 : -1;
      } else {
        anim.recoilSide = -anim.recoilSide;
        anim.recoilFwd = 1;
      }
    }
    anim.prevHitFlash = u.hitFlashTimer;

    // Block impact absorption & riposte window
    if (u.blockFlashTimer > anim.prevBlockFlash + 0.03) {
      anim.blockImpactTimer = BLOCK_IMPACT_DUR;
      anim.lastBlockHitAge = 0;
    } else {
      anim.lastBlockHitAge = Math.min(99, anim.lastBlockHitAge + simDt);
    }
    anim.prevBlockFlash = u.blockFlashTimer;

    // Guard break / stun phase tracking
    if (u.stunTimer > 0) {
      if (anim.prevStunTimer <= 0 || u.stunTimer > anim.prevStunTimer + 0.2) {
        anim.stunElapsed = 0;
      } else {
        anim.stunElapsed += simDt;
      }
    } else {
      anim.stunElapsed = 0;
    }
    anim.prevStunTimer = u.stunTimer;

    // Spear throw & retrieve
    if (u.role === 'spearman') {
      if (anim.prevHasSpear && !u.hasSpear) {
        anim.throwDur = 0.36;
        anim.throwTimer = anim.throwDur;
        anim.swingTailTimer = 0;
      } else if (!anim.prevHasSpear && u.hasSpear) {
        anim.spearPickupDur = SPEAR_PICKUP_DUR;
        anim.spearPickupTimer = anim.spearPickupDur;
      }
    }
    anim.prevHasSpear = u.hasSpear;

    // Detect fresh swing / ballista shot
    const swingStarted = u.swingTimer > anim.prevSwingTimer + 0.04;
    if (onBallista) {
      if (swingStarted) {
        anim.ballistaRecoilTimer = 0.26;
        anim.ballistaReloadTimer = BALLISTA_RELOAD_REF;
      }
      if (!anim.prevOnBallista) {
        anim.ballistaRecoilTimer = 0;
      }
    } else {
      if (anim.prevOnBallista) {
        anim.ballistaRecoilTimer = 0;
        anim.ballistaReloadTimer = 0;
      }
      if (swingStarted && u.role !== 'archer') {
        const windowDur = u.role === 'mage' ? COMBO_WINDOW_MAGE : COMBO_WINDOW_MELEE;
        if (anim.comboResetTimer > 0) {
          anim.visualComboStep = ((anim.visualComboStep + 1) % 3) as 0 | 1 | 2;
        } else {
          anim.visualComboStep = 0;
        }
        anim.comboResetTimer = windowDur;
        anim.swingTailTimer = 0;
        anim.activeSwingIsRiposte =
          u.role === 'knight' && anim.lastBlockHitAge < RIPOSTE_WINDOW && u.wasGrounded;
        anim.activeSwingIsJump =
          u.role === 'knight' && !u.wasGrounded && !onLadder && !anim.activeSwingIsRiposte;
        if (anim.activeSwingIsRiposte) {
          anim.lastBlockHitAge = 99;
        }
      } else if (
        anim.prevSwingTimer > 0 &&
        u.swingTimer <= 0 &&
        !anim.prevOnBallista &&
        u.role !== 'archer'
      ) {
        anim.swingTailDur = SWING_TAIL_DUR;
        anim.swingTailTimer = SWING_TAIL_DUR;
        anim.lastSwingStep = anim.visualComboStep;
        anim.lastSwingWasRiposte = anim.activeSwingIsRiposte;
        anim.lastSwingWasJump = anim.activeSwingIsJump;
        anim.activeSwingIsRiposte = false;
        anim.activeSwingIsJump = false;
      }
    }
    anim.prevSwingTimer = u.swingTimer;
    anim.prevOnLadder = onLadder;
    anim.prevOnBallista = onBallista;

    // Archer & Mage triggers
    if (u.role === 'archer') {
      if (u.attackTimer > anim.prevAttackTimer + 0.05) {
        anim.shotDur = u.specialActiveTimer > 0 ? 0.25 : 0.42;
        anim.shotTimer = anim.shotDur;
        anim.shotAge = 0;
        anim.visualComboStep = ((anim.visualComboStep + 1) % 3) as 0 | 1 | 2;
      }
      if (u.specialCooldown > anim.prevSpecialCooldown + 1.0) {
        anim.volleyFlourish = 0.34;
      }
    } else if (u.role === 'mage') {
      if (u.specialCooldown > anim.prevSpecialCooldown + 1.0) {
        anim.frostDur = 0.48;
        anim.frostTimer = anim.frostDur;
        anim.swingTailTimer = 0;
      }
    }
    anim.prevAttackTimer = u.attackTimer;
    anim.prevSpecialCooldown = u.specialCooldown;

    // Dash takeoff clears tail/fidget
    if (u.dashTimer > 0 && anim.prevDashTimer <= 0) {
      anim.swingTailTimer = 0;
      anim.fidgetTimer = 0;
    }
    anim.prevDashTimer = u.dashTimer;

    // Decrement timers (paused cleanly during hitstop when simDt === 0)
    if (anim.comboResetTimer > 0) anim.comboResetTimer = Math.max(0, anim.comboResetTimer - simDt);
    if (anim.swingTailTimer > 0) anim.swingTailTimer = Math.max(0, anim.swingTailTimer - simDt);
    if (anim.throwTimer > 0) anim.throwTimer = Math.max(0, anim.throwTimer - simDt);
    if (anim.spearPickupTimer > 0) anim.spearPickupTimer = Math.max(0, anim.spearPickupTimer - simDt);
    if (anim.shotTimer > 0) anim.shotTimer = Math.max(0, anim.shotTimer - simDt);
    anim.shotAge = Math.min(99, anim.shotAge + simDt);
    if (anim.frostTimer > 0) anim.frostTimer = Math.max(0, anim.frostTimer - simDt);
    if (anim.volleyFlourish > 0) anim.volleyFlourish = Math.max(0, anim.volleyFlourish - simDt);
    if (anim.ballistaRecoilTimer > 0) anim.ballistaRecoilTimer = Math.max(0, anim.ballistaRecoilTimer - simDt);
    if (anim.ballistaReloadTimer > 0) anim.ballistaReloadTimer = Math.max(0, anim.ballistaReloadTimer - simDt);
    if (anim.recoilTimer > 0) anim.recoilTimer = Math.max(0, anim.recoilTimer - simDt);
    if (anim.blockImpactTimer > 0) anim.blockImpactTimer = Math.max(0, anim.blockImpactTimer - simDt);
    if (anim.landTimer > 0) anim.landTimer = Math.max(0, anim.landTimer - simDt);
    if (anim.rollTimer > 0) anim.rollTimer = Math.max(0, anim.rollTimer - simDt);
    if (anim.barrelRecoverTimer > 0) anim.barrelRecoverTimer = Math.max(0, anim.barrelRecoverTimer - simDt);
    if (anim.stopTimer > 0) anim.stopTimer = Math.max(0, anim.stopTimer - simDt);
  } else if (isMenu) {
    anim.prevX = u.x;
    anim.prevY = u.y;
    anim.prevZ = u.z;
    anim.prevYaw = u.yaw;
    anim.smoothFwd = 0;
    anim.smoothRight = 0;
    anim.smoothSlope = 0;
    anim.yawRate = 0;
  }

  // --- STATUS VISUAL FX ---
  if (rig.playerRing) {
    rig.playerRing.visible = !isMenu;
  }
  if (rig.spearMesh) {
    rig.spearMesh.visible = u.role === 'spearman' && u.hasSpear && !onBallista;
  }
  rig.iceCageMesh.visible = u.freezeTimer > 0;
  rig.stunRing.visible = u.stunTimer > 0 && u.freezeTimer <= 0;

  if (u.hitFlashTimer > 0) {
    rig.teamMat.emissive.copy(_colRed);
    rig.teamMat.emissiveIntensity = 0.85;
  } else if (u.blockFlashTimer > 0) {
    rig.teamMat.emissive.copy(_colBlue);
    rig.teamMat.emissiveIntensity = 0.68;
  } else if (u.dashTimer > 0) {
    rig.teamMat.emissive.copy(_colGold);
    rig.teamMat.emissiveIntensity = 0.44;
  } else if (u.freezeTimer > 0) {
    rig.teamMat.emissive.copy(_colFreeze);
    rig.teamMat.emissiveIntensity = 0.58;
  } else if (u.chillTimer > 0) {
    rig.teamMat.emissive.copy(_colChill);
    rig.teamMat.emissiveIntensity = 0.24;
  } else if (u.carrierSpeedBoostTimer > 0 && !isFar) {
    rig.teamMat.emissive.copy(_colGold);
    rig.teamMat.emissiveIntensity = 0.14 + Math.sin(simTime * 12) * 0.06;
  } else {
    rig.teamMat.emissiveIntensity = 0;
  }

  // Frozen: hard-stop limbs like an ice statue
  if (u.freezeTimer > 0) {
    if (rig.barrierMesh) rig.barrierMesh.visible = false;
    if (rig.slashArc) rig.slashArc.visible = false;
    if (rig.crystalMat) {
      rig.crystalMat.emissive.copy(_colFreeze);
      rig.crystalMat.emissiveIntensity = 0.40;
    }
    return true;
  }

  // --- LOCOMOTION METRICS & PHASE ---
  const moveSpd = isMenu ? 0 : u.speedNorm;
  const runAmt = clamp01((moveSpd - 0.25) / 6.5);
  const sprintBoost = u.carrierSpeedBoostTimer > 0 ? 1.18 : 1.0;
  const slopeUp = clamp01(anim.smoothSlope / 0.42);
  const slopeDown = clamp01(-anim.smoothSlope / 0.42);

  const velMag = Math.hypot(anim.smoothFwd, anim.smoothRight);
  const moveDirFwd = velMag > 0.35 ? anim.smoothFwd / velMag : 1;
  const moveDirRight = velMag > 0.35 ? anim.smoothRight / velMag : 0;
  const backwardAmt = clamp01(-moveDirFwd) * runAmt;
  const strafeAmt = clamp01(Math.abs(moveDirRight)) * runAmt;
  const strafeSign = moveDirRight >= 0 ? 1 : -1;

  const dashFreqBonus = u.dashTimer > 0 ? 1.28 : 1.0;
  const slopeFreqMult = 1 - slopeUp * 0.16 + slopeDown * 0.14;
  const stepFreq = (2.4 + runAmt * 8.1) * sprintBoost * dashFreqBonus * slopeFreqMult;
  const phaseSign = moveDirFwd < -0.35 ? -1 : 1;
  const stepDt = isMenu ? renderDt : simDt;
  anim.phase += stepDt * stepFreq * phaseSign;

  if (onLadder) {
    const climbDir = Math.abs(anim.vy) > 0.25 ? (anim.vy > 0 ? 1 : -1) : 0;
    anim.ladderPhase += stepDt * (climbDir > 0 ? 7.6 : climbDir < 0 ? 3.2 : 0);
  }

  const tCycle = anim.phase;
  const breath = isFar ? 0 : Math.sin(simTime * 2.4 + anim.idleSeed);
  const isActionBusy =
    u.swingTimer > 0 ||
    anim.swingTailTimer > 0 ||
    u.isBlocking ||
    u.stunTimer > 0 ||
    u.dashTimer > 0 ||
    anim.throwTimer > 0 ||
    anim.shotTimer > 0 ||
    anim.frostTimer > 0 ||
    onLadder ||
    onBallista ||
    isLaunched ||
    anim.rollTimer > 0;
  const groundedStand =
    (isMenu || u.wasGrounded) && runAmt <= 0.05 && !onLadder && !onBallista && !isLaunched;

  // Periodic subtle idle fidget (close units only)
  if (!isFar && groundedStand && !isActionBusy) {
    if (anim.fidgetTimer > 0) {
      anim.fidgetTimer = Math.max(0, anim.fidgetTimer - renderDt);
    } else {
      anim.fidgetCooldown -= renderDt;
      if (anim.fidgetCooldown <= 0) {
        anim.fidgetDur = u.role === 'archer' ? 0.85 : 0.72;
        anim.fidgetTimer = anim.fidgetDur;
        anim.fidgetCooldown = nextFidgetCooldown(anim.idleSeed, simTime);
      }
    }
  } else {
    anim.fidgetTimer = 0;
  }
  const fidgetSin = anim.fidgetTimer > 0 ? Math.sin((anim.fidgetTimer / anim.fidgetDur) * Math.PI) : 0;

  // --- TARGET JOINT STATE ---
  let hipsX = 0;
  let hipsY = rig.baseHipsY + breath * 0.014;
  let hipsZ = 0;
  let hipsRx = 0;
  let hipsRy = 0;
  let hipsRz = 0;

  let spineRx = -0.04;
  let spineRy = 0;
  let spineRz = 0;
  let headRx = 0;
  let headRy = 0;
  let headRz = 0;

  let lArmRx = 0.12;
  let lArmRy = 0;
  let lArmRz = -0.14;
  let lElbRx = 0.32;

  let rArmRx = 0.14;
  let rArmRy = 0;
  let rArmRz = 0.14;
  let rElbRx = 0.35;

  let lLegRx = 0;
  let lLegRy = 0;
  let lLegRz = -0.04;
  let lKneeRx = -0.06;
  let rLegRx = 0;
  let rLegRy = 0;
  let rLegRz = 0.04;
  let rKneeRx = -0.06;

  let mountLRx = rig.baseMountL[0];
  let mountLRy = rig.baseMountL[1];
  let mountLRz = rig.baseMountL[2];
  let mountRRx = rig.baseMountR[0];
  let mountRRy = rig.baseMountR[1];
  let mountRRz = rig.baseMountR[2];

  let showSlash = false;
  let slashOpacity = 0;
  let slashRotZ = 0;
  let slashScale = 1.0;
  let bowDraw = 0;
  let bowTwang = 0;
  let showArrow = true;
  let crystalGlow = 0.85;
  let crystalSpinSpeed = 2.0;
  let showBarrier = false;
  let capeForceX = 0;
  let capeForceZ = 0;
  let overrideJointSpeed = 0;
  let applyDirectHipsRot = false;

  // --- LOWER BODY & SPECIAL MOVEMENT MODES ---
  if (onLadder) {
    const isClimbingUp = anim.vy > 0.35;
    const isSlidingDown = anim.vy < -1.8;
    const ls = Math.sin(anim.ladderPhase);
    const lc = Math.cos(anim.ladderPhase);

    if (isSlidingDown) {
      // Controlled slide grip on outer rails
      hipsY = rig.baseHipsY - 0.06;
      spineRx = -0.22;
      headRx = -0.18;
      lArmRx = 1.55;
      lArmRz = -0.28;
      lElbRx = 0.32;
      rArmRx = 1.55;
      rArmRz = 0.28;
      rElbRx = 0.32;
      lLegRx = 0.24;
      lKneeRx = -0.34;
      rLegRx = 0.16;
      rKneeRx = -0.22;
      capeForceX = -0.32;
    } else if (isClimbingUp) {
      // Alternating overhead rung climb with high knees
      hipsY = rig.baseHipsY - 0.05 + Math.abs(ls) * 0.055;
      hipsRz = ls * 0.04;
      spineRx = -0.16;
      spineRz = -ls * 0.065;
      spineRy = -ls * 0.08;
      headRx = 0.32;
      headRy = -spineRy * 0.6;

      lArmRx = 1.85 + ls * 0.68;
      lArmRz = -0.18;
      lElbRx = 0.38 + Math.max(0, -lc) * 0.62;
      rArmRx = 1.85 - ls * 0.68;
      rArmRz = 0.18;
      rElbRx = 0.38 + Math.max(0, lc) * 0.62;

      lLegRx = 0.62 - ls * 0.48;
      lKneeRx = -0.58 - Math.max(0, -ls) * 0.56;
      rLegRx = 0.62 + ls * 0.48;
      rKneeRx = -0.58 - Math.max(0, ls) * 0.56;
      lLegRz = -0.10;
      rLegRz = 0.10;
      capeForceX = -0.12;
    } else {
      // Holding rungs steady
      hipsY = rig.baseHipsY - 0.04 + breath * 0.01;
      spineRx = -0.14;
      headRx = 0.18;
      lArmRx = 1.65;
      lArmRz = -0.18;
      lElbRx = 0.62;
      rArmRx = 1.92;
      rArmRz = 0.18;
      rElbRx = 0.42;
      lLegRx = 0.55;
      lKneeRx = -0.78;
      rLegRx = 0.25;
      rKneeRx = -0.35;
    }
    if (u.role === 'spearman') {
      mountRRx = rig.baseMountR[0] + 0.55;
    } else if (u.role === 'archer') {
      showArrow = false;
      mountLRx = rig.baseMountL[0] + 0.35;
    } else if (u.role === 'mage') {
      mountRRx = rig.baseMountR[0] + 0.45;
    }
  } else if (onBallista) {
    // Wide braced artillery stance with firing kick & winch crank reload
    hipsY = 0.72 + breath * 0.008;
    hipsZ = 0.06;
    lLegRx = 0.48;
    lLegRz = -0.16;
    lLegRy = 0.18;
    lKneeRx = -0.48;
    rLegRx = -0.38;
    rLegRz = 0.16;
    rLegRy = -0.16;
    rKneeRx = -0.22;

    if (anim.ballistaRecoilTimer > 0) {
      const rp = Math.sin((anim.ballistaRecoilTimer / 0.26) * Math.PI);
      spineRx = -0.22 + rp * 0.34;
      headRx = 0.16 + rp * 0.18;
      hipsZ += rp * 0.08;
      lArmRx = 1.15 - rp * 0.32;
      lElbRx = 0.65 + rp * 0.45;
      rArmRx = 1.05 - rp * 0.38;
      rElbRx = 0.85 + rp * 0.42;
      overrideJointSpeed = 30;
    } else if (anim.ballistaReloadTimer > 0) {
      const prog = 1 - anim.ballistaReloadTimer / BALLISTA_RELOAD_REF;
      const crank = prog * TWO_PI * 2.5;
      const cs = Math.sin(crank);
      const cc = Math.cos(crank);
      spineRx = -0.34;
      spineRy = cs * 0.12;
      headRx = 0.18;
      lArmRx = 1.12 + cc * 0.18;
      lArmRz = 0.08;
      lElbRx = 0.72 + cs * 0.14;
      rArmRx = 0.92 + cs * 0.32;
      rArmRz = 0.20 + cc * 0.16;
      rElbRx = 0.95 - cc * 0.38;
    } else {
      spineRx = -0.28 + breath * 0.015;
      headRx = 0.22;
      lArmRx = 1.18;
      lArmRz = 0.12;
      lElbRx = 0.58;
      rArmRx = 1.06;
      rArmRz = -0.06;
      rElbRx = 0.88;
    }
    if (u.role === 'archer') showArrow = false;
  } else if (isBarrelFlight) {
    // Wild airborne tumble from barrel explosion
    const wave = simTime * 14 + anim.idleSeed;
    hipsY = rig.baseHipsY + 0.06;
    hipsRx = anim.barrelTumbleAngleX;
    hipsRz = anim.barrelTumbleAngleZ;
    applyDirectHipsRot = true;
    spineRx = 0.18 + Math.sin(wave) * 0.24;
    spineRz = Math.cos(wave * 0.8) * 0.22;
    headRx = 0.22;
    lArmRx = 1.85 + Math.sin(wave * 1.1) * 0.65;
    lArmRz = -0.82 + Math.cos(wave) * 0.25;
    lElbRx = 0.38 + Math.sin(wave * 1.3) * 0.25;
    rArmRx = 1.72 + Math.cos(wave * 1.05) * 0.65;
    rArmRz = 0.82 + Math.sin(wave) * 0.25;
    rElbRx = 0.42;
    lLegRx = 0.25 + Math.sin(wave * 1.2) * 0.52;
    lKneeRx = -0.58 - Math.abs(Math.sin(wave)) * 0.45;
    rLegRx = -0.25 - Math.sin(wave * 1.2) * 0.52;
    rKneeRx = -0.52 - Math.abs(Math.cos(wave)) * 0.45;
    capeForceX = -0.68;
    capeForceZ = Math.sin(wave) * 0.35;
    overrideJointSpeed = 24;
  } else if (isCatapultFlight) {
    // Aerodynamic catapult arc banking into air-control direction
    const totalFlight = Math.max(0.8, u.launchMaxTimer - 0.6);
    const flightT = clamp01(anim.catapultFlightAge / totalFlight);
    const braceDown = clamp01((-anim.vy - 4.5) / 8.0);
    const airBank = clamp(-anim.smoothRight * 0.06, -0.34, 0.34);

    hipsY = rig.baseHipsY + 0.06;
    hipsRz = airBank * 0.55;
    spineRx = lerp(-0.34, -0.14, braceDown) - Math.sin(flightT * Math.PI) * 0.12;
    spineRz = airBank * 0.65;
    headRx = 0.22 - braceDown * 0.12;

    if (anim.catapultFlightAge < 0.25) {
      lArmRx = 2.35;
      rArmRx = 2.35;
      lArmRz = -0.32;
      rArmRz = 0.32;
      lElbRx = 0.22;
      rElbRx = 0.22;
      lLegRx = 0.65;
      lKneeRx = -1.05;
      rLegRx = -0.38;
      rKneeRx = -0.55;
    } else if (braceDown > 0.35) {
      lLegRx = 0.72;
      lKneeRx = -1.02;
      rLegRx = 0.35;
      rKneeRx = -0.68;
      lArmRx = 1.25;
      rArmRx = 1.25;
      lArmRz = -0.35;
      rArmRz = 0.35;
      lElbRx = 0.72;
      rElbRx = 0.72;
    } else {
      lLegRx = 0.42;
      lKneeRx = -0.65;
      rLegRx = -0.45;
      rKneeRx = -0.42;
      lArmRx = 0.85;
      lArmRz = -0.68;
      lElbRx = 0.52;
      rArmRx = 0.75;
      rArmRz = 0.68;
      rElbRx = 0.52;
    }
    capeForceX = clamp(-0.48 - Math.abs(anim.vy) * 0.03, -0.78, -0.28);
    capeForceZ = -airBank * 0.8;
  } else if (anim.rollTimer > 0) {
    // Parkour forward shoulder roll around hips center of mass (keeps playerRing flat!)
    const p = 1 - anim.rollTimer / Math.max(0.01, anim.rollDur);
    const rotP = easeInOutCubic(p);
    const tuck = Math.sin(p * Math.PI);
    hipsX = 0;
    hipsY = rig.baseHipsY - tuck * 0.32;
    hipsRx = -rotP * TWO_PI;
    applyDirectHipsRot = true;
    spineRx = -0.65 * tuck;
    headRx = -0.42 * tuck;
    lLegRx = 1.25 * tuck;
    lKneeRx = -1.85 * tuck;
    rLegRx = 1.15 * tuck;
    rKneeRx = -1.75 * tuck;
    lArmRx = 1.35 * tuck;
    lArmRz = 0.25 * tuck;
    lElbRx = 1.15 * tuck;
    rArmRx = 1.25 * tuck;
    rArmRz = -0.25 * tuck;
    rElbRx = 1.15 * tuck;
    capeForceX = -0.58;
    overrideJointSpeed = 30;
  } else if (anim.barrelRecoverTimer > 0) {
    // Heavy scramble-up recovery after barrel blast
    const p = 1 - anim.barrelRecoverTimer / BARREL_RECOVER_DUR;
    const inv = 1 - easeOutCubic(p);
    hipsY = rig.baseHipsY - inv * 0.34;
    hipsRx = inv * 0.48;
    spineRx = -0.36 * inv;
    headRx = 0.28 * inv;
    lLegRx = 0.88 * inv;
    lKneeRx = -1.25 * inv;
    rLegRx = -0.35 * inv;
    rKneeRx = -0.68 * inv;
    lArmRx = 0.92 * inv;
    lArmRz = -0.42 * inv;
    rArmRx = 0.65 * inv;
    rArmRz = 0.42 * inv;
  } else if (!isMenu && !u.wasGrounded) {
    // Continuous jump arc pose driven by vertical velocity
    const rising = anim.vy > 0.8;
    const apex = Math.abs(anim.vy) <= 1.2;
    if (rising) {
      const k = clamp01(anim.vy / 6.5);
      lLegRx = 0.30 + k * 0.28;
      lKneeRx = -0.55 - k * 0.32;
      rLegRx = -0.20 - k * 0.16;
      rKneeRx = -0.32 - k * 0.22;
      spineRx = -0.16;
      hipsY = rig.baseHipsY + 0.05;
      lArmRx = 0.52 + k * 0.28;
      lArmRz = -0.26;
      rArmRx = 0.42 + k * 0.24;
      rArmRz = 0.26;
      capeForceX = -0.14;
    } else if (apex) {
      lLegRx = 0.32;
      lKneeRx = -0.52;
      rLegRx = -0.18;
      rKneeRx = -0.45;
      spineRx = -0.08;
      lArmRz = -0.34;
      rArmRz = 0.34;
      capeForceX = -0.28;
    } else {
      const fallK = clamp01(-anim.vy / 9.0);
      lLegRx = 0.22 + fallK * 0.20;
      lKneeRx = -0.30 - fallK * 0.32;
      rLegRx = -0.28 + fallK * 0.10;
      rKneeRx = -0.36 - fallK * 0.22;
      spineRx = 0.06 - fallK * 0.10;
      lArmRx = 0.36 + fallK * 0.34;
      lArmRz = -0.38 - fallK * 0.18;
      rArmRx = 0.30 + fallK * 0.28;
      rArmRz = 0.38 + fallK * 0.18;
      capeForceX = -0.38 - fallK * 0.28;
    }
  } else if (runAmt > 0.04) {
    // --- BIOMECHANICALLY CORRECT DIRECTIONAL LOCOMOTION + STAIRS/SLOPES ---
    const s = Math.sin(tCycle);
    const c = Math.cos(tCycle);

    // Positive derivative => leg swinging forward (bend knee deeply to clear ground/steps!)
    const swingL = Math.max(0, c * phaseSign);
    const swingR = Math.max(0, -c * phaseSign);

    const dashStrideBonus = u.dashTimer > 0 ? 1.15 : 1.0;
    const baseStride =
      (0.86 - slopeUp * 0.14 - slopeDown * 0.12 - backwardAmt * 0.16) * dashStrideBonus;
    const stride = baseStride * runAmt;

    const uphillLift = slopeUp * 0.38 * runAmt;
    const downhillBias = -slopeDown * 0.12 * runAmt;
    const baseLegRxL = s * stride + uphillLift * (0.45 + 0.55 * swingL) + downhillBias;
    const baseLegRxR = -s * stride + uphillLift * (0.45 + 0.55 * swingR) + downhillBias;

    const stanceFlex = (0.14 + slopeDown * 0.28) * runAmt;
    const kneeSwingDepth = (0.94 + slopeUp * 0.42 - backwardAmt * 0.20) * runAmt;
    const baseKneeL = -swingL * kneeSwingDepth - stanceFlex;
    const baseKneeR = -swingR * kneeSwingDepth - stanceFlex;

    const strafeSpread = strafeAmt * 0.22;
    const strafeCycle = s * strafeAmt * 0.34;
    lLegRx = lerp(baseLegRxL, baseLegRxL * 0.48, strafeAmt * 0.55);
    rLegRx = lerp(baseLegRxR, baseLegRxR * 0.48, strafeAmt * 0.55);
    lKneeRx = baseKneeL;
    rKneeRx = baseKneeR;
    lLegRz = -0.04 - strafeSpread * 0.45 - Math.max(0, -strafeCycle);
    rLegRz = 0.04 + strafeSpread * 0.45 + Math.max(0, strafeCycle);
    lLegRy = strafeAmt * strafeSign * -0.18;
    rLegRy = strafeAmt * strafeSign * -0.18;

    // Walk arc (highest at mid-stance) blended into sprint bounce (highest in flight)
    const walkAmt = 1 - clamp01((runAmt - 0.18) / 0.45);
    const walkArc = (1 - Math.abs(s)) * 0.036 * runAmt;
    const runBounce = (Math.abs(s) * 0.072 - 0.034) * runAmt;
    const slopeHipDelta =
      -slopeDown * 0.065 * runAmt + slopeUp * Math.max(0, Math.abs(s) - 0.3) * 0.045 * runAmt;
    hipsY = rig.baseHipsY + lerp(runBounce, walkArc, walkAmt) + slopeHipDelta;

    if (!isFar) {
      hipsX = -s * 0.035 * runAmt;
      hipsRz = s * 0.045 * runAmt + clamp(-anim.yawRate * 0.025 * runAmt, -0.10, 0.10);
    }

    // Counter-rotating pelvis & spine (right shoulder forward when left leg forward)
    hipsRy = -s * 0.11 * runAmt;
    spineRy = s * 0.13 * runAmt;

    const carrierLean = u.carrierSpeedBoostTimer > 0 ? -0.10 : 0;
    const accelLean = clamp(-anim.smoothAccel * 0.008 * runAmt, -0.12, 0.08);
    spineRx =
      -0.16 * runAmt -
      slopeUp * 0.24 * runAmt +
      slopeDown * 0.16 * runAmt +
      backwardAmt * 0.08 +
      carrierLean +
      accelLean;

    spineRz = -strafeSign * strafeAmt * 0.13 + clamp(anim.yawRate * 0.032 * runAmt, -0.14, 0.14);

    // Stabilize head gaze
    headRx = -spineRx * 0.55;
    headRy = -spineRy * 0.65;
    headRz = -spineRz * 0.45;

    // Base counter-swing arms (overridden by class stances below)
    const armAmp = 0.56 + slopeUp * 0.18 + (u.carrierSpeedBoostTimer > 0 ? 0.16 : 0);
    lArmRx = -s * armAmp * runAmt;
    rArmRx = s * armAmp * runAmt;
    lArmRz = -0.14 - slopeDown * 0.18 * runAmt;
    rArmRz = 0.14 + slopeDown * 0.18 * runAmt;
    lElbRx = 0.45 + 0.30 * runAmt + slopeUp * 0.16 * runAmt;
    rElbRx = 0.45 + 0.30 * runAmt + slopeUp * 0.16 * runAmt;
  } else if (!isFar && groundedStand && !isActionBusy) {
    // Alive breathing weight shift & gentle gaze scanning
    const shift = Math.sin(simTime * 0.85 + anim.idleSeed);
    hipsX = shift * 0.025;
    hipsRz = shift * 0.022;
    hipsY = rig.baseHipsY + breath * 0.015 - Math.abs(shift) * 0.012;
    lKneeRx = -0.05 - Math.max(0, shift) * 0.06;
    rKneeRx = -0.05 - Math.max(0, -shift) * 0.06;
    lLegRz = -0.045;
    rLegRz = 0.045;
    spineRy = shift * 0.03;
    headRy = Math.sin(simTime * 0.55 + anim.idleSeed * 2.1) * 0.14;
    headRx = breath * 0.02;
  }

  // Sharp deceleration brake crouch
  if (anim.stopTimer > 0 && u.wasGrounded && !onLadder && !onBallista) {
    const st = Math.sin((anim.stopTimer / 0.22) * Math.PI);
    hipsY -= st * 0.08;
    spineRx += st * 0.10;
    lLegRx += st * 0.18;
    lKneeRx -= st * 0.28;
    rLegRx -= st * 0.16;
    rKneeRx -= st * 0.18;
  }

  // Biomechanical landing absorption (replaces cartoonish hips.scale squash!)
  if (anim.landTimer > 0 && !onLadder && !onBallista && anim.rollTimer <= 0 && !isLaunched) {
    const lp = 1 - anim.landTimer / Math.max(0.01, anim.landDur);
    const wave = Math.sin(easeOutCubic(Math.min(1, lp * 2.0)) * Math.PI * 0.5) * (1 - lp);
    const k = wave * anim.landIntensity * 1.45;
    if (anim.landOneKnee) {
      hipsY -= k * 0.30;
      spineRx -= k * 0.38;
      headRx += k * 0.26;
      lLegRx = lerp(lLegRx, 0.92, clamp01(k));
      lKneeRx = lerp(lKneeRx, -1.08, clamp01(k));
      rLegRx = lerp(rLegRx, -0.45, clamp01(k));
      rKneeRx = lerp(rKneeRx, -1.25, clamp01(k));
      lArmRx = lerp(lArmRx, 0.68, clamp01(k * 0.85));
      rArmRx = lerp(rArmRx, -0.18, clamp01(k * 0.7));
      lArmRz = lerp(lArmRz, -0.22, clamp01(k * 0.7));
      rArmRz = lerp(rArmRz, 0.28, clamp01(k * 0.7));
    } else {
      hipsY -= k * 0.15;
      spineRx -= k * 0.14;
      headRx += k * 0.10;
      lLegRx += k * 0.26;
      lKneeRx -= k * 0.44;
      rLegRx += k * 0.18;
      rKneeRx -= k * 0.38;
      lArmRz -= k * 0.16;
      rArmRz += k * 0.16;
    }
  }

  const applyBlockCrouch = () => {
    if (isMenu || !u.wasGrounded || onLadder || onBallista || isLaunched) return;
    if (runAmt <= 0.05) {
      hipsY = 0.72 + breath * 0.01;
      hipsX = 0;
      hipsRz = 0;
      lLegRx = 0.54;
      lLegRz = -0.12;
      lKneeRx = -0.54;
      rLegRx = -0.50;
      rLegRz = 0.12;
      rKneeRx = -0.16;
    } else {
      hipsY -= 0.05;
      spineRx -= 0.06;
    }
  };

  const applyAttackLunge = (amt: number, rightFootLead = false) => {
    if (isMenu || !u.wasGrounded || onLadder || onBallista || isLaunched || runAmt > 0.28) return;
    const f = clamp01(amt);
    hipsY = Math.min(hipsY, rig.baseHipsY - 0.16 * f);
    hipsZ = -0.08 * f;
    if (rightFootLead) {
      rLegRx = lerp(rLegRx, 0.58, f);
      rKneeRx = lerp(rKneeRx, -0.56, f);
      lLegRx = lerp(lLegRx, -0.46, f);
      lKneeRx = lerp(lKneeRx, -0.12, f);
    } else {
      lLegRx = lerp(lLegRx, 0.58, f);
      lKneeRx = lerp(lKneeRx, -0.56, f);
      rLegRx = lerp(rLegRx, -0.46, f);
      rKneeRx = lerp(rKneeRx, -0.12, f);
    }
  };

  // --- UPPER BODY (ROLE STANCES, 3-HIT COMBOS, SPECIALS, RIPOSTE) ---
  const skipClassUpper =
    onLadder ||
    onBallista ||
    isBarrelFlight ||
    isCatapultFlight ||
    anim.rollTimer > 0 ||
    anim.barrelRecoverTimer > 0;
  const isSwinging = u.swingTimer > 0;
  const swingProg = isSwinging ? 1 - u.swingTimer / Math.max(0.01, u.swingDuration) : 0;
  const tailProg = anim.swingTailTimer > 0 ? anim.swingTailTimer / Math.max(0.01, anim.swingTailDur) : 0;

  if (!skipClassUpper) {
    if (u.stunTimer > 0) {
      // Two-phase guard break: violent stagger burst -> dazed wobble
      if (anim.stunElapsed < 0.24) {
        const sp = 1 - anim.stunElapsed / 0.24;
        const burst = easeOutCubic(1 - sp);
        hipsY -= sp * 0.10;
        spineRx = 0.36 * (1 - burst * 0.45);
        spineRz = anim.recoilSide * 0.22 * sp;
        headRx = 0.38 * sp + 0.18;
        lArmRx = 0.55;
        lArmRz = -0.95;
        rArmRx = 0.45;
        rArmRz = 0.95;
        lElbRx = 0.42;
        rElbRx = 0.42;
        if (groundedStand) {
          lLegRx = 0.32;
          lKneeRx = -0.42;
          rLegRx = -0.42;
          rKneeRx = -0.22;
        }
      } else {
        const wob = Math.sin(simTime * 9.5 + anim.idleSeed);
        spineRx = 0.18;
        spineRz = wob * 0.16;
        hipsX = wob * 0.04;
        headRx = 0.28;
        headRy = wob * 0.38;
        lArmRx = 0.22;
        lArmRz = -0.62;
        rArmRx = 0.22;
        rArmRz = 0.62;
        lElbRx = 0.78;
        rElbRx = 0.78;
      }
      rig.stunRing.rotation.y = simTime * 5.2;
    } else if (u.role === 'knight') {
      if (u.dashTimer > 0) {
        const ds = Math.sin(tCycle);
        spineRx = -0.46;
        spineRy = 0.18;
        headRx = 0.30;
        headRy = -0.18;
        hipsY -= 0.09;
        lArmRx = 1.08 + ds * 0.04;
        lArmRz = 0.54;
        lElbRx = 0.76;
        rArmRx = 0.32 - ds * 0.12;
        rArmRy = -0.22;
        rArmRz = 0.52;
        rElbRx = 0.26;
        showSlash = true;
        slashOpacity = 0.68;
        slashRotZ = 0;
        slashScale = 1.14;
        capeForceX = -0.52;
      } else if (isSwinging) {
        const p = swingProg;
        if (anim.activeSwingIsRiposte) {
          // Shield bash counter-attack right after blocking a hit!
          const bash = p < 0.28 ? easeOutCubic(p / 0.28) : 1 - easeOutCubic((p - 0.28) / 0.72);
          applyAttackLunge(bash * 0.95, false);
          spineRy = 0.34 * bash;
          spineRx = -0.28 * bash;
          hipsRy = 0.22 * bash;
          headRy = -spineRy * 0.8;
          lArmRx = 0.74 + 0.78 * bash;
          lArmRz = 0.52 - 0.34 * bash;
          lElbRx = 0.82 - 0.42 * bash;
          rArmRx = 0.12 - 0.38 * bash;
          rArmRz = 0.38;
          rElbRx = 0.72;
          showSlash = p > 0.16 && p < 0.72;
          slashOpacity = Math.sin(clamp01((p - 0.16) / 0.56) * Math.PI) * 0.75;
          slashRotZ = 0.0;
          slashScale = 1.05;
        } else if (anim.activeSwingIsJump) {
          // Aerial overhead jump slam
          if (p < 0.36) {
            const k = easeOutCubic(p / 0.36);
            spineRx = 0.24 * k;
            rArmRx = 0.4 + 2.25 * k;
            rArmRz = 0.12;
            rElbRx = 0.42 - 0.20 * k;
            lArmRx = 1.25 * k;
            lArmRz = -0.45 * k;
          } else {
            const k = easeOutBack((p - 0.36) / 0.64);
            spineRx = 0.24 - 0.72 * k;
            rArmRx = 2.65 - 2.10 * k;
            rArmRz = 0.08;
            rElbRx = 0.22;
            lArmRx = 0.35;
            lArmRz = -0.35;
            showSlash = p > 0.32 && p < 0.86;
            slashOpacity = Math.sin(clamp01((p - 0.32) / 0.54) * Math.PI) * 0.85;
            slashRotZ = -1.50;
            slashScale = 1.25;
          }
          overrideJointSpeed = 32;
        } else if (anim.visualComboStep === 0) {
          // Combo 1: High-right -> low-left diagonal cleave + left foot lunge
          if (p < 0.26) {
            const k = easeOutCubic(p / 0.26);
            hipsRy = -0.22 * k;
            spineRy = -0.56 * k;
            spineRx = 0.12 * k;
            rArmRx = 0.34 + 1.92 * k;
            rArmRz = 0.16 + 0.46 * k;
            rElbRx = 0.62 - 0.24 * k;
          } else {
            const k = easeOutCubic((p - 0.26) / 0.74);
            applyAttackLunge(k * 0.9, false);
            hipsRy = -0.22 + 0.54 * k;
            spineRy = -0.56 + 1.24 * k;
            spineRx = 0.12 - 0.42 * k;
            rArmRx = 2.26 - 1.72 * k;
            rArmRy = 0.48 * k;
            rArmRz = 0.62 - 1.12 * k;
            rElbRx = 0.38 - 0.18 * k;
            if (p > 0.22 && p < 0.86) {
              showSlash = true;
              slashOpacity = Math.sin(((p - 0.22) / 0.64) * Math.PI) * 0.76;
              slashRotZ = -0.46;
              slashScale = 1.04;
            }
          }
          headRy = -spineRy * 0.68;
          lArmRx = 0.52;
          lArmRz = -0.28;
          lElbRx = 0.88;
          overrideJointSpeed = 32;
        } else if (anim.visualComboStep === 1) {
          // Combo 2: Backhand chained directly from low-left -> wide right slash
          if (p < 0.24) {
            const k = easeOutCubic(p / 0.24);
            hipsRy = 0.28 * k;
            spineRy = 0.58 * k;
            rArmRx = lerp(0.54, 1.28, k);
            rArmRy = 0.66 * k;
            rArmRz = lerp(-0.50, -0.74, k);
            rElbRx = 0.48;
          } else {
            const k = easeOutCubic((p - 0.24) / 0.76);
            applyAttackLunge(k * 0.92, true);
            hipsRy = 0.28 - 0.62 * k;
            spineRy = 0.58 - 1.18 * k;
            spineRx = -0.26 * k;
            rArmRx = 1.28 - 0.26 * k;
            rArmRy = 0.66 - 1.32 * k;
            rArmRz = -0.74 + 1.54 * k;
            rElbRx = 0.48 - 0.30 * k;
            if (p > 0.22 && p < 0.86) {
              showSlash = true;
              slashOpacity = Math.sin(((p - 0.22) / 0.64) * Math.PI) * 0.80;
              slashRotZ = 0.44;
              slashScale = 1.10;
            }
          }
          headRy = -spineRy * 0.68;
          lArmRx = 0.46;
          lArmRz = -0.32;
          lElbRx = 0.82;
          overrideJointSpeed = 32;
        } else {
          // Combo 3 FINISHER: 360-degree spinning whirlwind cleave around hips!
          const spinP = easeInOutCubic(p);
          hipsRy = spinP * TWO_PI;
          applyDirectHipsRot = true;
          hipsY -= Math.sin(p * Math.PI) * 0.14;
          spineRx = -0.22 * Math.sin(p * Math.PI);
          spineRy = 0.28;
          headRy = -0.28;
          rArmRx = 1.48;
          rArmRy = -0.58;
          rArmRz = 0.88;
          rElbRx = 0.16;
          lArmRx = 0.58;
          lArmRz = -0.72;
          lElbRx = 0.72;
          if (p > 0.14 && p < 0.92) {
            showSlash = true;
            slashOpacity = Math.sin(((p - 0.14) / 0.78) * Math.PI) * 0.92;
            slashRotZ = 0.0;
            slashScale = 1.42;
          }
          capeForceX = -0.52;
          capeForceZ = 0.35;
          overrideJointSpeed = 36;
        }
      } else if (anim.swingTailTimer > 0 && !u.isBlocking) {
        if (anim.lastSwingWasRiposte) {
          spineRy = 0.18 * tailProg;
          lArmRx = lerp(0.55, 1.25, tailProg);
          lArmRz = lerp(-0.18, 0.22, tailProg);
          lElbRx = lerp(0.85, 0.52, tailProg);
        } else if (anim.lastSwingWasJump) {
          spineRx = lerp(-0.04, -0.34, tailProg);
          rArmRx = lerp(0.32, 0.65, tailProg);
        } else if (anim.lastSwingStep === 0) {
          spineRy = 0.42 * tailProg;
          spineRx = -0.18 * tailProg;
          rArmRx = lerp(0.32, 0.54, tailProg);
          rArmRy = 0.36 * tailProg;
          rArmRz = lerp(0.16, -0.50, tailProg);
          lArmRx = 0.52;
          lElbRx = 0.86;
        } else if (anim.lastSwingStep === 1) {
          spineRy = -0.40 * tailProg;
          spineRx = -0.16 * tailProg;
          rArmRx = lerp(0.32, 0.95, tailProg);
          rArmRy = -0.45 * tailProg;
          rArmRz = lerp(0.16, 0.72, tailProg);
          lArmRx = 0.48;
          lElbRx = 0.82;
        } else {
          // Finisher recovery settle with trailing slash arc fade
          spineRy = 0.22 * tailProg;
          rArmRx = lerp(0.32, 1.15, tailProg);
          rArmRz = lerp(0.16, 0.72, tailProg);
          lArmRx = lerp(0.55, 0.68, tailProg);
          lArmRz = lerp(-0.18, -0.45, tailProg);
          showSlash = tailProg > 0.15;
          slashOpacity = tailProg * 0.35;
          slashRotZ = 0.0;
          slashScale = 1.38;
        }
      } else if (u.isBlocking) {
        applyBlockCrouch();
        spineRx = -0.10;
        spineRy = 0.16;
        headRx = 0.08;
        headRy = -0.16;
        lArmRx = 0.74;
        lArmRz = 0.56;
        lElbRx = 0.80;
        rArmRx = 0.28;
        rArmRz = 0.36;
        rElbRx = 0.75;
      } else {
        const s = Math.sin(tCycle) * runAmt;
        lArmRx = 0.55 - s * 0.22;
        lArmRz = -0.18;
        lElbRx = 0.85;
        rArmRx = 0.32 + s * 0.28 + breath * 0.03 + fidgetSin * 0.14;
        rArmRy = -0.10 + fidgetSin * 0.26;
        rArmRz = 0.16 + fidgetSin * 0.14;
        rElbRx = 0.65 - fidgetSin * 0.22;
        mountRRz = rig.baseMountR[2] + fidgetSin * 0.38;
      }
    } else if (u.role === 'spearman') {
      if (anim.throwTimer > 0) {
        // Athletic crow-hop javelin throw
        const p = 1 - anim.throwTimer / Math.max(0.01, anim.throwDur);
        if (p < 0.30) {
          const k = easeOutCubic(p / 0.30);
          hipsRy = -0.26 * k;
          spineRy = -0.48 * k;
          spineRx = 0.20 * k;
          rArmRx = 2.42 * k;
          rArmRz = 0.28;
          rElbRx = 0.32;
          lArmRx = 1.32 * k;
          lElbRx = 0.14;
          applyAttackLunge(k * 0.45, true);
        } else {
          const k = easeOutCubic((p - 0.30) / 0.70);
          applyAttackLunge(k * 0.95, false);
          hipsRy = -0.26 + 0.58 * k;
          spineRy = -0.48 + 0.98 * k;
          spineRx = 0.20 - 0.48 * k;
          rArmRx = 2.42 - 1.48 * k;
          rArmRz = 0.28 - 0.18 * k;
          rElbRx = 0.32 - 0.22 * k;
          lArmRx = 1.32 - 1.15 * k;
          lElbRx = 0.45;
        }
        headRx = -spineRx * 0.65;
        headRy = -spineRy * 0.85;
        overrideJointSpeed = 30;
      } else if (anim.spearPickupTimer > 0 && !u.isBlocking && !isSwinging) {
        // Quick crouch-scoop & spin catch back into guard
        const p = 1 - anim.spearPickupTimer / Math.max(0.01, anim.spearPickupDur);
        const scoop = Math.sin(p * Math.PI);
        hipsY -= scoop * 0.24;
        spineRx = -0.34 * scoop - 0.14;
        headRx = 0.24 * scoop + 0.12;
        if (groundedStand) {
          lLegRx = 0.56 * scoop + 0.24;
          lKneeRx = -0.68 * scoop - 0.24;
          rLegRx = -0.44 * scoop - 0.24;
          rKneeRx = -0.26 * scoop - 0.12;
        }
        rArmRx = lerp(-0.82, 0.95, scoop);
        rArmRy = lerp(0.61, 0.15, scoop);
        rArmRz = lerp(0.60, 0.28, scoop);
        rElbRx = lerp(1.90, 0.72, scoop);
        mountRRx = rig.baseMountR[0] - Math.sin(p * TWO_PI) * 0.45;
        lArmRx = lerp(0.82, 0.55, scoop);
        lElbRx = 1.04;
      } else if (!u.hasSpear) {
        // Unarmed 3-hit brawler combo (right cross -> left hook -> rising right uppercut)
        if (isSwinging) {
          const punch = Math.sin(swingProg * Math.PI);
          if (anim.visualComboStep === 0) {
            applyAttackLunge(punch * 0.72, false);
            hipsRy = 0.22 * punch;
            spineRy = 0.38 * punch;
            rArmRx = 0.55 + 1.12 * punch;
            rElbRx = 1.35 - 1.25 * punch;
            lArmRx = 0.74;
            lElbRx = 1.32;
          } else if (anim.visualComboStep === 1) {
            applyAttackLunge(punch * 0.75, true);
            hipsRy = -0.26 * punch;
            spineRy = -0.44 * punch;
            lArmRx = 0.78 + 0.72 * punch;
            lArmRy = 0.65 * punch;
            lArmRz = -0.62 * punch + 0.18;
            lElbRx = 1.28 - 0.25 * punch;
            rArmRx = 0.74;
            rElbRx = 1.32;
          } else {
            const rise = easeOutCubic(clamp01(swingProg * 1.4));
            applyAttackLunge(punch * 0.9, false);
            hipsY += Math.sin(swingProg * Math.PI) * 0.08;
            hipsRy = 0.32 * punch;
            spineRy = 0.42 * punch;
            spineRx = 0.14 * punch - 0.16;
            rArmRx = lerp(0.25, 2.08, rise);
            rArmRz = -0.14;
            rElbRx = 1.15 - 0.22 * rise;
            lArmRx = 0.65;
            lElbRx = 1.32;
          }
          headRy = -spineRy * 0.85;
          overrideJointSpeed = 32;
        } else if (u.isBlocking) {
          applyBlockCrouch();
          spineRx = -0.18;
          headRx = 0.16;
          lArmRx = 1.09;
          lArmRy = -1.03;
          lArmRz = -1.08;
          lElbRx = 1.75;
          rArmRx = 1.09;
          rArmRy = 1.03;
          rArmRz = 1.08;
          rElbRx = 1.75;
        } else {
          const bob = Math.sin(tCycle * 1.1) * 0.08 * (0.4 + runAmt);
          if (groundedStand) {
            hipsY = 0.74 + breath * 0.012;
            lLegRx = 0.40;
            lLegRz = -0.08;
            lKneeRx = -0.40;
            rLegRx = -0.40;
            rLegRz = 0.08;
            rKneeRx = -0.18;
          }
          lArmRx = 0.76 + bob;
          lArmRz = 0.18;
          lElbRx = 1.32;
          rArmRx = 0.76 - bob;
          rArmRz = -0.18;
          rElbRx = 1.32;
        }
      } else if (isSwinging) {
        // Two-handed 3-hit spear combo anchored to exact calibrated grip angles
        const p = swingProg;
        if (anim.visualComboStep === 0) {
          // Combo 1: Fast crisp jab thrust
          if (p < 0.24) {
            const k = easeOutCubic(p / 0.24);
            spineRx = -0.14;
            spineRy = lerp(-0.32, -0.42, k);
            headRx = 0.12;
            headRy = -spineRy;
            rArmRx = lerp(-0.82, -0.84, k);
            rArmRy = lerp(0.61, 0.06, k);
            rArmRz = lerp(0.60, 0.63, k);
            rElbRx = lerp(1.90, 2.02, k);
            mountRRx = lerp(-0.81, -0.68, k);
            mountRRy = lerp(-0.09, 0.18, k);
            lArmRx = lerp(0.82, 0.86, k);
            lArmRz = lerp(0.56, 0.48, k);
            lElbRx = lerp(1.08, 1.04, k);
          } else if (p < 0.74) {
            const k = easeOutCubic(clamp01((p - 0.24) / 0.22));
            applyAttackLunge(k * 0.78, false);
            spineRx = lerp(-0.14, -0.24, k);
            spineRy = lerp(-0.42, 0.24, k);
            headRx = lerp(0.12, 0.18, k);
            headRy = -spineRy;
            rArmRx = lerp(-0.84, 1.28, k);
            rArmRy = lerp(0.06, -0.14, k);
            rArmRz = lerp(0.63, 0.12, k);
            rElbRx = lerp(2.02, 0.87, k);
            mountRRx = lerp(-0.68, -1.78, k);
            mountRRy = lerp(0.18, -0.07, k);
            lArmRx = lerp(0.86, -0.35, k);
            lArmRy = lerp(0, 0.12, k);
            lArmRz = lerp(0.48, -0.34, k);
            lElbRx = lerp(1.04, 0.88, k);
          } else {
            const k = easeOutCubic(clamp01((p - 0.74) / 0.26));
            applyAttackLunge((1 - k) * 0.78, false);
            spineRx = lerp(-0.24, -0.14, k);
            spineRy = lerp(0.24, -0.32, k);
            headRx = lerp(0.18, 0.12, k);
            headRy = -spineRy;
            rArmRx = lerp(1.28, -0.82, k);
            rArmRy = lerp(-0.14, 0.61, k);
            rArmRz = lerp(0.12, 0.60, k);
            rElbRx = lerp(0.87, 1.90, k);
            mountRRx = lerp(-1.78, -0.81, k);
            mountRRy = lerp(-0.07, -0.09, k);
            lArmRx = lerp(-0.35, 0.82, k);
            lArmRy = lerp(0.12, 0, k);
            lArmRz = lerp(-0.34, 0.56, k);
            lElbRx = lerp(0.88, 1.08, k);
          }
        } else if (anim.visualComboStep === 1) {
          // Combo 2: Low-coiled rising diagonal thrust
          if (p < 0.28) {
            const k = easeOutCubic(p / 0.28);
            hipsY -= 0.08 * k;
            spineRx = lerp(-0.14, -0.26, k);
            spineRy = lerp(-0.32, -0.50, k);
            headRx = 0.20;
            headRy = -spineRy;
            rArmRx = lerp(-0.82, -0.94, k);
            rArmRy = lerp(0.61, 0.02, k);
            rArmRz = lerp(0.60, 0.66, k);
            rElbRx = lerp(1.90, 2.08, k);
            mountRRx = lerp(-0.81, -0.56, k);
            mountRRy = lerp(-0.09, 0.22, k);
            lArmRx = lerp(0.82, 0.72, k);
            lArmRz = lerp(0.56, 0.44, k);
            lElbRx = lerp(1.08, 1.12, k);
          } else if (p < 0.74) {
            const k = easeOutCubic(clamp01((p - 0.28) / 0.22));
            applyAttackLunge(k * 0.92, false);
            spineRx = lerp(-0.26, -0.10, k);
            spineRy = lerp(-0.50, 0.34, k);
            headRx = 0.14;
            headRy = -spineRy;
            rArmRx = lerp(-0.94, 1.54, k);
            rArmRy = lerp(0.02, -0.22, k);
            rArmRz = lerp(0.66, 0.08, k);
            rElbRx = lerp(2.08, 0.74, k);
            mountRRx = lerp(-0.56, -1.92, k);
            mountRRy = lerp(0.22, -0.05, k);
            lArmRx = lerp(0.72, -0.24, k);
            lArmRy = 0.14 * k;
            lArmRz = lerp(0.44, -0.36, k);
            lElbRx = lerp(1.12, 0.92, k);
          } else {
            const k = easeOutCubic(clamp01((p - 0.74) / 0.26));
            applyAttackLunge((1 - k) * 0.92, false);
            spineRx = lerp(-0.10, -0.14, k);
            spineRy = lerp(0.34, -0.32, k);
            headRx = 0.12;
            headRy = -spineRy;
            rArmRx = lerp(1.54, -0.82, k);
            rArmRy = lerp(-0.22, 0.61, k);
            rArmRz = lerp(0.08, 0.60, k);
            rElbRx = lerp(0.74, 1.90, k);
            mountRRx = lerp(-1.92, -0.81, k);
            mountRRy = lerp(-0.05, -0.09, k);
            lArmRx = lerp(-0.24, 0.82, k);
            lArmRy = lerp(0.14, 0, k);
            lArmRz = lerp(-0.36, 0.56, k);
            lElbRx = lerp(0.92, 1.08, k);
          }
        } else {
          // Combo 3 FINISHER: Full-body explosive heavy lunge impale!
          if (p < 0.30) {
            const k = easeOutCubic(p / 0.30);
            hipsRy = -0.32 * k;
            spineRx = -0.08;
            spineRy = lerp(-0.32, -0.68, k);
            headRx = 0.14;
            headRy = -spineRy;
            rArmRx = lerp(-0.82, -1.04, k);
            rArmRy = lerp(0.61, -0.04, k);
            rArmRz = lerp(0.60, 0.72, k);
            rElbRx = lerp(1.90, 2.15, k);
            mountRRx = lerp(-0.81, -0.60, k);
            mountRRy = lerp(-0.09, 0.25, k);
            lArmRx = lerp(0.82, 0.96, k);
            lArmRz = lerp(0.56, 0.42, k);
            lElbRx = 0.98;
          } else if (p < 0.78) {
            const k = easeOutCubic(clamp01((p - 0.30) / 0.22));
            applyAttackLunge(k * 1.0, false);
            hipsY -= 0.12 * k;
            hipsRy = lerp(-0.32, 0.34, k);
            spineRx = lerp(-0.08, -0.36, k);
            spineRy = lerp(-0.68, 0.36, k);
            headRx = lerp(0.14, 0.28, k);
            headRy = -spineRy;
            rArmRx = lerp(-1.04, 1.44, k);
            rArmRy = lerp(-0.04, -0.18, k);
            rArmRz = lerp(0.72, 0.06, k);
            rElbRx = lerp(2.15, 0.68, k);
            mountRRx = lerp(-0.60, -1.86, k);
            mountRRy = lerp(0.25, -0.06, k);
            lArmRx = lerp(0.96, -0.48, k);
            lArmRy = 0.18 * k;
            lArmRz = lerp(0.42, -0.40, k);
            lElbRx = 0.80;
          } else {
            const k = easeOutCubic(clamp01((p - 0.78) / 0.22));
            applyAttackLunge((1 - k) * 1.0, false);
            spineRx = lerp(-0.36, -0.14, k);
            spineRy = lerp(0.36, -0.32, k);
            headRx = lerp(0.28, 0.12, k);
            headRy = -spineRy;
            rArmRx = lerp(1.44, -0.82, k);
            rArmRy = lerp(-0.18, 0.61, k);
            rArmRz = lerp(0.06, 0.60, k);
            rElbRx = lerp(0.68, 1.90, k);
            mountRRx = lerp(-1.86, -0.81, k);
            mountRRy = lerp(-0.06, -0.09, k);
            lArmRx = lerp(-0.48, 0.82, k);
            lArmRy = lerp(0.18, 0, k);
            lArmRz = lerp(-0.40, 0.56, k);
            lElbRx = lerp(0.80, 1.08, k);
          }
        }
        overrideJointSpeed = 34;
      } else if (u.isBlocking) {
        applyBlockCrouch();
        spineRx = -0.08;
        spineRy = -0.22;
        headRx = 0.06;
        headRy = 0.22;
        rArmRx = 0.45;
        rArmRy = 1.00;
        rArmRz = 0.55;
        rElbRx = 0.84;
        mountRRx = -0.04;
        mountRRy = -0.03;
        lArmRx = 1.55;
        lArmRy = 0;
        lArmRz = -0.12;
        lElbRx = 1.61;
      } else {
        const surge = Math.sin(tCycle) * 0.05 * runAmt;
        if (groundedStand) {
          hipsY = 0.74 + breath * 0.012;
          lLegRx = 0.44;
          lLegRz = -0.06;
          lKneeRx = -0.44;
          rLegRx = -0.42;
          rLegRz = 0.06;
          rKneeRx = -0.16;
        }
        spineRx = lerp(-0.14, -0.26, runAmt) - slopeUp * 0.14 * runAmt;
        spineRy = lerp(-0.32, -0.26, runAmt);
        headRx = lerp(0.12, 0.20, runAmt);
        headRy = -spineRy;
        rArmRx = lerp(-0.82, -0.83, runAmt) + surge + breath * 0.02 + fidgetSin * 0.18;
        rArmRy = lerp(0.61, 0.59, runAmt);
        rArmRz = lerp(0.60, 0.65, runAmt);
        rElbRx = lerp(1.90, 1.80, runAmt);
        mountRRx = lerp(-0.81, -0.59, runAmt) - fidgetSin * 0.16;
        mountRRy = lerp(-0.09, -0.13, runAmt);
        lArmRx = lerp(0.82, 0.87, runAmt) - surge + fidgetSin * 0.12;
        lArmRy = 0;
        lArmRz = lerp(0.56, 0.66, runAmt);
        lElbRx = lerp(1.08, 1.04, runAmt);
      }
    } else if (u.role === 'archer') {
      const isVolley = u.specialActiveTimer > 0;
      if (rig.bowMat) {
        rig.bowMat.emissiveIntensity = isVolley
          ? 0.58 + Math.sin(simTime * 14) * 0.22
          : clamp01(1 - u.attackTimer / 0.72) * 0.16;
      }
      if (u.isBlocking) {
        applyBlockCrouch();
        spineRx = -0.10;
        spineRy = -0.14;
        headRx = 0.08;
        headRy = 0.14;
        lArmRx = 1.01;
        lArmRy = -0.20;
        lArmRz = 0.24;
        lElbRx = 1.23;
        mountLRx = -0.18;
        mountLRy = 0.67;
        mountLRz = -0.49;
        rArmRx = 0.96;
        rArmRy = 1.10;
        rArmRz = 0.29;
        rElbRx = 1.11;
        showArrow = false;
      } else if (anim.volleyFlourish > 0) {
        const k = Math.sin((anim.volleyFlourish / 0.34) * Math.PI);
        hipsY -= 0.06 * k;
        spineRx = 0.16 * k;
        lArmRx = 1.88;
        lElbRx = 0.18;
        rArmRx = 1.48;
        rElbRx = 0.68;
        bowDraw = 0.42 * k;
      } else if (anim.shotTimer > 0) {
        const p = 1 - anim.shotTimer / Math.max(0.01, anim.shotDur);
        const fanTwist = isVolley ? (anim.visualComboStep % 2 === 0 ? 0.28 : 0.12) : 0.22;
        if (isVolley) hipsY -= 0.08;
        lArmRx = 1.46;
        lArmRz = -0.04;
        lElbRx = 0.12;
        spineRy = fanTwist;
        headRy = -fanTwist * 0.85;
        if (p < 0.28) {
          // Crisp release snap recoil + vibrating bowstring twang
          const rel = 1 - easeOutCubic(p / 0.28);
          bowDraw = rel * 0.72;
          bowTwang = !isFar ? Math.sin(anim.shotAge * 72) * Math.exp(-anim.shotAge * 16) * 0.14 : 0;
          lArmRx = 1.46 + rel * 0.04 + (1 - rel) * 0.06;
          rArmRx = 1.44 + (1 - rel) * 0.10;
          rArmRz = 0.20 + (1 - rel) * 0.36;
          rElbRx = 1.50 + (1 - rel) * 0.38;
          showArrow = false;
        } else if (p < 0.56) {
          // Quick reach back to quiver to nock fresh arrow
          const qp = (p - 0.28) / 0.28;
          const reach = Math.sin(qp * Math.PI);
          bowDraw = 0;
          rArmRx = lerp(1.44, 0.72, reach);
          rArmRy = -0.35 * reach;
          rArmRz = lerp(0.24, 0.52, reach);
          rElbRx = lerp(1.42, 1.05, reach);
          showArrow = qp > 0.55;
        } else {
          // Smooth draw back to tension
          const dr = easeOutCubic((p - 0.56) / 0.44);
          bowDraw = dr * (isVolley ? 0.88 : 0.78);
          rArmRx = lerp(1.18, 1.44, dr);
          rArmRz = 0.16;
          rElbRx = lerp(0.95, 1.54, dr);
          showArrow = true;
        }
      } else {
        // Smooth ready-draw tension tied to attackTimer (zero snap 0.72 -> 0.15!)
        const readiness = clamp01(1 - u.attackTimer / 0.72);
        const s = Math.sin(tCycle) * runAmt;
        const holdAmt = lerp(0.50, isVolley ? 0.84 : 0.72, readiness);
        if (readiness > 0.35 && runAmt < 0.55) {
          spineRy = lerp(0.10, 0.22, readiness);
          headRy = -spineRy * 0.82;
          lArmRx = lerp(1.16, 1.46, readiness);
          lArmRz = -0.05;
          lElbRx = lerp(0.26, 0.14, readiness);
          rArmRx = lerp(1.06, 1.40, readiness) + breath * 0.015;
          rArmRz = 0.15;
          rElbRx = lerp(1.12, 1.46, readiness);
          bowDraw = holdAmt + (isFar ? 0 : breath * 0.025);
        } else {
          lArmRx = 0.78 - s * 0.24;
          lArmRz = -0.12;
          lElbRx = 0.44;
          rArmRx = 0.36 + s * 0.28 + fidgetSin * 0.35;
          rArmRz = 0.14;
          rElbRx = 0.76 + fidgetSin * 0.42;
          bowDraw = 0.18 + fidgetSin * 0.32;
        }
      }
      if (rig.nockedArrow) {
        rig.nockedArrow.visible = showArrow;
      }
      updateBowString(rig, bowDraw, bowTwang);
    } else {
      // --- MAGE: 3-hit spellcasting combo + staff ground-slam Frost Orb ---
      if (anim.frostTimer > 0) {
        const p = 1 - anim.frostTimer / Math.max(0.01, anim.frostDur);
        crystalSpinSpeed = 14;
        crystalGlow = 2.3;
        if (p < 0.42) {
          const k = easeOutCubic(p / 0.42);
          hipsY -= 0.08 * k;
          spineRx = 0.22 * k;
          headRx = -0.14 * k;
          rArmRx = 2.15 * k + 0.18;
          rElbRx = 0.20;
          lArmRx = 1.95 * k;
          lElbRx = 0.24;
          mountRRx = rig.baseMountR[0] - 0.38 * k;
        } else {
          const k = easeOutBack((p - 0.42) / 0.58);
          applyAttackLunge(clamp01(k) * 0.85, false);
          spineRx = 0.22 - 0.62 * k;
          headRx = 0.24 * clamp01(k);
          rArmRx = 2.33 - 1.38 * k;
          rElbRx = 0.20 + 0.18 * clamp01(k);
          lArmRx = 1.95 - 0.92 * k;
          lElbRx = 0.38;
          mountRRx = rig.baseMountR[0] - 0.38 - 0.45 * clamp01(k);
        }
        overrideJointSpeed = 30;
      } else if (isSwinging) {
        const th = Math.sin(swingProg * Math.PI);
        if (anim.visualComboStep === 0) {
          // Combo 1: Right-hand quick staff thrust cast
          applyAttackLunge(th * 0.55, false);
          spineRy = 0.24 * th;
          spineRx = -0.20 * th;
          rArmRx = 0.32 + 0.96 * th;
          rElbRx = 0.60 - 0.40 * th;
          mountRRx = rig.baseMountR[0] - 0.72 * th;
          lArmRx = 0.45 * th + 0.20;
          lElbRx = 0.55;
          crystalSpinSpeed = 8.5;
          crystalGlow = 1.55;
        } else if (anim.visualComboStep === 1) {
          // Combo 2: Sweeping left-hand arcane whip
          applyAttackLunge(th * 0.58, true);
          spineRy = -0.34 * th;
          spineRx = -0.18 * th;
          lArmRx = 0.40 + 1.15 * th;
          lArmRy = 0.48 * th;
          lArmRz = -0.35 * th;
          lElbRx = 0.55 - 0.38 * th;
          rArmRx = 0.18 - 0.22 * th;
          rArmRz = 0.28;
          rElbRx = 0.72;
          mountRRx = rig.baseMountR[0] + 0.22 * th;
          crystalSpinSpeed = 10.5;
          crystalGlow = 1.75;
        } else {
          // Combo 3 FINISHER: Levitating two-handed arcane surge
          hipsY += th * 0.14;
          spineRx = -0.24 * th;
          lArmRx = 0.45 + 1.25 * th;
          lArmRz = -0.32 * th;
          lElbRx = 0.26;
          rArmRx = 0.45 + 1.25 * th;
          rArmRz = 0.32 * th;
          rElbRx = 0.26;
          mountRRx = rig.baseMountR[0] - 0.85 * th;
          lLegRx = -0.18 * th;
          rLegRx = 0.14 * th;
          lKneeRx = -0.28 * th;
          rKneeRx = -0.20 * th;
          capeForceX = -0.42 * th;
          crystalSpinSpeed = 14.5;
          crystalGlow = 2.15;
        }
        overrideJointSpeed = 28;
      } else if (anim.swingTailTimer > 0 && !u.isBlocking) {
        rArmRx = lerp(0.25, 0.72, tailProg);
        lArmRx = lerp(0.16, 0.58, tailProg);
        spineRx = lerp(-0.04, -0.14, tailProg);
        crystalSpinSpeed = 2.0 + tailProg * 5.0;
        crystalGlow = 0.85 + tailProg * 0.55;
      } else if (u.isBlocking) {
        applyBlockCrouch();
        spineRx = -0.08;
        spineRy = -0.14;
        headRx = 0.06;
        headRy = 0.14;
        rArmRx = 1.03;
        rArmRy = 1.00;
        rArmRz = 0.02;
        rElbRx = 0.59;
        mountRRx = -0.27;
        mountRRy = -0.50;
        lArmRx = 0.82;
        lArmRy = -0.89;
        lArmRz = -0.83;
        lElbRx = 1.21;
        showBarrier = true;
        crystalGlow = 1.40;
        crystalSpinSpeed = 5.2;
      } else {
        const s = Math.sin(tCycle) * runAmt;
        rArmRx = 0.25 + s * 0.24 + breath * 0.03 + fidgetSin * 0.32;
        rArmRz = 0.14;
        rElbRx = 0.65 - fidgetSin * 0.24;
        lArmRx = 0.16 - s * 0.28 + fidgetSin * 0.18;
        lElbRx = 0.48;
        crystalSpinSpeed = 2.0 + fidgetSin * 4.5;
        crystalGlow = 0.85 + fidgetSin * 0.45;
      }
    }
  }

  // --- ADDITIVE IMPACTS: BLOCK RECOIL, DIRECTIONAL HIT FLINCH, CHILL SHIVER ---
  if (anim.blockImpactTimer > 0) {
    const bi = Math.sin((anim.blockImpactTimer / BLOCK_IMPACT_DUR) * Math.PI);
    spineRx += bi * 0.18;
    headRx -= bi * 0.08;
    hipsY -= bi * 0.06;
    hipsZ += bi * 0.05;
    lArmRx -= bi * 0.16;
    rArmRx -= bi * 0.16;
    lElbRx += bi * 0.18;
    rElbRx += bi * 0.18;
  }

  if (anim.recoilTimer > 0) {
    const fl = Math.sin((anim.recoilTimer / RECOIL_DUR) * Math.PI);
    spineRx += fl * 0.26 * anim.recoilFwd;
    spineRy += fl * 0.22 * anim.recoilSide;
    spineRz += fl * 0.12 * -anim.recoilSide;
    headRx += fl * 0.18 * anim.recoilFwd;
    headRy -= fl * 0.14 * anim.recoilSide;
  }

  if (u.chillTimer > 0 && !isFar) {
    const sh = Math.sin(simTime * 34 + anim.idleSeed) * 0.025;
    spineRz += sh;
    lArmRz -= Math.abs(sh) * 0.6;
    rArmRz += Math.abs(sh) * 0.6;
  }

  // --- APPLY STAGGERED JOINT DAMPING ---
  const kCore = isMenu ? 10 : overrideJointSpeed > 0 ? Math.min(26, overrideJointSpeed) : 16;
  const kLimb = isMenu ? 10 : overrideJointSpeed > 0 ? overrideJointSpeed : 22;
  const kHead = isMenu ? 10 : 18;

  rig.hips.position.x = damp(rig.hips.position.x, hipsX, kCore, renderDt);
  rig.hips.position.y = damp(rig.hips.position.y, hipsY, kCore, renderDt);
  rig.hips.position.z = damp(rig.hips.position.z, hipsZ, kCore, renderDt);
  rig.hips.scale.set(1, 1, 1);

  if (applyDirectHipsRot) {
    rig.hips.rotation.x = hipsRx;
    rig.hips.rotation.y = hipsRy;
    rig.hips.rotation.z = hipsRz;
  } else {
    // Wrap accumulated spin/roll angles so damping takes the shortest path (no rewind spin!)
    rig.hips.rotation.x = damp(wrapAngle(rig.hips.rotation.x), hipsRx, kCore, renderDt);
    rig.hips.rotation.y = damp(wrapAngle(rig.hips.rotation.y), hipsRy, kCore, renderDt);
    rig.hips.rotation.z = damp(wrapAngle(rig.hips.rotation.z), hipsRz, kCore, renderDt);
  }

  rig.spine.rotation.x = damp(rig.spine.rotation.x, spineRx, kCore, renderDt);
  rig.spine.rotation.y = damp(rig.spine.rotation.y, spineRy, kCore, renderDt);
  rig.spine.rotation.z = damp(rig.spine.rotation.z, spineRz, kCore, renderDt);

  rig.headPivot.rotation.x = damp(rig.headPivot.rotation.x, headRx, kHead, renderDt);
  rig.headPivot.rotation.y = damp(rig.headPivot.rotation.y, headRy, kHead, renderDt);
  rig.headPivot.rotation.z = damp(rig.headPivot.rotation.z, headRz, kHead, renderDt);

  rig.leftArm.rotation.x = damp(rig.leftArm.rotation.x, lArmRx, kLimb, renderDt);
  rig.leftArm.rotation.y = damp(rig.leftArm.rotation.y, lArmRy, kLimb, renderDt);
  rig.leftArm.rotation.z = damp(rig.leftArm.rotation.z, lArmRz, kLimb, renderDt);
  rig.leftElbow.rotation.x = damp(rig.leftElbow.rotation.x, lElbRx, kLimb, renderDt);

  rig.rightArm.rotation.x = damp(rig.rightArm.rotation.x, rArmRx, kLimb, renderDt);
  rig.rightArm.rotation.y = damp(rig.rightArm.rotation.y, rArmRy, kLimb, renderDt);
  rig.rightArm.rotation.z = damp(rig.rightArm.rotation.z, rArmRz, kLimb, renderDt);
  rig.rightElbow.rotation.x = damp(rig.rightElbow.rotation.x, rElbRx, kLimb, renderDt);

  rig.leftItemMount.rotation.x = damp(rig.leftItemMount.rotation.x, mountLRx, kLimb, renderDt);
  rig.leftItemMount.rotation.y = damp(rig.leftItemMount.rotation.y, mountLRy, kLimb, renderDt);
  rig.leftItemMount.rotation.z = damp(rig.leftItemMount.rotation.z, mountLRz, kLimb, renderDt);
  rig.rightItemMount.rotation.x = damp(rig.rightItemMount.rotation.x, mountRRx, kLimb, renderDt);
  rig.rightItemMount.rotation.y = damp(rig.rightItemMount.rotation.y, mountRRy, kLimb, renderDt);
  rig.rightItemMount.rotation.z = damp(rig.rightItemMount.rotation.z, mountRRz, kLimb, renderDt);

  rig.leftLeg.rotation.x = damp(rig.leftLeg.rotation.x, lLegRx, kLimb, renderDt);
  rig.leftLeg.rotation.y = damp(rig.leftLeg.rotation.y, lLegRy, kLimb, renderDt);
  rig.leftLeg.rotation.z = damp(rig.leftLeg.rotation.z, lLegRz, kLimb, renderDt);
  rig.leftKnee.rotation.x = damp(rig.leftKnee.rotation.x, lKneeRx, kLimb, renderDt);

  rig.rightLeg.rotation.x = damp(rig.rightLeg.rotation.x, rLegRx, kLimb, renderDt);
  rig.rightLeg.rotation.y = damp(rig.rightLeg.rotation.y, rLegRy, kLimb, renderDt);
  rig.rightLeg.rotation.z = damp(rig.rightLeg.rotation.z, rLegRz, kLimb, renderDt);
  rig.rightKnee.rotation.x = damp(rig.rightKnee.rotation.x, rKneeRx, kLimb, renderDt);

  // --- SECONDARY MOTION (CAPE & SMOOTHED SKIRTS) ---
  if (rig.capePivot) {
    if (isFar) {
      rig.capePivot.rotation.x = damp(rig.capePivot.rotation.x, -0.06, 10, renderDt);
      rig.capePivot.rotation.z = damp(rig.capePivot.rotation.z, 0, 10, renderDt);
    } else {
      const flutter = Math.sin(simTime * 10.5 + anim.idleSeed) * 0.045 * runAmt;
      const carrierFlare = u.carrierSpeedBoostTimer > 0 ? -0.14 : 0;
      const baseCapeX = -runAmt * 0.36 - Math.abs(Math.sin(tCycle)) * 0.09 * runAmt + carrierFlare + flutter;
      const capeTargetX = clamp(
        capeForceX < 0 ? Math.min(baseCapeX, capeForceX) : baseCapeX,
        -0.78,
        0.08
      );
      const capeTargetZ = clamp(
        anim.yawRate * 0.042 * (0.3 + runAmt) - strafeSign * strafeAmt * 0.14 + capeForceZ,
        -0.38,
        0.38
      );
      rig.capePivot.rotation.x = damp(rig.capePivot.rotation.x, capeTargetX, 11, renderDt);
      rig.capePivot.rotation.z = damp(rig.capePivot.rotation.z, capeTargetZ, 11, renderDt);
    }
  }
  if (rig.frontSkirtPivot && rig.backSkirtPivot) {
    const maxFwd = Math.max(0, rig.leftLeg.rotation.x, rig.rightLeg.rotation.x);
    const maxBack = Math.min(0, rig.leftLeg.rotation.x, rig.rightLeg.rotation.x);
    rig.frontSkirtPivot.rotation.x = damp(rig.frontSkirtPivot.rotation.x, maxFwd * 0.64, 18, renderDt);
    rig.backSkirtPivot.rotation.x = damp(rig.backSkirtPivot.rotation.x, maxBack * 0.64, 18, renderDt);
  }

  // --- CLASS FX MESHES ---
  if (rig.slashArc && rig.slashMat) {
    rig.slashArc.visible = showSlash;
    if (showSlash) {
      rig.slashArc.rotation.z = slashRotZ;
      rig.slashArc.scale.setScalar(slashScale);
      rig.slashMat.opacity = slashOpacity;
    }
  }
  if (rig.crystalPivot && rig.crystalMat) {
    rig.crystalPivot.rotation.z += renderDt * crystalSpinSpeed;
    rig.crystalPivot.rotation.y += renderDt * crystalSpinSpeed * 0.5;
    if (!isFar) {
      rig.crystalPivot.position.z = -1.12 + Math.sin(simTime * 3.8 + anim.idleSeed) * 0.03;
    }
    rig.crystalMat.emissive.copy(anim.frostTimer > 0 ? _colWhite : _colCyan);
    rig.crystalMat.emissiveIntensity = crystalGlow;
  }
  if (rig.barrierMesh && rig.barrierMat) {
    rig.barrierMesh.visible = showBarrier;
    if (showBarrier) {
      rig.barrierMat.opacity = 0.38 + Math.sin(simTime * 9.0) * 0.08;
    }
  }

  return true;
}
