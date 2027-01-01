import * as THREE from 'three';
import {
  BALLISTA_MUZZLE_HEIGHT,
  BARREL_HEIGHT,
  BARREL_RADIUS,
  CATAPULT_ARM_ANIM_DURATION,
  UNIT_FEET_OFFSET,
  UNIT_HALF_HEIGHT,
} from '../config';
import type { MapData } from '../maps/types';
import type {
  BallistaState,
  BarrelState,
  CatapultState,
  LadderState,
  SimState,
  Team,
  Unit,
} from '../types';
import {
  type CharacterAnimState,
  createCharacterAnimState,
  resetCharacterAnimState,
  updateCharacterAnimation,
} from './characterAnim';
import {
  type CharacterRig,
  buildCharacterRig,
  buildSpearMesh,
  createSharedCharacterAssets,
  disposeCharacterRig,
  disposeSharedCharacterAssets,
} from './characterModels';

interface UnitVisual {
  group: THREE.Group;
  modelRoot: THREE.Group;
  rig: CharacterRig;
  anim: CharacterAnimState;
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
  kind: 'magic_blast' | 'frost_blast' | 'barrel_blast';
  ringMesh?: THREE.Mesh;
  ringMat?: THREE.MeshBasicMaterial;
  domeMesh: THREE.Mesh;
  domeMat: THREE.MeshBasicMaterial;
  coreMesh?: THREE.Mesh;
  coreMat?: THREE.MeshBasicMaterial;
}

interface CatapultVisual {
  group: THREE.Group;
  armPivot: THREE.Group;
  cupSeat: THREE.Mesh;
  readyRing: THREE.Mesh;
  readyRingMat: THREE.MeshBasicMaterial;
}

interface BallistaVisual {
  group: THREE.Group;
  yawGroup: THREE.Group;
  pitchGroup: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftString: THREE.Mesh;
  rightString: THREE.Mesh;
  loadedBolt: THREE.Group;
  readyRing: THREE.Mesh;
}

interface BarrelVisual {
  group: THREE.Group;
  bodyGroup: THREE.Group;
  ember: THREE.Mesh;
  scorch: THREE.Mesh;
  respawnRing: THREE.Mesh;
  respawnRingMat: THREE.MeshBasicMaterial;
}

export interface EntityVisuals {
  setMap: (map: MapData) => void;
  syncAll: (
    state: SimState,
    camera: THREE.Camera,
    isMenu: boolean,
    waveTime: number,
    renderDt?: number
  ) => void;
  dispose: () => void;
}

const FAR_ANIM_DIST_SQ = 38 * 38;
const BALLISTA_ARM_LEN = 0.96;
const BALLISTA_ARM_PIVOT_X = 0.42;
const BALLISTA_ARM_PIVOT_Z = -0.78;
const BALLISTA_ARM_PIVOT_Y = 0.02;

const _bakePos = new THREE.Vector3();
const _bakeNorm = new THREE.Vector3();
const _bakeNormalMat = new THREE.Matrix3();

function bakeGroupToGeo(root: THREE.Object3D): THREE.BufferGeometry {
  root.updateMatrixWorld(true);
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const mat = obj.material;
    if (!(mat instanceof THREE.MeshStandardMaterial) && !(mat instanceof THREE.MeshBasicMaterial)) {
      return;
    }

    const geo = obj.geometry;
    const pos = geo.getAttribute('position');
    if (!pos) return;
    const norm = geo.getAttribute('normal');
    const idx = geo.index;

    let r = mat.color.r;
    let g = mat.color.g;
    let b = mat.color.b;
    if (mat instanceof THREE.MeshStandardMaterial && mat.emissiveIntensity > 0) {
      r = Math.min(1, r + mat.emissive.r * mat.emissiveIntensity);
      g = Math.min(1, g + mat.emissive.g * mat.emissiveIntensity);
      b = Math.min(1, b + mat.emissive.b * mat.emissiveIntensity);
    }

    const mat4 = obj.matrixWorld;
    _bakeNormalMat.getNormalMatrix(mat4);
    const flip = mat4.determinant() < 0;

    const pushVert = (vi: number) => {
      _bakePos.fromBufferAttribute(pos, vi).applyMatrix4(mat4);
      positions.push(_bakePos.x, _bakePos.y, _bakePos.z);
      if (norm) {
        _bakeNorm.fromBufferAttribute(norm, vi).applyMatrix3(_bakeNormalMat).normalize();
        normals.push(_bakeNorm.x, _bakeNorm.y, _bakeNorm.z);
      } else {
        normals.push(0, 1, 0);
      }
      colors.push(r, g, b);
    };

    const count = idx ? idx.count : pos.count;
    for (let i = 0; i + 2 < count; i += 3) {
      const a = idx ? idx.getX(i) : i;
      const bIdx = idx ? idx.getX(i + 1) : i + 1;
      const cIdx = idx ? idx.getX(i + 2) : i + 2;
      pushVert(a);
      if (flip) {
        pushVert(cIdx);
        pushVert(bIdx);
      } else {
        pushVert(bIdx);
        pushVert(cIdx);
      }
    }
  });

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  out.computeBoundingSphere();
  return out;
}

