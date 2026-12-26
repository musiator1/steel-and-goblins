import * as THREE from 'three';
import type { Role, Team } from '../types';

export interface SharedCharacterAssets {
  geo: {
    unitBox: THREE.BufferGeometry;
    unitCyl6: THREE.BufferGeometry;
    unitCyl8: THREE.BufferGeometry;
    unitCone4: THREE.BufferGeometry;
    unitCone6: THREE.BufferGeometry;
    unitOct: THREE.BufferGeometry;
    unitSphereLow: THREE.BufferGeometry;
    torsoArmor: THREE.BufferGeometry;
    torsoSlim: THREE.BufferGeometry;
    pelvis: THREE.BufferGeometry;
    head: THREE.BufferGeometry;
    nose: THREE.BufferGeometry;
    visor: THREE.BufferGeometry;
    upperArm: THREE.BufferGeometry;
    forearm: THREE.BufferGeometry;
    thigh: THREE.BufferGeometry;
    shin: THREE.BufferGeometry;
    boot: THREE.BufferGeometry;
    pauldron: THREE.BufferGeometry;
    cape: THREE.BufferGeometry;
    skirtFlap: THREE.BufferGeometry;
    quiver: THREE.BufferGeometry;
    quiverFletch: THREE.BufferGeometry;
    shieldBody: THREE.BufferGeometry;
    shieldRim: THREE.BufferGeometry;
    spearShaft: THREE.BufferGeometry;
    spearTip: THREE.BufferGeometry;
    spearPennant: THREE.BufferGeometry;
    bowSegment: THREE.BufferGeometry;
    bowStringSeg: THREE.BufferGeometry;
    nockedArrowShaft: THREE.BufferGeometry;
    nockedArrowHead: THREE.BufferGeometry;
    nockedArrowFletchA: THREE.BufferGeometry;
    nockedArrowFletchB: THREE.BufferGeometry;
    swordBlade: THREE.BufferGeometry;
    swordTip: THREE.BufferGeometry;
    slashArc: THREE.BufferGeometry;
    barrier: THREE.BufferGeometry;
    stunRing: THREE.BufferGeometry;
    iceCage: THREE.BufferGeometry;
    playerRing: THREE.BufferGeometry;
    kettleBrim: THREE.BufferGeometry;
    kettleDome: THREE.BufferGeometry;
    wizardBrim: THREE.BufferGeometry;
    wizardCone: THREE.BufferGeometry;
    wizardTip: THREE.BufferGeometry;
    // Goblin-specific shared geometries
    goblinEar: THREE.BufferGeometry;
    goblinNose: THREE.BufferGeometry;
    goblinTusk: THREE.BufferGeometry;
    goblinHorn: THREE.BufferGeometry;
    goblinSpike: THREE.BufferGeometry;
    goblinRoundShield: THREE.BufferGeometry;
    goblinRoundShieldRim: THREE.BufferGeometry;
    goblinCleaverBlade: THREE.BufferGeometry;
    goblinSpearTip: THREE.BufferGeometry;
  };
  mat: {
    steel: THREE.MeshStandardMaterial;
    darkSteel: THREE.MeshStandardMaterial;
    iron: THREE.MeshStandardMaterial;
    skin: THREE.MeshStandardMaterial;
    leather: THREE.MeshStandardMaterial;
    darkLeather: THREE.MeshStandardMaterial;
    wood: THREE.MeshStandardMaterial;
    gold: THREE.MeshStandardMaterial;
    cream: THREE.MeshStandardMaterial;
    string: THREE.MeshStandardMaterial;
    blueFlag: THREE.MeshStandardMaterial;
    redFlag: THREE.MeshStandardMaterial;
    stun: THREE.MeshBasicMaterial;
    iceCage: THREE.MeshBasicMaterial;
    playerRing: THREE.MeshBasicMaterial;
    // Goblin-specific shared materials
    goblinSkin: THREE.MeshStandardMaterial;
    goblinDarkSkin: THREE.MeshStandardMaterial;
    goblinEye: THREE.MeshBasicMaterial;
    bone: THREE.MeshStandardMaterial;
    rustyMetal: THREE.MeshStandardMaterial;
  };
}

export interface CharacterRig {
  role: Role;
  root: THREE.Group;
  hips: THREE.Group;
  spine: THREE.Group;
  headPivot: THREE.Group;
  capePivot: THREE.Group | null;
  frontSkirtPivot: THREE.Group | null;
  backSkirtPivot: THREE.Group | null;
  leftArm: THREE.Group;
  leftElbow: THREE.Group;
  leftItemMount: THREE.Group;
  rightArm: THREE.Group;
  rightElbow: THREE.Group;
  rightItemMount: THREE.Group;
  leftLeg: THREE.Group;
  leftKnee: THREE.Group;
  rightLeg: THREE.Group;
  rightKnee: THREE.Group;
  teamMat: THREE.MeshStandardMaterial;
  bowMat: THREE.MeshStandardMaterial | null;
  crystalMat: THREE.MeshStandardMaterial | null;
  crystalPivot: THREE.Group | null;
  spearMesh: THREE.Group | null;
  bowStringUpper: THREE.Mesh | null;
  bowStringLower: THREE.Mesh | null;
  nockedArrow: THREE.Group | null;
  slashArc: THREE.Mesh | null;
  slashMat: THREE.MeshBasicMaterial | null;
  barrierMesh: THREE.Mesh | null;
  barrierMat: THREE.MeshBasicMaterial | null;
  stunRing: THREE.Mesh;
  iceCageMesh: THREE.Mesh;
  playerRing: THREE.Mesh | null;
  baseHipsY: number;
  baseMountL: readonly [number, number, number];
  baseMountR: readonly [number, number, number];
}

function makeHeaterShieldGeometry(scale = 1): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  const w = 0.29 * scale;
  const top = 0.36 * scale;
  const shoulderY = 0.02 * scale;
  const tipY = -0.40 * scale;
  s.moveTo(-w * 0.92, top);
  s.lineTo(w * 0.92, top);
  s.lineTo(w, top * 0.72);
  s.quadraticCurveTo(w, shoulderY - 0.14 * scale, 0, tipY);
  s.quadraticCurveTo(-w, shoulderY - 0.14 * scale, -w, top * 0.72);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.048 * scale,
    bevelEnabled: false,
    curveSegments: 3,
  });
  geo.translate(0, 0, -0.024 * scale);
  return geo;
}

function makeGoblinCleaverGeometry(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, -0.05);
  s.lineTo(0.86, -0.06);
  s.lineTo(1.12, 0.04); // jagged tip
  s.lineTo(0.92, 0.17); // wide cleaver belly
  s.lineTo(0.68, 0.12); // brutal notch
  s.lineTo(0.56, 0.16);
  s.lineTo(0.28, 0.11);
  s.lineTo(0, 0.065);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.036,
    bevelEnabled: false,
  });
  geo.translate(0, 0, -0.018);
  // Maps shape +X -> local -Z (forward), depth -> Y (flat blade), shape +Y -> -X
  geo.rotateX(-Math.PI / 2);
  geo.rotateY(Math.PI / 2);
  return geo;
}

function makeGoblinSpearTipGeometry(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.04, 0);
  s.lineTo(-0.08, -0.11); // left barb swept back
  s.lineTo(0.42, 0);      // wicked tip
  s.lineTo(-0.08, 0.11);  // right barb swept back
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.036,
    bevelEnabled: false,
  });
  geo.translate(0, 0, -0.018);
  // Maps shape +X -> local -Z (forward)
  geo.rotateX(-Math.PI / 2);
  geo.rotateY(Math.PI / 2);
  return geo;
}

function addLimbSegment(
  parent: THREE.Group,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  y1: number,
  z1: number,
  y2: number,
  z2: number,
  castShadow = false
) {
  const len = Math.hypot(y2 - y1, z2 - z1);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(0, (y1 + y2) * 0.5, (z1 + z2) * 0.5);
  mesh.scale.set(1, 1, len);
  mesh.rotation.x = -Math.atan2(y2 - y1, z2 - z1);
  mesh.castShadow = castShadow;
  parent.add(mesh);
}

