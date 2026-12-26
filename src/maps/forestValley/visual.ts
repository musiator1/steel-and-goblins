import * as THREE from 'three';
import type { BoxBlock, MapData, TreeProp } from '../types';
import type { MapVisual } from '../visualTypes';
import {
  band,
  clamp01,
  createSeededRng,
  hash2D,
  lerp,
  smoothstep,
  streamCenterZAt,
} from './data';
import {
  makeCaptureRingTexture,
  makeCobbleTexture,
  makeFabricTexture,
  makeGrassNoiseTexture,
  makeRoofTexture,
  makeStoneTexture,
  makeWoodPlankTexture,
  scaleBoxUVs,
  scaleCylinderSideUVs,
} from './textures';

// Kępa 5 opadających liści paproci w jednej małej geometrii
function buildFernGeometry(): THREE.BufferGeometry {
  const fronds = 5;
  const positions: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i < fronds; i++) {
    const a = (i / fronds) * Math.PI * 2 + (i % 2) * 0.18;
    const dx = Math.cos(a);
    const dz = Math.sin(a);
    const px = -dz;
    const pz = dx;
    const len = 0.78 + (i % 2) * 0.16;
    const w = 0.19;
    const baseIdx = i * 4;

    // podstawa, lewy środek, prawy środek, opadający czubek
    positions.push(dx * 0.04, 0.02, dz * 0.04);
    positions.push(dx * len * 0.52 + px * w, 0.34, dz * len * 0.52 + pz * w);
    positions.push(dx * len * 0.52 - px * w, 0.34, dz * len * 0.52 - pz * w);
    positions.push(dx * len, 0.14, dz * len);

    indices.push(baseIdx, baseIdx + 1, baseIdx + 2);
    indices.push(baseIdx + 1, baseIdx + 3, baseIdx + 2);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// ---------- Budowa kolorowej, ozdobnej sceny Three.js ----------

export function buildForestValleyVisual(map: MapData): MapVisual {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const animatedFlags: Array<{ mesh: THREE.Object3D; baseRotY: number; phase: number; amp: number }> = [];
  const animatedFlames: Array<{ mesh: THREE.Mesh; baseScaleY: number; phase: number }> = [];
  const flickerLights: Array<{ light: THREE.PointLight; baseIntensity: number; phase: number }> = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    textures.push(t);
    return t;
  };

  // Tekstury
  const grassTex = trackTex(makeGrassNoiseTexture());
  const stoneTex = trackTex(makeStoneTexture());
  const cobbleTex = trackTex(makeCobbleTexture());
  const plankTex = trackTex(makeWoodPlankTexture());
  const roofBlueTex = trackTex(makeRoofTexture('#2f5282', '#1d3454', 601));
  const roofRedTex = trackTex(makeRoofTexture('#8c2f34', '#5c1b20', 602));
  const ringTex = trackTex(makeCaptureRingTexture());

  const tentTexList = [
    trackTex(makeFabricTexture('#526b38', '#334222', 701)),
    trackTex(makeFabricTexture('#8e4a32', '#5b2b1a', 702)),
    trackTex(makeFabricTexture('#a07d3f', '#6b5023', 703)),
    trackTex(makeFabricTexture('#485838', '#2a3620', 704)),
  ];

  // Materiały
  const matTerrain = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: grassTex,
      vertexColors: true,
      roughness: 0.96,
      metalness: 0.0,
    })
  );
  const matStone = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xe6e1d6, map: stoneTex, roughness: 0.9, metalness: 0.04 })
  );
  const matStoneTrim = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x9b9589, roughness: 0.92, metalness: 0.05 })
  );
  const matDarkStone = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x625f58, roughness: 0.95, metalness: 0.05 })
  );
  const matMossStone = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x8b907f, map: stoneTex, roughness: 0.94, metalness: 0.02 })
  );
  const matCobble = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xd9d0c0, map: cobbleTex, roughness: 0.93, metalness: 0.0 })
  );
  const matWood = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x9d734b, map: plankTex, roughness: 0.88, metalness: 0.0 })
  );
  const matLog = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x5c3e26, roughness: 0.94, metalness: 0.0 })
  );
  const matBark = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.96, metalness: 0.0 })
  );
  const matHeartwood = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xc29c6a, roughness: 0.9, metalness: 0.0 })
  );
  const matMoss = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.96, metalness: 0.0 })
  );
  const matMossStatic = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x416c2d, roughness: 0.96, metalness: 0.0 })
  );
  const matIron = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x2f3339, roughness: 0.45, metalness: 0.72 })
  );
  const matGold = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xd8b25c, roughness: 0.35, metalness: 0.75 })
  );
  const matRoofBlue = trackMat(
    new THREE.MeshStandardMaterial({ map: roofBlueTex, roughness: 0.78, metalness: 0.05 })
  );
  const matRoofRed = trackMat(
    new THREE.MeshStandardMaterial({ map: roofRedTex, roughness: 0.78, metalness: 0.05 })
  );
  const matBannerBlue = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.75, side: THREE.DoubleSide })
  );
  const matBannerRed = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xc92a2a, roughness: 0.75, side: THREE.DoubleSide })
  );
  const matWindow = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e1d22,
      emissive: 0xffb347,
      emissiveIntensity: 0.32,
      roughness: 0.4,
    })
  );
  const matArrowSlit = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e1c1a, roughness: 0.95 }));
  const matFlameOuter = trackMat(
    new THREE.MeshBasicMaterial({ color: 0xff7b1a, transparent: true, opacity: 0.9 })
  );
  const matFlameInner = trackMat(new THREE.MeshBasicMaterial({ color: 0xffe066 }));
  const matRope = trackMat(new THREE.MeshStandardMaterial({ color: 0xb29668, roughness: 0.95 }));
  const matDarkCanvas = trackMat(new THREE.MeshStandardMaterial({ color: 0x1c140e, roughness: 0.98 }));
  const matGoblinFlag = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xb4532a, roughness: 0.85, side: THREE.DoubleSide })
  );
  const matGoblinFlagAlt = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x4f7a32, roughness: 0.85, side: THREE.DoubleSide })
  );
  const matCaptureRing = trackMat(
    new THREE.MeshStandardMaterial({ map: ringTex, roughness: 0.97, metalness: 0.0 })
  );
  const matWater = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b8698,
      emissive: 0x14333d,
      emissiveIntensity: 0.2,
      roughness: 0.16,
      metalness: 0.15,
      transparent: true,
      opacity: 0.84,
    })
  );
  const matTrunk = trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.94 }));
  const matCanopy = trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92 }));
  const matRock = trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.93 }));
  const matBush = trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 }));
  const matFern = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.94, side: THREE.DoubleSide })
  );
  const matMushroomStem = trackMat(new THREE.MeshStandardMaterial({ color: 0xeadec6, roughness: 0.92 }));
  const matMushroomCap = trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72 }));

  const tentMats = tentTexList.map((tex) =>
    trackMat(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, side: THREE.DoubleSide }))
  );

  // Wspólne geometrie pomocnicze
  const unitBoxGeo = trackGeo(new THREE.BoxGeometry(1, 1, 1));
  const flameOuterGeo = trackGeo(new THREE.ConeGeometry(0.18, 0.56, 6));
  const flameInnerGeo = trackGeo(new THREE.ConeGeometry(0.1, 0.34, 5));
  const pennantGeo = trackGeo(new THREE.PlaneGeometry(1.5, 0.52));
  pennantGeo.translate(0.75, 0, 0);
  const mossPadGeo = trackGeo(new THREE.DodecahedronGeometry(0.5, 0));

  // Zbieracz merlonów (blanków zamkowych) do jednego InstancedMesh
  const merlonMatrices: THREE.Matrix4[] = [];
  const dummy = new THREE.Object3D();
  const pushMerlon = (x: number, y: number, z: number, sx: number, sy: number, sz: number, rotY = 0) => {
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, rotY, 0);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    merlonMatrices.push(dummy.matrix.clone());
  };

  // Zbieracz zaostrzonych pali palisady goblinów do jednego InstancedMesh
  const stakeMatrices: THREE.Matrix4[] = [];
  const pushStake = (x: number, y: number, z: number, h: number, rotX: number, rotY: number, rotZ = 0) => {
    dummy.position.set(x, y + h * 0.42, z);
    dummy.rotation.set(rotX, rotY, rotZ);
    dummy.scale.set(0.16, h, 0.16);
    dummy.updateMatrix();
    stakeMatrices.push(dummy.matrix.clone());
  };

  // Miejsca pod kępy paproci i grzybki
  const fernSpots: Array<{ x: number; y: number; z: number; s: number; rotY: number }> = [];
  const mushroomSpots: Array<{ x: number; y: number; z: number; s: number; alt: boolean }> = [];

  // Pomocnik do pochodni / małych płomieni
  const addFlame = (x: number, y: number, z: number, scale = 1.0, phase = 0) => {
    const outer = new THREE.Mesh(flameOuterGeo, matFlameOuter);
    outer.position.set(x, y + 0.25 * scale, z);
    outer.scale.setScalar(scale);
    const inner = new THREE.Mesh(flameInnerGeo, matFlameInner);
    inner.position.set(x, y + 0.19 * scale, z);
    inner.scale.setScalar(scale);
    group.add(outer, inner);
    animatedFlames.push({ mesh: outer, baseScaleY: scale, phase });
    animatedFlames.push({ mesh: inner, baseScaleY: scale * 1.05, phase: phase + 1.3 });
  };

  const addTorchOnWall = (x: number, y: number, z: number, normalZ: number, phase: number) => {
    const holder = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 0.45, 0.14)), matIron);
    holder.position.set(x, y, z);
    holder.rotation.x = normalZ * 0.28;
    const cup = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.18, 0.09, 0.18, 6)), matIron);
    cup.position.set(x, y + 0.24, z + normalZ * 0.07);
    group.add(holder, cup);
    addFlame(x, y + 0.3, z + normalZ * 0.07, 0.72, phase);
  };

  const addBrazier = (x: number, y: number, z: number, scale = 1.0, withLight = false, phase = 0) => {
    const base = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.32 * scale, 0.42 * scale, 0.75 * scale, 8)),
      matDarkStone
    );
    base.position.set(x, y + 0.375 * scale, z);
    base.castShadow = true;
    base.receiveShadow = true;
    const bowl = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.46 * scale, 0.28 * scale, 0.34 * scale, 8)),
      matIron
    );
    bowl.position.set(x, y + 0.85 * scale, z);
    group.add(base, bowl);
    addFlame(x, y + 0.96 * scale, z, 1.05 * scale, phase);
    if (withLight) {
      const pt = new THREE.PointLight(0xff9b3d, 2.2, 16, 1.6);
      pt.position.set(x, y + 1.55 * scale, z);
      group.add(pt);
      flickerLights.push({ light: pt, baseIntensity: 2.2, phase });
    }
  };

  const addPennant = (x: number, y: number, z: number, poleH: number, mat: THREE.Material, phase: number, dir = 1) => {
    const pole = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.055, 0.07, poleH, 6)), matLog);
    pole.position.set(x, y + poleH * 0.5, z);
    const finial = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.11, 6, 6)), matGold);
    finial.position.set(x, y + poleH + 0.05, z);
    const pivot = new THREE.Group();
    pivot.position.set(x, y + poleH - 0.32, z);
    const flag = new THREE.Mesh(pennantGeo, mat);
    flag.rotation.y = dir > 0 ? 0 : Math.PI;
    pivot.add(flag);
    group.add(pole, finial, pivot);
    animatedFlags.push({ mesh: pivot, baseRotY: dir > 0 ? 0 : Math.PI * 0.15, phase, amp: 0.24 });
  };

  // ---------- 1. Kolorowy teren z vertex colors (bez szarych klifów) ----------
  const { positions, uvs, indices } = map.terrain;
  const vCount = positions.length / 3;
  const colors = new Float32Array(vCount * 3);
  const cTmp = new THREE.Color();
  const cGrassA = new THREE.Color('#4c7634');
  const cGrassB = new THREE.Color('#3b5f2c');
  const cForestDark = new THREE.Color('#2d4d26');
  const cForestDeep = new THREE.Color('#213c1e');
  const cPineLitter = new THREE.Color('#3c3a23');
  const cClearingDirt = new THREE.Color('#8c704c');
  const cClearingInner = new THREE.Color('#6b5237');
  const cRoadShoulder = new THREE.Color('#776347');
  const cCastleGrass = new THREE.Color('#5a7e40');
  const cCastleYard = new THREE.Color('#7c7d72');
  const cRidgeGrass = new THREE.Color('#6f8545');
  const cRavineMud = new THREE.Color('#4a4932');

  for (let i = 0; i < vCount; i++) {
    const x = positions[i * 3];
    const z = positions[i * 3 + 2];
    const n = hash2D(x * 0.17, z * 0.17);

    // Bazowa leśna zieleń
    cTmp.copy(cGrassA).lerp(cGrassB, clamp01(0.35 + n * 0.55));

    // Zacieniony las w dalszej głębi
    const deepForest = smoothstep(26, 48, Math.abs(x));
    cTmp.lerp(cForestDark, deepForest * 0.45);

    // Polana goblinów (ciepła ubita ziemia)
    const distC = Math.hypot(x, z);
    const clearMix = 1 - smoothstep(11.5, 19.5, distC);
    const innerMix = 1 - smoothstep(3.0, 9.5, distC);
    cTmp.lerp(cClearingDirt, clearMix * 0.92);
    cTmp.lerp(cClearingInner, innerMix * 0.35);

    // Piaszczyste pobocze głównej drogi
    const roadMix = band(x, 4.1, 7.2) * band(z, 10, 41);
    cTmp.lerp(cRoadShoulder, roadMix * 0.68);

    // Dziedzińce i wzgórza zamkowe
    const castleZone = band(x, 22, 30) * smoothstep(36, 41, Math.abs(z));
    cTmp.lerp(cCastleGrass, band(x, 24, 34) * smoothstep(26, 38, Math.abs(z)) * 0.5);
    cTmp.lerp(cCastleYard, castleZone * 0.65);

    // Suchsza trawa na Zachodnim Grzbiecie
    const ridgeMix = band(x + 36, 4, 14) * band(z, 8, 26);
    cTmp.lerp(cRidgeGrass, ridgeMix * 0.65);

    // Wilgotny brzeg strumienia we Wschodnim Wąwozie
    const streamEnv = smoothstep(20.5, 26.5, x) * (1 - smoothstep(50.0, 60.0, x));
    const bankMix = band(z - streamCenterZAt(x), 2.2, 5.4) * streamEnv;
    cTmp.lerp(cRavineMud, bankMix * 0.85);

    // Głęboki mech i ściółka iglasta na otaczających wzgórzach puszczy
    const rimXCol = smoothstep(46.0, 62.0, Math.abs(x));
    const rimZCol = smoothstep(66.5, 82.0, Math.abs(z));
    const rimFloor = Math.max(rimXCol, rimZCol);
    cTmp.lerp(cForestDeep, rimFloor * 0.72);
    cTmp.lerp(cPineLitter, rimFloor * smoothstep(0.25, 0.85, n) * 0.52);

    // Subtelny wariant jasności
    const lum = 0.93 + n * 0.14;
    colors[i * 3] = clamp01(cTmp.r * lum);
    colors[i * 3 + 1] = clamp01(cTmp.g * lum);
    colors[i * 3 + 2] = clamp01(cTmp.b * lum);
  }

  const terrainGeo = trackGeo(new THREE.BufferGeometry());
  terrainGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  terrainGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.setIndex(new THREE.BufferAttribute(indices, 1));
  terrainGeo.computeVertexNormals();

  const terrainMesh = new THREE.Mesh(terrainGeo, matTerrain);
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);

  // ---------- 2. Strumień we Wschodnim Wąwozie ----------
  const bridgeDeckY = Math.max(map.getHeight(36, -5.0), map.getHeight(36, 5.0)) + 0.06;
  const streamWaterY = bridgeDeckY - 0.56;
  const sSegs = 28;
  const sPos = new Float32Array((sSegs + 1) * 2 * 3);
  const sIdx = new Uint32Array(sSegs * 6);
  for (let i = 0; i <= sSegs; i++) {
    const x = lerp(21.5, 56.5, i / sSegs);
    const cz = streamCenterZAt(x);
    const hw = 2.95;
    sPos[i * 6] = x;
    sPos[i * 6 + 1] = streamWaterY;
    sPos[i * 6 + 2] = cz - hw;
    sPos[i * 6 + 3] = x;
    sPos[i * 6 + 4] = streamWaterY;
    sPos[i * 6 + 5] = cz + hw;
  }
  for (let i = 0; i < sSegs; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    sIdx[i * 6] = a;
    sIdx[i * 6 + 1] = b;
    sIdx[i * 6 + 2] = c;
    sIdx[i * 6 + 3] = c;
    sIdx[i * 6 + 4] = b;
    sIdx[i * 6 + 5] = d;
  }
  const waterGeo = trackGeo(new THREE.BufferGeometry());
  waterGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
  waterGeo.setIndex(new THREE.BufferAttribute(sIdx, 1));
  waterGeo.computeVertexNormals();
  const waterMesh = new THREE.Mesh(waterGeo, matWater);
  waterMesh.receiveShadow = true;
  group.add(waterMesh);

  // ---------- 3. Namioty wioski goblinów ----------
  const buildGoblinTent = (b: BoxBlock, tentIndex: number) => {
    const g = new THREE.Group();
    const groundY = map.getHeight(b.cx, b.cz);
    g.position.set(b.cx, groundY, b.cz);
    g.rotation.y = b.rotY ?? 0;

    const halfW = b.sx * 0.5;
    const halfD = b.sz * 0.5;
    const wallH = 1.15;
    const roofPeak = 2.35;
    const eaveX = 0.28;
    const eaveZ = 0.38;
    const fabricMat = tentMats[tentIndex % tentMats.length];

    const baseWallGeo = trackGeo(new THREE.BoxGeometry(b.sx - 0.16, wallH, b.sz - 0.16));
    const baseWall = new THREE.Mesh(baseWallGeo, fabricMat);
    baseWall.position.y = wallH * 0.5;
    baseWall.castShadow = true;
    baseWall.receiveShadow = true;
    g.add(baseWall);

    const poleGeo = trackGeo(new THREE.CylinderGeometry(0.08, 0.1, wallH + 0.35, 6));
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const p = new THREE.Mesh(poleGeo, matLog);
        p.position.set(sx * (halfW - 0.08), (wallH + 0.2) * 0.5, sz * (halfD - 0.08));
        p.castShadow = true;
        g.add(p);
      }
    }

    const roofShape = new THREE.Shape();
    roofShape.moveTo(-(halfW + eaveX), 0);
    roofShape.quadraticCurveTo(-halfW * 0.42, roofPeak * 0.36, 0, roofPeak);
    roofShape.quadraticCurveTo(halfW * 0.42, roofPeak * 0.36, halfW + eaveX, 0);
    roofShape.closePath();

    const roofDepth = b.sz + eaveZ * 2;
    const roofGeo = trackGeo(new THREE.ExtrudeGeometry(roofShape, { depth: roofDepth, bevelEnabled: false }));
    roofGeo.translate(0, 0, -roofDepth * 0.5);
    const roofMesh = new THREE.Mesh(roofGeo, fabricMat);
    roofMesh.position.y = wallH - 0.08;
    roofMesh.castShadow = true;
    roofMesh.receiveShadow = true;
    g.add(roofMesh);

    const patchMat = tentMats[(tentIndex + 2) % tentMats.length];
    const patchSlope = Math.atan2(roofPeak, halfW + eaveX) * 0.85;
    const patch = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.95, 0.05, 0.78)), patchMat);
    const sideSign = tentIndex % 2 === 0 ? -1 : 1;
    patch.position.set(sideSign * 1.15, wallH + roofPeak * 0.38, -0.35);
    patch.rotation.z = sideSign * -patchSlope;
    g.add(patch);

    const ridgeBeam = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.065, 0.065, roofDepth + 0.55, 6)),
      matLog
    );
    ridgeBeam.rotation.x = Math.PI / 2;
    ridgeBeam.position.set(0, wallH + roofPeak - 0.14, 0);
    g.add(ridgeBeam);

    for (const endZ of [-1, 1]) {
      for (const tilt of [-1, 1]) {
        const crossPole = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.055, 0.065, 1.3, 5)), matLog);
        crossPole.position.set(tilt * 0.24, wallH + roofPeak + 0.1, endZ * (halfD + eaveZ - 0.02));
        crossPole.rotation.z = tilt * 0.42;
        g.add(crossPole);
      }
    }

    const doorW = 1.65;
    const doorH = 1.62;
    const doorRecess = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(doorW, doorH, 0.14)), matDarkCanvas);
    doorRecess.position.set(0, doorH * 0.5, halfD - 0.04);
    g.add(doorRecess);

    const lintel = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(doorW + 0.45, 0.14, 0.26)), matLog);
    lintel.position.set(0, doorH + 0.04, halfD + 0.04);
    g.add(lintel);
    for (const sx of [-1, 1]) {
      const post = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.075, 0.085, doorH + 0.2, 6)), matLog);
      post.position.set(sx * (doorW * 0.5 + 0.12), doorH * 0.5, halfD + 0.06);
      const flap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.55, doorH * 0.9, 0.08)), patchMat);
      flap.position.set(sx * (doorW * 0.5 + 0.05), doorH * 0.48, halfD + 0.1);
      flap.rotation.z = sx * -0.18;
      g.add(post, flap);
    }

    const stakeGeo = trackGeo(new THREE.CylinderGeometry(0.035, 0.05, 0.36, 5));
    for (const sx of [-1, 1]) {
      for (const sz of [-0.9, 0.9]) {
        const stake = new THREE.Mesh(stakeGeo, matLog);
        stake.position.set(sx * (halfW + 0.72), 0.14, sz);
        stake.rotation.z = sx * -0.35;
        const rope = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.015, 0.015, 1.15, 4)), matRope);
        rope.position.set(sx * (halfW + 0.44), 0.62, sz);
        rope.rotation.z = sx * 0.55;
        g.add(stake, rope);
      }
    }

    const poleTopY = wallH + roofPeak;
    const flagMat = tentIndex % 2 === 0 ? matGoblinFlag : matGoblinFlagAlt;
    const miniPole = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.035, 0.04, 1.1, 5)), matLog);
    miniPole.position.set(0, poleTopY + 0.42, 0.25);
    const pivot = new THREE.Group();
    pivot.position.set(0, poleTopY + 0.78, 0.25);
    const fMesh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.92, 0.38)), flagMat);
    fMesh.position.x = 0.46;
    pivot.add(fMesh);
    g.add(miniPole, pivot);
    animatedFlags.push({ mesh: pivot, baseRotY: Math.PI * 0.25 * tentIndex, phase: tentIndex * 1.4, amp: 0.32 });

    group.add(g);

    const rot = b.rotY ?? 0;
    const sinR = Math.sin(rot);
    const cosR = Math.cos(rot);
    for (let s = -3; s <= 3; s++) {
      const lx = s * 0.76;
      const lz = -(halfD + 0.75) - (s % 2 === 0 ? 0.1 : 0);
      const wx = b.cx + lx * cosR + lz * sinR;
      const wz = b.cz - lx * sinR + lz * cosR;
      const wy = map.getHeight(wx, wz);
      pushStake(wx, wy - 0.1, wz, 2.0 + (Math.abs(s) % 2) * 0.42, -0.18 * cosR, rot, 0.18 * sinR);
    }
  };

  // Pomocnik do powalonych pni wewnątrz lasu (pokrywają 1:1 collider BoxBlock)
  const buildFallenLog = (b: BoxBlock, idx: number) => {
    const g = new THREE.Group();
    g.position.set(b.cx, b.cy, b.cz);
    g.rotation.y = b.rotY ?? 0;

    const r = Math.min(b.sy, b.sz) * 0.52;
    const len = b.sx * 0.98;

    const trunkGeo = trackGeo(new THREE.CylinderGeometry(r * 0.9, r * 1.04, len, 8));
    trunkGeo.rotateZ(Math.PI / 2);
    const trunk = new THREE.Mesh(trunkGeo, matLog);
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    g.add(trunk);

    // Jasne ścięte/złamane czoła kłody
    const endGeo = trackGeo(new THREE.CylinderGeometry(r * 0.84, r * 0.84, 0.06, 8));
    endGeo.rotateZ(Math.PI / 2);
    for (const dir of [-1, 1]) {
      const cap = new THREE.Mesh(endGeo, matHeartwood);
      cap.position.x = dir * (len * 0.5 - 0.01);
      cap.scale.set(1, dir > 0 ? 0.86 : 0.98, dir > 0 ? 0.86 : 0.98);
      g.add(cap);
    }

    // Złamana boczna gałąź (sęk)
    const snagDir = idx % 2 === 0 ? 1 : -1;
    const snag = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.06, 0.14, 0.85, 6)), matLog);
    snag.position.set(snagDir * len * 0.18, r * 0.58, snagDir * r * 0.55);
    snag.rotation.set(snagDir * 0.65, 0.25, -snagDir * 0.32);
    snag.castShadow = true;
    g.add(snag);

    // Omszałe poduchy wzdłuż grzbietu kłody
    for (const f of [-0.28, 0.06, 0.32]) {
      const pad = new THREE.Mesh(mossPadGeo, matMossStatic);
      pad.position.set(len * f, r * 0.82, (f > 0 ? 1 : -1) * 0.06);
      pad.scale.set(len * 0.26, r * 0.32, r * 1.15);
      pad.receiveShadow = true;
      g.add(pad);
    }

    group.add(g);

    // Paprocie i grzybki u podstawy kłody
    const rot = b.rotY ?? 0;
    const cosR = Math.cos(rot);
    const sinR = Math.sin(rot);
    for (const side of [-1, 1]) {
      const lx = (idx % 2 === 0 ? 0.6 : -0.6) * side;
      const lz = side * (r + 0.55);
      const wx = b.cx + lx * cosR + lz * sinR;
      const wz = b.cz - lx * sinR + lz * cosR;
      fernSpots.push({ x: wx, y: map.getHeight(wx, wz), z: wz, s: 0.9 + (idx % 3) * 0.12, rotY: rot + side });
    }
  };

  // ---------- 4. Klocki architektury (mury, donżony, drogi, most, ruiny, kłody) ----------
  let campIdx = 0;
  let logIdx = 0;
  for (const b of map.boxes) {
    if (b.style === 'forest_barrier') continue;

    if (b.style === 'fallen_log') {
      buildFallenLog(b, logIdx++);
      continue;
    }

    if (b.kind === 'camp') {
      buildGoblinTent(b, campIdx++);
      continue;
    }

    if (b.kind === 'road') {
      const rGeo = trackGeo(new THREE.BoxGeometry(b.sx, b.sy, b.sz));
      scaleBoxUVs(rGeo, b.sx, b.sy, b.sz, b.style === 'courtyard' ? 3.2 : 3.4);
      const mesh = new THREE.Mesh(rGeo, matCobble);
      mesh.position.set(b.cx, b.cy, b.cz);
      if (b.rotY) mesh.rotation.y = b.rotY;
      if (b.rotX) mesh.rotation.x = b.rotX;
      mesh.receiveShadow = true;
      group.add(mesh);

      if (!b.style && Math.abs(b.cz) >= 14 && Math.abs(b.cz) <= 38) {
        const curbMat = matStoneTrim;
        for (const sx of [-1, 1]) {
          const curb = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.42, 0.24, b.sz)), curbMat);
          curb.position.set(sx * (b.sx * 0.5 + 0.18), b.cy + 0.04, b.cz);
          if (b.rotX) curb.rotation.x = b.rotX;
          curb.receiveShadow = true;
          group.add(curb);
        }
      }
      continue;
    }

    if (b.kind === 'bridge') {
      const bGeo = trackGeo(new THREE.BoxGeometry(b.sx, b.sy, b.sz));
      scaleBoxUVs(bGeo, b.sx, b.sy, b.sz, 2.8);
      const bridgeMesh = new THREE.Mesh(bGeo, matWood);
      bridgeMesh.position.set(b.cx, b.cy, b.cz);
      bridgeMesh.castShadow = true;
      bridgeMesh.receiveShadow = true;
      group.add(bridgeMesh);

      for (const sz of [-1, 1]) {
        const abut = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(b.sx + 0.6, 1.0, 1.4)), matDarkStone);
        abut.position.set(b.cx, b.cy - 0.55, b.cz + sz * (b.sz * 0.5 - 0.5));
        group.add(abut);
      }
      for (const sx of [-3.2, 0, 3.2]) {
        const beam = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.48, 0.42, b.sz + 0.4)), matLog);
        beam.position.set(b.cx + sx, b.cy - 0.36, b.cz);
        group.add(beam);
      }
      continue;
    }

    if (b.style === 'bridge_rail') {
      const railBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.68, 0.38, b.sz)), matDarkStone);
      railBase.position.set(b.cx, b.cy - 0.42, b.cz);
      railBase.castShadow = true;
      group.add(railBase);

      const topRail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.32, 0.18, b.sz - 0.2)), matLog);
      topRail.position.set(b.cx, b.cy + 0.32, b.cz);
      topRail.castShadow = true;
      group.add(topRail);

      for (const pz of [-4.2, -1.4, 1.4, 4.2]) {
        const isEnd = Math.abs(pz) > 3.5;
        const postH = isEnd ? 1.55 : 0.95;
        const post = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(0.44, postH, 0.44)),
          isEnd ? matDarkStone : matLog
        );
        post.position.set(b.cx, b.cy - 0.25 + postH * 0.5, b.cz + pz);
        post.castShadow = true;
        group.add(post);
        if (isEnd) {
          addFlame(b.cx, b.cy + 1.32, b.cz + pz, 0.55, b.cx + pz);
        }
      }
      continue;
    }

    if (b.kind === 'ruin') {
      const geo = trackGeo(new THREE.BoxGeometry(b.sx, b.sy, b.sz));
      scaleBoxUVs(geo, b.sx, b.sy, b.sz, 3.6);
      const mesh = new THREE.Mesh(geo, matMossStone);
      mesh.position.set(b.cx, b.cy, b.cz);
      if (b.rotY) mesh.rotation.y = b.rotY;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);

      if (b.style === 'watch_platform') {
        const topY = b.cy + b.sy * 0.5;
        addBrazier(b.cx - 1.8, topY, b.cz - 2.6, 0.85, false, 2.1);
        addPennant(b.cx - 2.2, topY, b.cz + 3.2, 4.2, matGoblinFlagAlt, 3.2, 1);
      } else if (b.style === 'parapet') {
        const topY = b.cy + b.sy * 0.5;
        pushMerlon(b.cx, topY + 0.35, b.cz - 0.9, 1.3, 0.7, 1.0, b.rotY ?? 0);
        pushMerlon(b.cx, topY + 0.35, b.cz + 0.9, 1.3, 0.7, 1.0, b.rotY ?? 0);
      }
      continue;
    }

    // Mury i Donżon
    const geo = trackGeo(new THREE.BoxGeometry(b.sx, b.sy, b.sz));
    scaleBoxUVs(geo, b.sx, b.sy, b.sz, b.kind === 'keep' ? 4.8 : 4.2);
    const mesh = new THREE.Mesh(geo, matStone);
    mesh.position.set(b.cx, b.cy, b.cz);
    if (b.rotY) mesh.rotation.y = b.rotY;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);

    const topY = b.cy + b.sy * 0.5;
    const isBlue = b.team === 'blue';
    const roofMat = isBlue ? matRoofBlue : matRoofRed;
    const bannerMat = isBlue ? matBannerBlue : matBannerRed;
    const faceDir = b.cz > 0 ? -1 : 1;

    if (b.kind === 'wall') {
      const trim = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(b.sx + 0.28, 0.42, b.sz + 0.28)), matStoneTrim);
      trim.position.set(b.cx, topY - 0.18, b.cz);
      group.add(trim);

      if (b.sx >= b.sz) {
        const count = Math.max(2, Math.floor(b.sx / 2.2));
        for (let i = 0; i < count; i++) {
          const lx = count === 1 ? 0 : lerp(-b.sx * 0.5 + 0.9, b.sx * 0.5 - 0.9, i / (count - 1));
          pushMerlon(b.cx + lx, topY + 0.48, b.cz + faceDir * (b.sz * 0.5 - 0.28), 1.05, 0.92, 0.52);
        }
      } else {
        const count = Math.max(2, Math.floor(b.sz / 2.4));
        const outDir = b.cx > 0 ? 1 : -1;
        for (let i = 0; i < count; i++) {
          const lz = count === 1 ? 0 : lerp(-b.sz * 0.5 + 0.95, b.sz * 0.5 - 0.95, i / (count - 1));
          pushMerlon(b.cx + outDir * (b.sx * 0.5 - 0.28), topY + 0.48, b.cz + lz, 0.52, 0.92, 1.05);
        }
      }

      if (b.style === 'barbican') {
        const shieldFrame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.1, 2.35, 0.18)), matGold);
        shieldFrame.position.set(b.cx, b.cy + 0.2, b.cz + faceDir * (b.sz * 0.5 + 0.08));
        const shieldCore = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.75, 2.0, 0.22)), bannerMat);
        shieldCore.position.set(b.cx, b.cy + 0.2, b.cz + faceDir * (b.sz * 0.5 + 0.1));
        group.add(shieldFrame, shieldCore);

        addTorchOnWall(b.cx - 2.6, b.cy + 0.5, b.cz + faceDir * (b.sz * 0.5 + 0.12), faceDir, isBlue ? 0.5 : 2.3);
        addTorchOnWall(b.cx + 2.6, b.cy + 0.5, b.cz + faceDir * (b.sz * 0.5 + 0.12), faceDir, isBlue ? 1.4 : 3.1);
      }
      continue;
    }

    if (b.kind === 'keep') {
      const gableW = b.sz + 1.2;
      const gableH = 5.0;
      const keepRoofShape = new THREE.Shape();
      keepRoofShape.moveTo(-gableW * 0.5, 0);
      keepRoofShape.lineTo(0, gableH);
      keepRoofShape.lineTo(gableW * 0.5, 0);
      keepRoofShape.closePath();
      const kDepth = b.sx + 1.2;
      const keepRoofGeo = trackGeo(new THREE.ExtrudeGeometry(keepRoofShape, { depth: kDepth, bevelEnabled: false }));
      keepRoofGeo.translate(0, 0, -kDepth * 0.5);
      keepRoofGeo.rotateY(Math.PI / 2);
      const keepRoof = new THREE.Mesh(keepRoofGeo, roofMat);
      keepRoof.position.set(b.cx, topY + 0.15, b.cz);
      keepRoof.castShadow = true;
      group.add(keepRoof);

      const crest = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(kDepth + 0.15, 0.36, 0.42)), matGold);
      crest.position.set(b.cx, topY + gableH + 0.12, b.cz);
      group.add(crest);
      addPennant(b.cx - 5.2, topY + gableH, b.cz, 4.4, bannerMat, isBlue ? 0.2 : 1.7, 1);
      addPennant(b.cx + 5.2, topY + gableH, b.cz, 4.4, bannerMat, isBlue ? 1.1 : 2.9, -1);

      for (const sx of [-1, 1]) {
        const tx = b.cx + sx * (b.sx * 0.5 - 0.15);
        const tz = b.cz + faceDir * (b.sz * 0.5 - 0.15);
        const turret = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.55, 1.65, b.sy + 2.6, 10)), matStone);
        turret.position.set(tx, b.cy + 1.3, tz);
        turret.castShadow = true;
        const cone = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(2.05, 4.2, 10)), roofMat);
        cone.position.set(tx, topY + 4.7, tz);
        cone.castShadow = true;
        group.add(turret, cone);
      }

      const bigBanner = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.8, 7.6, 0.14)), bannerMat);
      bigBanner.position.set(b.cx, topY - 4.4, b.cz + faceDir * (b.sz * 0.5 + 0.14));
      const bannerBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.4, 0.24, 0.26)), matGold);
      bannerBar.position.set(b.cx, topY - 0.65, b.cz + faceDir * (b.sz * 0.5 + 0.18));
      group.add(bigBanner, bannerBar);

      for (const wx of [-5.2, 5.2]) {
        for (const wy of [-2.4, -5.6]) {
          const win = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.3, 2.0, 0.18)), matWindow);
          win.position.set(b.cx + wx, topY + wy, b.cz + faceDir * (b.sz * 0.5 + 0.04));
          group.add(win);
        }
      }
    }
  }

  // ---------- 5. Wieże, podesty Królów i krąg przejęcia ----------
  for (const c of map.cylinders) {
    if (c.kind === 'capture_ring') {
      const ringDisc = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(c.radius, c.radius, c.height, 40)),
        matCaptureRing
      );
      ringDisc.position.set(c.cx, c.cy, c.cz);
      ringDisc.receiveShadow = true;
      group.add(ringDisc);

      const rimStoneGeo = trackGeo(new THREE.BoxGeometry(1.15, 0.18, 0.55));
      for (let i = 0; i < 20; i++) {
        const a = (i / 20) * Math.PI * 2;
        const st = new THREE.Mesh(rimStoneGeo, i % 3 === 0 ? matDarkStone : matMossStone);
        st.position.set(Math.cos(a) * (c.radius + 0.12), c.cy + 0.04, Math.sin(a) * (c.radius + 0.12));
        st.rotation.y = -a + Math.PI * 0.5;
        st.receiveShadow = true;
        group.add(st);
      }

      const hearth = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.65, 1.85, 0.12, 12)), matDarkStone);
      hearth.position.set(0, 0.05, 0);
      hearth.receiveShadow = true;
      const embers = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.15, 1.15, 0.14, 12)), matFlameOuter);
      embers.position.set(0, 0.06, 0);
      group.add(hearth, embers);
      continue;
    }

    if (c.kind === 'dais') {
      const isBlue = c.team === 'blue';
      const base = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(c.radius + 0.45, c.radius + 0.7, 0.34, 16)),
        matDarkStone
      );
      base.position.set(c.cx, c.cy - 0.1, c.cz);
      base.receiveShadow = true;
      const top = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(c.radius, c.radius + 0.15, c.height, 16)),
        matStoneTrim
      );
      top.position.set(c.cx, c.cy, c.cz);
      top.receiveShadow = true;
      const ring = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(c.radius - 0.18, 0.1, 6, 32)),
        isBlue ? matBannerBlue : matBannerRed
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.set(c.cx, c.cy + c.height * 0.5 + 0.02, c.cz);
      group.add(base, top, ring);
      continue;
    }

    const isBlue = c.team === 'blue';
    const roofMat = isBlue ? matRoofBlue : matRoofRed;
    const bannerMat = isBlue ? matBannerBlue : matBannerRed;
    const topY = c.cy + c.height * 0.5;
    const faceDir = c.cz > 0 ? -1 : 1;

    const tGeo = trackGeo(new THREE.CylinderGeometry(c.radius, c.radius + 0.14, c.height, 12));
    scaleCylinderSideUVs(tGeo, c.radius, c.height, 4.4);
    const towerMesh = new THREE.Mesh(tGeo, matStone);
    towerMesh.position.set(c.cx, c.cy, c.cz);
    towerMesh.castShadow = true;
    towerMesh.receiveShadow = true;
    group.add(towerMesh);

    const collar = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(c.radius + 0.32, c.radius + 0.45, 0.8, 12)),
      matDarkStone
    );
    collar.position.set(c.cx, c.cy - c.height * 0.5 + 0.6, c.cz);
    group.add(collar);

    const crown = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(c.radius + 0.42, c.radius + 0.18, 1.15, 12)),
      matStoneTrim
    );
    crown.position.set(c.cx, topY - 0.1, c.cz);
    crown.castShadow = true;
    group.add(crown);

    const merlonCount = 8;
    for (let i = 0; i < merlonCount; i++) {
      const a = (i / merlonCount) * Math.PI * 2;
      pushMerlon(
        c.cx + Math.cos(a) * (c.radius + 0.2),
        topY + 0.8,
        c.cz + Math.sin(a) * (c.radius + 0.2),
        0.72,
        0.78,
        0.48,
        -a + Math.PI * 0.5
      );
    }

    const coneH = c.radius > 2.9 ? 4.8 : 4.2;
    const roof = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(c.radius + 0.78, coneH, 12)), roofMat);
    roof.position.set(c.cx, topY + 0.95 + coneH * 0.5, c.cz);
    roof.castShadow = true;
    group.add(roof);

    addPennant(c.cx, topY + 0.9 + coneH, c.cz, 2.4, bannerMat, c.cx * 0.2 + c.cz * 0.1, isBlue ? 1 : -1);

    const slit = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.32, 1.45, 0.22)), matArrowSlit);
    slit.position.set(c.cx, c.cy + 1.4, c.cz + faceDir * (c.radius + 0.04));
    group.add(slit);

    if (Math.abs(c.cx) < 15) {
      const hangBanner = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.4, 3.8, 0.1)), bannerMat);
      hangBanner.position.set(c.cx, c.cy + 1.1, c.cz + faceDir * (c.radius + 0.14));
      group.add(hangBanner);
    }
  }

  // ---------- 6. Wysoki łuk bramny nad wjazdem do obu zamków ----------
  for (const side of [-1, 1] as const) {
    const isBlue = side > 0;
    const faceDir = -side;
    const gateZ = side * 39;
    const groundY = map.getHeight(0, gateZ);
    const bannerMat = isBlue ? matBannerBlue : matBannerRed;

    const archGeo = trackGeo(new THREE.BoxGeometry(18.6, 1.35, 2.8));
    scaleBoxUVs(archGeo, 18.6, 1.35, 2.8, 4.0);
    const arch = new THREE.Mesh(archGeo, matStone);
    arch.position.set(0, groundY + 8.55, gateZ);
    arch.castShadow = true;
    group.add(arch);

    for (let px = -7.2; px <= 7.2; px += 1.2) {
      const bar = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.08, 0.05, 1.0, 5)), matIron);
      bar.position.set(px, groundY + 7.45, gateZ + faceDir * 0.45);
      group.add(bar);
    }
    const crossbar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(16.0, 0.18, 0.2)), matIron);
    crossbar.position.set(0, groundY + 7.72, gateZ + faceDir * 0.45);
    group.add(crossbar);

    for (let mx = -7.5; mx <= 7.5; mx += 2.5) {
      pushMerlon(mx, groundY + 9.65, gateZ + faceDir * 1.15, 1.0, 0.85, 0.45);
    }
    const gateShield = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.1, 1.8, 0.22)), bannerMat);
    gateShield.position.set(0, groundY + 8.5, gateZ + faceDir * 1.5);
    const gateTrim = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.4, 2.1, 0.18)), matGold);
    gateTrim.position.set(0, groundY + 8.5, gateZ + faceDir * 1.46);
    group.add(gateTrim, gateShield);

    addBrazier(-8.5, groundY, gateZ + faceDir * 1.9, 0.95, false, isBlue ? 0.4 : 2.1);
    addBrazier(8.5, groundY, gateZ + faceDir * 1.9, 0.95, false, isBlue ? 1.8 : 0.9);
  }

  // ---------- 7. Dodatki w wiosce goblinów (poza kręgiem walki) ----------
  const addCrate = (x: number, y: number, z: number, s: number, rotY: number) => {
    const c = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(s, s, s)), matWood);
    c.position.set(x, y + s * 0.5, z);
    c.rotation.y = rotY;
    c.castShadow = true;
    c.receiveShadow = true;
    group.add(c);
  };
  const addBarrel = (x: number, y: number, z: number) => {
    const b = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.36, 0.32, 0.86, 8)), matLog);
    b.position.set(x, y + 0.43, z);
    b.castShadow = true;
    const hoop = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.36, 0.03, 4, 10)), matIron);
    hoop.rotation.x = Math.PI / 2;
    hoop.position.set(x, y + 0.65, z);
    group.add(b, hoop);
  };
  const addCampfire = (x: number, z: number, withPot: boolean, withLight: boolean, phase: number) => {
    const y = map.getHeight(x, z);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const st = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(0.24, 0)), matDarkStone);
      st.position.set(x + Math.cos(a) * 0.85, y + 0.12, z + Math.sin(a) * 0.85);
      st.scale.set(1.2, 0.7, 1.0);
      group.add(st);
    }
    for (let i = 0; i < 3; i++) {
      const lg = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.08, 0.1, 1.25, 5)), matLog);
      lg.position.set(x, y + 0.15, z);
      lg.rotation.set(Math.PI * 0.44, (i * Math.PI) / 3, 0);
      group.add(lg);
    }
    addFlame(x, y + 0.18, z, 1.15, phase);

    if (withPot) {
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + 0.4;
        const leg = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.045, 0.055, 2.1, 5)), matLog);
        leg.position.set(x + Math.cos(a) * 0.55, y + 0.9, z + Math.sin(a) * 0.55);
        leg.rotation.set(Math.sin(a) * 0.38, 0, -Math.cos(a) * 0.38);
        group.add(leg);
      }
      const pot = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.42, 8, 8)), matIron);
      pot.position.set(x, y + 0.88, z);
      pot.scale.set(1.0, 0.82, 1.0);
      group.add(pot);
    }
    if (withLight) {
      const pt = new THREE.PointLight(0xff8c2b, 3.0, 18, 1.5);
      pt.position.set(x, y + 1.45, z);
      group.add(pt);
      flickerLights.push({ light: pt, baseIntensity: 3.0, phase });
    }
  };

  addCampfire(-11.4, -11.4, true, true, 0.5);
  addCampfire(11.4, 11.4, false, true, 2.1);

  const cr1Y = map.getHeight(11.4, -11.8);
  addCrate(11.4, cr1Y, -11.8, 0.82, 0.4);
  addCrate(12.2, cr1Y, -11.1, 0.65, -0.3);
  addBarrel(10.8, cr1Y, -10.8);

  const cr2Y = map.getHeight(-11.6, 11.2);
  addBarrel(-11.6, cr2Y, 11.2);
  addBarrel(-12.3, cr2Y, 11.9);
  addCrate(-11.0, cr2Y, 12.1, 0.78, 0.65);

  const entryPosts: Array<[number, number, number]> = [
    [-5.8, -13.0, 0],
    [5.8, -13.0, 1],
    [-5.8, 13.0, 2],
    [5.8, 13.0, 3],
  ];
  for (const [px, pz, idx] of entryPosts) {
    const py = map.getHeight(px, pz);
    addPennant(px, py, pz, 3.8, idx % 2 === 0 ? matGoblinFlag : matGoblinFlagAlt, idx * 1.1, px > 0 ? -1 : 1);
    const arm = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.65, 0.1, 0.1)), matLog);
    arm.position.set(px + (px > 0 ? -0.3 : 0.3), py + 2.75, pz);
    group.add(arm);
    addFlame(px + (px > 0 ? -0.58 : 0.58), py + 2.45, pz, 0.48, idx * 0.8);
  }

  const merlonInst = new THREE.InstancedMesh(unitBoxGeo, matStone, merlonMatrices.length);
  merlonInst.castShadow = true;
  merlonInst.receiveShadow = true;
  merlonMatrices.forEach((m, i) => merlonInst.setMatrixAt(i, m));
  merlonInst.instanceMatrix.needsUpdate = true;
  merlonInst.computeBoundingSphere();
  group.add(merlonInst);

  const stakeGeo = trackGeo(new THREE.CylinderGeometry(0.08, 1.0, 1.0, 5));
  const stakeInst = new THREE.InstancedMesh(stakeGeo, matLog, stakeMatrices.length);
  stakeInst.castShadow = true;
  stakeMatrices.forEach((m, i) => stakeInst.setMatrixAt(i, m));
  stakeInst.instanceMatrix.needsUpdate = true;
  stakeInst.computeBoundingSphere();
  group.add(stakeInst);

  // ---------- 8. Rozdzielenie drzew (wnętrze, pniaki, gęsta ściana na obrzeżach) ----------
  const interiorPines: TreeProp[] = [];
  const stumps: TreeProp[] = [];
  const rimPines: TreeProp[] = [];

  for (const t of map.trees) {
    if (!t.collidable) {
      rimPines.push(t);
    } else if (t.canopyRadius <= 0.01) {
      stumps.push(t);
    } else {
      interiorPines.push(t);
    }
  }

  const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.75, 1.05, 1.0, 7));
  const canopyLowGeo = trackGeo(new THREE.ConeGeometry(1.05, 0.62, 7));
  const canopyMidGeo = trackGeo(new THREE.ConeGeometry(0.84, 0.62, 7));
  const canopyTopGeo = trackGeo(new THREE.ConeGeometry(0.56, 0.58, 7));

  const pinePalette = [
    new THREE.Color('#2d5a2e'),
    new THREE.Color('#356630'),
    new THREE.Color('#284f29'),
    new THREE.Color('#426f32'),
    new THREE.Color('#3a5f2d'),
  ];
  const rimPinePalette = [
    new THREE.Color('#1f4222'),
    new THREE.Color('#254d26'),
    new THREE.Color('#2d5428'),
    new THREE.Color('#284924'),
    new THREE.Color('#315226'),
  ];
  const autumnPalette = [new THREE.Color('#9e682a'), new THREE.Color('#b05e2c')];
  const trunkColor = new THREE.Color('#5b3f28');
  const colWork = new THREE.Color();

  // 8a. Sosny w środku lasu (wysoko uniesione korony pod kamerę TPP)
  if (interiorPines.length > 0) {
    const nInt = interiorPines.length;
    const trunkInst = new THREE.InstancedMesh(trunkGeo, matTrunk, nInt);
    const cLowInst = new THREE.InstancedMesh(canopyLowGeo, matCanopy, nInt);
    const cMidInst = new THREE.InstancedMesh(canopyMidGeo, matCanopy, nInt);
    const cTopInst = new THREE.InstancedMesh(canopyTopGeo, matCanopy, nInt);
    trunkInst.castShadow = true;
    trunkInst.receiveShadow = true;
    cLowInst.castShadow = true;
    cMidInst.castShadow = true;

    interiorPines.forEach((t, i) => {
      const hVal = hash2D(t.x, t.z);
      const isAutumn = hVal > 0.89;

      dummy.position.set(t.x, t.y + t.trunkHeight * 0.5 - 0.45, t.z);
      dummy.rotation.set(0, t.rotY, 0);
      dummy.scale.set(t.trunkRadius, t.trunkHeight + 0.9, t.trunkRadius);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(i, dummy.matrix);
      colWork.copy(trunkColor).offsetHSL(0, 0, (hVal - 0.5) * 0.08);
      trunkInst.setColorAt(i, colWork);

      const baseCol = isAutumn
        ? autumnPalette[i % autumnPalette.length]
        : pinePalette[i % pinePalette.length];

      const yBase = t.y + t.trunkHeight * 0.72;
      const ch = t.canopyHeight;

      dummy.position.set(t.x, yBase + ch * 0.22, t.z);
      dummy.rotation.set(0, t.rotY, 0);
      dummy.scale.set(t.canopyRadius * 1.05, ch, t.canopyRadius * 1.05);
      dummy.updateMatrix();
      cLowInst.setMatrixAt(i, dummy.matrix);
      cLowInst.setColorAt(i, colWork.copy(baseCol).multiplyScalar(0.84));

      dummy.position.set(t.x, yBase + ch * 0.54, t.z);
      dummy.rotation.set(0, t.rotY + 0.6, 0);
      dummy.scale.set(t.canopyRadius * 0.94, ch * 0.96, t.canopyRadius * 0.94);
      dummy.updateMatrix();
      cMidInst.setMatrixAt(i, dummy.matrix);
      cMidInst.setColorAt(i, colWork.copy(baseCol));

      dummy.position.set(t.x, yBase + ch * 0.84, t.z);
      dummy.rotation.set(0, t.rotY + 1.2, 0);
      dummy.scale.set(t.canopyRadius * 0.82, ch * 0.85, t.canopyRadius * 0.82);
      dummy.updateMatrix();
      cTopInst.setMatrixAt(i, dummy.matrix);
      cTopInst.setColorAt(i, colWork.copy(baseCol).multiplyScalar(1.16));
    });

    for (const inst of [trunkInst, cLowInst, cMidInst, cTopInst]) {
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.computeBoundingSphere();
      group.add(inst);
    }
  }

  // 8b. Świerki obrzeżne (gęste, 4-poziomowe korony sięgające prawie ziemi)
  if (rimPines.length > 0) {
    const nRim = rimPines.length;
    const rTrunkInst = new THREE.InstancedMesh(trunkGeo, matTrunk, nRim);
    const rTier0 = new THREE.InstancedMesh(canopyLowGeo, matCanopy, nRim);
    const rTier1 = new THREE.InstancedMesh(canopyLowGeo, matCanopy, nRim);
    const rTier2 = new THREE.InstancedMesh(canopyMidGeo, matCanopy, nRim);
    const rTier3 = new THREE.InstancedMesh(canopyTopGeo, matCanopy, nRim);
    rTier0.receiveShadow = true;
    rTier1.castShadow = true;

    rimPines.forEach((t, i) => {
      const hVal = hash2D(t.x, t.z);
      const deepOnHill = Math.abs(t.x) > 64 || Math.abs(t.z) > 82;
      const isAutumn = deepOnHill && hVal > 0.9;

      // Krótki ciemny pień schowany w dolnej koronie
      dummy.position.set(t.x, t.y + t.trunkHeight * 0.25 - 0.5, t.z);
      dummy.rotation.set(0, t.rotY, 0);
      dummy.scale.set(t.trunkRadius * 1.15, t.trunkHeight * 0.65 + 1.0, t.trunkRadius * 1.15);
      dummy.updateMatrix();
      rTrunkInst.setMatrixAt(i, dummy.matrix);
      rTrunkInst.setColorAt(i, colWork.copy(trunkColor).multiplyScalar(0.8));

      const baseCol = isAutumn
        ? autumnPalette[i % autumnPalette.length]
        : rimPinePalette[i % rimPinePalette.length];
      const ch = t.canopyHeight;
      const cr = t.canopyRadius;

      dummy.position.set(t.x, t.y + ch * 0.24, t.z);
      dummy.rotation.set(0, t.rotY, 0);
      dummy.scale.set(cr * 1.28, ch * 0.72, cr * 1.28);
      dummy.updateMatrix();
      rTier0.setMatrixAt(i, dummy.matrix);
      rTier0.setColorAt(i, colWork.copy(baseCol).multiplyScalar(0.76));

      dummy.position.set(t.x, t.y + ch * 0.48, t.z);
      dummy.rotation.set(0, t.rotY + 0.45, 0);
      dummy.scale.set(cr * 1.12, ch * 0.85, cr * 1.12);
      dummy.updateMatrix();
      rTier1.setMatrixAt(i, dummy.matrix);
      rTier1.setColorAt(i, colWork.copy(baseCol).multiplyScalar(0.9));

      dummy.position.set(t.x, t.y + ch * 0.74, t.z);
      dummy.rotation.set(0, t.rotY + 0.9, 0);
      dummy.scale.set(cr * 0.94, ch * 0.88, cr * 0.94);
      dummy.updateMatrix();
      rTier2.setMatrixAt(i, dummy.matrix);
      rTier2.setColorAt(i, colWork.copy(baseCol).multiplyScalar(1.04));

      dummy.position.set(t.x, t.y + ch * 0.98, t.z);
      dummy.rotation.set(0, t.rotY + 1.35, 0);
      dummy.scale.set(cr * 0.72, ch * 0.82, cr * 0.72);
      dummy.updateMatrix();
      rTier3.setMatrixAt(i, dummy.matrix);
      rTier3.setColorAt(i, colWork.copy(baseCol).multiplyScalar(1.18));
    });

    for (const inst of [rTrunkInst, rTier0, rTier1, rTier2, rTier3]) {
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.computeBoundingSphere();
      group.add(inst);
    }
  }

  // 8c. Szerokie, omszałe pniaki wewnątrz lasu (z korzeniami i grzybkami)
  stumps.forEach((s, idx) => {
    const sg = new THREE.Group();
    sg.position.set(s.x, s.y - 0.14, s.z);
    sg.rotation.y = s.rotY;

    const r = s.trunkRadius;
    const h = s.trunkHeight + 0.14;
    const body = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(r * 0.88, r * 1.18, h, 9)),
      matLog
    );
    body.position.y = h * 0.5;
    body.castShadow = true;
    body.receiveShadow = true;
    sg.add(body);

    const cutTop = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(r * 0.8, r * 0.8, 0.05, 9)),
      matHeartwood
    );
    cutTop.position.y = h + 0.01;
    cutTop.receiveShadow = true;
    sg.add(cutTop);

    // Rozrośnięte korzenie u podstawy pniaka
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + 0.25;
      const root = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(r * 0.34, h * 0.42, r * 0.78)),
        matLog
      );
      root.position.set(Math.sin(a) * r * 0.92, h * 0.16, Math.cos(a) * r * 0.92);
      root.rotation.set(0.32 * Math.cos(a), a, -0.32 * Math.sin(a));
      root.castShadow = true;
      sg.add(root);
    }

    // Mech na północnej stronie pniaka
    const moss = new THREE.Mesh(mossPadGeo, matMossStatic);
    moss.position.set(r * 0.36, h * 0.78, -r * 0.42);
    moss.scale.set(r * 0.85, h * 0.45, r * 0.65);
    sg.add(moss);

    group.add(sg);

    // Paprocie i drobne grzybki tuż obok pniaka
    const fa = s.rotY + 1.1;
    fernSpots.push({
      x: s.x + Math.cos(fa) * (r + 0.55),
      y: map.getHeight(s.x + Math.cos(fa) * (r + 0.55), s.z + Math.sin(fa) * (r + 0.55)),
      z: s.z + Math.sin(fa) * (r + 0.55),
      s: 0.95,
      rotY: fa,
    });
    for (let m = 0; m < 3; m++) {
      const ma = s.rotY + 2.8 + m * 0.42;
      const md = r + 0.32 + (m % 2) * 0.16;
      const mx = s.x + Math.cos(ma) * md;
      const mz = s.z + Math.sin(ma) * md;
      mushroomSpots.push({
        x: mx,
        y: map.getHeight(mx, mz),
        z: mz,
        s: 0.7 + (m % 2) * 0.32,
        alt: (idx + m) % 3 === 0,
      });
    }
  });

  // ---------- 9. Naturalna bariera z powalonych kłód i mchu wzdłuż krawędzi ----------
  const borderRng = createSeededRng(map.seed + 515);
  const streamOutZ = streamCenterZAt(53.0);
  const perimeterLogs: Array<{
    x: number;
    y: number;
    z: number;
    len: number;
    rad: number;
    rotX: number;
    rotY: number;
    rotZ: number;
  }> = [];
  const bushPositions: Array<{ x: number; y: number; z: number; s: number }> = [];

  const pushPerimeterLog = (x: number, z: number, len: number, rad: number, baseRotY: number, lift = 0) => {
    const gy = map.getHeight(x, z);
    perimeterLogs.push({
      x,
      y: gy + rad * 0.52 - 0.14 + lift,
      z,
      len,
      rad,
      rotX: (borderRng() - 0.5) * 0.08,
      rotY: baseRotY + (borderRng() - 0.5) * 0.18,
      rotZ: (borderRng() - 0.5) * 0.08,
    });
  };

  for (const side of [-1, 1] as const) {
    // Wschodni i zachodni brzeg doliny (|X| ~ 52.8)
    for (let z = -72.0; z <= 72.0; z += 5.4) {
      if (side > 0 && Math.abs(z - streamOutZ) < 2.9) continue;
      const lx = side * (52.75 + borderRng() * 0.8);
      const lz = z + (borderRng() - 0.5) * 0.6;
      const len = 6.2 + borderRng() * 1.9;
      const rad = 0.56 + borderRng() * 0.24;
      pushPerimeterLog(lx, lz, len, rad, Math.PI / 2);

      // Co jakiś czas drugi, lekko oparty cieńszy pień dla naturalnego chaosu wiatrołomu
      if (borderRng() < 0.35) {
        pushPerimeterLog(lx + side * 0.45, lz + 0.9, 4.4 + borderRng() * 1.5, 0.42 + borderRng() * 0.14, Math.PI / 2, 0.42);
      }

      // Gęsty pas krzewów i paproci wzdłuż linii lasu
      bushPositions.push({
        x: lx + side * (1.2 + borderRng() * 1.8),
        y: map.getHeight(lx + side * 1.8, lz),
        z: lz + (borderRng() - 0.5) * 1.6,
        s: 1.15 + borderRng() * 0.7,
      });
      bushPositions.push({
        x: lx + side * (0.4 + borderRng() * 1.0),
        y: map.getHeight(lx + side * 0.8, lz + 2.5),
        z: lz + 2.5,
        s: 0.95 + borderRng() * 0.55,
      });
      fernSpots.push({
        x: lx - side * (0.75 + borderRng() * 0.45),
        y: map.getHeight(lx - side * 0.9, lz),
        z: lz + (borderRng() - 0.5) * 2.2,
        s: 0.9 + borderRng() * 0.45,
        rotY: borderRng() * Math.PI * 2,
      });
    }

    // Północny i południowy brzeg doliny (|Z| ~ 71.2, za donżonem ~ 72.1)
    for (let x = -52.5; x <= 52.5; x += 5.4) {
      const behindKeep = Math.abs(x) < 11.2;
      const lx = x + (borderRng() - 0.5) * 0.6;
      const lz = side * ((behindKeep ? 72.1 : 71.2) + borderRng() * 0.75);
      const len = 6.2 + borderRng() * 1.9;
      const rad = 0.58 + borderRng() * 0.24;
      pushPerimeterLog(lx, lz, len, rad, 0);

      if (borderRng() < 0.32) {
        pushPerimeterLog(lx + 0.8, lz + side * 0.4, 4.4 + borderRng() * 1.4, 0.42 + borderRng() * 0.14, 0, 0.42);
      }

      bushPositions.push({
        x: lx + (borderRng() - 0.5) * 1.8,
        y: map.getHeight(lx, lz + side * 1.8),
        z: lz + side * (1.2 + borderRng() * 1.8),
        s: 1.2 + borderRng() * 0.7,
      });
      bushPositions.push({
        x: lx + 2.4,
        y: map.getHeight(lx + 2.4, lz + side * 0.8),
        z: lz + side * (0.4 + borderRng() * 0.9),
        s: 0.95 + borderRng() * 0.55,
      });
      if (!behindKeep) {
        fernSpots.push({
          x: lx + (borderRng() - 0.5) * 2.0,
          y: map.getHeight(lx, lz - side * 0.9),
          z: lz - side * (0.75 + borderRng() * 0.45),
          s: 0.9 + borderRng() * 0.4,
          rotY: borderRng() * Math.PI * 2,
        });
      }
    }
  }

  // Gruby powalony pień przerzucony nad ujściem strumienia we Wschodnim Wąwozie
  const streamArchY = Math.max(map.getHeight(53.0, streamOutZ - 3.6), map.getHeight(53.0, streamOutZ + 3.6));
  perimeterLogs.push({
    x: 52.95,
    y: streamArchY + 0.38,
    z: streamOutZ,
    len: 7.8,
    rad: 0.72,
    rotX: 0.03,
    rotY: Math.PI / 2 + 0.06,
    rotZ: -0.02,
  });
  for (const bankSide of [-1, 1]) {
    const bz = streamOutZ + bankSide * 2.6;
    bushPositions.push({ x: 54.4, y: map.getHeight(54.4, bz), z: bz, s: 1.35 });
    bushPositions.push({ x: 56.2, y: map.getHeight(56.2, bz * 0.65), z: bz * 0.65, s: 1.45 });
    fernSpots.push({ x: 52.0, y: map.getHeight(52.0, bz), z: bz, s: 1.25, rotY: bankSide * 1.1 });
  }

  const perimLogGeo = trackGeo(new THREE.CylinderGeometry(0.45, 0.55, 1.0, 7));
  perimLogGeo.rotateZ(Math.PI / 2);
  const perimLogInst = new THREE.InstancedMesh(perimLogGeo, matBark, perimeterLogs.length);
  const perimMossInst = new THREE.InstancedMesh(mossPadGeo, matMoss, perimeterLogs.length);
  perimLogInst.castShadow = true;
  perimLogInst.receiveShadow = true;
  perimMossInst.receiveShadow = true;

  const barkPalette = [
    new THREE.Color('#4d3523'),
    new THREE.Color('#5a3d28'),
    new THREE.Color('#422f20'),
    new THREE.Color('#523927'),
  ];
  const mossPalette = [
    new THREE.Color('#3b6429'),
    new THREE.Color('#4a7331'),
    new THREE.Color('#325525'),
  ];

  perimeterLogs.forEach((l, i) => {
    dummy.position.set(l.x, l.y, l.z);
    dummy.rotation.set(l.rotX, l.rotY, l.rotZ);
    dummy.scale.set(l.len, l.rad * 1.85, l.rad * 1.85);
    dummy.updateMatrix();
    perimLogInst.setMatrixAt(i, dummy.matrix);
    perimLogInst.setColorAt(i, barkPalette[i % barkPalette.length]);

    dummy.position.set(l.x, l.y + l.rad * 0.72, l.z);
    dummy.rotation.set(l.rotX, l.rotY, l.rotZ);
    dummy.scale.set(l.len * 0.52, l.rad * 0.45, l.rad * 1.55);
    dummy.updateMatrix();
    perimMossInst.setMatrixAt(i, dummy.matrix);
    perimMossInst.setColorAt(i, mossPalette[i % mossPalette.length]);
  });
  for (const inst of [perimLogInst, perimMossInst]) {
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.computeBoundingSphere();
    group.add(inst);
  }

  // ---------- 10. Omszałe leśne głazy (tylko 7 sztuk, stonowana zieleń mchu) ----------
  if (map.boulders.length > 0) {
    const rockGeo = trackGeo(new THREE.DodecahedronGeometry(0.55, 0));
    const rockInst = new THREE.InstancedMesh(rockGeo, matRock, map.boulders.length);
    rockInst.castShadow = true;
    rockInst.receiveShadow = true;
    const rockColors = [new THREE.Color('#6d7a64'), new THREE.Color('#65725d'), new THREE.Color('#757e66')];
    map.boulders.forEach((b, i) => {
      dummy.position.set(b.x, b.y, b.z);
      dummy.rotation.set(b.rotX, b.rotY, b.rotZ);
      dummy.scale.set(b.sx, b.sy, b.sz);
      dummy.updateMatrix();
      rockInst.setMatrixAt(i, dummy.matrix);
      rockInst.setColorAt(i, rockColors[i % rockColors.length]);
    });
    rockInst.instanceMatrix.needsUpdate = true;
    if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
    rockInst.computeBoundingSphere();
    group.add(rockInst);
  }

  // ---------- 11. Podszyt: krzewy i kępy paproci ----------
  const decoRng = createSeededRng(map.seed + 777);
  for (const t of interiorPines) {
    if (decoRng() < 0.72) {
      const a = decoRng() * Math.PI * 2;
      const dist = 1.6 + decoRng() * 1.4;
      const bx = t.x + Math.cos(a) * dist;
      const bz = t.z + Math.sin(a) * dist;
      bushPositions.push({ x: bx, y: map.getHeight(bx, bz), z: bz, s: 0.55 + decoRng() * 0.55 });
    }
    if (decoRng() < 0.58) {
      const a = decoRng() * Math.PI * 2;
      const dist = 1.0 + decoRng() * 1.5;
      const fx = t.x + Math.cos(a) * dist;
      const fz = t.z + Math.sin(a) * dist;
      fernSpots.push({ x: fx, y: map.getHeight(fx, fz), z: fz, s: 0.8 + decoRng() * 0.45, rotY: decoRng() * Math.PI * 2 });
    }
  }
  for (let i = 0; i < 16; i++) {
    const bx = lerp(23.5, 49.0, i / 15);
    if (Math.abs(bx - 36) < 4.8) continue;
    const bz = streamCenterZAt(bx) + (i % 2 === 0 ? 3.2 : -3.2);
    bushPositions.push({ x: bx, y: map.getHeight(bx, bz), z: bz, s: 0.65 + decoRng() * 0.4 });
    fernSpots.push({ x: bx, y: map.getHeight(bx, bz), z: bz + (i % 2 === 0 ? -0.6 : 0.6), s: 1.05, rotY: decoRng() * Math.PI * 2 });
  }

  const bushGeo = trackGeo(new THREE.DodecahedronGeometry(0.62, 0));
  const bushInst = new THREE.InstancedMesh(bushGeo, matBush, bushPositions.length);
  bushInst.receiveShadow = true;
  const bushPalette = [new THREE.Color('#3e6b2f'), new THREE.Color('#4c7a36'), new THREE.Color('#315728')];
  bushPositions.forEach((bp, i) => {
    dummy.position.set(bp.x, bp.y + bp.s * 0.24, bp.z);
    dummy.rotation.set(0, decoRng() * Math.PI * 2, 0);
    dummy.scale.set(bp.s * 1.25, bp.s * 0.72, bp.s * 1.1);
    dummy.updateMatrix();
    bushInst.setMatrixAt(i, dummy.matrix);
    bushInst.setColorAt(i, bushPalette[i % bushPalette.length]);
  });
  bushInst.instanceMatrix.needsUpdate = true;
  if (bushInst.instanceColor) bushInst.instanceColor.needsUpdate = true;
  bushInst.computeBoundingSphere();
  group.add(bushInst);

  if (fernSpots.length > 0) {
    const fernGeo = trackGeo(buildFernGeometry());
    const fernInst = new THREE.InstancedMesh(fernGeo, matFern, fernSpots.length);
    const fernPalette = [new THREE.Color('#4d7c30'), new THREE.Color('#3f6c28'), new THREE.Color('#5a8636')];
    fernSpots.forEach((fp, i) => {
      dummy.position.set(fp.x, fp.y + 0.02, fp.z);
      dummy.rotation.set(0, fp.rotY, 0);
      dummy.scale.setScalar(fp.s);
      dummy.updateMatrix();
      fernInst.setMatrixAt(i, dummy.matrix);
      fernInst.setColorAt(i, fernPalette[i % fernPalette.length]);
    });
    fernInst.instanceMatrix.needsUpdate = true;
    if (fernInst.instanceColor) fernInst.instanceColor.needsUpdate = true;
    fernInst.computeBoundingSphere();
    group.add(fernInst);
  }

  // ---------- 12. Drobne leśne grzybki przy pniakach ----------
  if (mushroomSpots.length > 0) {
    const stemGeo = trackGeo(new THREE.CylinderGeometry(0.035, 0.048, 0.16, 5));
    const capGeo = trackGeo(new THREE.ConeGeometry(0.11, 0.09, 6));
    const stemInst = new THREE.InstancedMesh(stemGeo, matMushroomStem, mushroomSpots.length);
    const capInst = new THREE.InstancedMesh(capGeo, matMushroomCap, mushroomSpots.length);
    const colRedCap = new THREE.Color('#b83e2e');
    const colAmberCap = new THREE.Color('#c28538');
    mushroomSpots.forEach((mp, i) => {
      dummy.position.set(mp.x, mp.y + 0.07 * mp.s, mp.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(mp.s);
      dummy.updateMatrix();
      stemInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(mp.x, mp.y + 0.17 * mp.s, mp.z);
      dummy.scale.setScalar(mp.s);
      dummy.updateMatrix();
      capInst.setMatrixAt(i, dummy.matrix);
      capInst.setColorAt(i, mp.alt ? colAmberCap : colRedCap);
    });
    stemInst.instanceMatrix.needsUpdate = true;
    capInst.instanceMatrix.needsUpdate = true;
    if (capInst.instanceColor) capInst.instanceColor.needsUpdate = true;
    stemInst.computeBoundingSphere();
    capInst.computeBoundingSphere();
    group.add(stemInst, capInst);
  }

  return {
    group,
    update(time: number) {
      for (const f of animatedFlags) {
        f.mesh.rotation.y = f.baseRotY + Math.sin(time * 3.6 + f.phase) * f.amp;
      }
      for (const fl of animatedFlames) {
        const flick = 0.86 + Math.sin(time * 13.0 + fl.phase) * 0.14 + Math.cos(time * 21.0 + fl.phase) * 0.08;
        fl.mesh.scale.y = fl.baseScaleY * flick;
      }
      for (const pl of flickerLights) {
        pl.light.intensity =
          pl.baseIntensity * (0.9 + Math.sin(time * 9.5 + pl.phase) * 0.1 + Math.cos(time * 17.0 + pl.phase) * 0.06);
      }
    },
    dispose() {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      for (const t of textures) t.dispose();
    },
  };
}