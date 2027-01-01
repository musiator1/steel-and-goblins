import * as THREE from 'three';
import type { BoxBlock, MapData, TreeProp } from '../types';
import type { MapVisual } from '../visualTypes';
import { band, clamp01, createSeededRng, hash2D, lerp, smoothstep } from '../shared/math';
import {
  makeFabricTexture,
  makeRoofTileTexture,
  scaleBoxUVs,
  scaleCylinderSideUVs,
} from '../shared/textures';
import {
  createAnimRegistry,
  createMatrixCollector,
  createPropsKit,
  createResourceTracker,
  createTerrainGeometry,
  finalizeMapVisual,
} from '../shared/visualKit';
import { streamCenterZAt } from './data';
import {
  makeCaptureRingTexture,
  makeCobbleTexture,
  makeGrassNoiseTexture,
  makeStoneTexture,
  makeWoodPlankTexture,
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
  const tracker = createResourceTracker(group);
  const anim = createAnimRegistry();
  const props = createPropsKit(group, tracker, anim);

  const { trackGeo, trackMat, trackTex } = tracker;

  // Tekstury
  const grassTex = trackTex(makeGrassNoiseTexture());
  const stoneTex = trackTex(makeStoneTexture());
  const cobbleTex = trackTex(makeCobbleTexture());
  const plankTex = trackTex(makeWoodPlankTexture());
  const roofBlueTex = trackTex(makeRoofTileTexture('#2f5282', '#1d3454', 601));
  const roofRedTex = trackTex(makeRoofTileTexture('#8c2f34', '#5c1b20', 602));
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

  // Wspólne geometrie pomocnicze dla specyfiki tej mapy
  const mossPadGeo = trackGeo(new THREE.DodecahedronGeometry(0.5, 0));
  const torchCupGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.09, 0.18, 6));
  const gateBarGeo = trackGeo(new THREE.CylinderGeometry(0.08, 0.05, 1.0, 5));
  const logTrunkGeo = trackGeo(new THREE.CylinderGeometry(0.9, 1.04, 1.0, 8));
  logTrunkGeo.rotateZ(Math.PI / 2);
  const logEndGeo = trackGeo(new THREE.CylinderGeometry(0.84, 0.84, 0.06, 8));
  logEndGeo.rotateZ(Math.PI / 2);
  const logSnagGeo = trackGeo(new THREE.CylinderGeometry(0.06, 0.14, 0.85, 6));
  const stumpBodyGeo = trackGeo(new THREE.CylinderGeometry(0.88, 1.18, 1.0, 9));
  const stumpCutGeo = trackGeo(new THREE.CylinderGeometry(0.8, 0.8, 0.05, 9));

  // Zbieracze macierzy dla InstancedMesh
  const merlons = createMatrixCollector();
  const stakes = createMatrixCollector();

  // Miejsca pod kępy paproci i grzybki
  const fernSpots: Array<{ x: number; y: number; z: number; s: number; rotY: number }> = [];
  const mushroomSpots: Array<{ x: number; y: number; z: number; s: number; alt: boolean }> = [];

  const addFlame = (x: number, y: number, z: number, scale = 1.0, phase = 0) => {
    props.addFlame(x, y, z, {
      outerMat: matFlameOuter,
      innerMat: matFlameInner,
      scale,
      phase,
    });
  };

  const addTorchOnWall = (x: number, y: number, z: number, normalZ: number, phase: number) => {
    const holder = new THREE.Mesh(props.unitBoxGeo, matIron);
    holder.scale.set(0.14, 0.45, 0.14);
    holder.position.set(x, y, z);
    holder.rotation.x = normalZ * 0.28;
    const cup = new THREE.Mesh(torchCupGeo, matIron);
    cup.position.set(x, y + 0.24, z + normalZ * 0.07);
    group.add(holder, cup);
    addFlame(x, y + 0.3, z + normalZ * 0.07, 0.72, phase);
  };

  const addBrazier = (x: number, y: number, z: number, scale = 1.0, withLight = false, phase = 0) => {
    props.addBrazier(x, y, z, {
      plinthMat: matDarkStone,
      bowlMat: matIron,
      outerFlameMat: matFlameOuter,
      innerFlameMat: matFlameInner,
      scale,
      plinthRadiusScale: 0.88,
      plinthHeight: 0.75,
      bowlRadiusScale: 0.89,
      bowlHeight: 0.34,
      bowlYOffset: 0.85,
      flameYOffset: 0.96,
      flameScale: 1.05,
      phase,
      light: withLight
        ? { color: 0xff9b3d, intensity: 2.2, distance: 16, decay: 1.6, yOffset: 1.55 }
        : undefined,
    });
  };

  const addPennant = (
    x: number,
    y: number,
    z: number,
    poleH: number,
    mat: THREE.Material,
    phase: number,
    dir = 1
  ) => {
    props.addPennant(x, y, z, poleH, {
      poleMat: matLog,
      flagMat: mat,
      finialMat: matGold,
      poleRadius: 0.07,
      finialRadius: 0.11,
      flagWidth: 1.5,
      flagHeight: 0.52,
      flagOffsetFromTop: 0.32,
      dir,
      negBaseRotY: Math.PI * 0.15,
      amp: 0.24,
      phase,
    });
  };

  // ---------- 1. Kolorowy teren z vertex colors (bez szarych klifów) ----------
  const { positions } = map.terrain;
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

  const terrainMesh = new THREE.Mesh(createTerrainGeometry(tracker, map.terrain, colors), matTerrain);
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

  // ---------- 3. Namioty wioski goblinów i powalone kłody ----------
  const buildGoblinTent = (b: BoxBlock, tentIndex: number) => {
    props.buildGoblinTent(b, tentIndex, {
      baseY: map.getHeight(b.cx, b.cz),
      fabricMat: tentMats[tentIndex % tentMats.length],
      patchMat: tentMats[(tentIndex + 2) % tentMats.length],
      logMat: matLog,
      ropeMat: matRope,
      darkCanvasMat: matDarkCanvas,
      flagMat: tentIndex % 2 === 0 ? matGoblinFlag : matGoblinFlagAlt,
      guyStakes: true,
      flagBaseRotY: Math.PI * 0.25 * tentIndex,
      flagPhase: tentIndex * 1.4,
      palisade: {
        halfCount: 3,
        spacing: 0.76,
        tilt: 0.18,
        offsetZ: 0.75,
        altOffsetZ: 0.1,
        baseY: (wx, wz) => map.getHeight(wx, wz) - 0.1,
        heightFn: (s) => 2.0 + (Math.abs(s) % 2) * 0.42,
        pushStake: (wx, wy, wz, h, rotX, rotY, rotZ) =>
          stakes.push(wx, wy + h * 0.42, wz, 0.16, h, 0.16, rotX, rotY, rotZ),
      },
    });
  };

  // Powalone pnie wewnątrz lasu (pokrywają 1:1 collider BoxBlock)
  const buildFallenLog = (b: BoxBlock, idx: number) => {
    const g = new THREE.Group();
    g.position.set(b.cx, b.cy, b.cz);
    g.rotation.y = b.rotY ?? 0;

    const r = Math.min(b.sy, b.sz) * 0.52;
    const len = b.sx * 0.98;

    const trunk = new THREE.Mesh(logTrunkGeo, matLog);
    trunk.scale.set(len, r, r);
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    g.add(trunk);

    // Jasne ścięte/złamane czoła kłody
    for (const dir of [-1, 1]) {
      const cap = new THREE.Mesh(logEndGeo, matHeartwood);
      const yzScale = r * (dir > 0 ? 0.86 : 0.98);
      cap.position.x = dir * (len * 0.5 - 0.01);
      cap.scale.set(1, yzScale, yzScale);
      g.add(cap);
    }

    // Złamana boczna gałąź (sęk)
    const snagDir = idx % 2 === 0 ? 1 : -1;
    const snag = new THREE.Mesh(logSnagGeo, matLog);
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
        for (const sx of [-1, 1]) {
          const curb = new THREE.Mesh(props.unitBoxGeo, matStoneTrim);
          curb.scale.set(0.42, 0.24, b.sz);
          curb.position.set(b.cx + sx * (b.sx * 0.5 + 0.18), b.cy + 0.04, b.cz);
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
        const abut = new THREE.Mesh(props.unitBoxGeo, matDarkStone);
        abut.scale.set(b.sx + 0.6, 1.0, 1.4);
        abut.position.set(b.cx, b.cy - 0.55, b.cz + sz * (b.sz * 0.5 - 0.5));
        group.add(abut);
      }
      for (const sx of [-3.2, 0, 3.2]) {
        const beam = new THREE.Mesh(props.unitBoxGeo, matLog);
        beam.scale.set(0.48, 0.42, b.sz + 0.4);
        beam.position.set(b.cx + sx, b.cy - 0.36, b.cz);
        group.add(beam);
      }
      continue;
    }

    if (b.style === 'bridge_rail') {
      const railBase = new THREE.Mesh(props.unitBoxGeo, matDarkStone);
      railBase.scale.set(0.68, 0.38, b.sz);
      railBase.position.set(b.cx, b.cy - 0.42, b.cz);
      railBase.castShadow = true;
      group.add(railBase);

      const topRail = new THREE.Mesh(props.unitBoxGeo, matLog);
      topRail.scale.set(0.32, 0.18, b.sz - 0.2);
      topRail.position.set(b.cx, b.cy + 0.32, b.cz);
      topRail.castShadow = true;
      group.add(topRail);

      for (const pz of [-4.2, -1.4, 1.4, 4.2]) {
        const isEnd = Math.abs(pz) > 3.5;
        const postH = isEnd ? 1.55 : 0.95;
        const post = new THREE.Mesh(props.unitBoxGeo, isEnd ? matDarkStone : matLog);
        post.scale.set(0.44, postH, 0.44);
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
        merlons.push(b.cx, topY + 0.35, b.cz - 0.9, 1.3, 0.7, 1.0, 0, b.rotY ?? 0, 0);
        merlons.push(b.cx, topY + 0.35, b.cz + 0.9, 1.3, 0.7, 1.0, 0, b.rotY ?? 0, 0);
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
      const trim = new THREE.Mesh(props.unitBoxGeo, matStoneTrim);
      trim.scale.set(b.sx + 0.28, 0.42, b.sz + 0.28);
      trim.position.set(b.cx, topY - 0.18, b.cz);
      group.add(trim);

      if (b.sx >= b.sz) {
        const count = Math.max(2, Math.floor(b.sx / 2.2));
        for (let i = 0; i < count; i++) {
          const lx = count === 1 ? 0 : lerp(-b.sx * 0.5 + 0.9, b.sx * 0.5 - 0.9, i / (count - 1));
          merlons.pushPosScale(b.cx + lx, topY + 0.48, b.cz + faceDir * (b.sz * 0.5 - 0.28), 1.05, 0.92, 0.52);
        }
      } else {
        const count = Math.max(2, Math.floor(b.sz / 2.4));
        const outDir = b.cx > 0 ? 1 : -1;
        for (let i = 0; i < count; i++) {
          const lz = count === 1 ? 0 : lerp(-b.sz * 0.5 + 0.95, b.sz * 0.5 - 0.95, i / (count - 1));
          merlons.pushPosScale(b.cx + outDir * (b.sx * 0.5 - 0.28), topY + 0.48, b.cz + lz, 0.52, 0.92, 1.05);
        }
      }

      if (b.style === 'barbican') {
        const shieldFrame = new THREE.Mesh(props.unitBoxGeo, matGold);
        shieldFrame.scale.set(2.1, 2.35, 0.18);
        shieldFrame.position.set(b.cx, b.cy + 0.2, b.cz + faceDir * (b.sz * 0.5 + 0.08));
        const shieldCore = new THREE.Mesh(props.unitBoxGeo, bannerMat);
        shieldCore.scale.set(1.75, 2.0, 0.22);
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

      const crest = new THREE.Mesh(props.unitBoxGeo, matGold);
      crest.scale.set(kDepth + 0.15, 0.36, 0.42);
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

      const bigBanner = new THREE.Mesh(props.unitBoxGeo, bannerMat);
      bigBanner.scale.set(3.8, 7.6, 0.14);
      bigBanner.position.set(b.cx, topY - 4.4, b.cz + faceDir * (b.sz * 0.5 + 0.14));
      const bannerBar = new THREE.Mesh(props.unitBoxGeo, matGold);
      bannerBar.scale.set(4.4, 0.24, 0.26);
      bannerBar.position.set(b.cx, topY - 0.65, b.cz + faceDir * (b.sz * 0.5 + 0.18));
      group.add(bigBanner, bannerBar);

      for (const wx of [-5.2, 5.2]) {
        for (const wy of [-2.4, -5.6]) {
          const win = new THREE.Mesh(props.unitBoxGeo, matWindow);
          win.scale.set(1.3, 2.0, 0.18);
          win.position.set(b.cx + wx, topY + wy, b.cz + faceDir * (b.sz * 0.5 + 0.04));
          group.add(win);
        }
      }
    }
  }

  // ---------- 5. Wieże, podesty Królów i krąg przejęcia ----------
  for (const c of map.cylinders) {
    if (c.kind === 'capture_ring') {
      props.buildCaptureRingBase(c, { disc: matCaptureRing }, {
        segments: 40,
        hearth: {
          radius: 1.65,
          emberRadius: 1.15,
          height: 0.12,
          y: 0.05,
          hearthMat: matDarkStone,
          emberMat: matFlameOuter,
          segments: 12,
        },
      });

      for (let i = 0; i < 20; i++) {
        const a = (i / 20) * Math.PI * 2;
        const st = new THREE.Mesh(props.unitBoxGeo, i % 3 === 0 ? matDarkStone : matMossStone);
        st.scale.set(1.15, 0.18, 0.55);
        st.position.set(Math.cos(a) * (c.radius + 0.12), c.cy + 0.04, Math.sin(a) * (c.radius + 0.12));
        st.rotation.y = -a + Math.PI * 0.5;
        st.receiveShadow = true;
        group.add(st);
      }
      continue;
    }

    if (c.kind === 'dais') {
      props.buildKingDais(c, {
        base: matDarkStone,
        top: matStoneTrim,
        ring: c.team === 'blue' ? matBannerBlue : matBannerRed,
      });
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
      merlons.push(
        c.cx + Math.cos(a) * (c.radius + 0.2),
        topY + 0.8,
        c.cz + Math.sin(a) * (c.radius + 0.2),
        0.72,
        0.78,
        0.48,
        0,
        -a + Math.PI * 0.5,
        0
      );
    }

    const coneH = c.radius > 2.9 ? 4.8 : 4.2;
    const roof = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(c.radius + 0.78, coneH, 12)), roofMat);
    roof.position.set(c.cx, topY + 0.95 + coneH * 0.5, c.cz);
    roof.castShadow = true;
    group.add(roof);

    addPennant(c.cx, topY + 0.9 + coneH, c.cz, 2.4, bannerMat, c.cx * 0.2 + c.cz * 0.1, isBlue ? 1 : -1);

    const slit = new THREE.Mesh(props.unitBoxGeo, matArrowSlit);
    slit.scale.set(0.32, 1.45, 0.22);
    slit.position.set(c.cx, c.cy + 1.4, c.cz + faceDir * (c.radius + 0.04));
    group.add(slit);

    if (Math.abs(c.cx) < 15) {
      const hangBanner = new THREE.Mesh(props.unitBoxGeo, bannerMat);
      hangBanner.scale.set(1.4, 3.8, 0.1);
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
      const bar = new THREE.Mesh(gateBarGeo, matIron);
      bar.position.set(px, groundY + 7.45, gateZ + faceDir * 0.45);
      group.add(bar);
    }
    const crossbar = new THREE.Mesh(props.unitBoxGeo, matIron);
    crossbar.scale.set(16.0, 0.18, 0.2);
    crossbar.position.set(0, groundY + 7.72, gateZ + faceDir * 0.45);
    group.add(crossbar);

    for (let mx = -7.5; mx <= 7.5; mx += 2.5) {
      merlons.pushPosScale(mx, groundY + 9.65, gateZ + faceDir * 1.15, 1.0, 0.85, 0.45);
    }
    const gateShield = new THREE.Mesh(props.unitBoxGeo, bannerMat);
    gateShield.scale.set(2.1, 1.8, 0.22);
    gateShield.position.set(0, groundY + 8.5, gateZ + faceDir * 1.5);
    const gateTrim = new THREE.Mesh(props.unitBoxGeo, matGold);
    gateTrim.scale.set(2.4, 2.1, 0.18);
    gateTrim.position.set(0, groundY + 8.5, gateZ + faceDir * 1.46);
    group.add(gateTrim, gateShield);

    addBrazier(-8.5, groundY, gateZ + faceDir * 1.9, 0.95, false, isBlue ? 0.4 : 2.1);
    addBrazier(8.5, groundY, gateZ + faceDir * 1.9, 0.95, false, isBlue ? 1.8 : 0.9);
  }

  // ---------- 7. Dodatki w wiosce goblinów (poza kręgiem walki) ----------
  const addCampfire = (x: number, z: number, withPot: boolean, withLight: boolean, phase: number) => {
    props.addCampfire(x, map.getHeight(x, z), z, {
      stoneMat: matDarkStone,
      logMat: matLog,
      ironMat: matIron,
      outerFlameMat: matFlameOuter,
      innerFlameMat: matFlameInner,
      withPot,
      flameScale: 1.15,
      phase,
      light: withLight
        ? { color: 0xff8c2b, intensity: 3.0, distance: 18, decay: 1.5 }
        : undefined,
    });
  };

  addCampfire(-11.4, -11.4, true, true, 0.5);
  addCampfire(11.4, 11.4, false, true, 2.1);

  const cr1Y = map.getHeight(11.4, -11.8);
  props.addCrate(11.4, cr1Y, -11.8, 0.82, 0.4, matWood);
  props.addCrate(12.2, cr1Y, -11.1, 0.65, -0.3, matWood);
  props.addBarrel(10.8, cr1Y, -10.8, matLog, matIron);

  const cr2Y = map.getHeight(-11.6, 11.2);
  props.addBarrel(-11.6, cr2Y, 11.2, matLog, matIron);
  props.addBarrel(-12.3, cr2Y, 11.9, matLog, matIron);
  props.addCrate(-11.0, cr2Y, 12.1, 0.78, 0.65, matWood);

  const entryPosts: Array<[number, number, number]> = [
    [-5.8, -13.0, 0],
    [5.8, -13.0, 1],
    [-5.8, 13.0, 2],
    [5.8, 13.0, 3],
  ];
  for (const [px, pz, idx] of entryPosts) {
    const py = map.getHeight(px, pz);
    addPennant(px, py, pz, 3.8, idx % 2 === 0 ? matGoblinFlag : matGoblinFlagAlt, idx * 1.1, px > 0 ? -1 : 1);
    const arm = new THREE.Mesh(props.unitBoxGeo, matLog);
    arm.scale.set(0.65, 0.1, 0.1);
    arm.position.set(px + (px > 0 ? -0.3 : 0.3), py + 2.75, pz);
    group.add(arm);
    addFlame(px + (px > 0 ? -0.58 : 0.58), py + 2.45, pz, 0.48, idx * 0.8);
  }

  tracker.buildInstanced(props.unitBoxGeo, matStone, merlons.matrices, {
    castShadow: true,
    receiveShadow: true,
  });

  const stakeGeo = trackGeo(new THREE.CylinderGeometry(0.08, 1.0, 1.0, 5));
  tracker.buildInstanced(stakeGeo, matLog, stakes.matrices, {
    castShadow: true,
    receiveShadow: false,
  });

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

  // 8a. Sosny w środku lasu (wysoko uniesione korony pod kamerę TPP)
  if (interiorPines.length > 0) {
    const trunkM = createMatrixCollector();
    const cLowM = createMatrixCollector();
    const cMidM = createMatrixCollector();
    const cTopM = createMatrixCollector();
    const trunkCols: THREE.Color[] = [];
    const cLowCols: THREE.Color[] = [];
    const cMidCols: THREE.Color[] = [];
    const cTopCols: THREE.Color[] = [];

    interiorPines.forEach((t, i) => {
      const hVal = hash2D(t.x, t.z);
      const isAutumn = hVal > 0.89;

      trunkM.push(t.x, t.y + t.trunkHeight * 0.5 - 0.45, t.z, t.trunkRadius, t.trunkHeight + 0.9, t.trunkRadius, 0, t.rotY, 0);
      trunkCols.push(trunkColor.clone().offsetHSL(0, 0, (hVal - 0.5) * 0.08));

      const baseCol = isAutumn
        ? autumnPalette[i % autumnPalette.length]
        : pinePalette[i % pinePalette.length];

      const yBase = t.y + t.trunkHeight * 0.72;
      const ch = t.canopyHeight;

      cLowM.push(t.x, yBase + ch * 0.22, t.z, t.canopyRadius * 1.05, ch, t.canopyRadius * 1.05, 0, t.rotY, 0);
      cLowCols.push(baseCol.clone().multiplyScalar(0.84));

      cMidM.push(t.x, yBase + ch * 0.54, t.z, t.canopyRadius * 0.94, ch * 0.96, t.canopyRadius * 0.94, 0, t.rotY + 0.6, 0);
      cMidCols.push(baseCol.clone());

      cTopM.push(t.x, yBase + ch * 0.84, t.z, t.canopyRadius * 0.82, ch * 0.85, t.canopyRadius * 0.82, 0, t.rotY + 1.2, 0);
      cTopCols.push(baseCol.clone().multiplyScalar(1.16));
    });

    tracker.buildInstanced(trunkGeo, matTrunk, trunkM.matrices, { colors: trunkCols, castShadow: true, receiveShadow: true });
    tracker.buildInstanced(canopyLowGeo, matCanopy, cLowM.matrices, { colors: cLowCols, castShadow: true, receiveShadow: false });
    tracker.buildInstanced(canopyMidGeo, matCanopy, cMidM.matrices, { colors: cMidCols, castShadow: true, receiveShadow: false });
    tracker.buildInstanced(canopyTopGeo, matCanopy, cTopM.matrices, { colors: cTopCols, castShadow: false, receiveShadow: false });
  }

  // 8b. Świerki obrzeżne (gęste, 4-poziomowe korony sięgające prawie ziemi)
  if (rimPines.length > 0) {
    const rTrunkM = createMatrixCollector();
    const rT0M = createMatrixCollector();
    const rT1M = createMatrixCollector();
    const rT2M = createMatrixCollector();
    const rT3M = createMatrixCollector();
    const rTrunkCols: THREE.Color[] = [];
    const rT0Cols: THREE.Color[] = [];
    const rT1Cols: THREE.Color[] = [];
    const rT2Cols: THREE.Color[] = [];
    const rT3Cols: THREE.Color[] = [];

    rimPines.forEach((t, i) => {
      const hVal = hash2D(t.x, t.z);
      const deepOnHill = Math.abs(t.x) > 64 || Math.abs(t.z) > 82;
      const isAutumn = deepOnHill && hVal > 0.9;

      // Krótki ciemny pień schowany w dolnej koronie
      rTrunkM.push(
        t.x,
        t.y + t.trunkHeight * 0.25 - 0.5,
        t.z,
        t.trunkRadius * 1.15,
        t.trunkHeight * 0.65 + 1.0,
        t.trunkRadius * 1.15,
        0,
        t.rotY,
        0
      );
      rTrunkCols.push(trunkColor.clone().multiplyScalar(0.8));

      const baseCol = isAutumn
        ? autumnPalette[i % autumnPalette.length]
        : rimPinePalette[i % rimPinePalette.length];
      const ch = t.canopyHeight;
      const cr = t.canopyRadius;

      rT0M.push(t.x, t.y + ch * 0.24, t.z, cr * 1.28, ch * 0.72, cr * 1.28, 0, t.rotY, 0);
      rT0Cols.push(baseCol.clone().multiplyScalar(0.76));

      rT1M.push(t.x, t.y + ch * 0.48, t.z, cr * 1.12, ch * 0.85, cr * 1.12, 0, t.rotY + 0.45, 0);
      rT1Cols.push(baseCol.clone().multiplyScalar(0.9));

      rT2M.push(t.x, t.y + ch * 0.74, t.z, cr * 0.94, ch * 0.88, cr * 0.94, 0, t.rotY + 0.9, 0);
      rT2Cols.push(baseCol.clone().multiplyScalar(1.04));

      rT3M.push(t.x, t.y + ch * 0.98, t.z, cr * 0.72, ch * 0.82, cr * 0.72, 0, t.rotY + 1.35, 0);
      rT3Cols.push(baseCol.clone().multiplyScalar(1.18));
    });

    tracker.buildInstanced(trunkGeo, matTrunk, rTrunkM.matrices, { colors: rTrunkCols, castShadow: false, receiveShadow: false });
    tracker.buildInstanced(canopyLowGeo, matCanopy, rT0M.matrices, { colors: rT0Cols, castShadow: false, receiveShadow: true });
    tracker.buildInstanced(canopyLowGeo, matCanopy, rT1M.matrices, { colors: rT1Cols, castShadow: true, receiveShadow: false });
    tracker.buildInstanced(canopyMidGeo, matCanopy, rT2M.matrices, { colors: rT2Cols, castShadow: false, receiveShadow: false });
    tracker.buildInstanced(canopyTopGeo, matCanopy, rT3M.matrices, { colors: rT3Cols, castShadow: false, receiveShadow: false });
  }

  // 8c. Szerokie, omszałe pniaki wewnątrz lasu (z korzeniami i grzybkami)
  stumps.forEach((s, idx) => {
    const sg = new THREE.Group();
    sg.position.set(s.x, s.y - 0.14, s.z);
    sg.rotation.y = s.rotY;

    const r = s.trunkRadius;
    const h = s.trunkHeight + 0.14;
    const body = new THREE.Mesh(stumpBodyGeo, matLog);
    body.scale.set(r, h, r);
    body.position.y = h * 0.5;
    body.castShadow = true;
    body.receiveShadow = true;
    sg.add(body);

    const cutTop = new THREE.Mesh(stumpCutGeo, matHeartwood);
    cutTop.scale.set(r, 1, r);
    cutTop.position.y = h + 0.01;
    cutTop.receiveShadow = true;
    sg.add(cutTop);

    // Rozrośnięte korzenie u podstawy pniaka
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + 0.25;
      const root = new THREE.Mesh(props.unitBoxGeo, matLog);
      root.scale.set(r * 0.34, h * 0.42, r * 0.78);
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
  const perimLogM = createMatrixCollector();
  const perimMossM = createMatrixCollector();
  const perimLogCols: THREE.Color[] = [];
  const perimMossCols: THREE.Color[] = [];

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
    perimLogM.push(l.x, l.y, l.z, l.len, l.rad * 1.85, l.rad * 1.85, l.rotX, l.rotY, l.rotZ);
    perimLogCols.push(barkPalette[i % barkPalette.length]);

    perimMossM.push(l.x, l.y + l.rad * 0.72, l.z, l.len * 0.52, l.rad * 0.45, l.rad * 1.55, l.rotX, l.rotY, l.rotZ);
    perimMossCols.push(mossPalette[i % mossPalette.length]);
  });
  tracker.buildInstanced(perimLogGeo, matBark, perimLogM.matrices, {
    colors: perimLogCols,
    castShadow: true,
    receiveShadow: true,
  });
  tracker.buildInstanced(mossPadGeo, matMoss, perimMossM.matrices, {
    colors: perimMossCols,
    castShadow: false,
    receiveShadow: true,
  });

  // ---------- 10. Omszałe leśne głazy (tylko 7 sztuk, stonowana zieleń mchu) ----------
  if (map.boulders.length > 0) {
    const rockGeo = trackGeo(new THREE.DodecahedronGeometry(0.55, 0));
    const rockM = createMatrixCollector();
    const rockCols: THREE.Color[] = [];
    const rockColors = [new THREE.Color('#6d7a64'), new THREE.Color('#65725d'), new THREE.Color('#757e66')];
    map.boulders.forEach((b, i) => {
      rockM.push(b.x, b.y, b.z, b.sx, b.sy, b.sz, b.rotX, b.rotY, b.rotZ);
      rockCols.push(rockColors[i % rockColors.length]);
    });
    tracker.buildInstanced(rockGeo, matRock, rockM.matrices, {
      colors: rockCols,
      castShadow: true,
      receiveShadow: true,
    });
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
  const bushM = createMatrixCollector();
  const bushCols: THREE.Color[] = [];
  const bushPalette = [new THREE.Color('#3e6b2f'), new THREE.Color('#4c7a36'), new THREE.Color('#315728')];
  bushPositions.forEach((bp, i) => {
    bushM.push(bp.x, bp.y + bp.s * 0.24, bp.z, bp.s * 1.25, bp.s * 0.72, bp.s * 1.1, 0, decoRng() * Math.PI * 2, 0);
    bushCols.push(bushPalette[i % bushPalette.length]);
  });
  tracker.buildInstanced(bushGeo, matBush, bushM.matrices, {
    colors: bushCols,
    castShadow: false,
    receiveShadow: true,
  });

  if (fernSpots.length > 0) {
    const fernGeo = trackGeo(buildFernGeometry());
    const fernM = createMatrixCollector();
    const fernCols: THREE.Color[] = [];
    const fernPalette = [new THREE.Color('#4d7c30'), new THREE.Color('#3f6c28'), new THREE.Color('#5a8636')];
    fernSpots.forEach((fp, i) => {
      fernM.push(fp.x, fp.y + 0.02, fp.z, fp.s, fp.s, fp.s, 0, fp.rotY, 0);
      fernCols.push(fernPalette[i % fernPalette.length]);
    });
    tracker.buildInstanced(fernGeo, matFern, fernM.matrices, {
      colors: fernCols,
      castShadow: false,
      receiveShadow: false,
    });
  }

  // ---------- 12. Drobne leśne grzybki przy pniakach ----------
  if (mushroomSpots.length > 0) {
    const stemGeo = trackGeo(new THREE.CylinderGeometry(0.035, 0.048, 0.16, 5));
    const capGeo = trackGeo(new THREE.ConeGeometry(0.11, 0.09, 6));
    const stemM = createMatrixCollector();
    const capM = createMatrixCollector();
    const capCols: THREE.Color[] = [];
    const colRedCap = new THREE.Color('#b83e2e');
    const colAmberCap = new THREE.Color('#c28538');
    mushroomSpots.forEach((mp) => {
      stemM.pushPosScale(mp.x, mp.y + 0.07 * mp.s, mp.z, mp.s, mp.s, mp.s);
      capM.pushPosScale(mp.x, mp.y + 0.17 * mp.s, mp.z, mp.s, mp.s, mp.s);
      capCols.push(mp.alt ? colAmberCap : colRedCap);
    });
    tracker.buildInstanced(stemGeo, matMushroomStem, stemM.matrices, {
      castShadow: false,
      receiveShadow: false,
    });
    tracker.buildInstanced(capGeo, matMushroomCap, capM.matrices, {
      colors: capCols,
      castShadow: false,
      receiveShadow: false,
    });
  }

  return finalizeMapVisual(group, tracker, (time) => anim.update(time));
}