export function createSharedCharacterAssets(): SharedCharacterAssets {
  const torsoArmor = new THREE.CylinderGeometry(0.24, 0.18, 0.48, 6);
  torsoArmor.scale(1.16, 1, 0.78);
  torsoArmor.translate(0, 0.24, 0);

  const torsoSlim = new THREE.CylinderGeometry(0.21, 0.16, 0.46, 6);
  torsoSlim.scale(1.08, 1, 0.76);
  torsoSlim.translate(0, 0.23, 0);

  const pelvis = new THREE.BoxGeometry(0.32, 0.16, 0.22);

  const head = new THREE.DodecahedronGeometry(0.165, 0);
  head.scale(0.95, 1.05, 0.98);

  const nose = new THREE.BoxGeometry(0.055, 0.065, 0.06);
  const visor = new THREE.BoxGeometry(0.22, 0.042, 0.06);

  // Arms/legs hang strictly along -Y from their pivot (0, 0, 0)
  const upperArm = new THREE.BoxGeometry(0.125, 0.28, 0.125);
  upperArm.translate(0, -0.14, 0);

  const forearm = new THREE.BoxGeometry(0.11, 0.25, 0.11);
  forearm.translate(0, -0.125, 0);

  const thigh = new THREE.BoxGeometry(0.15, 0.37, 0.155);
  thigh.translate(0, -0.185, 0);

  const shin = new THREE.BoxGeometry(0.125, 0.36, 0.13);
  shin.translate(0, -0.18, 0);

  const boot = new THREE.BoxGeometry(0.145, 0.10, 0.25);
  boot.translate(0, -0.37, -0.045);

  const pauldron = new THREE.BoxGeometry(0.20, 0.14, 0.22);
  const cape = new THREE.BoxGeometry(0.38, 0.56, 0.04);
  cape.translate(0, -0.28, 0);

  const skirtFlap = new THREE.CylinderGeometry(0.20, 0.30, 0.62, 6, 1, false, -Math.PI * 0.42, Math.PI * 0.84);
  skirtFlap.translate(0, -0.31, 0);

  const quiver = new THREE.CylinderGeometry(0.075, 0.055, 0.46, 6);
  const quiverFletch = new THREE.ConeGeometry(0.042, 0.12, 4);

  const shieldBody = makeHeaterShieldGeometry(1.0);
  const shieldRim = makeHeaterShieldGeometry(1.08);

  // Spear points along local -Z (tip at z = -2.04, grip around z = 0)
  const spearShaft = new THREE.CylinderGeometry(0.032, 0.028, 2.55, 6);
  spearShaft.rotateX(Math.PI / 2);

  const spearTip = new THREE.ConeGeometry(0.078, 0.38, 4);
  spearTip.scale(0.65, 1, 1);
  spearTip.rotateX(-Math.PI / 2);

  const pennantShape = new THREE.Shape();
  pennantShape.moveTo(0, 0.05);
  pennantShape.lineTo(0.28, 0);
  pennantShape.lineTo(0, -0.08);
  pennantShape.closePath();
  const spearPennant = new THREE.ExtrudeGeometry(pennantShape, {
    depth: 0.015,
    bevelEnabled: false,
  });
  spearPennant.translate(0, 0, -0.0075);
  spearPennant.rotateY(Math.PI / 2);

  const bowSegment = new THREE.BoxGeometry(0.048, 0.042, 1);
  const bowStringSeg = new THREE.CylinderGeometry(0.009, 0.009, 1, 4);
  bowStringSeg.rotateX(Math.PI / 2);

  // Nocked arrow points along local -Y (matches bow aim face!)
  const nockedArrowShaft = new THREE.CylinderGeometry(0.015, 0.015, 0.88, 5);
  const nockedArrowHead = new THREE.ConeGeometry(0.04, 0.15, 4);
  nockedArrowHead.rotateX(Math.PI); // apex -> -Y
  const nockedArrowFletchA = new THREE.BoxGeometry(0.09, 0.15, 0.01);
  const nockedArrowFletchB = new THREE.BoxGeometry(0.01, 0.15, 0.09);

  // Sword blade points along local -Z from crossguard
  const swordBlade = new THREE.BoxGeometry(0.095, 0.028, 0.96);
  const swordTip = new THREE.ConeGeometry(0.052, 0.22, 4);
  swordTip.scale(1, 0.35, 1);
  swordTip.rotateX(-Math.PI / 2);

  const slashArc = new THREE.RingGeometry(0.68, 1.42, 10, 1, -Math.PI * 0.55, Math.PI * 1.1);
  slashArc.rotateX(-Math.PI / 2);
  slashArc.rotateY(Math.PI / 2); // arc faces -Z forward

  const barrier = new THREE.CylinderGeometry(0.76, 0.76, 1.38, 10, 1, true, -Math.PI * 0.38, Math.PI * 0.76);
  const stunRing = new THREE.TorusGeometry(0.36, 0.045, 5, 12);
  stunRing.rotateX(Math.PI / 2);

  const iceCage = new THREE.CylinderGeometry(0.38, 0.54, 1.88, 6);
  const playerRing = new THREE.RingGeometry(0.42, 0.56, 20);
  playerRing.rotateX(-Math.PI / 2);

  const kettleBrim = new THREE.CylinderGeometry(0.18, 0.31, 0.11, 8);
  const kettleDome = new THREE.CylinderGeometry(0.11, 0.18, 0.15, 8);

  const wizardBrim = new THREE.CylinderGeometry(0.16, 0.42, 0.09, 8);
  const wizardCone = new THREE.ConeGeometry(0.20, 0.52, 7);
  const wizardTip = new THREE.ConeGeometry(0.085, 0.24, 6);

  // Goblin geometries
  const goblinEar = new THREE.ConeGeometry(0.062, 0.26, 4);
  goblinEar.scale(0.55, 1, 1);
  goblinEar.translate(0, 0.13, 0);

  const goblinNose = new THREE.ConeGeometry(0.056, 0.21, 4);
  goblinNose.scale(0.85, 0.92, 1);
  goblinNose.rotateX(-Math.PI / 2);
  goblinNose.translate(0, 0, -0.09);

  const goblinTusk = new THREE.ConeGeometry(0.022, 0.10, 4);
  goblinTusk.translate(0, 0.05, 0);

  const goblinHorn = new THREE.ConeGeometry(0.045, 0.24, 5);
  goblinHorn.translate(0, 0.12, 0);

  const goblinSpike = new THREE.ConeGeometry(0.032, 0.14, 4);
  goblinSpike.translate(0, 0.07, 0);

  const goblinRoundShield = new THREE.CylinderGeometry(0.34, 0.34, 0.056, 8);
  goblinRoundShield.rotateX(Math.PI / 2);

  const goblinRoundShieldRim = new THREE.CylinderGeometry(0.38, 0.38, 0.048, 8);
  goblinRoundShieldRim.rotateX(Math.PI / 2);

  const goblinCleaverBlade = makeGoblinCleaverGeometry();
  const goblinSpearTip = makeGoblinSpearTipGeometry();

  const mat: SharedCharacterAssets['mat'] = {
    steel: new THREE.MeshStandardMaterial({
      color: '#b8c4d0',
      metalness: 0.45,
      roughness: 0.38,
      flatShading: true,
    }),
    darkSteel: new THREE.MeshStandardMaterial({
      color: '#6b7785',
      metalness: 0.4,
      roughness: 0.5,
      flatShading: true,
    }),
    iron: new THREE.MeshStandardMaterial({
      color: '#252f3d',
      metalness: 0.35,
      roughness: 0.55,
      flatShading: true,
    }),
    skin: new THREE.MeshStandardMaterial({
      color: '#e5bc9c',
      roughness: 0.85,
      flatShading: true,
    }),
    leather: new THREE.MeshStandardMaterial({
      color: '#664028',
      roughness: 0.85,
      flatShading: true,
    }),
    darkLeather: new THREE.MeshStandardMaterial({
      color: '#3b281c',
      roughness: 0.9,
      flatShading: true,
    }),
    wood: new THREE.MeshStandardMaterial({
      color: '#7a4d2c',
      roughness: 0.85,
      flatShading: true,
    }),
    gold: new THREE.MeshStandardMaterial({
      color: '#e5b84b',
      metalness: 0.45,
      roughness: 0.35,
      flatShading: true,
    }),
    cream: new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      roughness: 0.88,
      flatShading: true,
    }),
    string: new THREE.MeshStandardMaterial({
      color: '#e5e0d3',
      roughness: 0.95,
    }),
    blueFlag: new THREE.MeshStandardMaterial({
      color: '#3b82f6',
      emissive: '#1d4ed8',
      emissiveIntensity: 0.15,
      flatShading: true,
    }),
    redFlag: new THREE.MeshStandardMaterial({
      color: '#ef4444',
      emissive: '#b91c1c',
      emissiveIntensity: 0.15,
      flatShading: true,
    }),
    stun: new THREE.MeshBasicMaterial({
      color: '#facc15',
      toneMapped: false,
      fog: false,
    }),
    iceCage: new THREE.MeshBasicMaterial({
      color: '#bae6fd',
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    playerRing: new THREE.MeshBasicMaterial({
      color: '#facc15',
      transparent: true,
      opacity: 0.52,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    goblinSkin: new THREE.MeshStandardMaterial({
      color: '#6ca83a',
      roughness: 0.86,
      flatShading: true,
    }),
    goblinDarkSkin: new THREE.MeshStandardMaterial({
      color: '#4c7b27',
      roughness: 0.9,
      flatShading: true,
    }),
    goblinEye: new THREE.MeshBasicMaterial({
      color: '#fde047',
      toneMapped: false,
    }),
    bone: new THREE.MeshStandardMaterial({
      color: '#d6cfb8',
      roughness: 0.85,
      flatShading: true,
    }),
    rustyMetal: new THREE.MeshStandardMaterial({
      color: '#5c4338',
      metalness: 0.3,
      roughness: 0.78,
      flatShading: true,
    }),
  };

  return {
    geo: {
      unitBox: new THREE.BoxGeometry(1, 1, 1),
      unitCyl6: new THREE.CylinderGeometry(1, 1, 1, 6),
      unitCyl8: new THREE.CylinderGeometry(1, 1, 1, 8),
      unitCone4: new THREE.ConeGeometry(1, 1, 4),
      unitCone6: new THREE.ConeGeometry(1, 1, 6),
      unitOct: new THREE.OctahedronGeometry(1, 0),
      unitSphereLow: new THREE.DodecahedronGeometry(1, 0),
      torsoArmor,
      torsoSlim,
      pelvis,
      head,
      nose,
      visor,
      upperArm,
      forearm,
      thigh,
      shin,
      boot,
      pauldron,
      cape,
      skirtFlap,
      quiver,
      quiverFletch,
      shieldBody,
      shieldRim,
      spearShaft,
      spearTip,
      spearPennant,
      bowSegment,
      bowStringSeg,
      nockedArrowShaft,
      nockedArrowHead,
      nockedArrowFletchA,
      nockedArrowFletchB,
      swordBlade,
      swordTip,
      slashArc,
      barrier,
      stunRing,
      iceCage,
      playerRing,
      kettleBrim,
      kettleDome,
      wizardBrim,
      wizardCone,
      wizardTip,
      goblinEar,
      goblinNose,
      goblinTusk,
      goblinHorn,
      goblinSpike,
      goblinRoundShield,
      goblinRoundShieldRim,
      goblinCleaverBlade,
      goblinSpearTip,
    },
    mat,
  };
}

export function disposeSharedCharacterAssets(shared: SharedCharacterAssets) {
  for (const g of Object.values(shared.geo)) {
    g.dispose();
  }
  for (const m of Object.values(shared.mat)) {
    m.dispose();
  }
}

export function buildSpearMesh(shared: SharedCharacterAssets, team: Team): THREE.Group {
  const g = new THREE.Group();
  const isGoblin = team === 'red';

  const shaft = new THREE.Mesh(shared.geo.spearShaft, shared.mat.wood);
  shaft.position.set(0, 0, -0.52);
  shaft.castShadow = true;

  const grip = new THREE.Mesh(shared.geo.unitCyl6, shared.mat.darkLeather);
  grip.scale.set(0.039, 0.34, 0.039);
  grip.rotation.x = Math.PI / 2;
  grip.position.set(0, 0, 0);

  const collar = new THREE.Mesh(
    shared.geo.unitCyl6,
    isGoblin ? shared.mat.bone : shared.mat.darkSteel
  );
  collar.scale.set(0.044, 0.14, 0.044);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 0, -1.78);

  const butt = new THREE.Mesh(
    shared.geo.unitCone4,
    isGoblin ? shared.mat.bone : shared.mat.steel
  );
  butt.scale.set(0.042, 0.12, 0.042);
  butt.rotation.x = Math.PI / 2;
  butt.position.set(0, 0, 0.78);

  const tip = isGoblin
    ? new THREE.Mesh(shared.geo.goblinSpearTip, shared.mat.rustyMetal)
    : new THREE.Mesh(shared.geo.spearTip, shared.mat.steel);
  tip.position.set(0, 0, isGoblin ? -1.80 : -2.01);
  tip.castShadow = true;

  const pennant = new THREE.Mesh(
    shared.geo.spearPennant,
    team === 'blue' ? shared.mat.blueFlag : shared.mat.redFlag
  );
  pennant.position.set(0, -0.02, -1.66);

  g.add(shaft, grip, collar, butt, tip, pennant);
  if (isGoblin) {
    const spike = new THREE.Mesh(shared.geo.goblinSpike, shared.mat.bone);
    spike.scale.set(0.75, 0.75, 0.75);
    spike.position.set(0, 0.04, -1.74);
    spike.rotation.x = 0.5;
    g.add(spike);
  }
  return g;
}

function buildSwordMesh(shared: SharedCharacterAssets): THREE.Group {
  const g = new THREE.Group();
  const pommel = new THREE.Mesh(shared.geo.unitOct, shared.mat.gold);
  pommel.scale.setScalar(0.055);
  pommel.position.set(0, 0, 0.15);

  const grip = new THREE.Mesh(shared.geo.unitCyl6, shared.mat.darkLeather);
  grip.scale.set(0.032, 0.24, 0.032);
  grip.rotation.x = Math.PI / 2;
  grip.position.set(0, 0, 0.02);

  const guard = new THREE.Mesh(shared.geo.unitBox, shared.mat.gold);
  guard.scale.set(0.30, 0.058, 0.068);
  guard.position.set(0, 0, -0.10);
  guard.castShadow = true;

  const blade = new THREE.Mesh(shared.geo.swordBlade, shared.mat.steel);
  blade.position.set(0, 0, -0.60);
  blade.castShadow = true;

  const tip = new THREE.Mesh(shared.geo.swordTip, shared.mat.steel);
  tip.position.set(0, 0, -1.18);
  tip.castShadow = true;

  g.add(pommel, grip, guard, blade, tip);
  return g;
}

function buildGoblinCleaverMesh(shared: SharedCharacterAssets): THREE.Group {
  const g = new THREE.Group();
  const pommel = new THREE.Mesh(shared.geo.unitOct, shared.mat.bone);
  pommel.scale.set(0.06, 0.055, 0.065);
  pommel.position.set(0, 0, 0.15);

  const grip = new THREE.Mesh(shared.geo.unitCyl6, shared.mat.darkLeather);
  grip.scale.set(0.036, 0.24, 0.036);
  grip.rotation.x = Math.PI / 2;
  grip.position.set(0, 0, 0.02);

  const guard = new THREE.Mesh(shared.geo.unitBox, shared.mat.rustyMetal);
  guard.scale.set(0.28, 0.065, 0.08);
  guard.position.set(0, 0, -0.10);
  guard.castShadow = true;

  const blade = new THREE.Mesh(shared.geo.goblinCleaverBlade, shared.mat.rustyMetal);
  blade.position.set(0, 0, -0.10);
  blade.castShadow = true;

  const edge = new THREE.Mesh(shared.geo.unitBox, shared.mat.darkSteel);
  edge.scale.set(0.026, 0.026, 0.88);
  edge.position.set(0.05, 0, -0.58);

  g.add(pommel, grip, guard, blade, edge);
  return g;
}

function buildShieldMesh(
  shared: SharedCharacterAssets,
  teamMat: THREE.MeshStandardMaterial,
  isPlayer: boolean
): THREE.Group {
  const g = new THREE.Group();
  const rim = new THREE.Mesh(shared.geo.shieldRim, isPlayer ? shared.mat.gold : shared.mat.darkSteel);
  rim.position.set(0, 0, 0.015);
  rim.castShadow = true;

  const face = new THREE.Mesh(shared.geo.shieldBody, teamMat);
  face.castShadow = true;

  const crossV = new THREE.Mesh(shared.geo.unitBox, shared.mat.gold);
  crossV.scale.set(0.072, 0.62, 0.022);
  crossV.position.set(0, -0.01, -0.03);

  const crossH = new THREE.Mesh(shared.geo.unitBox, shared.mat.gold);
  crossH.scale.set(0.42, 0.072, 0.022);
  crossH.position.set(0, 0.09, -0.03);

  const boss = new THREE.Mesh(shared.geo.unitOct, shared.mat.steel);
  boss.scale.set(0.085, 0.085, 0.045);
  boss.position.set(0, 0.09, -0.042);

  g.add(rim, face, crossV, crossH, boss);
  return g;
}

function buildGoblinShieldMesh(
  shared: SharedCharacterAssets,
  teamMat: THREE.MeshStandardMaterial
): THREE.Group {
  const g = new THREE.Group();

  const rim = new THREE.Mesh(shared.geo.goblinRoundShieldRim, shared.mat.rustyMetal);
  rim.position.set(0, 0, 0.012);
  rim.castShadow = true;

  const face = new THREE.Mesh(shared.geo.goblinRoundShield, teamMat);
  face.castShadow = true;

  const barA = new THREE.Mesh(shared.geo.unitBox, shared.mat.darkLeather);
  barA.scale.set(0.07, 0.66, 0.024);
  barA.position.set(0, 0, -0.03);
  barA.rotation.z = 0.25;

  const barB = new THREE.Mesh(shared.geo.unitBox, shared.mat.darkLeather);
  barB.scale.set(0.64, 0.07, 0.024);
  barB.position.set(0, 0, -0.03);
  barB.rotation.z = 0.12;

  const boss = new THREE.Mesh(shared.geo.unitOct, shared.mat.rustyMetal);
  boss.scale.set(0.095, 0.095, 0.05);
  boss.position.set(0, 0, -0.042);

  const centerSpike = new THREE.Mesh(shared.geo.goblinSpike, shared.mat.bone);
  centerSpike.scale.set(1.0, 0.9, 1.0);
  centerSpike.position.set(0, 0, -0.04);
  centerSpike.rotation.x = -Math.PI / 2;

  g.add(rim, face, barA, barB, boss, centerSpike);

  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    const sp = new THREE.Mesh(shared.geo.goblinSpike, shared.mat.bone);
    sp.scale.set(0.85, 0.8, 0.85);
    sp.position.set(Math.cos(a) * 0.35, Math.sin(a) * 0.35, 0);
    sp.rotation.z = a - Math.PI / 2;
    g.add(sp);
  }
  return g;
}

