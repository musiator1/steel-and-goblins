import * as THREE from 'three';
import { UNIT_FEET_OFFSET, UNIT_HALF_HEIGHT, UNIT_RADIUS } from '../config';
import type { MapData } from '../maps/types';
import type { SimState, Team, Unit } from '../types';

interface UnitVisual {
  group: THREE.Group;
  modelRoot: THREE.Group;
  bodyMat: THREE.MeshStandardMaterial;
  swordPivot: THREE.Group;
  shieldMesh: THREE.Mesh;
  spearPivot: THREE.Group;
  bowMesh: THREE.Mesh;
  bowMat: THREE.MeshStandardMaterial;
  quiverMesh: THREE.Mesh;
  staffPivot: THREE.Group;
  barrierMesh: THREE.Mesh;
  helmCrest: THREE.Mesh;
  stunRing: THREE.Mesh;
  iceCageMesh: THREE.Mesh;
  hpBarGroup: THREE.Group;
  hpBarFill: THREE.Mesh;
  guardBarBg: THREE.Mesh;
  guardBarFill: THREE.Mesh;
}

interface FlagVisual {
  group: THREE.Group;
  clothPivot: THREE.Group;
  beacon: THREE.Mesh;
  beaconMat: THREE.MeshBasicMaterial;
}

interface FxVisual {
  group: THREE.Group;
  ringMesh?: THREE.Mesh;
  ringMat?: THREE.MeshBasicMaterial;
  domeMesh: THREE.Mesh;
  domeMat: THREE.MeshBasicMaterial;
}

export interface EntityVisuals {
  setMap: (map: MapData) => void;
  syncAll: (
    state: SimState,
    camera: THREE.Camera,
    isMenu: boolean,
    waveTime: number
  ) => void;
}