export function createEntityVisuals(
  scene: THREE.Scene,
  map: MapData,
  shockRingGeo: THREE.BufferGeometry,
  blastSphereGeo: THREE.BufferGeometry
): EntityVisuals {
  const shared = createSharedCharacterAssets();
  const extraGeos: THREE.BufferGeometry[] = [];
  const extraMats: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    extraGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    extraMats.push(m);
    return m;
  };

  // Shared vertex-colored material for batched projectiles & interactables
  const propBatchMat = trackMat(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.74,
      metalness: 0.16,
      flatShading: true,
    })
  );

  // Flags
  const poleGeo = trackGeo(new THREE.CylinderGeometry(0.06, 0.06, 3.0, 6));
  const poleMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#ecc94b', metalness: 0.5, roughness: 0.35, flatShading: true })
  );
  const clothGeo = trackGeo(new THREE.BoxGeometry(1.15, 0.68, 0.06));
  clothGeo.translate(0.575, 0, 0);
  const beaconGeo = trackGeo(new THREE.CylinderGeometry(0.16, 0.55, 14, 10, 1, true));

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
      trackMat(new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.25, flatShading: true }))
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

  // World HP / Guard bars
  const hpBgGeo = trackGeo(new THREE.PlaneGeometry(1.12, 0.15));
  const hpBgMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#0d0d0d',
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      depthTest: true,
      depthWrite: false,
      toneMapped: false,
      fog: false,
    })
  );
  const hpFillGeo = trackGeo(new THREE.PlaneGeometry(1.02, 0.09));
  hpFillGeo.translate(0.51, 0, 0);
  const hpFillBlueMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#4ade80',
      transparent: true,
      opacity: 1,
      side: THREE.DoubleSide,
      depthTest: true,
      depthWrite: false,
      toneMapped: false,
      fog: false,
    })
  );
  const hpFillRedMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#ff4f4f',
      transparent: true,
      opacity: 1,
      side: THREE.DoubleSide,
      depthTest: true,
      depthWrite: false,
      toneMapped: false,
      fog: false,
    })
  );
  const guardBgGeo = trackGeo(new THREE.PlaneGeometry(1.12, 0.08));
  const guardFillGeo = trackGeo(new THREE.PlaneGeometry(1.02, 0.045));
  guardFillGeo.translate(0.51, 0, 0);
  const guardFillMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#93c5fd',
      transparent: true,
      opacity: 1,
      side: THREE.DoubleSide,
      depthTest: true,
      depthWrite: false,
      toneMapped: false,
      fog: false,
    })
  );

  // Shared medieval wood / iron / team materials for baking projectiles and interactables
  const unitBoxGeo = trackGeo(new THREE.BoxGeometry(1, 1, 1));
  const unitCylGeo = trackGeo(new THREE.CylinderGeometry(0.5, 0.5, 1, 8));
  const woodDarkMat = trackMat(new THREE.MeshStandardMaterial({ color: '#4e331c', roughness: 0.9, flatShading: true }));
  const woodMidMat = trackMat(new THREE.MeshStandardMaterial({ color: '#78502b', roughness: 0.85, flatShading: true }));
  const woodLightMat = trackMat(new THREE.MeshStandardMaterial({ color: '#9c6e3d', roughness: 0.82, flatShading: true }));
  const ironMat = trackMat(new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.65, roughness: 0.42, flatShading: true }));
  const ironBrightMat = trackMat(new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.72, roughness: 0.28, flatShading: true }));
  const ropeMat = trackMat(new THREE.MeshStandardMaterial({ color: '#cbb382', roughness: 0.92, flatShading: true }));
  const leatherMat = trackMat(new THREE.MeshStandardMaterial({ color: '#5c2d16', roughness: 0.88, flatShading: true }));
  const trimBlueMat = trackMat(new THREE.MeshStandardMaterial({ color: '#2563eb', emissive: '#1e3a8a', emissiveIntensity: 0.25, roughness: 0.6, flatShading: true }));
  const trimRedMat = trackMat(new THREE.MeshStandardMaterial({ color: '#dc2626', emissive: '#7f1d1d', emissiveIntensity: 0.25, roughness: 0.6, flatShading: true }));
  const trimNeutralMat = trackMat(new THREE.MeshStandardMaterial({ color: '#d97706', emissive: '#78350f', emissiveIntensity: 0.2, roughness: 0.55, flatShading: true }));

  function getTeamTrimMat(team?: Team): THREE.Material {
    if (team === 'blue') return trimBlueMat;
    if (team === 'red') return trimRedMat;
    return trimNeutralMat;
  }

  // Arrows & magic projectiles
  const arrowShaftGeo = trackGeo(new THREE.CylinderGeometry(0.022, 0.022, 0.96, 5));
  arrowShaftGeo.rotateX(Math.PI / 2);
  const arrowShaftMat = trackMat(new THREE.MeshStandardMaterial({ color: '#6e4726', roughness: 0.85, flatShading: true }));
  const arrowHeadGeo = trackGeo(new THREE.ConeGeometry(0.055, 0.22, 4));
  arrowHeadGeo.rotateX(Math.PI / 2);
  const arrowHeadMat = trackMat(new THREE.MeshStandardMaterial({ color: '#cbd5e0', metalness: 0.65, roughness: 0.3, flatShading: true }));
  const fletchGeoA = trackGeo(new THREE.BoxGeometry(0.14, 0.012, 0.22));
  const fletchGeoB = trackGeo(new THREE.BoxGeometry(0.012, 0.14, 0.22));
  const fletchMat = trackMat(new THREE.MeshStandardMaterial({ color: '#e5e1d8', roughness: 0.9 }));
  const arrowBandGeo = trackGeo(new THREE.BoxGeometry(0.055, 0.055, 0.06));
  const arrowBandBlueMat = trackMat(new THREE.MeshBasicMaterial({ color: '#60a5fa' }));
  const arrowBandRedMat = trackMat(new THREE.MeshBasicMaterial({ color: '#f87171' }));
  const arrowTrailGeo = trackGeo(new THREE.CylinderGeometry(0.022, 0.004, 0.72, 5));
  arrowTrailGeo.rotateX(Math.PI / 2);
  const arrowTrailMat = trackMat(
    new THREE.MeshBasicMaterial({ color: '#f1f5f9', transparent: true, opacity: 0.22, depthWrite: false })
  );

  // Heavy ballista bolt (local +Z toward flight direction)
  const bBoltShaftGeo = trackGeo(new THREE.CylinderGeometry(0.055, 0.055, 1.9, 6));
  bBoltShaftGeo.rotateX(Math.PI / 2);
  const bBoltHeadGeo = trackGeo(new THREE.ConeGeometry(0.125, 0.44, 4));
  bBoltHeadGeo.rotateX(Math.PI / 2);
  const bBoltCollarGeo = trackGeo(new THREE.CylinderGeometry(0.075, 0.075, 0.14, 6));
  bBoltCollarGeo.rotateX(Math.PI / 2);
  const bBoltFinGeoA = trackGeo(new THREE.BoxGeometry(0.32, 0.026, 0.44));
  const bBoltFinGeoB = trackGeo(new THREE.BoxGeometry(0.026, 0.32, 0.44));
  const bBoltTrailGeo = trackGeo(new THREE.CylinderGeometry(0.058, 0.008, 1.55, 6));
  bBoltTrailGeo.rotateX(Math.PI / 2);
  const bBoltTrailMat = trackMat(
    new THREE.MeshBasicMaterial({ color: '#fef3c7', transparent: true, opacity: 0.34, depthWrite: false })
  );

  const boltGeo = trackGeo(new THREE.SphereGeometry(0.24, 10, 10));
  const boltBlueMat = trackMat(new THREE.MeshBasicMaterial({ color: '#38bdf8' }));
  const boltRedMat = trackMat(new THREE.MeshBasicMaterial({ color: '#fb7185' }));

  const frostCoreGeo = trackGeo(new THREE.IcosahedronGeometry(0.26, 0));
  const frostCoreMat = trackMat(new THREE.MeshBasicMaterial({ color: '#e0f2fe', toneMapped: false }));
  const frostShellGeo = trackGeo(new THREE.IcosahedronGeometry(0.42, 0));
  const frostShellMat = trackMat(
    new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.48, depthWrite: false })
  );
  const frostShardGeo = trackGeo(new THREE.OctahedronGeometry(0.12, 0));
  const frostShardMat = trackMat(new THREE.MeshBasicMaterial({ color: '#bae6fd' }));

  const spearRingGeo = trackGeo(new THREE.RingGeometry(0.32, 0.45, 16));
  spearRingGeo.rotateX(-Math.PI / 2);
  const spearRingBlueMat = trackMat(
    new THREE.MeshBasicMaterial({ color: '#60a5fa', side: THREE.DoubleSide, transparent: true, opacity: 0.78, depthWrite: false })
  );
  const spearRingRedMat = trackMat(
    new THREE.MeshBasicMaterial({ color: '#f87171', side: THREE.DoubleSide, transparent: true, opacity: 0.78, depthWrite: false })
  );

  // Interactable shared geometries & materials
  const catapultWheelGeo = trackGeo(new THREE.CylinderGeometry(0.38, 0.38, 0.2, 10));
  catapultWheelGeo.rotateZ(Math.PI / 2);
  const catapultRimGeo = trackGeo(new THREE.TorusGeometry(0.38, 0.045, 5, 10));
  catapultRimGeo.rotateY(Math.PI / 2);
  const catapultCupGeo = trackGeo(new THREE.CylinderGeometry(0.42, 0.26, 0.28, 8));
  const catapultSeatGlowGeo = trackGeo(new THREE.SphereGeometry(0.24, 8, 6));
  const catapultSeatGlowMat = trackMat(
    new THREE.MeshBasicMaterial({ color: '#fbbf24', transparent: true, opacity: 0.72, toneMapped: false })
  );
  const catapultRingGeo = trackGeo(new THREE.RingGeometry(1.58, 1.78, 28));
  catapultRingGeo.rotateX(-Math.PI / 2);

  const ballistaDrumGeo = trackGeo(new THREE.CylinderGeometry(0.16, 0.16, 0.56, 8));
  const ballistaRingGeo = trackGeo(new THREE.RingGeometry(1.32, 1.48, 26));
  ballistaRingGeo.rotateX(-Math.PI / 2);
  const ballistaReadyRingMat = trackMat(
    new THREE.MeshBasicMaterial({ color: '#fbbf24', side: THREE.DoubleSide, transparent: true, opacity: 0.55, depthWrite: false })
  );

  const barrelBodyGeo = trackGeo(new THREE.CylinderGeometry(BARREL_RADIUS * 0.88, BARREL_RADIUS * 0.88, BARREL_HEIGHT, 10));
  const barrelBellyGeo = trackGeo(new THREE.CylinderGeometry(BARREL_RADIUS * 0.99, BARREL_RADIUS * 0.99, BARREL_HEIGHT * 0.44, 10));
  const barrelBandGeo = trackGeo(new THREE.CylinderGeometry(BARREL_RADIUS * 0.94, BARREL_RADIUS * 0.94, 0.075, 10));
  const barrelHazardGeo = trackGeo(new THREE.CylinderGeometry(BARREL_RADIUS * 1.01, BARREL_RADIUS * 1.01, 0.14, 10));
  const barrelCapGeo = trackGeo(new THREE.CylinderGeometry(BARREL_RADIUS * 0.8, BARREL_RADIUS * 0.8, 0.05, 10));
  const barrelFuseGeo = trackGeo(new THREE.CylinderGeometry(0.024, 0.028, 0.24, 5));
  const barrelEmberGeo = trackGeo(new THREE.OctahedronGeometry(0.115, 0));
  const barrelRedMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#b91c1c',
      emissive: '#450a0a',
      emissiveIntensity: 0.35,
      roughness: 0.65,
      flatShading: true,
    })
  );
  const barrelHazardMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      emissive: '#78350f',
      emissiveIntensity: 0.25,
      roughness: 0.5,
      flatShading: true,
    })
  );
  const barrelEmberMat = trackMat(
    new THREE.MeshBasicMaterial({ color: '#fde047', toneMapped: false })
  );
  const barrelScorchGeo = trackGeo(new THREE.CircleGeometry(BARREL_RADIUS * 1.45, 14));
  barrelScorchGeo.rotateX(-Math.PI / 2);
  const barrelScorchMat = trackMat(
    new THREE.MeshBasicMaterial({ color: '#1c1917', transparent: true, opacity: 0.58, depthWrite: false })
  );
  const barrelRespawnRingGeo = trackGeo(new THREE.RingGeometry(BARREL_RADIUS * 0.94, BARREL_RADIUS * 1.18, 18));
  barrelRespawnRingGeo.rotateX(-Math.PI / 2);

  // Cached baked geometries for projectiles & interactables
  const arrowStaticGeos = new Map<Team, THREE.BufferGeometry>();
  const ballistaBoltStaticGeos = new Map<string, THREE.BufferGeometry>();
  const catapultFrameGeos = new Map<string, THREE.BufferGeometry>();
  let catapultArmGeo: THREE.BufferGeometry | null = null;
  let ballistaPedestalGeo: THREE.BufferGeometry | null = null;
  const ballistaTurretGeos = new Map<string, THREE.BufferGeometry>();
  let barrelStaticGeo: THREE.BufferGeometry | null = null;
  const ladderGeos = new Map<number, THREE.BufferGeometry>();

  function getArrowStaticGeo(team: Team): THREE.BufferGeometry {
    let cached = arrowStaticGeos.get(team);
    if (cached) return cached;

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

    cached = bakeGroupToGeo(g);
    arrowStaticGeos.set(team, cached);
    return cached;
  }

  function getBallistaBoltStaticGeo(team: Team | undefined): THREE.BufferGeometry {
    const key = team ?? 'neutral';
    let cached = ballistaBoltStaticGeos.get(key);
    if (cached) return cached;

    const g = new THREE.Group();
    const shaft = new THREE.Mesh(bBoltShaftGeo, woodMidMat);
    const collar = new THREE.Mesh(bBoltCollarGeo, ironMat);
    collar.position.z = 0.88;
    const head = new THREE.Mesh(bBoltHeadGeo, ironBrightMat);
    head.position.z = 1.15;
    const finMat = team === 'blue' ? arrowBandBlueMat : team === 'red' ? arrowBandRedMat : fletchMat;
    const finA = new THREE.Mesh(bBoltFinGeoA, finMat);
    finA.position.z = -0.76;
    const finB = new THREE.Mesh(bBoltFinGeoB, finMat);
    finB.position.z = -0.76;
    g.add(shaft, collar, head, finA, finB);

    cached = bakeGroupToGeo(g);
    ballistaBoltStaticGeos.set(key, cached);
    return cached;
  }

  function getCatapultFrameGeo(team: Team | undefined): THREE.BufferGeometry {
    const key = team ?? 'neutral';
    let cached = catapultFrameGeos.get(key);
    if (cached) return cached;

    const g = new THREE.Group();
    const trimMat = getTeamTrimMat(team);

    for (const sx of [-0.9, 0.9]) {
      const skid = new THREE.Mesh(unitBoxGeo, woodDarkMat);
      skid.scale.set(0.28, 0.26, 2.75);
      skid.position.set(sx, 0.42, 0.15);
      g.add(skid);

      const stripe = new THREE.Mesh(unitBoxGeo, trimMat);
      stripe.scale.set(0.31, 0.1, 1.3);
      stripe.position.set(sx, 0.44, 0.15);
      g.add(stripe);
    }

    for (const sz of [-0.85, 0.25, 1.15]) {
      const beam = new THREE.Mesh(unitBoxGeo, woodMidMat);
      beam.scale.set(2.06, 0.22, 0.24);
      beam.position.set(0, 0.38, sz);
      g.add(beam);
    }

    for (const sx of [-1.14, 1.14]) {
      for (const sz of [-0.72, 1.02]) {
        const wheel = new THREE.Mesh(catapultWheelGeo, woodDarkMat);
        wheel.position.set(sx, 0.38, sz);
        const rim = new THREE.Mesh(catapultRimGeo, ironMat);
        rim.position.set(sx, 0.38, sz);
        g.add(wheel, rim);
      }
    }

    for (const sx of [-0.72, 0.72]) {
      const frontStrut = new THREE.Mesh(unitBoxGeo, woodMidMat);
      frontStrut.scale.set(0.22, 1.56, 0.22);
      frontStrut.position.set(sx, 1.18, -0.58);
      frontStrut.rotation.x = -0.22;

      const rearStrut = new THREE.Mesh(unitBoxGeo, woodMidMat);
      rearStrut.scale.set(0.22, 1.72, 0.22);
      rearStrut.position.set(sx, 1.14, 0.04);
      rearStrut.rotation.x = 0.38;
      g.add(frontStrut, rearStrut);
    }

    const crossbar = new THREE.Mesh(unitBoxGeo, woodDarkMat);
    crossbar.scale.set(1.76, 0.24, 0.26);
    crossbar.position.set(0, 1.88, -0.36);
    const pad = new THREE.Mesh(unitBoxGeo, leatherMat);
    pad.scale.set(0.75, 0.28, 0.14);
    pad.position.set(0, 1.88, -0.22);
    g.add(crossbar, pad);

    const roller = new THREE.Mesh(unitCylGeo, ropeMat);
    roller.rotation.z = Math.PI / 2;
    roller.scale.set(0.42, 1.62, 0.42);
    roller.position.set(0, 0.56, 0.25);
    g.add(roller);

    cached = bakeGroupToGeo(g);
    catapultFrameGeos.set(key, cached);
    return cached;
  }

  function getCatapultArmGeo(): THREE.BufferGeometry {
    if (catapultArmGeo) return catapultArmGeo;

    const g = new THREE.Group();
    const arm = new THREE.Mesh(unitBoxGeo, woodLightMat);
    arm.scale.set(0.22, 0.2, 2.02);
    arm.position.set(0, 0.06, 0.96);

    const cup = new THREE.Mesh(catapultCupGeo, ironMat);
    cup.position.set(0, 0.18, 1.9);

    g.add(arm, cup);
    catapultArmGeo = bakeGroupToGeo(g);
    return catapultArmGeo;
  }

  function getBallistaPedestalGeo(): THREE.BufferGeometry {
    if (ballistaPedestalGeo) return ballistaPedestalGeo;

    const g = new THREE.Group();
    const post = new THREE.Mesh(unitCylGeo, woodDarkMat);
    post.scale.set(0.32, BALLISTA_MUZZLE_HEIGHT - 0.04, 0.32);
    post.position.y = (BALLISTA_MUZZLE_HEIGHT - 0.04) * 0.5;
    const ironCollar = new THREE.Mesh(unitCylGeo, ironMat);
    ironCollar.scale.set(0.4, 0.16, 0.4);
    ironCollar.position.y = BALLISTA_MUZZLE_HEIGHT - 0.14;
    g.add(post, ironCollar);

    for (let i = 0; i < 3; i++) {
      const ang = (i * Math.PI * 2) / 3 + Math.PI;
      const leg = new THREE.Mesh(unitBoxGeo, woodMidMat);
      leg.scale.set(0.18, 1.05, 0.18);
      leg.position.set(Math.sin(ang) * 0.48, 0.38, Math.cos(ang) * 0.48);
      leg.rotation.y = ang;
      leg.rotation.x = -0.68;
      g.add(leg);
    }

    ballistaPedestalGeo = bakeGroupToGeo(g);
    return ballistaPedestalGeo;
  }

  function getBallistaTurretGeo(team: Team | undefined): THREE.BufferGeometry {
    const key = team ?? 'neutral';
    let cached = ballistaTurretGeos.get(key);
    if (cached) return cached;

    const g = new THREE.Group();
    const trimMat = getTeamTrimMat(team);

    const stock = new THREE.Mesh(unitBoxGeo, woodMidMat);
    stock.scale.set(0.28, 0.18, 2.2);
    stock.position.set(0, -0.04, -0.18);
    g.add(stock);

    const railTrim = new THREE.Mesh(unitBoxGeo, trimMat);
    railTrim.scale.set(0.32, 0.08, 0.9);
    railTrim.position.set(0, -0.06, -0.05);
    g.add(railTrim);

    const crossbar = new THREE.Mesh(unitBoxGeo, woodDarkMat);
    crossbar.scale.set(1.06, 0.22, 0.32);
    crossbar.position.set(0, -0.02, -0.78);
    g.add(crossbar);

    for (const sx of [-BALLISTA_ARM_PIVOT_X, BALLISTA_ARM_PIVOT_X]) {
      const drum = new THREE.Mesh(ballistaDrumGeo, ropeMat);
      drum.position.set(sx, 0.02, -0.78);
      const cap = new THREE.Mesh(unitCylGeo, ironMat);
      cap.scale.set(0.36, 0.08, 0.36);
      cap.position.set(sx, 0.31, -0.78);
      g.add(drum, cap);
    }

    const gripBar = new THREE.Mesh(unitBoxGeo, ironMat);
    gripBar.scale.set(0.56, 0.065, 0.065);
    gripBar.position.set(0, 0.02, 0.88);
    g.add(gripBar);

    cached = bakeGroupToGeo(g);
    ballistaTurretGeos.set(key, cached);
    return cached;
  }

  function getBarrelStaticGeo(): THREE.BufferGeometry {
    if (barrelStaticGeo) return barrelStaticGeo;

    const g = new THREE.Group();
    const body = new THREE.Mesh(barrelBodyGeo, barrelRedMat);
    body.position.y = BARREL_HEIGHT * 0.5;

    const belly = new THREE.Mesh(barrelBellyGeo, barrelRedMat);
    belly.position.y = BARREL_HEIGHT * 0.5;

    const hazard = new THREE.Mesh(barrelHazardGeo, barrelHazardMat);
    hazard.position.y = BARREL_HEIGHT * 0.5;

    const lid = new THREE.Mesh(barrelCapGeo, woodDarkMat);
    lid.position.y = BARREL_HEIGHT - 0.01;

    g.add(body, belly, hazard, lid);

    for (const bandY of [0.16, BARREL_HEIGHT - 0.16]) {
      const band = new THREE.Mesh(barrelBandGeo, ironMat);
      band.position.y = bandY;
      g.add(band);
    }

    const fuse = new THREE.Mesh(barrelFuseGeo, ropeMat);
    fuse.position.set(0.04, BARREL_HEIGHT + 0.1, 0.03);
    fuse.rotation.z = -0.35;
    g.add(fuse);

    barrelStaticGeo = bakeGroupToGeo(g);
    return barrelStaticGeo;
  }

  const unitVisuals = new Map<number, UnitVisual>();
  const projectileMeshes = new Map<number, THREE.Object3D>();
  const droppedSpearMeshes = new Map<number, THREE.Group>();
  const stuckArrowMeshes = new Map<number, THREE.Group>();
  const effectVisuals = new Map<number, FxVisual>();
  const ladderMeshes = new Map<number, THREE.Mesh>();
  const catapultVisuals = new Map<number, CatapultVisual>();
  const ballistaVisuals = new Map<number, BallistaVisual>();
  const barrelVisuals = new Map<number, BarrelVisual>();

  const activeUnitIds = new Set<number>();
  const aliveLadderIds = new Set<number>();
  const aliveCatapultIds = new Set<number>();
  const aliveBallistaIds = new Set<number>();
  const aliveBarrelIds = new Set<number>();
  const aliveProjIds = new Set<number>();
  const aliveSpearIds = new Set<number>();
  const aliveStuckIds = new Set<number>();
  const aliveFxIds = new Set<number>();

  const _quat = new THREE.Quaternion();
  const _yAxis = new THREE.Vector3(0, 1, 0);
  let lastSimTime = 0;

  function buildSpearProjectileMesh(team: Team): THREE.Group {
    const wrapper = new THREE.Group();
    const inner = buildSpearMesh(shared, team);
    inner.rotation.y = Math.PI; // flip so tip faces local +Z for lookAt
    wrapper.add(inner);
    return wrapper;
  }

  function buildArrowMesh(team: Team, withTrail: boolean): THREE.Group {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(getArrowStaticGeo(team), propBatchMat));

    if (withTrail) {
      const trail = new THREE.Mesh(arrowTrailGeo, arrowTrailMat);
      trail.position.z = -0.84;
      g.add(trail);
    }
    return g;
  }

  function buildBallistaBoltMesh(team: Team | undefined, withTrail: boolean): THREE.Group {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(getBallistaBoltStaticGeo(team), propBatchMat));

    if (withTrail) {
      const trail = new THREE.Mesh(bBoltTrailGeo, bBoltTrailMat);
      trail.position.z = -1.68;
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

  function buildLadderMesh(l: LadderState): THREE.Mesh {
    const temp = new THREE.Group();
    const spanH = Math.max(1.2, l.topY - l.bottomY);
    const railH = spanH + 0.55;
    const railX = Math.max(0.32, l.halfWidth * 0.72);
    const offsetZ = 0.08;

    const railL = new THREE.Mesh(unitBoxGeo, woodDarkMat);
    railL.scale.set(0.11, railH, 0.11);
    railL.position.set(-railX, railH * 0.5, offsetZ);

    const railR = new THREE.Mesh(unitBoxGeo, woodDarkMat);
    railR.scale.set(0.11, railH, 0.11);
    railR.position.set(railX, railH * 0.5, offsetZ);
    temp.add(railL, railR);

    // Górne haki zaczepione o krawędź muru (w stronę -Z)
    for (const sx of [-railX, railX]) {
      const hook = new THREE.Mesh(unitBoxGeo, ironMat);
      hook.scale.set(0.13, 0.09, 0.34);
      hook.position.set(sx, spanH + 0.06, offsetZ - 0.16);
      const collar = new THREE.Mesh(unitBoxGeo, ironMat);
      collar.scale.set(0.15, 0.14, 0.15);
      collar.position.set(sx, spanH + 0.42, offsetZ);
      temp.add(hook, collar);
    }

    const rungWidth = railX * 2 + 0.06;
    const rungStep = 0.42;
    for (let y = 0.32; y <= spanH - 0.08; y += rungStep) {
      const rung = new THREE.Mesh(unitBoxGeo, woodLightMat);
      rung.scale.set(rungWidth, 0.07, 0.07);
      rung.position.set(0, y, offsetZ + 0.04);
      temp.add(rung);
    }

    const geo = bakeGroupToGeo(temp);
    ladderGeos.set(l.id, geo);

    const mesh = new THREE.Mesh(geo, propBatchMat);
    mesh.castShadow = true;
    mesh.position.set(l.x, l.bottomY, l.z);
    mesh.rotation.y = Math.atan2(l.normalX, l.normalZ);
    return mesh;
  }

  function buildCatapultVisual(c: CatapultState): CatapultVisual {
    const group = new THREE.Group();

    const frame = new THREE.Mesh(getCatapultFrameGeo(c.team), propBatchMat);
    frame.castShadow = true;
    frame.receiveShadow = true;
    group.add(frame);

    // Throwing arm (extends toward local +Z)
    const armPivot = new THREE.Group();
    armPivot.position.set(0, 0.58, 0.25);

    const arm = new THREE.Mesh(getCatapultArmGeo(), propBatchMat);
    arm.castShadow = true;

    const cupSeat = new THREE.Mesh(catapultSeatGlowGeo, catapultSeatGlowMat);
    cupSeat.position.set(0, 0.3, 1.9);

    armPivot.add(arm, cupSeat);
    group.add(armPivot);

    const readyRingMat = new THREE.MeshBasicMaterial({
      color: c.team === 'blue' ? '#60a5fa' : c.team === 'red' ? '#f87171' : '#fbbf24',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
    });
    const readyRing = new THREE.Mesh(catapultRingGeo, readyRingMat);
    readyRing.position.y = 0.06;
    group.add(readyRing);

    group.position.set(c.x, c.y, c.z);
    group.rotation.y = c.facingYaw;
    return { group, armPivot, cupSeat, readyRing, readyRingMat };
  }

  function updateBallistaStrings(vis: BallistaVisual, draw: number) {
    const bend = 0.14 + draw * 0.42;
    const notchZ = -0.52 + draw * 1.08;
    const cosB = Math.cos(bend);
    const sinB = Math.sin(bend);

    vis.leftArmPivot.rotation.y = bend;
    vis.rightArmPivot.rotation.y = -bend;

    const leftTipX = -BALLISTA_ARM_PIVOT_X - BALLISTA_ARM_LEN * cosB;
    const rightTipX = BALLISTA_ARM_PIVOT_X + BALLISTA_ARM_LEN * cosB;
    const tipZ = BALLISTA_ARM_PIVOT_Z + BALLISTA_ARM_LEN * sinB;

    const lDx = -leftTipX;
    const lDz = notchZ - tipZ;
    vis.leftString.position.set(leftTipX * 0.5, 0.06, (tipZ + notchZ) * 0.5);
    vis.leftString.scale.set(Math.max(0.05, Math.hypot(lDx, lDz)), 0.032, 0.032);
    vis.leftString.rotation.y = -Math.atan2(lDz, lDx);

    const rDx = -rightTipX;
    const rDz = notchZ - tipZ;
    vis.rightString.position.set(rightTipX * 0.5, 0.06, (tipZ + notchZ) * 0.5);
    vis.rightString.scale.set(Math.max(0.05, Math.hypot(rDx, rDz)), 0.032, 0.032);
    vis.rightString.rotation.y = -Math.atan2(rDz, rDx);

    vis.loadedBolt.position.z = notchZ - 0.85;
  }

  function buildBallistaVisual(b: BallistaState): BallistaVisual {
    const group = new THREE.Group();

    // Stationary tripod pedestal aligned to baseYaw
    const pedestal = new THREE.Mesh(getBallistaPedestalGeo(), propBatchMat);
    pedestal.castShadow = true;
    group.add(pedestal);

    const readyRing = new THREE.Mesh(ballistaRingGeo, ballistaReadyRingMat);
    readyRing.position.y = 0.06;
    group.add(readyRing);

    // Turret yaw & pitch groups (local -Z is muzzle direction)
    const yawGroup = new THREE.Group();
    yawGroup.rotation.y = b.yaw - b.baseYaw;
    const pitchGroup = new THREE.Group();
    pitchGroup.position.y = BALLISTA_MUZZLE_HEIGHT;
    pitchGroup.rotation.x = b.pitch;

    const turret = new THREE.Mesh(getBallistaTurretGeo(b.team), propBatchMat);
    turret.castShadow = true;
    pitchGroup.add(turret);

    const leftArmPivot = new THREE.Group();
    leftArmPivot.position.set(-BALLISTA_ARM_PIVOT_X, BALLISTA_ARM_PIVOT_Y, BALLISTA_ARM_PIVOT_Z);
    const leftArm = new THREE.Mesh(unitBoxGeo, woodLightMat);
    leftArm.scale.set(BALLISTA_ARM_LEN, 0.12, 0.14);
    leftArm.position.x = -BALLISTA_ARM_LEN * 0.5;
    leftArm.castShadow = true;
    leftArmPivot.add(leftArm);

    const rightArmPivot = new THREE.Group();
    rightArmPivot.position.set(BALLISTA_ARM_PIVOT_X, BALLISTA_ARM_PIVOT_Y, BALLISTA_ARM_PIVOT_Z);
    const rightArm = new THREE.Mesh(unitBoxGeo, woodLightMat);
    rightArm.scale.set(BALLISTA_ARM_LEN, 0.12, 0.14);
    rightArm.position.x = BALLISTA_ARM_LEN * 0.5;
    rightArm.castShadow = true;
    rightArmPivot.add(rightArm);

    const leftString = new THREE.Mesh(unitBoxGeo, ropeMat);
    const rightString = new THREE.Mesh(unitBoxGeo, ropeMat);

    const loadedBolt = buildBallistaBoltMesh(b.team, false);
    loadedBolt.rotation.y = Math.PI; // flip so tip faces muzzle (-Z)
    loadedBolt.position.set(0, 0.08, -0.29);

    pitchGroup.add(leftArmPivot, rightArmPivot, leftString, rightString, loadedBolt);
    yawGroup.add(pitchGroup);
    group.add(yawGroup);

    group.position.set(b.x, b.y, b.z);
    group.rotation.y = b.baseYaw;

    const vis: BallistaVisual = {
      group,
      yawGroup,
      pitchGroup,
      leftArmPivot,
      rightArmPivot,
      leftString,
      rightString,
      loadedBolt,
      readyRing,
    };
    updateBallistaStrings(vis, 1);
    return vis;
  }

  function buildBarrelVisual(barrel: BarrelState): BarrelVisual {
    const group = new THREE.Group();
    const bodyGroup = new THREE.Group();

    const body = new THREE.Mesh(getBarrelStaticGeo(), propBatchMat);
    body.castShadow = true;
    body.receiveShadow = true;

    const ember = new THREE.Mesh(barrelEmberGeo, barrelEmberMat);
    ember.position.set(0.09, BARREL_HEIGHT + 0.22, 0.03);
    bodyGroup.add(body, ember);

    // Scorch mark & respawn telegraph ring
    const scorch = new THREE.Mesh(barrelScorchGeo, barrelScorchMat);
    scorch.position.y = 0.04;
    scorch.visible = false;

    const respawnRingMat = new THREE.MeshBasicMaterial({
      color: '#f59e0b',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const respawnRing = new THREE.Mesh(barrelRespawnRingGeo, respawnRingMat);
    respawnRing.position.y = 0.06;
    respawnRing.visible = false;

    group.add(bodyGroup, scorch, respawnRing);
    group.position.set(barrel.x, barrel.y, barrel.z);
    return { group, bodyGroup, ember, scorch, respawnRing, respawnRingMat };
  }

  function createUnitVisual(u: Unit): UnitVisual {
    const group = new THREE.Group();
    const modelRoot = new THREE.Group();
    modelRoot.position.set(0, -UNIT_FEET_OFFSET, 0);
    group.add(modelRoot);

    const rig = buildCharacterRig(shared, u.role, u.team, u.isPlayer);
    modelRoot.add(rig.root);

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
      rig,
      anim: createCharacterAnimState(u),
      hpBarGroup,
      hpBarFill,
      guardBarBg,
      guardBarFill,
    };
  }

  function clearDynamicVisuals() {
    for (const vis of unitVisuals.values()) {
      scene.remove(vis.group, vis.hpBarGroup);
      disposeCharacterRig(vis.rig);
    }
    unitVisuals.clear();
    for (const obj of projectileMeshes.values()) scene.remove(obj);
    projectileMeshes.clear();
    for (const grp of droppedSpearMeshes.values()) scene.remove(grp);
    droppedSpearMeshes.clear();
    for (const grp of stuckArrowMeshes.values()) scene.remove(grp);
    stuckArrowMeshes.clear();
    for (const mesh of ladderMeshes.values()) scene.remove(mesh);
    ladderMeshes.clear();
    for (const geo of ladderGeos.values()) geo.dispose();
    ladderGeos.clear();
    for (const vis of catapultVisuals.values()) {
      scene.remove(vis.group);
      vis.readyRingMat.dispose();
    }
    catapultVisuals.clear();
    for (const vis of ballistaVisuals.values()) scene.remove(vis.group);
    ballistaVisuals.clear();
    for (const vis of barrelVisuals.values()) {
      scene.remove(vis.group);
      vis.respawnRingMat.dispose();
    }
    barrelVisuals.clear();
    for (const vis of effectVisuals.values()) {
      scene.remove(vis.group);
      vis.ringMat?.dispose();
      vis.domeMat.dispose();
      vis.coreMat?.dispose();
    }
    effectVisuals.clear();
  }

  let activeMap = map;

  return {
    setMap(nextMap) {
      clearDynamicVisuals();
      activeMap = nextMap;
      lastSimTime = 0;
    },

    syncAll(state, camera, isMenu, waveTime, renderDt = 1 / 60) {
      const clampedRenderDt = Math.min(0.05, Math.max(0.001, renderDt));
      const simDt = isMenu
        ? 0
        : state.simTime < lastSimTime
          ? 0
          : Math.min(0.05, state.simTime - lastSimTime);
      lastSimTime = isMenu ? 0 : state.simTime;

      const camX = camera.position.x;
      const camZ = camera.position.z;

      // Units
      activeUnitIds.clear();
      for (const u of state.units) {
        activeUnitIds.add(u.id);
        let vis = unitVisuals.get(u.id);
        if (!vis) {
          vis = createUnitVisual(u);
          unitVisuals.set(u.id, vis);
        } else if (vis.rig.role !== u.role) {
          vis.modelRoot.remove(vis.rig.root);
          disposeCharacterRig(vis.rig);
          vis.rig = buildCharacterRig(shared, u.role, u.team, u.isPlayer);
          vis.modelRoot.add(vis.rig.root);
          resetCharacterAnimState(vis.anim, u);
        }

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

        const distSq = (u.x - camX) ** 2 + (u.z - camZ) ** 2;
        const isFar = !u.isPlayer && distSq > FAR_ANIM_DIST_SQ;

        const keepVisible = updateCharacterAnimation(
          vis.rig,
          vis.anim,
          u,
          waveTime,
          simDt,
          clampedRenderDt,
          isMenu,
          isFar
        );
        vis.group.visible = keepVisible;
        if (!keepVisible) continue;

        vis.group.position.set(u.x, u.y, u.z);
        _quat.setFromAxisAngle(_yAxis, u.yaw);
        vis.group.quaternion.copy(_quat);

        if (showHpBar) {
          const barY = u.role === 'mage' ? UNIT_HALF_HEIGHT + 1.24 : UNIT_HALF_HEIGHT + 1.08;
          vis.hpBarGroup.position.set(u.x, u.y + barY, u.z);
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
          disposeCharacterRig(vis.rig);
          unitVisuals.delete(id);
        }
      }

      // Flags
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

      // Ladders
      aliveLadderIds.clear();
      for (const l of state.ladders) {
        aliveLadderIds.add(l.id);
        if (!ladderMeshes.has(l.id)) {
          const mesh = buildLadderMesh(l);
          scene.add(mesh);
          ladderMeshes.set(l.id, mesh);
        }
      }
      for (const [id, mesh] of ladderMeshes) {
        if (!aliveLadderIds.has(id)) {
          scene.remove(mesh);
          ladderMeshes.delete(id);
          const geo = ladderGeos.get(id);
          if (geo) {
            geo.dispose();
            ladderGeos.delete(id);
          }
        }
      }

      // Catapults
      aliveCatapultIds.clear();
      for (const c of state.catapults) {
        aliveCatapultIds.add(c.id);
        let vis = catapultVisuals.get(c.id);
        if (!vis) {
          vis = buildCatapultVisual(c);
          scene.add(vis.group);
          catapultVisuals.set(c.id, vis);
        }

        let armAngle = -0.16;
        if (c.armAnimTimer > 0) {
          const p = 1 - Math.max(0, Math.min(1, c.armAnimTimer / CATAPULT_ARM_ANIM_DURATION));
          if (p < 0.2) {
            const t = p / 0.2;
            armAngle = -0.16 + (-1.96 - -0.16) * (t * t * t);
          } else {
            const t = (p - 0.2) / 0.8;
            armAngle = -1.96 + Math.sin(t * Math.PI * 3) * 0.14 * (1 - t);
          }
        } else if (c.cooldownTimer > 0) {
          const progress = Math.max(0, Math.min(1, 1 - c.cooldownTimer / Math.max(0.01, c.cooldownDuration)));
          armAngle = -1.92 + (-0.16 - -1.92) * progress;
        }
        vis.armPivot.rotation.x = armAngle;

        const isReady = c.cooldownTimer <= 0;
        vis.cupSeat.visible = isReady;
        if (isReady) {
          vis.readyRingMat.color.set(c.team === 'blue' ? '#60a5fa' : c.team === 'red' ? '#f87171' : '#fbbf24');
          vis.readyRingMat.opacity = 0.42 + Math.sin(waveTime * 3.8 + c.id) * 0.14;
        } else {
          vis.readyRingMat.color.set('#64748b');
          vis.readyRingMat.opacity = 0.2;
        }
      }
      for (const [id, vis] of catapultVisuals) {
        if (!aliveCatapultIds.has(id)) {
          scene.remove(vis.group);
          vis.readyRingMat.dispose();
          catapultVisuals.delete(id);
        }
      }

      // Ballistas
      aliveBallistaIds.clear();
      for (const b of state.ballistas) {
        aliveBallistaIds.add(b.id);
        let vis = ballistaVisuals.get(b.id);
        if (!vis) {
          vis = buildBallistaVisual(b);
          scene.add(vis.group);
          ballistaVisuals.set(b.id, vis);
        }

        vis.yawGroup.rotation.y = b.yaw - b.baseYaw;
        vis.pitchGroup.rotation.x = b.pitch;

        const reloadProgress =
          b.reloadTimer <= 0
            ? 1
            : Math.max(0, Math.min(1, 1 - b.reloadTimer / Math.max(0.01, b.reloadDuration)));
        updateBallistaStrings(vis, reloadProgress);
        vis.loadedBolt.visible = reloadProgress > 0.32;
        vis.readyRing.visible = !isMenu && b.occupiedByUnitId === null;
      }
      for (const [id, vis] of ballistaVisuals) {
        if (!aliveBallistaIds.has(id)) {
          scene.remove(vis.group);
          ballistaVisuals.delete(id);
        }
      }

      // Explosive barrels
      aliveBarrelIds.clear();
      for (const barrel of state.barrels) {
        aliveBarrelIds.add(barrel.id);
        let vis = barrelVisuals.get(barrel.id);
        if (!vis) {
          vis = buildBarrelVisual(barrel);
          scene.add(vis.group);
          barrelVisuals.set(barrel.id, vis);
        }

        vis.bodyGroup.visible = barrel.alive;
        vis.scorch.visible = !barrel.alive;
        if (barrel.alive) {
          const pulse = 0.8 + Math.sin(waveTime * 19 + barrel.id * 3.1) * 0.25;
          vis.ember.scale.setScalar(pulse);
          vis.respawnRing.visible = false;
        } else if (barrel.respawnTimer > 0 && barrel.respawnTimer <= 3.0) {
          const warn = 1 - barrel.respawnTimer / 3.0;
          vis.respawnRing.visible = true;
          vis.respawnRingMat.opacity = 0.25 + warn * 0.55;
          vis.respawnRing.scale.setScalar(0.8 + warn * 0.25);
        } else {
          vis.respawnRing.visible = false;
        }
      }
      for (const [id, vis] of barrelVisuals) {
        if (!aliveBarrelIds.has(id)) {
          scene.remove(vis.group);
          vis.respawnRingMat.dispose();
          barrelVisuals.delete(id);
        }
      }

      // Projectiles
      aliveProjIds.clear();
      for (const proj of state.projectiles) {
        aliveProjIds.add(proj.id);
        let obj = projectileMeshes.get(proj.id);
        if (!obj) {
          if (proj.kind === 'arrow') {
            obj = buildArrowMesh(proj.team, true);
          } else if (proj.kind === 'ballista_bolt') {
            obj = buildBallistaBoltMesh(proj.team, true);
          } else if (proj.kind === 'magic_bolt') {
            obj = new THREE.Mesh(boltGeo, proj.team === 'blue' ? boltBlueMat : boltRedMat);
          } else if (proj.kind === 'frost_orb') {
            obj = buildFrostOrbMesh();
          } else {
            obj = buildSpearProjectileMesh(proj.team);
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
      aliveSpearIds.clear();
      for (const sp of state.droppedSpears) {
        aliveSpearIds.add(sp.id);
        let grp = droppedSpearMeshes.get(sp.id);
        if (!grp) {
          grp = new THREE.Group();
          const model = buildSpearProjectileMesh(sp.team);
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
      aliveStuckIds.clear();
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
      aliveFxIds.clear();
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
            vis = { group, kind: fx.kind, ringMesh, ringMat, domeMesh, domeMat };
          } else if (fx.kind === 'barrel_blast') {
            const ringMat = new THREE.MeshBasicMaterial({
              color: '#fb923c',
              transparent: true,
              opacity: 0.9,
              side: THREE.DoubleSide,
              depthWrite: false,
            });
            const ringMesh = new THREE.Mesh(shockRingGeo, ringMat);
            ringMesh.position.y = activeMap.getHeight(fx.x, fx.z) + 0.16 - fx.y;
            const domeMat = new THREE.MeshBasicMaterial({
              color: '#f97316',
              transparent: true,
              opacity: 0.6,
              side: THREE.DoubleSide,
              depthWrite: false,
            });
            const domeMesh = new THREE.Mesh(blastSphereGeo, domeMat);
            const coreMat = new THREE.MeshBasicMaterial({
              color: '#fef08a',
              transparent: true,
              opacity: 0.9,
              toneMapped: false,
              depthWrite: false,
            });
            const coreMesh = new THREE.Mesh(blastSphereGeo, coreMat);
            group.add(ringMesh, domeMesh, coreMesh);
            scene.add(group);
            vis = { group, kind: fx.kind, ringMesh, ringMat, domeMesh, domeMat, coreMesh, coreMat };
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
            vis = { group, kind: fx.kind, domeMesh, domeMat };
          }
          effectVisuals.set(fx.id, vis);
        }

        const t = Math.min(1, fx.age / Math.max(0.01, fx.duration));
        if (vis.kind === 'barrel_blast') {
          const easeOut = 1 - Math.pow(1 - t, 3);
          const r = Math.max(0.35, fx.maxRadius * easeOut);
          vis.domeMesh.scale.setScalar(r);
          vis.domeMat.opacity = (1 - t) * 0.6;
          if (vis.coreMesh && vis.coreMat) {
            vis.coreMesh.scale.setScalar(r * 0.62);
            vis.coreMat.opacity = (1 - t) * (1 - t) * 0.9;
          }
          if (vis.ringMesh && vis.ringMat) {
            vis.ringMesh.scale.setScalar(r * 1.12);
            vis.ringMat.opacity = (1 - t) * 0.9;
          }
        } else {
          const r = Math.max(0.25, fx.maxRadius * t);
          vis.domeMesh.scale.setScalar(r);
          vis.domeMat.opacity = (1 - t) * (vis.kind === 'frost_blast' ? 0.36 : 0.45);
          if (vis.ringMesh && vis.ringMat) {
            vis.ringMesh.scale.setScalar(r);
            vis.ringMat.opacity = (1 - t) * 0.85;
          }
        }
      }
      for (const [id, vis] of effectVisuals) {
        if (!aliveFxIds.has(id)) {
          scene.remove(vis.group);
          vis.ringMat?.dispose();
          vis.domeMat.dispose();
          vis.coreMat?.dispose();
          effectVisuals.delete(id);
        }
      }
    },

    dispose() {
      clearDynamicVisuals();
      for (const fv of Object.values(flagVisuals)) {
        scene.remove(fv.group, fv.beacon);
        fv.beaconMat.dispose();
      }
      for (const g of arrowStaticGeos.values()) g.dispose();
      arrowStaticGeos.clear();
      for (const g of ballistaBoltStaticGeos.values()) g.dispose();
      ballistaBoltStaticGeos.clear();
      for (const g of catapultFrameGeos.values()) g.dispose();
      catapultFrameGeos.clear();
      catapultArmGeo?.dispose();
      ballistaPedestalGeo?.dispose();
      for (const g of ballistaTurretGeos.values()) g.dispose();
      ballistaTurretGeos.clear();
      barrelStaticGeo?.dispose();
      for (const g of extraGeos) g.dispose();
      for (const m of extraMats) m.dispose();
      disposeSharedCharacterAssets(shared);
    },
  };
}