function buildBowRig(
  shared: SharedCharacterAssets,
  bowMat: THREE.MeshStandardMaterial
): {
  bowGroup: THREE.Group;
  stringUpper: THREE.Mesh;
  stringLower: THREE.Mesh;
  nockedArrow: THREE.Group;
} {
  const bowGroup = new THREE.Group();
  // Bow front/belly points along -Y, upper tip along -Z, lower tip along +Z
  addLimbSegment(bowGroup, shared.geo.bowSegment, shared.mat.darkLeather, -0.04, -0.07, -0.04, 0.07, false);
  addLimbSegment(bowGroup, shared.geo.bowSegment, bowMat, -0.04, -0.07, -0.15, -0.34, true);
  addLimbSegment(bowGroup, shared.geo.bowSegment, bowMat, -0.15, -0.34, 0.16, -0.54, true);
  addLimbSegment(bowGroup, shared.geo.bowSegment, bowMat, -0.04, 0.07, -0.15, 0.34, true);
  addLimbSegment(bowGroup, shared.geo.bowSegment, bowMat, -0.15, 0.34, 0.16, 0.54, true);

  const stringUpper = new THREE.Mesh(shared.geo.bowStringSeg, shared.mat.string);
  const stringLower = new THREE.Mesh(shared.geo.bowStringSeg, shared.mat.string);

  const nockedArrow = new THREE.Group();
  const shaft = new THREE.Mesh(shared.geo.nockedArrowShaft, shared.mat.wood);
  const head = new THREE.Mesh(shared.geo.nockedArrowHead, shared.mat.steel);
  head.position.set(0, -0.49, 0);
  const flA = new THREE.Mesh(shared.geo.nockedArrowFletchA, shared.mat.cream);
  flA.position.set(0, 0.36, 0);
  const flB = new THREE.Mesh(shared.geo.nockedArrowFletchB, shared.mat.cream);
  flB.position.set(0, 0.36, 0);
  nockedArrow.add(shaft, head, flA, flB);
  nockedArrow.position.set(0, -0.28, 0);

  bowGroup.add(stringUpper, stringLower, nockedArrow);
  return { bowGroup, stringUpper, stringLower, nockedArrow };
}

