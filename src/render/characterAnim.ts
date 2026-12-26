import * as THREE from 'three';
import type { Unit } from '../types';
import type { CharacterRig } from './characterModels';

export interface CharacterAnimState {
  phase: number;
  prevY: number;
  vy: number;
  prevAlive: boolean;
  prevGrounded: boolean;
  prevHasSpear: boolean;
  prevAttackTimer: number;
  prevSpecialCooldown: number;
  prevHitFlash: number;
  landSquash: number;
  recoilTimer: number;
  throwTimer: number;
  throwDur: number;
  shotTimer: number;
  shotDur: number;
  frostTimer: number;
  frostDur: number;
  volleyFlourish: number;
  deathTimer: number;
  deathDir: number;
  idleSeed: number;
}

const DEATH_FALL_DUR = 0.42;
const DEATH_LINGER_DUR = 0.55;
const DEATH_SINK_DUR = 0.40;
const DEATH_TOTAL_DUR = DEATH_FALL_DUR + DEATH_LINGER_DUR + DEATH_SINK_DUR;

const BOW_HALF_H = 0.54;
const BOW_REST_Y = 0.16;
const BOW_ARROW_HALF = 0.44;

const _colRed = new THREE.Color('#ff3333');
const _colBlue = new THREE.Color('#93c5fd');
const _colGold = new THREE.Color('#fbbf24');
const _colFreeze = new THREE.Color('#7dd3fc');
const _colChill = new THREE.Color('#38bdf8');
const _colWhite = new THREE.Color('#e0f2fe');
const _colCyan = new THREE.Color('#22d3ee');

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

function damp(cur: number, target: number, lambda: number, dt: number): number {
  if (dt <= 0) return cur;
  return cur + (target - cur) * (1 - Math.exp(-lambda * dt));
}

export function createCharacterAnimState(u: Unit): CharacterAnimState {
  return {
    phase: (u.id * 1.73) % (Math.PI * 2),
    prevY: u.y,
    vy: 0,
    prevAlive: u.alive,
    prevGrounded: u.wasGrounded,
    prevHasSpear: u.hasSpear,
    prevAttackTimer: u.attackTimer,
    prevSpecialCooldown: u.specialCooldown,
    prevHitFlash: u.hitFlashTimer,
    landSquash: 0,
    recoilTimer: 0,
    throwTimer: 0,
    throwDur: 0.34,
    shotTimer: 0,
    shotDur: 0.36,
    frostTimer: 0,
    frostDur: 0.44,
    volleyFlourish: 0,
    deathTimer: 0,
    deathDir: u.id % 2 === 0 ? 1 : -1,
    idleSeed: (u.id * 0.91) % 6.28,
  };
}

export function resetCharacterAnimState(anim: CharacterAnimState, u: Unit) {
  anim.prevY = u.y;
  anim.vy = 0;
  anim.prevAlive = u.alive;
  anim.prevGrounded = u.wasGrounded;
  anim.prevHasSpear = u.hasSpear;
  anim.prevAttackTimer = u.attackTimer;
  anim.prevSpecialCooldown = u.specialCooldown;
  anim.prevHitFlash = u.hitFlashTimer;
  anim.landSquash = 0;
  anim.recoilTimer = 0;
  anim.throwTimer = 0;
  anim.shotTimer = 0;
  anim.frostTimer = 0;
  anim.volleyFlourish = 0;
  anim.deathTimer = 0;
}

function updateBowString(rig: CharacterRig, drawAmt: number) {
  if (!rig.bowStringUpper || !rig.bowStringLower || !rig.nockedArrow) return;
  const pull = clamp01(drawAmt) * 0.36;
  const len = Math.hypot(BOW_HALF_H, pull);
  const ang = Math.atan2(pull, BOW_HALF_H);

  rig.bowStringUpper.position.set(0, BOW_REST_Y + pull * 0.5, -BOW_HALF_H * 0.5);
  rig.bowStringUpper.scale.set(1, 1, len);
  rig.bowStringUpper.rotation.x = -ang;

  rig.bowStringLower.position.set(0, BOW_REST_Y + pull * 0.5, BOW_HALF_H * 0.5);
  rig.bowStringLower.scale.set(1, 1, len);
  rig.bowStringLower.rotation.x = ang;

  rig.nockedArrow.position.set(0, BOW_REST_Y + pull - BOW_ARROW_HALF, 0);
}