export function createEntityVisuals(
  scene: THREE.Scene,
  map: MapData,
  shockRingGeo: THREE.BufferGeometry,
  blastSphereGeo: THREE.BufferGeometry
): EntityVisuals {
  const poleGeo = new THREE.CylinderGeometry(0.06, 0.06, 3.0, 6);
  const poleMat = new THREE.MeshStandardMaterial({ color: '#ecc94b', metalness: 0.5, roughness: 0.35 });
  const clothGeo = new THREE.BoxGeometry(1.15, 0.68, 0.06);
  clothGeo.translate(0.575, 0, 0);
  const beaconGeo = new THREE.CylinderGeometry(0.16, 0.55, 14, 10, 1, true);

  function createFlagVisual(team: Team): FlagVisual {
    const color = team === 'blue' ? '#3182ce' : '#e53e3e';
    const group = new THREE.Group();

    const pole = new THREE.Mesh(poleGeo, poleMat);
    pole.position.y = 1.5;
    pole.castShadow = true;
    group.add(pole);

    const clothPivot = new THREE.Group();
    clothPivot.position.set(0, 2.55, 0);
    const cloth = new THREE.Mesh(
      clothGeo,
      new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.25 })
    );
    cloth.castShadow = true;
    clothPivot.add(cloth);
    group.add(clothPivot);

    const beaconMat = new THREE.MeshBasicMaterial({
      color: team === 'blue' ? '#63b3ed' : '#fc8181',
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const beacon = new THREE.Mesh(beaconGeo, beaconMat);

    scene.add(group, beacon);
    return { group, clothPivot, beacon, beaconMat };
  }

  const flagVisuals: Record<Team, FlagVisual> = {
    blue: createFlagVisual('blue'),
    red: createFlagVisual('red'),
  };

  // Shared class geometries/materials
  const capsuleGeo = new THREE.CapsuleGeometry(UNIT_RADIUS, UNIT_HALF_HEIGHT * 2, 4, 8);
  const noseGeo = new THREE.BoxGeometry(0.26, 0.16, 0.32);
  const noseMat = new THREE.MeshStandardMaterial({ color: '#f6ad55' });
  const crestGeo = new THREE.BoxGeometry(0.12, 0.24, 0.56);
  const crestMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.5, roughness: 0.3 });

  const swordGeo = new THREE.BoxGeometry(0.1, 1.35, 0.14);
  const swordMat = new THREE.MeshStandardMaterial({ color: '#cbd5e0', metalness: 0.45, roughness: 0.35 });
  const shieldGeo = new THREE.BoxGeometry(0.68, 0.88, 0.12);
  const shieldMat = new THREE.MeshStandardMaterial({ color: '#4a5568', metalness: 0.4, roughness: 0.45 });

  const spearShaftGeo = new THREE.CylinderGeometry(0.04, 0.04, 2.75, 6);
  spearShaftGeo.rotateX(Math.PI / 2);
  const spearTipGeo = new THREE.ConeGeometry(0.09, 0.36, 4);
  spearTipGeo.rotateX(-Math.PI / 2);
  const woodMat = new THREE.MeshStandardMaterial({ color: '#7b4b2a' });
  const tipMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.65, roughness: 0.25 });

  const bowGeo = new THREE.TorusGeometry(0.45, 0.045, 5, 10, Math.PI);
  const quiverGeo = new THREE.CylinderGeometry(0.12, 0.1, 0.58, 6);
  const quiverMat = new THREE.MeshStandardMaterial({ color: '#5b3a29' });

  const staffGeo = new THREE.CylinderGeometry(0.045, 0.04, 1.85, 6);
  const orbGeo = new THREE.SphereGeometry(0.15, 8, 8);
  const orbMat = new THREE.MeshBasicMaterial({ color: '#67e8f9' });
  const barrierGeo = new THREE.CylinderGeometry(0.72, 0.72, 1.25, 12, 1, true, -Math.PI * 0.36, Math.PI * 0.72);
  const barrierMat = new THREE.MeshBasicMaterial({
    color: '#67e8f9',
    transparent: true,
    opacity: 0.42,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const stunGeo = new THREE.TorusGeometry(0.42, 0.055, 6, 14);
  stunGeo.rotateX(Math.PI / 2);
  const stunMat = new THREE.MeshBasicMaterial({ color: '#facc15', toneMapped: false, fog: false });

  const iceCageGeo = new THREE.CylinderGeometry(0.42, 0.58, 1.88, 6);
  const iceCageMat = new THREE.MeshBasicMaterial({
    color: '#bae6fd',
    transparent: true,
    opacity: 0.44,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const hpBgGeo = new THREE.PlaneGeometry(1.12, 0.15);
  const hpBgMat = new THREE.MeshBasicMaterial({
    color: '#0d0d0d',
    transparent: true,
    opacity: 0.78,
    side: THREE.DoubleSide,
    depthTest: true,
    depthWrite: false,
    toneMapped: false,
    fog: false,
  });
  const hpFillGeo = new THREE.PlaneGeometry(1.02, 0.09);
  hpFillGeo.translate(0.51, 0, 0);
  const hpFillBlueMat = new THREE.MeshBasicMaterial({
    color: '#4ade80',
    transparent: true,
    opacity: 1,
    side: THREE.DoubleSide,
    depthTest: true,
    depthWrite: false,
    toneMapped: false,
    fog: false,
  });
  const hpFillRedMat = new THREE.MeshBasicMaterial({
    color: '#ff4f4f',
    transparent: true,
    opacity: 1,
    side: THREE.DoubleSide,
    depthTest: true,
    depthWrite: false,
    toneMapped: false,
    fog: false,
  });
  const guardBgGeo = new THREE.PlaneGeometry(1.12, 0.08);
  const guardFillGeo = new THREE.PlaneGeometry(1.02, 0.045);
  guardFillGeo.translate(0.51, 0, 0);
  const guardFillMat = new THREE.MeshBasicMaterial({
    color: '#93c5fd',
    transparent: true,
    opacity: 1,
    side: THREE.DoubleSide,
    depthTest: true,
    depthWrite: false,
    toneMapped: false,
    fog: false,
  });

  // Medieval arrow (local +Z toward flight direction for lookAt)
  const arrowShaftGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.96, 5);
  arrowShaftGeo.rotateX(Math.PI / 2);
  const arrowShaftMat = new THREE.MeshStandardMaterial({ color: '#6e4726', roughness: 0.85 });
  const arrowHeadGeo = new THREE.ConeGeometry(0.055, 0.22, 4);
  arrowHeadGeo.rotateX(Math.PI / 2);
  const arrowHeadMat = new THREE.MeshStandardMaterial({ color: '#cbd5e0', metalness: 0.65, roughness: 0.3 });
  const fletchGeoA = new THREE.BoxGeometry(0.14, 0.012, 0.22);
  const fletchGeoB = new THREE.BoxGeometry(0.012, 0.14, 0.22);
  const fletchMat = new THREE.MeshStandardMaterial({ color: '#e5e1d8', roughness: 0.9 });
  const arrowBandGeo = new THREE.BoxGeometry(0.055, 0.055, 0.06);
  const arrowBandBlueMat = new THREE.MeshBasicMaterial({ color: '#60a5fa' });
  const arrowBandRedMat = new THREE.MeshBasicMaterial({ color: '#f87171' });
  const arrowTrailGeo = new THREE.CylinderGeometry(0.022, 0.004, 0.72, 5);
  arrowTrailGeo.rotateX(Math.PI / 2);
  const arrowTrailMat = new THREE.MeshBasicMaterial({
    color: '#f1f5f9',
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
  });

  const boltGeo = new THREE.SphereGeometry(0.24, 10, 10);
  const boltBlueMat = new THREE.MeshBasicMaterial({ color: '#38bdf8' });
  const boltRedMat = new THREE.MeshBasicMaterial({ color: '#fb7185' });

  const frostCoreGeo = new THREE.IcosahedronGeometry(0.26, 0);
  const frostCoreMat = new THREE.MeshBasicMaterial({ color: '#e0f2fe', toneMapped: false });
  const frostShellGeo = new THREE.IcosahedronGeometry(0.42, 0);
  const frostShellMat = new THREE.MeshBasicMaterial({
    color: '#38bdf8',
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
  });
  const frostShardGeo = new THREE.OctahedronGeometry(0.12, 0);
  const frostShardMat = new THREE.MeshBasicMaterial({ color: '#bae6fd' });

  const spearRingGeo = new THREE.RingGeometry(0.32, 0.45, 16);
  spearRingGeo.rotateX(-Math.PI / 2);
  const spearRingBlueMat = new THREE.MeshBasicMaterial({
    color: '#60a5fa',
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
  });
  const spearRingRedMat = new THREE.MeshBasicMaterial({
    color: '#f87171',
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
  });

  const unitVisuals = new Map<number, UnitVisual>();
  const projectileMeshes = new Map<number, THREE.Object3D>();
  const droppedSpearMeshes = new Map<number, THREE.Group>();
  const stuckArrowMeshes = new Map<number, THREE.Group>();
  const effectVisuals = new Map<number, FxVisual>();

  const _quat = new THREE.Quaternion();
  const _yAxis = new THREE.Vector3(0, 1, 0);

  function buildSpearMesh(): THREE.Group {
    const g = new THREE.Group();
    const shaft = new THREE.Mesh(spearShaftGeo, woodMat);
    shaft.position.set(0, 0, -0.55);
    shaft.castShadow = true;
    const tip = new THREE.Mesh(spearTipGeo, tipMat);
    tip.position.set(0, 0, -2.05);
    tip.castShadow = true;
    g.add(shaft, tip);
    return g;
  }

  function buildSpearProjectileMesh(): THREE.Group {
    const wrapper = new THREE.Group();
    const inner = buildSpearMesh();
    inner.rotation.y = Math.PI;
    wrapper.add(inner);
    return wrapper;
  }

  function buildArrowMesh(team: Team, withTrail: boolean): THREE.Group {
    const g = new THREE.Group();
    const shaft = new THREE.Mesh(arrowShaftGeo, arrowShaftMat);
    const head = new THREE.Mesh(arrowHeadGeo, arrowHeadMat);
    head.position.z = 0.56;
    const fletchA = new THREE.Mesh(fletchGeoA, fletchMat);
    fletchA.position.z = -0.37;
    const fletchB = new THREE.Mesh(fletchGeoB, fletchMat);
    fletchB.position.z = -0.37;
    const band = new THREE.Mesh(arrowBandGeo, team === 'blue' ? arrowBandBlueMat : arrowBandRedMat);
    band.position.z = -0.22;
    g.add(shaft, head, fletchA, fletchB, band);

    if (withTrail) {
      const trail = new THREE.Mesh(arrowTrailGeo, arrowTrailMat);
      trail.position.z = -0.84;
      g.add(trail);
    }
    return g;
  }

  function buildFrostOrbMesh(): THREE.Group {
    const g = new THREE.Group();
    const core = new THREE.Mesh(frostCoreGeo, frostCoreMat);
    const spin = new THREE.Group();
    spin.name = 'spin';
    const shell = new THREE.Mesh(frostShellGeo, frostShellMat);
    const shardL = new THREE.Mesh(frostShardGeo, frostShardMat);
    shardL.position.set(0.52, 0, 0);
    const shardR = new THREE.Mesh(frostShardGeo, frostShardMat);
    shardR.position.set(-0.52, 0, 0);
    spin.add(shell, shardL, shardR);
    g.add(core, spin);
    return g;
  }

  function createUnitVisual(u: Unit): UnitVisual {
    const baseColor = u.isPlayer ? '#3182ce' : u.team === 'blue' ? '#2b6cb0' : '#c53030';
    const bodyMat = new THREE.MeshStandardMaterial({
      color: baseColor,
      emissive: '#ff4444',
      emissiveIntensity: 0,
    });

    const group = new THREE.Group();
    const modelRoot = new THREE.Group();
    modelRoot.position.set(0, -UNIT_FEET_OFFSET, 0);
    group.add(modelRoot);

    const mesh = new THREE.Mesh(capsuleGeo, bodyMat);
    mesh.position.y = UNIT_FEET_OFFSET;
    mesh.castShadow = true;
    modelRoot.add(mesh);

    const nose = new THREE.Mesh(noseGeo, noseMat);
    nose.position.set(0, UNIT_FEET_OFFSET + 0.45, -0.42);
    modelRoot.add(nose);

    const helmCrest = new THREE.Mesh(crestGeo, crestMat);
    helmCrest.position.set(0, UNIT_FEET_OFFSET + 0.96, -0.02);
    helmCrest.castShadow = true;
    modelRoot.add(helmCrest);

    const swordPivot = new THREE.Group();
    swordPivot.position.set(0.5, UNIT_FEET_OFFSET + 0.15, -0.25);
    const swordBlade = new THREE.Mesh(swordGeo, swordMat);
    swordBlade.position.set(0, 0.55, 0);
    swordBlade.castShadow = true;
    swordPivot.add(swordBlade);
    modelRoot.add(swordPivot);

    const shieldMesh = new THREE.Mesh(shieldGeo, shieldMat);
    shieldMesh.position.set(-0.5, UNIT_FEET_OFFSET + 0.2, -0.35);
    shieldMesh.rotation.y = 0.35;
    shieldMesh.castShadow = true;
    modelRoot.add(shieldMesh);

    const spearPivot = new THREE.Group();
    spearPivot.position.set(0.46, UNIT_FEET_OFFSET + 0.18, 0.35);
    const spearObj = buildSpearMesh();
    spearPivot.add(spearObj);
    modelRoot.add(spearPivot);

    const bowMat = new THREE.MeshStandardMaterial({
      color: '#744210',
      emissive: '#f59e0b',
      emissiveIntensity: 0,
    });
    const bowMesh = new THREE.Mesh(bowGeo, bowMat);
    bowMesh.position.set(-0.34, UNIT_FEET_OFFSET + 0.25, -0.45);
    bowMesh.rotation.set(0, Math.PI / 2, -Math.PI / 2);
    modelRoot.add(bowMesh);

    const quiverMesh = new THREE.Mesh(quiverGeo, quiverMat);
    quiverMesh.position.set(0.14, UNIT_FEET_OFFSET + 0.28, 0.42);
    quiverMesh.rotation.z = -0.32;
    modelRoot.add(quiverMesh);

    const staffPivot = new THREE.Group();
    staffPivot.position.set(0.48, UNIT_FEET_OFFSET + 0.05, -0.22);
    const staffPole = new THREE.Mesh(staffGeo, woodMat);
    staffPole.position.y = 0.52;
    staffPole.castShadow = true;
    const staffOrb = new THREE.Mesh(orbGeo, orbMat);
    staffOrb.position.y = 1.5;
    staffPivot.add(staffPole, staffOrb);
    modelRoot.add(staffPivot);

    const barrierMesh = new THREE.Mesh(barrierGeo, barrierMat);
    barrierMesh.position.set(0, UNIT_FEET_OFFSET + 0.15, 0);
    barrierMesh.rotation.y = Math.PI;
    barrierMesh.visible = false;
    modelRoot.add(barrierMesh);

    const stunRing = new THREE.Mesh(stunGeo, stunMat);
    stunRing.position.set(0, UNIT_FEET_OFFSET + 1.15, 0);
    stunRing.visible = false;
    modelRoot.add(stunRing);

    const iceCageMesh = new THREE.Mesh(iceCageGeo, iceCageMat);
    iceCageMesh.position.set(0, UNIT_FEET_OFFSET, 0);
    iceCageMesh.visible = false;
    modelRoot.add(iceCageMesh);

    const hpBarGroup = new THREE.Group();
    const hpBg = new THREE.Mesh(hpBgGeo, hpBgMat);
    hpBg.renderOrder = 10;
    const hpBarFill = new THREE.Mesh(hpFillGeo, u.team === 'blue' ? hpFillBlueMat : hpFillRedMat);
    hpBarFill.position.set(-0.51, 0, 0.02);
    hpBarFill.renderOrder = 11;

    const guardBarBg = new THREE.Mesh(guardBgGeo, hpBgMat);
    guardBarBg.position.set(0, -0.14, 0);
    guardBarBg.renderOrder = 10;
    const guardBarFill = new THREE.Mesh(guardFillGeo, guardFillMat);
    guardBarFill.position.set(-0.51, -0.14, 0.02);
    guardBarFill.renderOrder = 11;

    hpBarGroup.add(hpBg, hpBarFill, guardBarBg, guardBarFill);
    hpBarGroup.visible = false;

    scene.add(group, hpBarGroup);
    return {
      group,
      modelRoot,
      bodyMat,
      swordPivot,
      shieldMesh,
      spearPivot,
      bowMesh,
      bowMat,
      quiverMesh,
      staffPivot,
      barrierMesh,
      helmCrest,
      stunRing,
      iceCageMesh,
      hpBarGroup,
      hpBarFill,
      guardBarBg,
      guardBarFill,
    };
  }

  let activeMap = map;

  return {
    setMap(nextMap) {
      activeMap = nextMap;
    },

    syncAll(state, camera, isMenu, waveTime) {
      // Units
      const activeUnitIds = new Set<number>();
      for (const u of state.units) {
        activeUnitIds.add(u.id);
        let vis = unitVisuals.get(u.id);
        if (!vis) {
          vis = createUnitVisual(u);
          unitVisuals.set(u.id, vis);
        }

        vis.group.visible = u.alive;
        const guardDamaged = u.guard < u.maxGuard - 0.5;
        const showHpBar =
          !isMenu &&
          u.alive &&
          !u.isPlayer &&
          (u.hp < u.maxHp - 0.01 ||
            u.isBlocking ||
            guardDamaged ||
            u.stunTimer > 0 ||
            u.freezeTimer > 0 ||
            u.chillTimer > 0);
        vis.hpBarGroup.visible = showHpBar;
        if (!u.alive) continue;

        vis.group.position.set(u.x, u.y, u.z);
        _quat.setFromAxisAngle(_yAxis, u.yaw);
        vis.group.quaternion.copy(_quat);

        vis.helmCrest.visible = u.role === 'knight';
        vis.swordPivot.visible = u.role === 'knight';
        vis.shieldMesh.visible = u.role === 'knight';
        vis.spearPivot.visible = u.role === 'spearman' && u.hasSpear;
        vis.bowMesh.visible = u.role === 'archer';
        vis.quiverMesh.visible = u.role === 'archer';
        vis.staffPivot.visible = u.role === 'mage';
        vis.barrierMesh.visible = u.role === 'mage' && u.isBlocking;
        vis.iceCageMesh.visible = u.freezeTimer > 0;
        vis.stunRing.visible = u.stunTimer > 0 && u.freezeTimer <= 0;

        if (u.freezeTimer > 0) {
          vis.modelRoot.rotation.x = 0;
        } else if (u.dashTimer > 0) {
          vis.modelRoot.rotation.x = -0.28;
        } else if (u.stunTimer > 0) {
          vis.modelRoot.rotation.x = 0.14;
          vis.stunRing.rotation.y = state.simTime * 5.0;
        } else {
          vis.modelRoot.rotation.x = 0;
        }

        const swingProg =
          u.swingTimer > 0 ? 1 - u.swingTimer / Math.max(0.01, u.swingDuration) : 0;

        if (u.role === 'knight') {
          if (u.dashTimer > 0) {
            vis.swordPivot.rotation.set(-1.35, 0, -0.35);
          } else if (u.swingTimer > 0) {
            const side = u.attackComboStep === 0 ? 1 : -1;
            vis.swordPivot.rotation.set(-0.25 - Math.sin(swingProg * Math.PI) * 1.65, side * 0.45, side * 0.25);
          } else {
            vis.swordPivot.rotation.set(-0.2, 0, 0);
          }
          if (u.isBlocking) {
            vis.shieldMesh.position.set(-0.08, UNIT_FEET_OFFSET + 0.24, -0.62);
            vis.shieldMesh.rotation.y = 0;
          } else {
            vis.shieldMesh.position.set(-0.5, UNIT_FEET_OFFSET + 0.2, -0.35);
            vis.shieldMesh.rotation.y = 0.35;
          }
        } else if (u.role === 'spearman') {
          const thrustZ = u.swingTimer > 0 ? -Math.sin(swingProg * Math.PI) * 1.15 : 0;
          if (u.isBlocking) {
            vis.spearPivot.position.set(0.06, UNIT_FEET_OFFSET + 0.22, -0.35);
            vis.spearPivot.rotation.set(0.25, 0.85, 0);
          } else {
            vis.spearPivot.position.set(0.46, UNIT_FEET_OFFSET + 0.18, 0.35 + thrustZ);
            vis.spearPivot.rotation.set(0, 0, 0);
          }
        } else if (u.role === 'archer') {
          vis.bowMat.emissiveIntensity = u.specialActiveTimer > 0 ? 0.65 : 0;
          if (u.isBlocking) {
            vis.bowMesh.position.set(-0.06, UNIT_FEET_OFFSET + 0.28, -0.58);
            vis.bowMesh.rotation.set(0, 0, -Math.PI / 4);
          } else {
            vis.bowMesh.position.set(-0.34, UNIT_FEET_OFFSET + 0.25, -0.45);
            vis.bowMesh.rotation.set(0, Math.PI / 2, -Math.PI / 2);
          }
        } else if (u.role === 'mage') {
          vis.staffPivot.rotation.x = u.swingTimer > 0 ? -Math.sin(swingProg * Math.PI) * 0.7 : 0;
        }

        if (u.hitFlashTimer > 0) {
          vis.bodyMat.emissive.set('#ff4444');
          vis.bodyMat.emissiveIntensity = 0.78;
        } else if (u.blockFlashTimer > 0) {
          vis.bodyMat.emissive.set('#93c5fd');
          vis.bodyMat.emissiveIntensity = 0.65;
        } else if (u.dashTimer > 0) {
          vis.bodyMat.emissive.set('#fbbf24');
          vis.bodyMat.emissiveIntensity = 0.35;
        } else if (u.freezeTimer > 0) {
          vis.bodyMat.emissive.set('#7dd3fc');
          vis.bodyMat.emissiveIntensity = 0.55;
        } else if (u.chillTimer > 0) {
          vis.bodyMat.emissive.set('#38bdf8');
          vis.bodyMat.emissiveIntensity = 0.22;
        } else {
          vis.bodyMat.emissiveIntensity = 0;
        }

        if (showHpBar) {
          vis.hpBarGroup.position.set(u.x, u.y + UNIT_HALF_HEIGHT + 0.92, u.z);
          vis.hpBarGroup.quaternion.copy(camera.quaternion);
          vis.hpBarFill.scale.x = Math.max(0.001, u.hp / u.maxHp);
          const showGuard = u.isBlocking || guardDamaged;
          vis.guardBarBg.visible = showGuard;
          vis.guardBarFill.visible = showGuard;
          if (showGuard) {
            vis.guardBarFill.scale.x = Math.max(0.001, u.guard / u.maxGuard);
          }
        }
      }

      for (const [id, vis] of unitVisuals) {
        if (!activeUnitIds.has(id)) {
          scene.remove(vis.group, vis.hpBarGroup);
          vis.bodyMat.dispose();
          vis.bowMat.dispose();
          unitVisuals.delete(id);
        }
      }

      for (const flag of state.flags) {
        const fv = flagVisuals[flag.team];
        fv.clothPivot.rotation.y = Math.sin(waveTime * 5.2 + (flag.team === 'blue' ? 0 : 1.7)) * 0.25;

        if (flag.status === 'carried') {
          const carrier = state.units.find((u) => u.id === flag.carrierId && u.alive);
          if (carrier) {
            const bx = carrier.x + Math.sin(carrier.yaw) * 0.52;
            const bz = carrier.z + Math.cos(carrier.yaw) * 0.52;
            fv.group.position.set(bx, carrier.y - 0.1, bz);
            fv.group.rotation.set(0, carrier.yaw, 0);
            fv.group.scale.setScalar(0.8);
            fv.beacon.position.set(carrier.x, carrier.y + 7, carrier.z);
            fv.beaconMat.opacity = 0.13;
          }
        } else {
          fv.group.position.set(flag.x, flag.y, flag.z);
          fv.group.rotation.set(0, 0, flag.status === 'dropped' ? 0.22 : 0);
          fv.group.scale.setScalar(1);
          fv.beacon.position.set(flag.x, flag.y + 7, flag.z);
          fv.beaconMat.opacity = flag.status === 'dropped' ? 0.28 : 0.18;
        }
      }

      // Projectiles
      const aliveProjIds = new Set<number>();
      for (const proj of state.projectiles) {
        aliveProjIds.add(proj.id);
        let obj = projectileMeshes.get(proj.id);
        if (!obj) {
          if (proj.kind === 'arrow') {
            obj = buildArrowMesh(proj.team, true);
          } else if (proj.kind === 'magic_bolt') {
            obj = new THREE.Mesh(boltGeo, proj.team === 'blue' ? boltBlueMat : boltRedMat);
          } else if (proj.kind === 'frost_orb') {
            obj = buildFrostOrbMesh();
          } else {
            obj = buildSpearProjectileMesh();
          }
          scene.add(obj);
          projectileMeshes.set(proj.id, obj);
        }
        obj.position.set(proj.x, proj.y, proj.z);
        obj.lookAt(proj.x + proj.vx, proj.y + proj.vy, proj.z + proj.vz);
        if (proj.kind === 'frost_orb') {
          const spin = obj.getObjectByName('spin');
          if (spin) {
            spin.rotation.z = state.simTime * 8.0;
            spin.rotation.y = state.simTime * 3.5;
          }
        }
      }
      for (const [id, obj] of projectileMeshes) {
        if (!aliveProjIds.has(id)) {
          scene.remove(obj);
          projectileMeshes.delete(id);
        }
      }

      // Dropped spears
      const aliveSpearIds = new Set<number>();
      for (const sp of state.droppedSpears) {
        aliveSpearIds.add(sp.id);
        let grp = droppedSpearMeshes.get(sp.id);
        if (!grp) {
          grp = new THREE.Group();
          const model = buildSpearProjectileMesh();
          model.name = 'spear';
          const ring = new THREE.Mesh(
            spearRingGeo,
            sp.team === 'blue' ? spearRingBlueMat : spearRingRedMat
          );
          ring.name = 'ring';
          grp.add(model, ring);
          scene.add(grp);
          droppedSpearMeshes.set(sp.id, grp);
        }
        grp.position.set(sp.x, sp.y, sp.z);
        const model = grp.getObjectByName('spear')!;
        model.lookAt(sp.x + sp.dirX, sp.y + sp.dirY, sp.z + sp.dirZ);
        const ring = grp.getObjectByName('ring')!;
        const pickupGroundY = activeMap.getHeight(sp.pickupX, sp.pickupZ);
        ring.position.set(sp.pickupX - sp.x, pickupGroundY + 0.08 - sp.y, sp.pickupZ - sp.z);
      }
      for (const [id, grp] of droppedSpearMeshes) {
        if (!aliveSpearIds.has(id)) {
          scene.remove(grp);
          droppedSpearMeshes.delete(id);
        }
      }

      // Stuck arrows
      const aliveStuckIds = new Set<number>();
      for (const sa of state.stuckArrows) {
        aliveStuckIds.add(sa.id);
        let grp = stuckArrowMeshes.get(sa.id);
        if (!grp) {
          grp = buildArrowMesh(sa.team, false);
          grp.position.set(sa.x, sa.y, sa.z);
          grp.lookAt(sa.x + sa.dirX, sa.y + sa.dirY, sa.z + sa.dirZ);
          scene.add(grp);
          stuckArrowMeshes.set(sa.id, grp);
        }
        if (sa.life < 0.45) {
          grp.scale.setScalar(Math.max(0.01, sa.life / 0.45));
        }
      }
      for (const [id, grp] of stuckArrowMeshes) {
        if (!aliveStuckIds.has(id)) {
          scene.remove(grp);
          stuckArrowMeshes.delete(id);
        }
      }

      // Area effects
      const aliveFxIds = new Set<number>();
      for (const fx of state.effects) {
        aliveFxIds.add(fx.id);
        let vis = effectVisuals.get(fx.id);
        if (!vis) {
          const group = new THREE.Group();
          group.position.set(fx.x, fx.y, fx.z);

          if (fx.kind === 'frost_blast') {
            const ringMat = new THREE.MeshBasicMaterial({
              color: '#7dd3fc',
              transparent: true,
              opacity: 0.85,
              side: THREE.DoubleSide,
              depthWrite: false,
            });
            const ringMesh = new THREE.Mesh(shockRingGeo, ringMat);
            ringMesh.position.y = activeMap.getHeight(fx.x, fx.z) + 0.14 - fx.y;
            const domeMat = new THREE.MeshBasicMaterial({
              color: '#bae6fd',
              transparent: true,
              opacity: 0.36,
              depthWrite: false,
            });
            const domeMesh = new THREE.Mesh(blastSphereGeo, domeMat);
            group.add(ringMesh, domeMesh);
            scene.add(group);
            vis = { group, ringMesh, ringMat, domeMesh, domeMat };
          } else {
            const domeMat = new THREE.MeshBasicMaterial({
              color: fx.team === 'blue' ? '#38bdf8' : '#fb7185',
              transparent: true,
              opacity: 0.45,
              side: THREE.DoubleSide,
              depthWrite: false,
            });
            const domeMesh = new THREE.Mesh(blastSphereGeo, domeMat);
            group.add(domeMesh);
            scene.add(group);
            vis = { group, domeMesh, domeMat };
          }
          effectVisuals.set(fx.id, vis);
        }
        const t = Math.min(1, fx.age / Math.max(0.01, fx.duration));
        const r = Math.max(0.25, fx.maxRadius * t);
        vis.domeMesh.scale.setScalar(r);
        vis.domeMat.opacity = (1 - t) * (fx.kind === 'frost_blast' ? 0.36 : 0.45);
        if (vis.ringMesh && vis.ringMat) {
          vis.ringMesh.scale.setScalar(r);
          vis.ringMat.opacity = (1 - t) * 0.85;
        }
      }
      for (const [id, vis] of effectVisuals) {
        if (!aliveFxIds.has(id)) {
          scene.remove(vis.group);
          vis.ringMat?.dispose();
          vis.domeMat.dispose();
          effectVisuals.delete(id);
        }
      }
    },
  };
}