function buildStaffMesh(
  shared: SharedCharacterAssets,
  crystalMat: THREE.MeshStandardMaterial,
  isGoblin: boolean
): { staffGroup: THREE.Group; crystalPivot: THREE.Group } {
  const staffGroup = new THREE.Group();
  // Staff top & crystal point along local -Z
  const pole = new THREE.Mesh(shared.geo.unitCyl6, isGoblin ? shared.mat.darkLeather : shared.mat.wood);
  pole.scale.set(0.036, 1.56, 0.036);
  pole.rotation.x = Math.PI / 2;
  pole.position.set(0, 0, -0.20);
  pole.castShadow = true;

  const band = new THREE.Mesh(
    shared.geo.unitCyl6,
    isGoblin ? shared.mat.bone : shared.mat.gold
  );
  band.scale.set(0.046, 0.14, 0.046);
  band.rotation.x = Math.PI / 2;
  band.position.set(0, 0, -0.82);

  if (isGoblin) {
    // Crooked bone antlers framing the shaman crystal
    const prongL = new THREE.Mesh(shared.geo.goblinHorn, shared.mat.bone);
    prongL.scale.set(0.75, 1.0, 0.75);
    prongL.position.set(-0.045, 0, -0.88);
    prongL.rotation.set(-Math.PI / 2, 0, 0.38);

    const prongR = new THREE.Mesh(shared.geo.goblinHorn, shared.mat.bone);
    prongR.scale.set(0.75, 1.0, 0.75);
    prongR.position.set(0.045, 0, -0.88);
    prongR.rotation.set(-Math.PI / 2, 0, -0.38);

    const crossBar = new THREE.Mesh(shared.geo.unitBox, shared.mat.bone);
    crossBar.scale.set(0.28, 0.032, 0.032);
    crossBar.position.set(0, 0, -0.78);
    crossBar.rotation.z = 0.16;

    staffGroup.add(prongL, prongR, crossBar);
  } else {
    const prongL = new THREE.Mesh(shared.geo.unitBox, shared.mat.gold);
    prongL.scale.set(0.036, 0.036, 0.24);
    prongL.position.set(-0.085, 0, -0.96);
    prongL.rotation.y = 0.28;

    const prongR = new THREE.Mesh(shared.geo.unitBox, shared.mat.gold);
    prongR.scale.set(0.036, 0.036, 0.24);
    prongR.position.set(0.085, 0, -0.96);
    prongR.rotation.y = -0.28;

    staffGroup.add(prongL, prongR);
  }

  const crystalPivot = new THREE.Group();
  crystalPivot.position.set(0, 0, -1.12);
  const crystal = new THREE.Mesh(shared.geo.unitOct, crystalMat);
  crystal.scale.set(0.11, 0.11, 0.19);
  crystalPivot.add(crystal);

  staffGroup.add(pole, band, crystalPivot);
  return { staffGroup, crystalPivot };
}

