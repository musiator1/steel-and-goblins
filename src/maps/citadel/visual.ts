import * as THREE from 'three';
import type { BoxBlock, MapData } from '../types';
import type { MapVisual } from '../visualTypes';
import { clamp01, createSeededRng, hash2D, lerp, smoothstep } from '../shared/math';
import { makeRoofTileTexture, scaleBoxUVs, scaleCylinderSideUVs } from '../shared/textures';
import {
  createAnimRegistry,
  createMatrixCollector,
  createPropsKit,
  createResourceTracker,
  createTerrainGeometry,
  finalizeMapVisual,
} from '../shared/visualKit';
import { CITADEL_BASE_H, CITADEL_STAIRS, type StairDef } from './data';
import {
  makeBannerTexture,
  makeBasaltTrimTexture,
  makeCaptureSunTexture,
  makeCitadelGroundTexture,
  makeCourtyardTileTexture,
  makeSandstoneAshlarTexture,
} from './textures';

export function buildCitadelVisual(map: MapData): MapVisual {
  const group = new THREE.Group();
  const tracker = createResourceTracker(group);
  const anim = createAnimRegistry({
    flagFreq: 3.4,
    flameFreqA: 13.5,
    flameFreqB: 22.0,
    lightFreqA: 9.0,
    lightFreqB: 17.5,
  });
  const props = createPropsKit(group, tracker, anim);

  const { trackGeo, trackMat, trackTex } = tracker;

  // Tekstury
  const groundTex = trackTex(makeCitadelGroundTexture());
  const stoneTex = trackTex(makeSandstoneAshlarTexture());
  const basaltTex = trackTex(makeBasaltTrimTexture());
  const tileTex = trackTex(makeCourtyardTileTexture());
  const roofBlueTex = trackTex(makeRoofTileTexture('#274f8a', '#173157', 2101, { variant: 'rounded' }));
  const roofRedTex = trackTex(makeRoofTileTexture('#9e3430', '#5f1d1b', 2102, { variant: 'rounded' }));
  const roofNeutralTex = trackTex(makeRoofTileTexture('#b86f42', '#704124', 2103, { variant: 'rounded' }));
  const bannerBlueTex = trackTex(makeBannerTexture('#1f4fa3', '#d9b154'));
  const bannerRedTex = trackTex(makeBannerTexture('#a32727', '#d9b154'));
  const bannerNeutralTex = trackTex(makeBannerTexture('#c27d32', '#3a2b1d'));
  const sunRingTex = trackTex(makeCaptureSunTexture());

  // Materiały
  const matTerrain = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: groundTex,
      vertexColors: true,
      roughness: 0.94,
      metalness: 0.0,
    })
  );
  const matStone = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf2dfc0, map: stoneTex, roughness: 0.88, metalness: 0.03 })
  );
  const matStoneTrim = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xd9c29c, roughness: 0.84, metalness: 0.05 })
  );
  const matBasalt = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x564e46, map: basaltTex, roughness: 0.9, metalness: 0.08 })
  );
  const matTile = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xe6d2b0, map: tileTex, roughness: 0.9, metalness: 0.02 })
  );
  const matTerracotta = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xb97046, roughness: 0.88, metalness: 0.04 })
  );
  const matBronze = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x6b4f2b, roughness: 0.42, metalness: 0.72 })
  );
  const matGold = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xdcb252, roughness: 0.34, metalness: 0.78 })
  );
  const matRoofBlue = trackMat(
    new THREE.MeshStandardMaterial({ map: roofBlueTex, roughness: 0.76, metalness: 0.05 })
  );
  const matRoofRed = trackMat(
    new THREE.MeshStandardMaterial({ map: roofRedTex, roughness: 0.76, metalness: 0.05 })
  );
  const matRoofNeutral = trackMat(
    new THREE.MeshStandardMaterial({ map: roofNeutralTex, roughness: 0.78, metalness: 0.04 })
  );
  const matBannerBlue = trackMat(
    new THREE.MeshStandardMaterial({ map: bannerBlueTex, roughness: 0.76, side: THREE.DoubleSide })
  );
  const matBannerRed = trackMat(
    new THREE.MeshStandardMaterial({ map: bannerRedTex, roughness: 0.76, side: THREE.DoubleSide })
  );
  const matBannerNeutral = trackMat(
    new THREE.MeshStandardMaterial({ map: bannerNeutralTex, roughness: 0.78, side: THREE.DoubleSide })
  );
  const matWindow = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x241f1c,
      emissive: 0xffb85c,
      emissiveIntensity: 0.45,
      roughness: 0.38,
    })
  );
  const matFlameOuter = trackMat(
    new THREE.MeshBasicMaterial({ color: 0xff7b1a, transparent: true, opacity: 0.92 })
  );
  const matFlameInner = trackMat(new THREE.MeshBasicMaterial({ color: 0xffe47a }));
  const matCaptureRing = trackMat(
    new THREE.MeshStandardMaterial({ map: sunRingTex, roughness: 0.92, metalness: 0.04 })
  );
  const matCypress = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x3b5932, roughness: 0.92, metalness: 0.0 })
  );
  const matTrunk = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x5c422a, roughness: 0.95 })
  );

  // Wspólne geometrie dla ośmiokątnych wież obserwacyjnych
  const wtBeltGeo = trackGeo(new THREE.CylinderGeometry(2.58, 2.58, 0.22, 8));
  wtBeltGeo.rotateY(Math.PI / 8);
  const wtTopBeltGeo = trackGeo(new THREE.CylinderGeometry(2.64, 2.56, 0.24, 8));
  wtTopBeltGeo.rotateY(Math.PI / 8);
  const wtRimGeo = trackGeo(new THREE.CylinderGeometry(2.60, 2.52, 0.34, 8));
  wtRimGeo.rotateY(Math.PI / 8);
  const wtDeckFloorGeo = trackGeo(new THREE.CylinderGeometry(2.40, 2.40, 0.06, 8));
  wtDeckFloorGeo.rotateY(Math.PI / 8);
  const wtSlitFrameGeo = trackGeo(new THREE.BoxGeometry(0.44, 1.18, 0.22));
  const wtSlitGlowGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.86, 0.26));
  const wtTorchCupGeo = trackGeo(new THREE.CylinderGeometry(0.2, 0.1, 0.24, 6));
  const wtFlameGeo = trackGeo(new THREE.ConeGeometry(0.22, 0.72, 6));

  const merlons = createMatrixCollector();
  const animatedFlames: Array<{ mesh: THREE.Mesh; baseScaleY: number; phase: number }> = [];

  const addBrazier = (x: number, y: number, z: number, scale = 1.0, withLight = false, phase = 0) => {
    props.addBrazier(x, y, z, {
      plinthMat: matBasalt,
      bowlMat: matBronze,
      outerFlameMat: matFlameOuter,
      innerFlameMat: matFlameInner,
      scale,
      flameScale: 1.08,
      phase,
      light: withLight
        ? { color: 0xffaa4d, intensity: 2.4, distance: 18, decay: 1.5, yOffset: 1.65 }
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
      poleMat: matBronze,
      flagMat: mat,
      finialMat: matGold,
      poleRadius: 0.08,
      finialRadius: 0.14,
      flagWidth: 1.75,
      flagHeight: 0.58,
      flagOffsetFromTop: 0.38,
      dir,
      negBaseRotY: Math.PI * 0.12,
      amp: 0.22,
      phase,
    });
  };

  const teamMat = (team?: 'blue' | 'red' | 'neutral') =>
    team === 'blue' ? matBannerBlue : team === 'red' ? matBannerRed : matBannerNeutral;

  const teamRoofMat = (team?: 'blue' | 'red' | 'neutral') =>
    team === 'blue' ? matRoofBlue : team === 'red' ? matRoofRed : matRoofNeutral;

  // ---------- 1. Teren Cytadeli z ciepłym kolorowaniem wierzchołków ----------
  const { positions } = map.terrain;
  const vCount = positions.length / 3;
  const colors = new Float32Array(vCount * 3);
  const cTmp = new THREE.Color();
  const cSandMain = new THREE.Color('#c9ab7e');
  const cSandDark = new THREE.Color('#a4835c');
  const cCourtStone = new THREE.Color('#b6a58b');
  const cTerracottaFloor = new THREE.Color('#aa6c47');
  const cGalleryStone = new THREE.Color('#c3ae8b');
  const cCliffRock = new THREE.Color('#8e6847');

  for (let i = 0; i < vCount; i++) {
    const x = positions[i * 3];
    const y = positions[i * 3 + 1];
    const z = positions[i * 3 + 2];
    const ax = Math.abs(x);
    const az = Math.abs(z);
    const n = hash2D(x * 0.19, z * 0.19);

    cTmp.copy(cSandMain).lerp(cSandDark, clamp01(0.25 + n * 0.55));

    // Wewnętrzny bruk Cytadeli
    const innerCourt = (1 - smoothstep(18, 22, ax)) * (1 - smoothstep(15, 19, az));
    cTmp.lerp(cCourtStone, innerCourt * 0.72);

    // Pasy terakoty prowadzące z centrum na schody
    const nsAxis = (1 - smoothstep(4.2, 6.2, ax)) * (1 - smoothstep(37, 42, az));
    const ewAxis = (1 - smoothstep(3.8, 5.6, az)) * (1 - smoothstep(32, 36, ax));
    cTmp.lerp(cTerracottaFloor, Math.max(nsAxis, ewAxis) * 0.42);

    // Płyty bazowe i górne krużganki
    const elevated = smoothstep(2.6, 3.6, y) * (1 - smoothstep(51, 56, ax)) * (1 - smoothstep(66, 70, az));
    cTmp.lerp(cGalleryStone, elevated * 0.7);

    // Zewnętrzna kamienna skarpa poza murami
    const rim = smoothstep(4.8, 9.0, y);
    cTmp.lerp(cCliffRock, rim * 0.82);

    colors[i * 3] = cTmp.r;
    colors[i * 3 + 1] = cTmp.g;
    colors[i * 3 + 2] = cTmp.b;
  }

  const terrainMesh = new THREE.Mesh(createTerrainGeometry(tracker, map.terrain, colors), matTerrain);
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);

  // ---------- 2. Dekoracyjne pasy bruku i posadzki (bez wpływu na kolizje) ----------
  const addPavingSlab = (cx: number, y: number, cz: number, sx: number, sz: number, mat = matTile) => {
    const geo = trackGeo(new THREE.BoxGeometry(sx, 0.24, sz));
    scaleBoxUVs(geo, sx, 0.24, sz, 3.8);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(cx, y - 0.05, cz);
    mesh.receiveShadow = true;
    group.add(mesh);
  };

  for (const side of [-1, 1] as const) {
    // Chodnik łączący wyłom Cytadeli z głównymi schodami
    addPavingSlab(0, 0.02, side * 22.8, 12.6, 9.6);
    addPavingSlab(0, 0.04, side * 22.8, 3.2, 9.6, matTerracotta);
    // Posadzka na górnym dziedzińcu bazowym
    addPavingSlab(0, CITADEL_BASE_H + 0.02, side * 49.0, 26.0, 20.0);
    addPavingSlab(0, CITADEL_BASE_H + 0.04, side * 46.5, 4.0, 14.0, matTerracotta);
    // Górne krużganki (lewa i prawa strona)
    for (const sx of [-1, 1] as const) {
      addPavingSlab(sx * 41.8, CITADEL_BASE_H + 0.02, side * 32.0, 13.6, 64.0);
      // Świetliki / koksowniki przy szczycie głównych schodów (poza wieżami)
      addBrazier(sx * 6.8, CITADEL_BASE_H, side * 40.9, 1.05, true, sx + side * 3);
    }
  }

  // ---------- 3. Budowa wszystkich 8 kamiennych schodów ----------
  const addGrandStaircase = (s: StairDef, idx: number) => {
    const dx = s.endX - s.startX;
    const dz = s.endZ - s.startZ;
    const runLen = Math.hypot(dx, dz);
    const stepDepth = runLen / s.steps;
    const midX = (s.startX + s.endX) * 0.5;
    const midZ = (s.startZ + s.endZ) * 0.5;

    const stairGroup = new THREE.Group();
    stairGroup.position.set(midX, 0, midZ);
    stairGroup.rotation.y = Math.atan2(dx, dz);

    const trimMat = s.team === 'neutral' ? matGold : s.team === 'blue' ? matBannerBlue : matBannerRed;

    for (let i = 0; i < s.steps; i++) {
      const t1 = (i + 1) / s.steps;
      const topY = lerp(s.y0, s.y1, t1) + 0.08;
      const bottomY = s.y0 - 0.5;
      const stepH = topY - bottomY;
      const localZ = -runLen * 0.5 + (i + 0.5) * stepDepth;

      const treadGeo = trackGeo(new THREE.BoxGeometry(s.width, stepH, stepDepth + 0.08));
      scaleBoxUVs(treadGeo, s.width, stepH, stepDepth + 0.08, 3.2);
      const tread = new THREE.Mesh(treadGeo, i % 2 === 0 ? matTile : matStoneTrim);
      tread.position.set(0, bottomY + stepH * 0.5, localZ);
      tread.castShadow = true;
      tread.receiveShadow = true;
      stairGroup.add(tread);

      const nosing = new THREE.Mesh(props.unitBoxGeo, matBasalt);
      nosing.scale.set(s.width + 0.04, 0.08, 0.14);
      nosing.position.set(0, topY - 0.03, localZ - stepDepth * 0.5 + 0.04);
      nosing.receiveShadow = true;
      stairGroup.add(nosing);
    }

    if (s.isMain) {
      const slopeAngle = Math.atan2(s.y1 - s.y0, runLen);
      const runnerLen = Math.hypot(runLen, s.y1 - s.y0);
      const runner = new THREE.Mesh(props.unitBoxGeo, trimMat);
      runner.scale.set(2.6, 0.06, runnerLen);
      runner.position.set(0, (s.y0 + s.y1) * 0.5 + 0.14, 0);
      runner.rotation.x = -slopeAngle;
      runner.receiveShadow = true;
      stairGroup.add(runner);
    }

    const halfSpan = runLen * 0.5;
    for (const side of [-1, 1] as const) {
      const edgeX = side * (s.width * 0.5 + (s.isMain ? 0.8 : 0.7));
      const capW = s.isMain ? 1.85 : 1.65;
      const capLow = new THREE.Mesh(props.unitBoxGeo, matStoneTrim);
      capLow.scale.set(capW, 0.16, halfSpan + 0.2);
      capLow.position.set(edgeX, 2.58, -halfSpan * 0.5);
      capLow.castShadow = true;
      capLow.receiveShadow = true;

      const capHigh = new THREE.Mesh(props.unitBoxGeo, matStoneTrim);
      capHigh.scale.set(capW, 0.16, halfSpan + 0.2);
      capHigh.position.set(edgeX, 4.68, halfSpan * 0.5);
      capHigh.castShadow = true;
      capHigh.receiveShadow = true;
      stairGroup.add(capLow, capHigh);

      const worldX = midX + edgeX * Math.cos(stairGroup.rotation.y) + (-halfSpan + 0.65) * Math.sin(stairGroup.rotation.y);
      const worldZ = midZ - edgeX * Math.sin(stairGroup.rotation.y) + (-halfSpan + 0.65) * Math.cos(stairGroup.rotation.y);
      addBrazier(worldX, 2.66, worldZ, 0.72, false, idx * 1.7 + side);

      if (!s.isMain) {
        const tx = midX + edgeX * Math.cos(stairGroup.rotation.y) + (halfSpan - 0.65) * Math.sin(stairGroup.rotation.y);
        const tz = midZ - edgeX * Math.sin(stairGroup.rotation.y) + (halfSpan - 0.65) * Math.cos(stairGroup.rotation.y);
        addBrazier(tx, 4.76, tz, 0.78, idx === 2 && side === 1, idx * 2.1 - side);
      }
    }

    group.add(stairGroup);
  };

  CITADEL_STAIRS.forEach((s, idx) => addGrandStaircase(s, idx));

  // ---------- 4. Architektura z map.boxes (mury, barbikany, wieże z balistami, donżony, ruiny) ----------
  for (const b of map.boxes) {
    const topY = b.cy + b.sy * 0.5;
    const isKeep = b.kind === 'keep';
    const isRuin = b.kind === 'ruin';

    const geo = trackGeo(new THREE.BoxGeometry(b.sx, b.sy, b.sz));
    scaleBoxUVs(geo, b.sx, b.sy, b.sz, isKeep ? 4.8 : 4.2);
    const mesh = new THREE.Mesh(geo, b.style === 'parapet' ? matStoneTrim : matStone);
    mesh.position.set(b.cx, b.cy, b.cz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);

    if (!isRuin) {
      const plinth = new THREE.Mesh(props.unitBoxGeo, matBasalt);
      plinth.scale.set(b.sx + 0.28, 0.9, b.sz + 0.28);
      plinth.position.set(b.cx, b.cy - b.sy * 0.5 + 0.8, b.cz);
      plinth.receiveShadow = true;
      group.add(plinth);
    }

    if (b.kind === 'wall' && b.style === 'parapet') {
      const cap = new THREE.Mesh(props.unitBoxGeo, matStoneTrim);
      cap.scale.set(b.sx + 0.24, 0.16, b.sz + 0.24);
      cap.position.set(b.cx, topY + 0.06, b.cz);
      cap.receiveShadow = true;
      group.add(cap);
      continue;
    }

    if (b.kind === 'wall' && b.style === 'barbican') {
      const cap = new THREE.Mesh(props.unitBoxGeo, matBasalt);
      cap.scale.set(b.sx + 0.3, 0.22, b.sz + 0.3);
      cap.position.set(b.cx, topY + 0.08, b.cz);
      group.add(cap);
      const count = 4;
      for (let i = 0; i < count; i++) {
        const mx = b.cx - b.sx * 0.36 + (i / (count - 1)) * (b.sx * 0.72);
        merlons.push(mx, topY + 0.45, b.cz, 1.05, 0.65, b.sz + 0.1);
      }
      const faceDir = b.cz > 0 ? -1 : 1;
      const bCloth = new THREE.Mesh(props.unitBoxGeo, teamMat(b.team));
      bCloth.scale.set(2.2, 2.0, 0.12);
      bCloth.position.set(b.cx, topY - 1.35, b.cz + faceDir * (b.sz * 0.5 + 0.1));
      group.add(bCloth);
      continue;
    }

    if (b.kind === 'wall') {
      const alongX = b.sx >= b.sz;
      const cap = new THREE.Mesh(props.unitBoxGeo, matStoneTrim);
      cap.scale.set(b.sx + 0.36, 0.24, b.sz + 0.36);
      cap.position.set(b.cx, topY + 0.08, b.cz);
      group.add(cap);

      const span = alongX ? b.sx : b.sz;
      const spacing = 3.2;
      const count = Math.max(2, Math.floor((span - 1.6) / spacing));
      for (let i = 0; i < count; i++) {
        const offset = -span * 0.5 + 1.4 + (count === 1 ? 0 : (i / (count - 1)) * (span - 2.8));
        if (alongX) {
          merlons.push(b.cx + offset, topY + 0.55, b.cz, 1.45, 0.85, Math.min(1.1, b.sz * 0.55));
        } else {
          merlons.push(b.cx, topY + 0.55, b.cz + offset, Math.min(1.1, b.sx * 0.55), 0.85, 1.45);
        }
      }
      continue;
    }

    if (isRuin) {
      const cap = new THREE.Mesh(props.unitBoxGeo, matBasalt);
      cap.scale.set(b.sx + 0.36, 0.28, b.sz + 0.36);
      cap.position.set(b.cx, topY + 0.1, b.cz);
      cap.castShadow = true;
      group.add(cap);

      if (Math.abs(b.cx) < 15 && Math.abs(b.cz) < 15) {
        addBrazier(b.cx, topY + 0.24, b.cz, 0.9, false, b.cx + b.cz);
      } else if (b.sy > 4.0) {
        const faceDir = b.cz > 0 ? -1 : 1;
        addBrazier(b.cx, topY + 0.24, b.cz, 0.92, false, b.cx * 0.3);
        const banner = new THREE.Mesh(props.unitBoxGeo, teamMat(b.team));
        banner.scale.set(1.5, 3.2, 0.1);
        banner.position.set(b.cx, topY - 1.9, b.cz + faceDir * (b.sz * 0.5 + 0.1));
        group.add(banner);
      }
      continue;
    }

    if (isKeep) {
      const faceDir = b.cz > 0 ? -1 : 1;
      const rMat = teamRoofMat(b.team);
      const bMat = teamMat(b.team);

      for (const sx of [-1, 1] as const) {
        const tx = b.cx + sx * (b.sx * 0.5 - 0.15);
        const tz = b.cz + faceDir * (b.sz * 0.5 - 0.15);
        const turret = new THREE.Mesh(
          trackGeo(new THREE.CylinderGeometry(1.9, 2.05, b.sy + 3.4, 12)),
          matStone
        );
        turret.position.set(tx, b.cy + 1.7, tz);
        turret.castShadow = true;
        const dome = new THREE.Mesh(
          trackGeo(new THREE.SphereGeometry(2.15, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.58)),
          rMat
        );
        dome.position.set(tx, topY + 3.3, tz);
        const spire = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.45, 2.4, 8)), matGold);
        spire.position.set(tx, topY + 6.2, tz);
        group.add(turret, dome, spire);
      }

      const centerSpire = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(2.6, 3.0, 5.2, 8)),
        matStoneTrim
      );
      centerSpire.position.set(b.cx, topY + 2.6, b.cz);
      const centerDome = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(2.8, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.6)),
        rMat
      );
      centerDome.position.set(b.cx, topY + 5.1, b.cz);
      const crown = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.6, 3.0, 8)), matGold);
      crown.position.set(b.cx, topY + 8.9, b.cz);
      group.add(centerSpire, centerDome, crown);
      addPennant(b.cx, topY + 10.2, b.cz, 2.6, bMat, b.cz, -faceDir);

      const bigBanner = new THREE.Mesh(props.unitBoxGeo, bMat);
      bigBanner.scale.set(4.2, 8.2, 0.14);
      bigBanner.position.set(b.cx, topY - 4.6, b.cz + faceDir * (b.sz * 0.5 + 0.16));
      const bar = new THREE.Mesh(props.unitBoxGeo, matGold);
      bar.scale.set(4.8, 0.28, 0.28);
      bar.position.set(b.cx, topY - 0.55, b.cz + faceDir * (b.sz * 0.5 + 0.2));
      group.add(bigBanner, bar);

      for (const wx of [-5.8, 5.8]) {
        for (const wy of [-2.4, -6.0]) {
          const win = new THREE.Mesh(props.unitBoxGeo, matWindow);
          win.scale.set(1.4, 2.3, 0.2);
          win.position.set(b.cx + wx, topY + wy, b.cz + faceDir * (b.sz * 0.5 + 0.05));
          group.add(win);
        }
      }
    }
  }

  // ---------- 5. Wieże, podesty flag/Królów i słoneczny krąg przejęcia ----------
  for (const c of map.cylinders) {
    if (c.kind === 'capture_ring') {
      props.buildCaptureRingBase(c, { disc: matCaptureRing }, {
        segments: 48,
        hearth: {
          radius: 1.75,
          emberRadius: 1.15,
          height: 0.14,
          y: 0.07,
          hearthMat: matBasalt,
          emberMat: matFlameOuter,
          segments: 16,
        },
      });

      const rim = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(c.radius + 0.15, 0.2, 6, 48)),
        matBronze
      );
      rim.rotation.x = Math.PI / 2;
      rim.position.set(c.cx, c.cy + 0.05, c.cz);
      group.add(rim);

      const centerLight = new THREE.PointLight(0xff9c38, 2.0, 20, 1.5);
      centerLight.position.set(0, 1.4, 0);
      group.add(centerLight);
      anim.flickerLights.push({ light: centerLight, baseIntensity: 2.0, phase: 0.7 });
      continue;
    }

    if (c.kind === 'dais') {
      props.buildKingDais(
        c,
        { base: matBasalt, top: matStoneTrim, ring: teamMat(c.team) },
        {
          segments: 20,
          ringSegments: 36,
          baseRadiusPad: [0.55, 0.85],
          baseHeight: 0.36,
          baseYOffset: -0.12,
          topBottomPad: 0.18,
          ringInset: 0.16,
          ringTube: 0.12,
          ringYOffset: 0.03,
        }
      );
      continue;
    }

    const topY = c.cy + c.height * 0.5;
    const faceDir = c.cz > 0 ? -1 : 1;
    const rMat = teamRoofMat(c.team);
    const bMat = teamMat(c.team);

    const tGeo = trackGeo(new THREE.CylinderGeometry(c.radius, c.radius + 0.18, c.height, 14));
    scaleCylinderSideUVs(tGeo, c.radius, c.height, 4.4);
    const tower = new THREE.Mesh(tGeo, matStone);
    tower.position.set(c.cx, c.cy, c.cz);
    tower.castShadow = true;
    tower.receiveShadow = true;
    group.add(tower);

    const collar = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(c.radius + 0.42, c.radius + 0.22, 0.9, 14)),
      matBasalt
    );
    collar.position.set(c.cx, topY - 0.25, c.cz);
    collar.castShadow = true;
    group.add(collar);

    const dome = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(c.radius + 0.25, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55)),
      rMat
    );
    dome.position.set(c.cx, topY + 0.15, c.cz);
    dome.castShadow = true;
    group.add(dome);

    const finial = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.32, 1.4, 7)), matGold);
    finial.position.set(c.cx, topY + c.radius + 0.65, c.cz);
    group.add(finial);

    addPennant(c.cx, topY + c.radius + 0.9, c.cz, 2.2, bMat, c.cx * 0.25 + c.cz * 0.12, -faceDir);

    const flag = new THREE.Mesh(props.unitBoxGeo, bMat);
    flag.scale.set(1.4, 3.6, 0.12);
    flag.position.set(c.cx, topY - 3.2, c.cz + faceDir * (c.radius + 0.14));
    group.add(flag);
  }

  // ---------- 6. InstancedMesh blanków zamkowych (merlonów) ----------
  tracker.buildInstanced(props.unitBoxGeo, matStoneTrim, merlons.matrices, {
    castShadow: true,
    receiveShadow: true,
  });

  // ---------- 7. Kolumnada zewnętrzna na krużgankach i dekoracyjne cyprysy za murami ----------
  for (const sx of [-1, 1] as const) {
    for (let z = -54; z <= 54; z += 18) {
      const p = new THREE.Mesh(props.unitBoxGeo, matStoneTrim);
      p.scale.set(1.2, 6.2, 1.2);
      p.position.set(sx * 48.2, CITADEL_BASE_H + 3.1, z);
      p.castShadow = true;
      p.receiveShadow = true;
      group.add(p);
    }
  }

  const rng = createSeededRng(map.seed + 515);
  const trunkMatrices = createMatrixCollector();
  const foliageMatrices = createMatrixCollector();
  for (let i = 0; i < 34; i++) {
    const side = i % 2 === 0 ? 1 : -1;
    const x = side * (56 + rng() * 14);
    const z = (rng() * 2 - 1) * 72;
    const y = map.getHeight(x, z);
    const s = 0.9 + rng() * 0.65;
    const rotY = rng() * Math.PI * 2;
    trunkMatrices.push(x, y + 1.1 * s, z, s, s, s, 0, rotY, 0);
    foliageMatrices.push(x, y + 5.6 * s, z, s * 0.9, s * 1.1, s * 0.9, 0, rotY, 0);
  }
  const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.28, 0.36, 2.2, 6));
  const foliageGeo = trackGeo(new THREE.ConeGeometry(1.3, 8.6, 8));
  tracker.buildInstanced(trunkGeo, matTrunk, trunkMatrices.matrices, {
    castShadow: false,
    receiveShadow: false,
  });
  tracker.buildInstanced(foliageGeo, matCypress, foliageMatrices.matrices, {
    castShadow: true,
    receiveShadow: false,
  });

  for (const bl of map.ballistas ?? []) {
    const plat = new THREE.Mesh(props.unitBoxGeo, matStoneTrim);
    plat.scale.set(3.2, 0.22, 3.2);
    plat.position.set(bl.x, bl.y - 0.08, bl.z);
    plat.receiveShadow = true;
    plat.castShadow = true;
    group.add(plat);

    const trim = new THREE.Mesh(props.unitBoxGeo, matBasalt);
    trim.scale.set(3.4, 0.12, 3.4);
    trim.position.set(bl.x, bl.y - 0.22, bl.z);
    group.add(trim);
  }

  return finalizeMapVisual(group, tracker, (time) => {
  anim.update(time);
  for (const fl of animatedFlames) {
    const flick =
      0.86 + Math.sin(time * 13.5 + fl.phase) * 0.14 + Math.cos(time * 22.0 + fl.phase) * 0.08;
    fl.mesh.scale.y = fl.baseScaleY * flick;
  }
});
}