function setRootDefault(rig: CharacterRig) {
  rig.root.position.set(0, 0, 0);
  rig.root.rotation.set(0, 0, 0);
  rig.root.scale.set(1, 1, 1);
  rig.hips.scale.set(1, 1, 1);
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
  // Handle death transition & collapse animation
  if (!u.alive) {
    if (anim.prevAlive) {
      anim.prevAlive = false;
      anim.deathTimer = 0;
      anim.throwTimer = 0;
      anim.shotTimer = 0;
      anim.frostTimer = 0;
      rig.teamMat.emissive.copy(_colRed);
      rig.teamMat.emissiveIntensity = 0.65;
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

    const fallT = easeOutCubic(anim.deathTimer / DEATH_FALL_DUR);
    const sinkT =
      anim.deathTimer > DEATH_FALL_DUR + DEATH_LINGER_DUR
        ? clamp01((anim.deathTimer - DEATH_FALL_DUR - DEATH_LINGER_DUR) / DEATH_SINK_DUR)
        : 0;

    rig.root.rotation.set(fallT * 1.48, 0, fallT * anim.deathDir * 0.22);
    rig.root.position.set(0, fallT * 0.14 - sinkT * 0.52, fallT * 0.18);
    rig.root.scale.setScalar(Math.max(0.01, 1 - sinkT * 0.25));

    rig.leftArm.rotation.set(fallT * 0.85, 0, -fallT * 0.95);
    rig.rightArm.rotation.set(fallT * 0.65, 0, fallT * 1.05);
    rig.leftElbow.rotation.set(0.35, 0, 0);
    rig.rightElbow.rotation.set(0.25, 0, 0);
    rig.leftLeg.rotation.set(-fallT * 0.22, 0, -0.15);
    rig.rightLeg.rotation.set(fallT * 0.18, 0, 0.15);
    rig.leftKnee.rotation.set(-fallT * 0.25, 0, 0);
    rig.rightKnee.rotation.set(-fallT * 0.35, 0, 0);
    rig.teamMat.emissiveIntensity = Math.max(0, 0.65 * (1 - anim.deathTimer / 0.25));
    return true;
  }

  // Handle respawn
  if (!anim.prevAlive) {
    resetCharacterAnimState(anim, u);
    rig.leftItemMount.rotation.set(rig.baseMountL[0], rig.baseMountL[1], rig.baseMountL[2]);
    rig.rightItemMount.rotation.set(rig.baseMountR[0], rig.baseMountR[1], rig.baseMountR[2]);
  }

  setRootDefault(rig);

  // Detect action triggers straight from simulation Unit fields
  if (!isMenu && simDt > 0) {
    anim.vy = (u.y - anim.prevY) / Math.max(0.008, simDt);
    anim.prevY = u.y;

    if (!anim.prevGrounded && u.wasGrounded) {
      anim.landSquash = Math.min(1, Math.max(0.28, Math.abs(anim.vy) / 10));
    }
    anim.prevGrounded = u.wasGrounded;

    if (u.hitFlashTimer > anim.prevHitFlash + 0.04) {
      anim.recoilTimer = 0.16;
    }
    anim.prevHitFlash = u.hitFlashTimer;

    if (u.role === 'spearman' && anim.prevHasSpear && !u.hasSpear) {
      anim.throwDur = 0.34;
      anim.throwTimer = anim.throwDur;
    }
    anim.prevHasSpear = u.hasSpear;

    if (u.role === 'archer') {
      if (u.attackTimer > anim.prevAttackTimer + 0.05) {
        anim.shotDur = u.specialActiveTimer > 0 ? 0.26 : 0.38;
        anim.shotTimer = anim.shotDur;
      }
      if (u.specialCooldown > anim.prevSpecialCooldown + 1.0) {
        anim.volleyFlourish = 0.32;
      }
    } else if (u.role === 'mage') {
      if (u.specialCooldown > anim.prevSpecialCooldown + 1.0) {
        anim.frostDur = 0.44;
        anim.frostTimer = anim.frostDur;
      }
    }
    anim.prevAttackTimer = u.attackTimer;
    anim.prevSpecialCooldown = u.specialCooldown;

    if (anim.throwTimer > 0) anim.throwTimer = Math.max(0, anim.throwTimer - simDt);
    if (anim.shotTimer > 0) anim.shotTimer = Math.max(0, anim.shotTimer - simDt);
    if (anim.frostTimer > 0) anim.frostTimer = Math.max(0, anim.frostTimer - simDt);
    if (anim.volleyFlourish > 0) anim.volleyFlourish = Math.max(0, anim.volleyFlourish - simDt);
    if (anim.recoilTimer > 0) anim.recoilTimer = Math.max(0, anim.recoilTimer - simDt);
    if (anim.landSquash > 0) anim.landSquash = Math.max(0, anim.landSquash - simDt * 4.8);
  } else if (isMenu) {
    anim.prevY = u.y;
  }

  // Status visual FX
  if (rig.playerRing) {
    rig.playerRing.visible = !isMenu;
  }
  if (rig.spearMesh) {
    rig.spearMesh.visible = u.role === 'spearman' && u.hasSpear;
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
    rig.teamMat.emissiveIntensity = 0.42;
  } else if (u.freezeTimer > 0) {
    rig.teamMat.emissive.copy(_colFreeze);
    rig.teamMat.emissiveIntensity = 0.58;
  } else if (u.chillTimer > 0) {
    rig.teamMat.emissive.copy(_colChill);
    rig.teamMat.emissiveIntensity = 0.24;
  } else {
    rig.teamMat.emissiveIntensity = 0;
  }

  // Frozen: hard-stop limbs for crisp ice-statue feedback
  if (u.freezeTimer > 0) {
    if (rig.barrierMesh) rig.barrierMesh.visible = false;
    if (rig.slashArc) rig.slashArc.visible = false;
    if (rig.crystalMat) {
      rig.crystalMat.emissive.copy(_colFreeze);
      rig.crystalMat.emissiveIntensity = 0.35;
    }
    return true;
  }

  // Advance locomotion phase (paused during hitstop when simDt === 0)
  const moveSpd = isMenu ? 0 : u.speedNorm;
  const runAmt = clamp01((moveSpd - 0.3) / 6.5);
  const stepFreq = 2.6 + runAmt * 8.2;
  anim.phase += (isMenu ? renderDt : simDt) * stepFreq;

  const tCycle = anim.phase;
  const breath = isFar ? 0 : Math.sin(simTime * 2.4 + anim.idleSeed);
  const groundedStand = (isMenu || u.wasGrounded) && runAmt <= 0.04;

  // Target joint angles
  let hipsY = rig.baseHipsY + breath * 0.015;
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
  let lLegRz = -0.04;
  let lKneeRx = -0.06;
  let rLegRx = 0;
  let rLegRz = 0.04;
  let rKneeRx = -0.06;

  let mountLRx = rig.baseMountL[0];
  let mountLRy = rig.baseMountL[1];
  let mountLRz = rig.baseMountL[2];
  let mountRRx = rig.baseMountR[0];
  let mountRRy = rig.baseMountR[1];
  let mountRRz = rig.baseMountR[2];

  // --- LOWER BODY (layered locomotion + jump/air) ---
  if (!isMenu && !u.wasGrounded) {
    const rising = anim.vy > 0.6;
    if (rising) {
      lLegRx = 0.42;
      lKneeRx = -0.68;
      rLegRx = -0.22;
      rKneeRx = -0.42;
      spineRx = -0.14;
      hipsY = rig.baseHipsY + 0.05;
    } else {
      lLegRx = 0.20;
      lKneeRx = -0.30;
      rLegRx = -0.30;
      rKneeRx = -0.36;
      spineRx = 0.06;
    }
  } else if (runAmt > 0.04) {
    const s = Math.sin(tCycle);
    const c = Math.cos(tCycle);
    const stride = 0.85 * runAmt;
    lLegRx = s * stride;
    rLegRx = -s * stride;
    lKneeRx = -Math.max(0, -c) * 0.95 * runAmt - 0.12 * runAmt;
    rKneeRx = -Math.max(0, c) * 0.95 * runAmt - 0.12 * runAmt;
    hipsY = rig.baseHipsY + Math.abs(s) * 0.065 * runAmt - 0.03 * runAmt;
    spineRx = -0.16 * runAmt;
    spineRy = -s * 0.12 * runAmt;
    // Counter-swing arms base (overridden by class combat below)
    lArmRx = -s * 0.55 * runAmt;
    rArmRx = s * 0.55 * runAmt;
    lElbRx = 0.45 + 0.25 * runAmt;
    rElbRx = 0.45 + 0.25 * runAmt;
  }

  // Landing squash & stretch
  let squashX = 1;
  let squashY = 1;
  if (anim.landSquash > 0.01) {
    const sq = Math.sin(anim.landSquash * Math.PI * 0.5);
    squashY = 1 - sq * 0.16;
    squashX = 1 + sq * 0.11;
    hipsY -= sq * 0.08;
  } else if (!isMenu && !u.wasGrounded && anim.vy > 2.2) {
    squashY = 1.07;
    squashX = 0.95;
  }

  // Shared grounded defensive crouch for all classes when blocking
  const applyBlockCrouch = () => {
    if (isMenu || !u.wasGrounded) return;
    if (runAmt <= 0.04) {
      hipsY = 0.72 + breath * 0.01;
      lLegRx = 0.54;
      lLegRz = -0.12;
      lKneeRx = -0.54;
      rLegRx = -0.50;
      rLegRz = 0.12;
      rKneeRx = -0.16;
    } else {
      hipsY -= 0.04;
    }
  };

  // --- UPPER BODY (class stances, attacks, blocks, specials) ---
  const swingProg = u.swingTimer > 0 ? 1 - u.swingTimer / Math.max(0.01, u.swingDuration) : 0;
  let showSlash = false;
  let slashOpacity = 0;
  let slashRotZ = 0;
  let slashScale = 1.0;
  let bowDraw = 0;
  let showArrow = true;
  let crystalGlow = 0.85;
  let crystalSpinSpeed = 2.0;
  let showBarrier = false;

  if (u.stunTimer > 0) {
    const wob = Math.sin(simTime * 11.5 + anim.idleSeed);
    spineRx = 0.18;
    spineRz = wob * 0.14;
    headRx = 0.28;
    headRy = wob * 0.36;
    lArmRx = 0.22;
    lArmRz = -0.58;
    rArmRx = 0.22;
    rArmRz = 0.58;
    lElbRx = 0.72;
    rElbRx = 0.72;
    rig.stunRing.rotation.y = simTime * 5.2;
  } else if (u.role === 'knight') {
    if (u.dashTimer > 0) {
      // Battering ram shield charge
      spineRx = -0.44;
      spineRy = 0.14;
      headRx = 0.26;
      hipsY -= 0.08;
      lArmRx = 1.05;
      lArmRz = 0.52;
      lElbRx = 0.75;
      rArmRx = 0.42;
      rArmRz = 0.48;
      rElbRx = 0.25;
      showSlash = true;
      slashOpacity = 0.65;
      slashRotZ = 0;
      slashScale = 1.08;
    } else if (u.swingTimer > 0) {
      const p = swingProg;
      if (u.attackComboStep === 0) {
        // High-right -> low-left diagonal cleave
        if (p < 0.28) {
          const k = easeOutCubic(p / 0.28);
          spineRy = -0.52 * k;
          spineRx = 0.10 * k;
          rArmRx = 0.32 + 1.85 * k;
          rArmRz = 0.16 + 0.42 * k;
          rElbRx = 0.62 - 0.22 * k;
        } else {
          const k = easeOutCubic((p - 0.28) / 0.72);
          spineRy = -0.52 + 1.12 * k;
          spineRx = 0.10 - 0.36 * k;
          rArmRx = 2.17 - 1.62 * k;
          rArmRy = 0.45 * k;
          rArmRz = 0.58 - 1.02 * k;
          rElbRx = 0.40 - 0.16 * k;
          if (p > 0.24 && p < 0.80) {
            showSlash = true;
            slashOpacity = Math.sin(((p - 0.24) / 0.56) * Math.PI) * 0.72;
            slashRotZ = -0.45;
          }
        }
      } else {
        // Left backhand -> wide right slash
        if (p < 0.26) {
          const k = easeOutCubic(p / 0.26);
          spineRy = 0.50 * k;
          rArmRx = 0.35 + 0.90 * k;
          rArmRy = 0.62 * k;
          rArmRz = -0.68 * k;
          rElbRx = 0.52;
        } else {
          const k = easeOutCubic((p - 0.26) / 0.74);
          spineRy = 0.50 - 1.02 * k;
          spineRx = -0.22 * k;
          rArmRx = 1.25 - 0.25 * k;
          rArmRy = 0.62 - 1.22 * k;
          rArmRz = -0.68 + 1.42 * k;
          rElbRx = 0.52 - 0.32 * k;
          if (p > 0.24 && p < 0.80) {
            showSlash = true;
            slashOpacity = Math.sin(((p - 0.24) / 0.56) * Math.PI) * 0.72;
            slashRotZ = 0.42;
          }
        }
      }
      lArmRx = 0.48;
      lArmRz = -0.24;
      lElbRx = 0.88;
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
      // Heroic idle / running guard
      const s = Math.sin(tCycle) * runAmt;
      lArmRx = 0.55 - s * 0.20;
      lArmRz = -0.18;
      lElbRx = 0.85;
      rArmRx = 0.32 + s * 0.26 + breath * 0.03;
      rArmRy = -0.10;
      rArmRz = 0.16;
      rElbRx = 0.65;
    }
  } else if (u.role === 'spearman') {
    if (anim.throwTimer > 0) {
      // Dramatic overhead javelin throw
      const p = 1 - anim.throwTimer / Math.max(0.01, anim.throwDur);
      if (p < 0.30) {
        const k = easeOutCubic(p / 0.30);
        spineRy = -0.45 * k;
        spineRx = 0.18 * k;
        rArmRx = 2.35 * k;
        rArmRz = 0.25;
        rElbRx = 0.35;
        lArmRx = 1.25 * k;
        lElbRx = 0.15;
      } else {
        const k = easeOutCubic((p - 0.30) / 0.70);
        spineRy = -0.45 + 0.90 * k;
        spineRx = 0.18 - 0.42 * k;
        rArmRx = 2.35 - 1.35 * k;
        rArmRz = 0.25 - 0.15 * k;
        rElbRx = 0.35 - 0.25 * k;
        lArmRx = 1.25 - 1.05 * k;
        lElbRx = 0.45;
      }
      headRx = -spineRx * 0.7;
      headRy = -spineRy;
    } else if (!u.hasSpear) {
      // Unarmed fist fighting
      if (u.swingTimer > 0) {
        const punch = Math.sin(swingProg * Math.PI);
        if (u.attackComboStep === 0) {
          spineRy = 0.36 * punch;
          rArmRx = 0.55 + 1.05 * punch;
          rElbRx = 1.35 - 1.25 * punch;
          lArmRx = 0.72;
          lElbRx = 1.28;
        } else {
          spineRy = -0.36 * punch;
          lArmRx = 0.55 + 1.05 * punch;
          lElbRx = 1.35 - 1.25 * punch;
          rArmRx = 0.72;
          rElbRx = 1.28;
        }
        headRy = -spineRy * 0.85;
      } else if (u.isBlocking) {
        // High wide boxing guard with flared elbows visible from behind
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
    } else if (u.swingTimer > 0) {
      // Two-handed coiled windup -> straight athletic lunge thrust -> crisp recovery
      const p = swingProg;
      if (p < 0.28) {
        const k = easeOutCubic(p / 0.28);
        spineRx = lerp(-0.14, -0.14, k);
        spineRy = lerp(-0.32, -0.44, k);
        headRx = 0.12;
        headRy = -spineRy;
        rArmRx = lerp(-0.82, -0.85, k);
        rArmRy = lerp(0.61, 0.02, k);
        rArmRz = lerp(0.60, 0.64, k);
        rElbRx = lerp(1.90, 2.04, k);
        mountRRx = lerp(-0.81, -0.65, k);
        mountRRy = lerp(-0.09, 0.22, k);
        lArmRx = lerp(0.82, 0.88, k);
        lArmRy = 0;
        lArmRz = lerp(0.56, 0.48, k);
        lElbRx = lerp(1.08, 1.04, k);
      } else if (p < 0.72) {
        const k = easeOutCubic(clamp01((p - 0.28) / 0.24));
        if (!isMenu && u.wasGrounded && runAmt <= 0.04) {
          hipsY = lerp(0.74, 0.71, k);
          lLegRx = lerp(0.44, 0.58, k);
          lLegRz = -0.06;
          lKneeRx = lerp(-0.44, -0.58, k);
          rLegRx = lerp(-0.42, -0.58, k);
          rLegRz = 0.06;
          rKneeRx = lerp(-0.16, -0.08, k);
        }
        spineRx = lerp(-0.14, -0.26, k);
        spineRy = lerp(-0.44, 0.26, k);
        headRx = lerp(0.12, 0.20, k);
        headRy = -spineRy;
        rArmRx = lerp(-0.85, 1.31, k);
        rArmRy = lerp(0.02, -0.14, k);
        rArmRz = lerp(0.64, 0.12, k);
        rElbRx = lerp(2.04, 0.87, k);
        mountRRx = lerp(-0.65, -1.80, k);
        mountRRy = lerp(0.22, -0.07, k);
        lArmRx = lerp(0.88, -0.38, k);
        lArmRy = lerp(0, 0.12, k);
        lArmRz = lerp(0.48, -0.36, k);
        lElbRx = lerp(1.04, 0.88, k);
      } else {
        const k = easeOutCubic(clamp01((p - 0.72) / 0.28));
        if (!isMenu && u.wasGrounded && runAmt <= 0.04) {
          hipsY = lerp(0.71, 0.74, k);
          lLegRx = lerp(0.58, 0.44, k);
          lLegRz = -0.06;
          lKneeRx = lerp(-0.58, -0.44, k);
          rLegRx = lerp(-0.58, -0.42, k);
          rLegRz = 0.06;
          rKneeRx = lerp(-0.08, -0.16, k);
        }
        spineRx = lerp(-0.26, -0.14, k);
        spineRy = lerp(0.26, -0.32, k);
        headRx = lerp(0.20, 0.12, k);
        headRy = -spineRy;
        rArmRx = lerp(1.31, -0.82, k);
        rArmRy = lerp(-0.14, 0.61, k);
        rArmRz = lerp(0.12, 0.60, k);
        rElbRx = lerp(0.87, 1.90, k);
        mountRRx = lerp(-1.80, -0.81, k);
        mountRRy = lerp(-0.07, -0.09, k);
        lArmRx = lerp(-0.38, 0.82, k);
        lArmRy = lerp(0.12, 0, k);
        lArmRz = lerp(-0.36, 0.56, k);
        lElbRx = lerp(0.88, 1.08, k);
      }
    } else if (u.isBlocking) {
      // Unmistakable high diagonal two-handed cross-body parry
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
      // Aggressive bladed two-handed spear guard (idle -> battle charge)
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
      spineRx = lerp(-0.14, -0.26, runAmt);
      spineRy = lerp(-0.32, -0.26, runAmt);
      headRx = lerp(0.12, 0.20, runAmt);
      headRy = -spineRy;
      rArmRx = lerp(-0.82, -0.83, runAmt) + surge + breath * 0.02;
      rArmRy = lerp(0.61, 0.59, runAmt);
      rArmRz = lerp(0.60, 0.65, runAmt);
      rElbRx = lerp(1.90, 1.80, runAmt);
      mountRRx = lerp(-0.81, -0.59, runAmt);
      mountRRy = lerp(-0.09, -0.13, runAmt);
      lArmRx = lerp(0.82, 0.87, runAmt) - surge;
      lArmRy = 0;
      lArmRz = lerp(0.56, 0.66, runAmt);
      lElbRx = lerp(1.08, 1.04, runAmt);
    }
  } else if (u.role === 'archer') {
    if (rig.bowMat) {
      rig.bowMat.emissiveIntensity =
        u.specialActiveTimer > 0 ? 0.55 + Math.sin(simTime * 14) * 0.22 : 0;
    }
    if (u.isBlocking) {
      // Diagonal bow shield held firmly across chest/face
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
      const k = Math.sin((anim.volleyFlourish / 0.32) * Math.PI);
      spineRx = 0.14 * k;
      lArmRx = 1.85;
      lElbRx = 0.18;
      rArmRx = 1.45;
      rElbRx = 0.65;
      bowDraw = 0.4 * k;
    } else if (anim.shotTimer > 0) {
      const p = 1 - anim.shotTimer / Math.max(0.01, anim.shotDur);
      lArmRx = 1.46;
      lArmRz = -0.04;
      lElbRx = 0.12;
      spineRy = 0.22;
      if (p < 0.35) {
        // Snap release recoil from drawn pose
        const rel = 1 - easeOutCubic(p / 0.35);
        bowDraw = rel;
        lArmRx = 1.46 + rel * 0.04;
        rArmRx = 1.42;
        rArmRz = 0.18 + (1 - rel) * 0.22;
        rElbRx = 1.45 + (1 - rel) * 0.35;
        showArrow = p > 0.28;
      } else {
        // Re-nock & draw next arrow
        const dr = easeOutCubic((p - 0.35) / 0.65);
        bowDraw = dr * 0.72;
        rArmRx = 1.15 + dr * 0.27;
        rArmRz = 0.16;
        rElbRx = 0.90 + dr * 0.58;
        showArrow = true;
      }
    } else {
      const s = Math.sin(tCycle) * runAmt;
      lArmRx = 0.75 - s * 0.22;
      lArmRz = -0.12;
      lElbRx = 0.45;
      rArmRx = 0.35 + s * 0.28;
      rArmRz = 0.14;
      rElbRx = 0.75;
      bowDraw = 0.15;
    }
    if (rig.nockedArrow) {
      rig.nockedArrow.visible = showArrow;
    }
    updateBowString(rig, bowDraw);
  } else {
    // Mage
    if (anim.frostTimer > 0) {
      const p = 1 - anim.frostTimer / Math.max(0.01, anim.frostDur);
      crystalSpinSpeed = 12;
      crystalGlow = 2.0;
      if (p < 0.42) {
        const k = easeOutCubic(p / 0.42);
        spineRx = 0.18 * k;
        rArmRx = 1.98 * k + 0.2;
        rElbRx = 0.24;
        lArmRx = 1.80 * k;
        lElbRx = 0.28;
        mountRRx = rig.baseMountR[0] - 0.35 * k;
      } else {
        const k = easeOutCubic((p - 0.42) / 0.58);
        spineRx = 0.18 - 0.44 * k;
        rArmRx = 2.18 - 1.05 * k;
        rElbRx = 0.24;
        lArmRx = 1.80 - 0.65 * k;
        lElbRx = 0.35;
        mountRRx = rig.baseMountR[0] - 0.35 - 0.42 * k;
      }
    } else if (u.swingTimer > 0) {
      const th = Math.sin(swingProg * Math.PI);
      spineRy = 0.22 * th;
      spineRx = -0.18 * th;
      rArmRx = 0.30 + 0.90 * th;
      rElbRx = 0.60 - 0.38 * th;
      mountRRx = rig.baseMountR[0] - 0.68 * th;
      lArmRx = 0.45 * th + 0.20;
      lElbRx = 0.55;
      crystalSpinSpeed = 7.5;
      crystalGlow = 1.45;
    } else if (u.isBlocking) {
      // Diagonal staff guard bracing the arcane barrier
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
      crystalGlow = 1.35;
      crystalSpinSpeed = 5.0;
    } else {
      const s = Math.sin(tCycle) * runAmt;
      rArmRx = 0.25 + s * 0.22 + breath * 0.03;
      rArmRz = 0.14;
      rElbRx = 0.65;
      lArmRx = 0.16 - s * 0.28;
      lElbRx = 0.48;
    }
  }

  // Hit recoil additive flinch
  if (anim.recoilTimer > 0) {
    const fl = Math.sin((anim.recoilTimer / 0.16) * Math.PI);
    spineRx += fl * 0.26;
    headRx += fl * 0.18;
  }

  // Apply damped joints (faster snap on spearman thrust)
  const k = isMenu ? 10 : u.role === 'spearman' && u.hasSpear && u.swingTimer > 0 ? 30 : 22;
  rig.hips.position.y = damp(rig.hips.position.y, hipsY, k, renderDt);
  rig.hips.scale.set(squashX, squashY, squashX);

  rig.spine.rotation.x = damp(rig.spine.rotation.x, spineRx, k, renderDt);
  rig.spine.rotation.y = damp(rig.spine.rotation.y, spineRy, k, renderDt);
  rig.spine.rotation.z = damp(rig.spine.rotation.z, spineRz, k, renderDt);

  rig.headPivot.rotation.x = damp(rig.headPivot.rotation.x, headRx, k, renderDt);
  rig.headPivot.rotation.y = damp(rig.headPivot.rotation.y, headRy, k, renderDt);
  rig.headPivot.rotation.z = damp(rig.headPivot.rotation.z, headRz, k, renderDt);

  rig.leftArm.rotation.x = damp(rig.leftArm.rotation.x, lArmRx, k, renderDt);
  rig.leftArm.rotation.y = damp(rig.leftArm.rotation.y, lArmRy, k, renderDt);
  rig.leftArm.rotation.z = damp(rig.leftArm.rotation.z, lArmRz, k, renderDt);
  rig.leftElbow.rotation.x = damp(rig.leftElbow.rotation.x, lElbRx, k, renderDt);

  rig.rightArm.rotation.x = damp(rig.rightArm.rotation.x, rArmRx, k, renderDt);
  rig.rightArm.rotation.y = damp(rig.rightArm.rotation.y, rArmRy, k, renderDt);
  rig.rightArm.rotation.z = damp(rig.rightArm.rotation.z, rArmRz, k, renderDt);
  rig.rightElbow.rotation.x = damp(rig.rightElbow.rotation.x, rElbRx, k, renderDt);

  rig.leftItemMount.rotation.x = damp(rig.leftItemMount.rotation.x, mountLRx, k, renderDt);
  rig.leftItemMount.rotation.y = damp(rig.leftItemMount.rotation.y, mountLRy, k, renderDt);
  rig.leftItemMount.rotation.z = damp(rig.leftItemMount.rotation.z, mountLRz, k, renderDt);
  rig.rightItemMount.rotation.x = damp(rig.rightItemMount.rotation.x, mountRRx, k, renderDt);
  rig.rightItemMount.rotation.y = damp(rig.rightItemMount.rotation.y, mountRRy, k, renderDt);
  rig.rightItemMount.rotation.z = damp(rig.rightItemMount.rotation.z, mountRRz, k, renderDt);

  rig.leftLeg.rotation.x = damp(rig.leftLeg.rotation.x, lLegRx, k, renderDt);
  rig.leftLeg.rotation.z = damp(rig.leftLeg.rotation.z, lLegRz, k, renderDt);
  rig.leftKnee.rotation.x = damp(rig.leftKnee.rotation.x, lKneeRx, k, renderDt);

  rig.rightLeg.rotation.x = damp(rig.rightLeg.rotation.x, rLegRx, k, renderDt);
  rig.rightLeg.rotation.z = damp(rig.rightLeg.rotation.z, rLegRz, k, renderDt);
  rig.rightKnee.rotation.x = damp(rig.rightKnee.rotation.x, rKneeRx, k, renderDt);

  // Secondary motion (skipped for distant bots)
  if (rig.capePivot) {
    const capeTarget = isFar
      ? -0.06
      : Math.max(-0.46, Math.min(0.06, -runAmt * 0.36 - Math.abs(Math.sin(tCycle)) * 0.08 * runAmt));
    rig.capePivot.rotation.x = damp(rig.capePivot.rotation.x, capeTarget, 12, renderDt);
  }
  if (rig.frontSkirtPivot && rig.backSkirtPivot) {
    const maxFwd = Math.max(0, rig.leftLeg.rotation.x, rig.rightLeg.rotation.x);
    const maxBack = Math.min(0, rig.leftLeg.rotation.x, rig.rightLeg.rotation.x);
    rig.frontSkirtPivot.rotation.x = maxFwd * 0.62;
    rig.backSkirtPivot.rotation.x = maxBack * 0.62;
  }

  // Class FX meshes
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