function addGoblinFaceFeatures(shared: SharedCharacterAssets, headPivot: THREE.Group) {
  // Large swept-back pointed ears
  for (const side of [-1, 1] as const) {
    const ear = new THREE.Mesh(shared.geo.goblinEar, shared.mat.goblinSkin);
    ear.position.set(side * 0.145, 0.17, 0.01);
    ear.rotation.set(0.08, -side * 0.42, -side * 1.18);
    ear.castShadow = true;
    headPivot.add(ear);
  }

  // Hooked long nose pointing forward (-Z) and slightly down
  const goblinNose = new THREE.Mesh(shared.geo.goblinNose, shared.mat.goblinDarkSkin);
  goblinNose.position.set(0, 0.15, -0.16);
  goblinNose.rotation.x = -0.24;
  headPivot.add(goblinNose);

  // Scowling glowing yellow eyes + brow ridges
  for (const side of [-1, 1] as const) {
    const eye = new THREE.Mesh(shared.geo.unitBox, shared.mat.goblinEye);
    eye.scale.set(0.056, 0.036, 0.025);
    eye.position.set(side * 0.072, 0.185, -0.176);
    eye.rotation.z = side * 0.28;

    const brow = new THREE.Mesh(shared.geo.unitBox, shared.mat.goblinDarkSkin);
    brow.scale.set(0.076, 0.026, 0.038);
    brow.position.set(side * 0.074, 0.214, -0.18);
    brow.rotation.z = side * 0.32;

    headPivot.add(eye, brow);
  }

  // Grinning dark mouth + upward lower tusks
  const mouth = new THREE.Mesh(shared.geo.unitBox, shared.mat.darkLeather);
  mouth.scale.set(0.145, 0.024, 0.03);
  mouth.position.set(0, 0.075, -0.168);
  headPivot.add(mouth);

  for (const side of [-1, 1] as const) {
    const tusk = new THREE.Mesh(shared.geo.goblinTusk, shared.mat.bone);
    tusk.position.set(side * 0.062, 0.07, -0.175);
    tusk.rotation.set(-0.26, 0, -side * 0.18);
    headPivot.add(tusk);
  }
}

export function buildCharacterRig(
  shared: SharedCharacterAssets,
  role: Role,
  team: Team,
  isPlayer: boolean
): CharacterRig {
  const isGoblin = team === 'red';
  const baseColor = isPlayer ? '#2f80ed' : team === 'blue' ? '#2b6cb0' : '#c53030';
  const teamMat = new THREE.MeshStandardMaterial({
    color: baseColor,
    emissive: '#ff4444',
    emissiveIntensity: 0,
    roughness: isGoblin ? 0.8 : 0.68,
    metalness: !isGoblin && role === 'knight' ? 0.18 : 0.05,
    flatShading: true,
  });

  const trimMat = isPlayer
    ? shared.mat.gold
    : isGoblin
      ? shared.mat.bone
      : role === 'knight'
        ? shared.mat.steel
        : shared.mat.darkSteel;

  const root = new THREE.Group();
  const baseHipsY = isGoblin ? 0.68 : 0.78;

  const hips = new THREE.Group();
  hips.position.set(0, baseHipsY, 0);
  root.add(hips);

  const pelvisMesh = new THREE.Mesh(
    shared.geo.pelvis,
    isGoblin
      ? role === 'mage'
        ? teamMat
        : shared.mat.darkLeather
      : role === 'knight'
        ? shared.mat.darkSteel
        : role === 'mage'
          ? teamMat
          : shared.mat.darkLeather
  );
  if (isGoblin) {
    pelvisMesh.scale.set(1.04, 0.95, 1.04);
  }
  pelvisMesh.castShadow = true;
  hips.add(pelvisMesh);

  const belt = new THREE.Mesh(shared.geo.unitBox, shared.mat.darkLeather);
  belt.scale.set(isGoblin ? 0.37 : 0.36, 0.075, isGoblin ? 0.26 : 0.25);
  belt.position.set(0, 0.06, 0);
  hips.add(belt);

  const buckle = new THREE.Mesh(
    shared.geo.unitBox,
    isGoblin ? shared.mat.bone : shared.mat.gold
  );
  buckle.scale.set(0.095, 0.085, 0.04);
  buckle.position.set(0, 0.06, isGoblin ? -0.135 : -0.13);
  hips.add(buckle);

  const spine = new THREE.Group();
  spine.position.set(0, 0.08, 0);
  hips.add(spine);

  const torsoMesh = new THREE.Mesh(
    role === 'knight' ? shared.geo.torsoArmor : shared.geo.torsoSlim,
    isGoblin
      ? role === 'knight'
        ? shared.mat.rustyMetal
        : teamMat
      : role === 'knight'
        ? shared.mat.steel
        : teamMat
  );
  if (isGoblin) {
    torsoMesh.scale.set(1.06, 0.9, 1.08);
    torsoMesh.rotation.x = 0.12; // subtle hunched goblin posture
  }
  torsoMesh.castShadow = true;
  spine.add(torsoMesh);

  // Class torso overlays
  let capePivot: THREE.Group | null = null;
  let frontSkirtPivot: THREE.Group | null = null;
  let backSkirtPivot: THREE.Group | null = null;

  if (role === 'knight') {
    const tabardF = new THREE.Mesh(shared.geo.unitBox, teamMat);
    tabardF.scale.set(0.26, isGoblin ? 0.4 : 0.44, 0.04);
    tabardF.position.set(0, isGoblin ? 0.21 : 0.23, -0.165);
    const tabardB = new THREE.Mesh(shared.geo.unitBox, teamMat);
    tabardB.scale.set(0.26, isGoblin ? 0.4 : 0.44, 0.04);
    tabardB.position.set(0, isGoblin ? 0.21 : 0.23, 0.165);
    const skirtF = new THREE.Mesh(shared.geo.unitBox, teamMat);
    skirtF.scale.set(0.24, isGoblin ? 0.24 : 0.28, 0.035);
    skirtF.position.set(0, -0.10, -0.135);
    const skirtB = new THREE.Mesh(shared.geo.unitBox, teamMat);
    skirtB.scale.set(0.24, isGoblin ? 0.22 : 0.26, 0.035);
    skirtB.position.set(0, -0.10, 0.135);
    const sash = new THREE.Mesh(shared.geo.unitBox, isGoblin ? shared.mat.bone : shared.mat.gold);
    sash.scale.set(0.065, isGoblin ? 0.36 : 0.40, 0.05);
    sash.position.set(0, isGoblin ? 0.22 : 0.24, -0.175);
    spine.add(tabardF, tabardB, sash);
    hips.add(skirtF, skirtB);

    capePivot = new THREE.Group();
    capePivot.position.set(0, isGoblin ? 0.4 : 0.44, isGoblin ? 0.18 : 0.165);
    const capeMesh = new THREE.Mesh(shared.geo.cape, teamMat);
    capeMesh.scale.set(isGoblin ? 0.85 : 0.95, isGoblin ? 0.72 : 0.82, 1);
    capePivot.add(capeMesh);
    spine.add(capePivot);
  } else if (role === 'spearman') {
    const strap = new THREE.Mesh(shared.geo.unitBox, shared.mat.leather);
    strap.scale.set(0.075, isGoblin ? 0.46 : 0.50, isGoblin ? 0.32 : 0.30);
    strap.position.set(0, isGoblin ? 0.22 : 0.24, 0);
    strap.rotation.z = 0.52;
    const collar = new THREE.Mesh(shared.geo.unitBox, trimMat);
    collar.scale.set(0.32, 0.065, 0.24);
    collar.position.set(0, isGoblin ? 0.4 : 0.45, isGoblin ? -0.02 : 0);
    const tassetL = new THREE.Mesh(shared.geo.unitBox, shared.mat.leather);
    tassetL.scale.set(0.14, 0.16, 0.24);
    tassetL.position.set(-0.15, -0.05, 0);
    const tassetR = new THREE.Mesh(shared.geo.unitBox, shared.mat.leather);
    tassetR.scale.set(0.14, 0.16, 0.24);
    tassetR.position.set(0.15, -0.05, 0);
    spine.add(strap, collar);
    hips.add(tassetL, tassetR);

    if (isGoblin) {
      // Bone trophy necklace across the chest
      for (const side of [-1, 0, 1] as const) {
        const tooth = new THREE.Mesh(shared.geo.goblinTusk, shared.mat.bone);
        tooth.scale.set(0.9, 0.9, 0.9);
        tooth.position.set(side * 0.075, 0.34, -0.175);
        tooth.rotation.x = Math.PI - 0.18;
        spine.add(tooth);
      }
    }
  } else if (role === 'archer') {
    const strap = new THREE.Mesh(shared.geo.unitBox, shared.mat.darkLeather);
    strap.scale.set(0.06, isGoblin ? 0.46 : 0.50, isGoblin ? 0.31 : 0.29);
    strap.position.set(0, isGoblin ? 0.22 : 0.24, 0);
    strap.rotation.z = -0.52;
    spine.add(strap);

    capePivot = new THREE.Group();
    capePivot.position.set(0, isGoblin ? 0.4 : 0.44, isGoblin ? 0.18 : 0.16);
    const capeMesh = new THREE.Mesh(
      shared.geo.cape,
      isGoblin ? shared.mat.darkLeather : shared.mat.leather
    );
    capeMesh.scale.set(0.9, isGoblin ? 0.7 : 0.78, 1);
    capePivot.add(capeMesh);
    spine.add(capePivot);

    // Offset quiver tight to right-back so CTF flag pole at z = +0.52 clears cleanly
    const quiverGrp = new THREE.Group();
    quiverGrp.position.set(0.16, isGoblin ? 0.26 : 0.29, 0.20);
    quiverGrp.rotation.set(0.08, 0, -0.36);
    const qBody = new THREE.Mesh(shared.geo.quiver, shared.mat.darkLeather);
    const f1 = new THREE.Mesh(shared.geo.quiverFletch, shared.mat.cream);
    f1.position.set(-0.02, 0.27, 0);
    const f2 = new THREE.Mesh(shared.geo.quiverFletch, shared.mat.cream);
    f2.position.set(0.03, 0.25, 0.02);
    const f3 = new THREE.Mesh(shared.geo.quiverFletch, shared.mat.cream);
    f3.position.set(0.0, 0.28, -0.03);
    quiverGrp.add(qBody, f1, f2, f3);
    spine.add(quiverGrp);
  } else {
    // Mage mantle & swinging lower robe panels
    const mantle = new THREE.Mesh(shared.geo.unitCyl6, trimMat);
    mantle.scale.set(0.30, 0.085, 0.23);
    mantle.position.set(0, isGoblin ? 0.39 : 0.43, isGoblin ? -0.02 : 0);
    const runeTabard = new THREE.Mesh(
      shared.geo.unitBox,
      isGoblin ? shared.mat.bone : shared.mat.gold
    );
    runeTabard.scale.set(0.10, isGoblin ? 0.39 : 0.44, 0.03);
    runeTabard.position.set(0, isGoblin ? 0.21 : 0.23, -0.155);
    spine.add(mantle, runeTabard);

    if (isGoblin) {
      for (const side of [-1, 1] as const) {
        const sp = new THREE.Mesh(shared.geo.goblinSpike, shared.mat.bone);
        sp.position.set(side * 0.24, 0.41, -0.02);
        sp.rotation.z = -side * 0.55;
        spine.add(sp);
      }
    }

    frontSkirtPivot = new THREE.Group();
    frontSkirtPivot.position.set(0, 0.02, 0);
    const fSkirt = new THREE.Mesh(shared.geo.skirtFlap, teamMat);
    fSkirt.rotation.y = Math.PI;
    if (isGoblin) fSkirt.scale.y = 0.88;
    fSkirt.castShadow = true;
    const fTrim = new THREE.Mesh(
      shared.geo.unitBox,
      isGoblin ? shared.mat.bone : shared.mat.gold
    );
    fTrim.scale.set(0.10, isGoblin ? 0.37 : 0.42, 0.02);
    fTrim.position.set(0, isGoblin ? -0.21 : -0.24, -0.235);
    fTrim.rotation.x = -0.15;
    frontSkirtPivot.add(fSkirt, fTrim);
    hips.add(frontSkirtPivot);

    backSkirtPivot = new THREE.Group();
    backSkirtPivot.position.set(0, 0.02, 0);
    const bSkirt = new THREE.Mesh(shared.geo.skirtFlap, teamMat);
    if (isGoblin) bSkirt.scale.y = 0.88;
    bSkirt.castShadow = true;
    backSkirtPivot.add(bSkirt);
    hips.add(backSkirtPivot);
  }

  // Head + class headgear
  const headPivot = new THREE.Group();
  headPivot.position.set(0, isGoblin ? 0.42 : 0.49, isGoblin ? -0.06 : 0);
  spine.add(headPivot);

  const neck = new THREE.Mesh(
    shared.geo.unitCyl6,
    isGoblin
      ? shared.mat.goblinSkin
      : role === 'knight'
        ? shared.mat.iron
        : shared.mat.skin
  );
  neck.scale.set(isGoblin ? 0.09 : 0.08, 0.09, isGoblin ? 0.09 : 0.08);
  neck.position.set(0, 0.02, isGoblin ? 0.02 : 0);
  headPivot.add(neck);

  const headMesh = new THREE.Mesh(
    shared.geo.head,
    isGoblin
      ? shared.mat.goblinSkin
      : role === 'knight'
        ? shared.mat.steel
        : shared.mat.skin
  );
  headMesh.position.set(0, 0.16, 0);
  if (isGoblin) {
    headMesh.scale.set(1.18, 1.04, 1.12);
  }
  headMesh.castShadow = true;
  headPivot.add(headMesh);

  if (isGoblin) {
    addGoblinFaceFeatures(shared, headPivot);

    if (role === 'knight') {
      // Open-faced spiked horned pot helm so ears, eyes, nose & tusks stay unmistakable
      const brim = new THREE.Mesh(shared.geo.kettleBrim, shared.mat.rustyMetal);
      brim.position.set(0, 0.285, 0);
      brim.scale.set(1.06, 0.9, 1.06);
      brim.castShadow = true;
      const dome = new THREE.Mesh(shared.geo.kettleDome, shared.mat.rustyMetal);
      dome.position.set(0, 0.365, 0);
      dome.scale.set(1.06, 1.05, 1.06);
      const band = new THREE.Mesh(shared.geo.unitCyl8, teamMat);
      band.scale.set(0.21, 0.048, 0.21);
      band.position.set(0, 0.315, 0);
      const plume = new THREE.Mesh(shared.geo.unitBox, teamMat);
      plume.scale.set(0.075, 0.14, 0.30);
      plume.position.set(0, 0.45, 0.02);
      plume.rotation.x = 0.12;
      headPivot.add(brim, dome, band, plume);

      for (const side of [-1, 1] as const) {
        const horn = new THREE.Mesh(shared.geo.goblinHorn, shared.mat.bone);
        horn.position.set(side * 0.165, 0.34, -0.02);
        horn.rotation.set(0.18, 0, -side * 0.65);
        headPivot.add(horn);
      }
    } else if (role === 'spearman') {
      const helmGrp = new THREE.Group();
      helmGrp.rotation.z = 0.08; // slightly crooked goblin cap
      const brim = new THREE.Mesh(shared.geo.kettleBrim, shared.mat.rustyMetal);
      brim.position.set(0, 0.285, 0);
      brim.scale.set(0.98, 0.85, 0.98);
      brim.castShadow = true;
      const dome = new THREE.Mesh(shared.geo.kettleDome, shared.mat.rustyMetal);
      dome.position.set(0, 0.36, 0);
      const band = new THREE.Mesh(shared.geo.unitCyl8, teamMat);
      band.scale.set(0.195, 0.045, 0.195);
      band.position.set(0, 0.315, 0);
      const topSpike = new THREE.Mesh(shared.geo.goblinSpike, shared.mat.bone);
      topSpike.position.set(0, 0.43, 0);
      helmGrp.add(brim, dome, band, topSpike);
      headPivot.add(helmGrp);
    } else if (role === 'archer') {
      // Tattered scout hood pulled back slightly so goblin face & ears pop out
      const hoodTop = new THREE.Mesh(shared.geo.unitBox, teamMat);
      hoodTop.scale.set(0.38, 0.26, 0.34);
      hoodTop.position.set(0, 0.27, 0.04);
      hoodTop.castShadow = true;
      const hoodPoint = new THREE.Mesh(shared.geo.unitCone4, teamMat);
      hoodPoint.scale.set(0.16, 0.28, 0.16);
      hoodPoint.position.set(0, 0.29, 0.23);
      hoodPoint.rotation.x = 1.18;
      const trim = new THREE.Mesh(shared.geo.unitBox, shared.mat.darkLeather);
      trim.scale.set(0.39, 0.045, 0.06);
      trim.position.set(0, 0.27, -0.125);
      headPivot.add(hoodTop, hoodPoint, trim);
    } else {
      // Goblin Shaman crooked horned hat
      const hatGrp = new THREE.Group();
      hatGrp.rotation.z = -0.06;
      const brim = new THREE.Mesh(shared.geo.wizardBrim, teamMat);
      brim.position.set(0, 0.295, 0);
      brim.scale.set(1.08, 1, 1.08);
      brim.castShadow = true;
      const band = new THREE.Mesh(shared.geo.unitCyl8, shared.mat.bone);
      band.scale.set(0.21, 0.052, 0.21);
      band.position.set(0, 0.355, 0);
      const cone = new THREE.Mesh(shared.geo.wizardCone, teamMat);
      cone.position.set(0, 0.57, 0.03);
      cone.rotation.x = 0.16;
      cone.castShadow = true;
      const tip = new THREE.Mesh(shared.geo.wizardTip, teamMat);
      tip.position.set(0, 0.80, 0.13);
      tip.rotation.x = 0.72;
      hatGrp.add(brim, band, cone, tip);

      for (const side of [-1, 1] as const) {
        const horn = new THREE.Mesh(shared.geo.goblinHorn, shared.mat.bone);
        horn.scale.set(0.9, 1.05, 0.9);
        horn.position.set(side * 0.16, 0.36, -0.04);
        horn.rotation.set(0.32, 0, -side * 0.72);
        hatGrp.add(horn);
      }
      headPivot.add(hatGrp);
    }
  } else if (role === 'knight') {
    const visor = new THREE.Mesh(shared.geo.visor, shared.mat.iron);
    visor.position.set(0, 0.16, -0.145);
    const brow = new THREE.Mesh(shared.geo.unitBox, trimMat);
    brow.scale.set(0.28, 0.045, 0.28);
    brow.position.set(0, 0.25, 0);
    const crestBase = new THREE.Mesh(shared.geo.unitBox, shared.mat.gold);
    crestBase.scale.set(0.06, 0.06, 0.28);
    crestBase.position.set(0, 0.34, 0.0);
    const plume = new THREE.Mesh(shared.geo.unitBox, teamMat);
    plume.scale.set(0.09, 0.18, 0.38);
    plume.position.set(0, 0.42, 0.02);
    plume.rotation.x = 0.08;
    headPivot.add(visor, brow, crestBase, plume);
  } else if (role === 'spearman') {
    const noseMesh = new THREE.Mesh(shared.geo.nose, shared.mat.skin);
    noseMesh.position.set(0, 0.15, -0.16);
    const brim = new THREE.Mesh(shared.geo.kettleBrim, shared.mat.steel);
    brim.position.set(0, 0.26, 0);
    brim.castShadow = true;
    const dome = new THREE.Mesh(shared.geo.kettleDome, shared.mat.steel);
    dome.position.set(0, 0.35, 0);
    const band = new THREE.Mesh(shared.geo.unitCyl8, teamMat);
    band.scale.set(0.20, 0.045, 0.20);
    band.position.set(0, 0.295, 0);
    headPivot.add(noseMesh, brim, dome, band);
  } else if (role === 'archer') {
    const noseMesh = new THREE.Mesh(shared.geo.nose, shared.mat.skin);
    noseMesh.position.set(0, 0.145, -0.155);
    const hoodTop = new THREE.Mesh(shared.geo.unitBox, teamMat);
    hoodTop.scale.set(0.35, 0.32, 0.34);
    hoodTop.position.set(0, 0.22, 0.04);
    hoodTop.castShadow = true;
    const hoodPoint = new THREE.Mesh(shared.geo.unitCone4, teamMat);
    hoodPoint.scale.set(0.16, 0.26, 0.16);
    hoodPoint.position.set(0, 0.26, 0.22);
    hoodPoint.rotation.x = 1.15;
    const trim = new THREE.Mesh(shared.geo.unitBox, trimMat);
    trim.scale.set(0.36, 0.045, 0.05);
    trim.position.set(0, 0.30, -0.13);
    headPivot.add(noseMesh, hoodTop, hoodPoint, trim);
  } else {
    const noseMesh = new THREE.Mesh(shared.geo.nose, shared.mat.skin);
    noseMesh.position.set(0, 0.15, -0.155);
    const beard = new THREE.Mesh(shared.geo.unitCone4, shared.mat.cream);
    beard.scale.set(0.11, 0.20, 0.08);
    beard.rotation.x = Math.PI - 0.18;
    beard.position.set(0, 0.01, -0.12);
    const brim = new THREE.Mesh(shared.geo.wizardBrim, teamMat);
    brim.position.set(0, 0.28, 0);
    brim.castShadow = true;
    const band = new THREE.Mesh(shared.geo.unitCyl8, shared.mat.gold);
    band.scale.set(0.20, 0.05, 0.20);
    band.position.set(0, 0.34, 0);
    const cone = new THREE.Mesh(shared.geo.wizardCone, teamMat);
    cone.position.set(0, 0.56, 0.03);
    cone.rotation.x = 0.12;
    cone.castShadow = true;
    const tip = new THREE.Mesh(shared.geo.wizardTip, teamMat);
    tip.position.set(0, 0.80, 0.11);
    tip.rotation.x = 0.62;
    headPivot.add(noseMesh, beard, brim, band, cone, tip);
  }

  // Arms
  const shoulderX = isGoblin
    ? role === 'knight'
      ? 0.34
      : 0.29
    : role === 'knight'
      ? 0.33
      : 0.27;
  const shoulderY = isGoblin ? 0.38 : 0.41;

  const buildArm = (side: -1 | 1) => {
    const armPivot = new THREE.Group();
    armPivot.position.set(side * shoulderX, shoulderY, 0);
    spine.add(armPivot);

    if (role === 'knight') {
      const p = new THREE.Mesh(shared.geo.pauldron, isGoblin ? shared.mat.rustyMetal : teamMat);
      p.position.set(side * 0.03, 0.02, 0);
      p.rotation.z = side * -0.25;
      p.castShadow = true;
      const rim = new THREE.Mesh(shared.geo.unitBox, trimMat);
      rim.scale.set(0.215, 0.04, 0.235);
      rim.position.set(side * 0.035, -0.04, 0);
      rim.rotation.z = side * -0.25;
      armPivot.add(p, rim);
      if (isGoblin) {
        const sp = new THREE.Mesh(shared.geo.goblinSpike, shared.mat.bone);
        sp.position.set(side * 0.07, 0.09, 0);
        sp.rotation.z = side * -0.55;
        armPivot.add(sp);
      }
    } else if (role === 'spearman') {
      const p = new THREE.Mesh(
        shared.geo.pauldron,
        isGoblin ? shared.mat.rustyMetal : shared.mat.steel
      );
      p.scale.set(0.75, 0.72, 0.78);
      p.position.set(side * 0.02, 0.01, 0);
      p.rotation.z = side * -0.2;
      armPivot.add(p);
      if (isGoblin) {
        const sp = new THREE.Mesh(shared.geo.goblinSpike, shared.mat.bone);
        sp.scale.set(0.8, 0.8, 0.8);
        sp.position.set(side * 0.05, 0.07, 0);
        sp.rotation.z = side * -0.5;
        armPivot.add(sp);
      }
    }

    const upper = new THREE.Mesh(
      shared.geo.upperArm,
      isGoblin
        ? role === 'knight'
          ? shared.mat.rustyMetal
          : role === 'mage'
            ? teamMat
            : shared.mat.goblinSkin
        : role === 'knight'
          ? shared.mat.darkSteel
          : teamMat
    );
    upper.castShadow = true;
    armPivot.add(upper);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.27, 0);
    armPivot.add(elbow);

    const fore = new THREE.Mesh(
      shared.geo.forearm,
      isGoblin
        ? role === 'knight'
          ? shared.mat.rustyMetal
          : shared.mat.goblinSkin
        : role === 'knight'
          ? shared.mat.steel
          : shared.mat.leather
    );
    fore.castShadow = true;
    elbow.add(fore);

    const hand = new THREE.Mesh(
      shared.geo.unitBox,
      isGoblin
        ? shared.mat.goblinSkin
        : role === 'knight'
          ? shared.mat.darkSteel
          : shared.mat.skin
    );
    hand.scale.set(isGoblin ? 0.105 : 0.095, isGoblin ? 0.105 : 0.095, isGoblin ? 0.105 : 0.095);
    hand.position.set(0, -0.235, 0);
    elbow.add(hand);

    const itemMount = new THREE.Group();
    itemMount.position.set(0, -0.23, 0);
    elbow.add(itemMount);

    return { armPivot, elbow, itemMount };
  };

  const leftA = buildArm(-1);
  const rightA = buildArm(1);

  // Legs (goblin legs are shorter so feet stay strictly grounded at y = 0 with baseHipsY = 0.68)
  const buildLeg = (side: -1 | 1) => {
    const hip = new THREE.Group();
    hip.position.set(side * (isGoblin ? 0.145 : 0.135), 0, 0);
    hips.add(hip);

    const th = new THREE.Mesh(
      shared.geo.thigh,
      isGoblin
        ? shared.mat.darkLeather
        : role === 'knight'
          ? shared.mat.darkSteel
          : shared.mat.darkLeather
    );
    if (isGoblin) {
      th.scale.set(1.08, 0.26 / 0.37, 1.08);
    }
    th.castShadow = true;
    hip.add(th);

    const knee = new THREE.Group();
    knee.position.set(0, isGoblin ? -0.26 : -0.36, 0);
    hip.add(knee);

    const sh = new THREE.Mesh(
      shared.geo.shin,
      isGoblin
        ? role === 'knight'
          ? shared.mat.rustyMetal
          : shared.mat.goblinSkin
        : role === 'knight'
          ? shared.mat.steel
          : shared.mat.leather
    );
    if (isGoblin) {
      sh.scale.set(1.06, 0.32 / 0.36, 1.06);
    }
    sh.castShadow = true;
    knee.add(sh);

    const bt = new THREE.Mesh(
      shared.geo.boot,
      isGoblin
        ? role === 'knight'
          ? shared.mat.rustyMetal
          : shared.mat.darkLeather
        : role === 'knight'
          ? shared.mat.darkSteel
          : shared.mat.darkLeather
    );
    if (isGoblin) {
      bt.scale.set(1.12, 1, 1.12);
    }
    knee.add(bt);

    return { hip, knee };
  };

  const leftL = buildLeg(-1);
  const rightL = buildLeg(1);

  // Weapons & per-unit FX materials
  let bowMat: THREE.MeshStandardMaterial | null = null;
  let crystalMat: THREE.MeshStandardMaterial | null = null;
  let crystalPivot: THREE.Group | null = null;
  let spearMesh: THREE.Group | null = null;
  let bowStringUpper: THREE.Mesh | null = null;
  let bowStringLower: THREE.Mesh | null = null;
  let nockedArrow: THREE.Group | null = null;
  let slashArc: THREE.Mesh | null = null;
  let slashMat: THREE.MeshBasicMaterial | null = null;
  let barrierMesh: THREE.Mesh | null = null;
  let barrierMat: THREE.MeshBasicMaterial | null = null;

  let baseMountL: readonly [number, number, number] = [0, 0, 0];
  let baseMountR: readonly [number, number, number] = [0, 0, 0];

  if (role === 'knight') {
    const weapon = isGoblin ? buildGoblinCleaverMesh(shared) : buildSwordMesh(shared);
    rightA.itemMount.add(weapon);
    baseMountR = [0.18, 0, 0];
    rightA.itemMount.rotation.set(baseMountR[0], baseMountR[1], baseMountR[2]);

    const shield = isGoblin
      ? buildGoblinShieldMesh(shared, teamMat)
      : buildShieldMesh(shared, teamMat, isPlayer);
    shield.position.set(-0.08, 0.04, 0.04);
    leftA.itemMount.add(shield);
    baseMountL = [-Math.PI / 2, 0, 0];
    leftA.itemMount.rotation.set(baseMountL[0], baseMountL[1], baseMountL[2]);

    slashMat = new THREE.MeshBasicMaterial({
      color: isPlayer ? '#fef08a' : team === 'blue' ? '#bae6fd' : '#fecaca',
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    });
    slashArc = new THREE.Mesh(shared.geo.slashArc, slashMat);
    slashArc.position.set(0, isGoblin ? 1.0 : 1.15, -0.34);
    slashArc.visible = false;
    root.add(slashArc);
  } else if (role === 'spearman') {
    spearMesh = buildSpearMesh(shared, team);
    rightA.itemMount.add(spearMesh);
    // Maps spear local -Z (tip) onto forearm local -Y
    baseMountR = [-Math.PI / 2, 0, 0];
    rightA.itemMount.rotation.set(baseMountR[0], baseMountR[1], baseMountR[2]);
  } else if (role === 'archer') {
    bowMat = new THREE.MeshStandardMaterial({
      color: isGoblin ? '#4e2f1d' : '#7a4a1e',
      emissive: '#f59e0b',
      emissiveIntensity: 0,
      roughness: 0.72,
      flatShading: true,
    });
    const bow = buildBowRig(shared, bowMat);
    leftA.itemMount.add(bow.bowGroup);
    bowStringUpper = bow.stringUpper;
    bowStringLower = bow.stringLower;
    nockedArrow = bow.nockedArrow;
  } else {
    crystalMat = new THREE.MeshStandardMaterial({
      color: '#67e8f9',
      emissive: '#22d3ee',
      emissiveIntensity: 0.85,
      roughness: 0.25,
      flatShading: true,
      toneMapped: false,
    });
    const staff = buildStaffMesh(shared, crystalMat, isGoblin);
    rightA.itemMount.add(staff.staffGroup);
    crystalPivot = staff.crystalPivot;
    baseMountR = [-0.1, 0, 0];
    rightA.itemMount.rotation.set(baseMountR[0], baseMountR[1], baseMountR[2]);

    barrierMat = new THREE.MeshBasicMaterial({
      color: '#67e8f9',
      transparent: true,
      opacity: 0.44,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    barrierMesh = new THREE.Mesh(shared.geo.barrier, barrierMat);
    barrierMesh.position.set(0, isGoblin ? 0.96 : 1.05, -0.05);
    barrierMesh.rotation.y = Math.PI;
    barrierMesh.visible = false;
    root.add(barrierMesh);
  }

  const stunRing = new THREE.Mesh(shared.geo.stunRing, shared.mat.stun);
  stunRing.position.set(0, isGoblin ? (role === 'mage' ? 2.08 : 1.88) : role === 'mage' ? 2.18 : 2.02, 0);
  stunRing.visible = false;
  root.add(stunRing);

  const iceCageMesh = new THREE.Mesh(shared.geo.iceCage, shared.mat.iceCage);
  iceCageMesh.position.set(0, isGoblin ? 0.84 : 0.94, 0);
  if (isGoblin) {
    iceCageMesh.scale.y = 0.9;
  }
  iceCageMesh.visible = false;
  root.add(iceCageMesh);

  let playerRing: THREE.Mesh | null = null;
  if (isPlayer) {
    playerRing = new THREE.Mesh(shared.geo.playerRing, shared.mat.playerRing);
    playerRing.position.set(0, 0.04, 0);
    root.add(playerRing);
  }

  return {
    role,
    root,
    hips,
    spine,
    headPivot,
    capePivot,
    frontSkirtPivot,
    backSkirtPivot,
    leftArm: leftA.armPivot,
    leftElbow: leftA.elbow,
    leftItemMount: leftA.itemMount,
    rightArm: rightA.armPivot,
    rightElbow: rightA.elbow,
    rightItemMount: rightA.itemMount,
    leftLeg: leftL.hip,
    leftKnee: leftL.knee,
    rightLeg: rightL.hip,
    rightKnee: rightL.knee,
    teamMat,
    bowMat,
    crystalMat,
    crystalPivot,
    spearMesh,
    bowStringUpper,
    bowStringLower,
    nockedArrow,
    slashArc,
    slashMat,
    barrierMesh,
    barrierMat,
    stunRing,
    iceCageMesh,
    playerRing,
    baseHipsY,
    baseMountL,
    baseMountR,
  };
}

export function disposeCharacterRig(rig: CharacterRig) {
  rig.teamMat.dispose();
  rig.bowMat?.dispose();
  rig.crystalMat?.dispose();
  rig.slashMat?.dispose();
  rig.barrierMat?.dispose();
}