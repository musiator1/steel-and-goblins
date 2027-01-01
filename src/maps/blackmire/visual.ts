import * as THREE from 'three';
import type { BoxBlock, MapData } from '../types';
import type { MapVisual } from '../visualTypes';
import { clamp01, createSeededRng, distToSegment, hash2D, smoothstep } from '../shared/math';
import { scaleBoxUVs, scaleCylinderSideUVs } from '../shared/textures';
import {
  createAnimRegistry,
  createMatrixCollector,
  createPropsKit,
  createResourceTracker,
  createTerrainGeometry,
  finalizeMapVisual,
} from '../shared/visualKit';
import {
  BOARDWALK_LINKS,
  CAMP_FLOOR_Y,
  ENTRY_GATES,
  SHRINE_ISLETS,
  TENT_DECK_Y,
  WATCHTOWER_ISLETS,
} from './data';
import {
  makeFabricTexture,
  makeMarshGroundTexture,
  makeMossStoneTexture,
  makeRoofSlateTexture,
  makeSwampRingTexture,
  makeWaterRippleTexture,
  makeWeatheredPlankTexture,
} from './textures';

export function buildBlackmireVisual(map: MapData): MapVisual {
  const group = new THREE.Group();
  const tracker = createResourceTracker(group);
  const anim = createAnimRegistry();
  const props = createPropsKit(group, tracker, anim);

  const { trackGeo, trackMat, trackTex } = tracker;

  // --- Textures ---
  const groundTex = trackTex(makeMarshGroundTexture());
  const stoneTex = trackTex(makeMossStoneTexture());
  const plankTex = trackTex(makeWeatheredPlankTexture());
  const waterTex = trackTex(makeWaterRippleTexture());
  const ringTex = trackTex(makeSwampRingTexture());
  const roofBlueTex = trackTex(makeRoofSlateTexture('#3b7ac4', '#1d3c66', 1501));
  const roofRedTex = trackTex(makeRoofSlateTexture('#c94040', '#631d20', 1502));

  const tentTexList = [
    trackTex(makeFabricTexture('#3e5936', '#24361f', 1701)),
    trackTex(makeFabricTexture('#6b4831', '#422818', 1702)),
    trackTex(makeFabricTexture('#7d6938', '#4f401f', 1703)),
    trackTex(makeFabricTexture('#354a3c', '#1e2c22', 1704)),
  ];

  // --- Materials ---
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
    new THREE.MeshStandardMaterial({ color: 0xcfd4c8, map: stoneTex, roughness: 0.9, metalness: 0.04 })
  );
  const matDarkStone = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x4f5652, roughness: 0.94, metalness: 0.04 })
  );
  const matRuin = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xa0aa98, map: stoneTex, roughness: 0.93, metalness: 0.02 })
  );
  const matCliff = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x3b4d49, map: stoneTex, roughness: 0.96, metalness: 0.02 })
  );
  const matPlank = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xd0ba9d, map: plankTex, roughness: 0.92 })
  );
  const matTimber = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x4a3624, roughness: 0.96 })
  );
  const matMoss = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x4b6e49, roughness: 0.95 })
  );
  const matRope = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x9c8862, roughness: 0.95 })
  );
  const matDarkCanvas = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x161410, roughness: 0.98 })
  );
  const matIron = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x262f33, roughness: 0.48, metalness: 0.72 })
  );
  const matGold = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xd2ac56, roughness: 0.36, metalness: 0.74 })
  );
  const matRoofBlue = trackMat(new THREE.MeshStandardMaterial({ map: roofBlueTex, roughness: 0.8 }));
  const matRoofRed = trackMat(new THREE.MeshStandardMaterial({ map: roofRedTex, roughness: 0.8 }));
  const matBannerBlue = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.72, side: THREE.DoubleSide })
  );
  const matBannerRed = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.72, side: THREE.DoubleSide })
  );
  const matGoblinFlag = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xa24e2b, roughness: 0.86, side: THREE.DoubleSide })
  );
  const matGoblinFlagAlt = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x487638, roughness: 0.86, side: THREE.DoubleSide })
  );
  const matRing = trackMat(new THREE.MeshStandardMaterial({ map: ringTex, roughness: 0.92 }));
  const matGlowRing = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x5eead4,
      transparent: true,
      opacity: 0.46,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const matWater = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x168077,
      map: waterTex,
      emissive: 0x0c4c47,
      emissiveIntensity: 0.48,
      transparent: true,
      opacity: 0.74,
      roughness: 0.16,
      metalness: 0.15,
    })
  );
  const matMudBubble = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x3d2e20, roughness: 0.25, metalness: 0.12 })
  );
  const matFlameCyan = trackMat(new THREE.MeshBasicMaterial({ color: 0x5eead4 }));
  const matFlameAmber = trackMat(new THREE.MeshBasicMaterial({ color: 0xffc65c }));
  const matFlameCore = trackMat(new THREE.MeshBasicMaterial({ color: 0xffe8a3 }));
  const matWindowGlow = trackMat(new THREE.MeshBasicMaterial({ color: 0xffcf70 }));
  const tentMats = tentTexList.map((tex) =>
    trackMat(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, side: THREE.DoubleSide }))
  );

  const waterY = map.waterHazard?.surfaceY ?? 0.0;
  const swamps = map.swamps ?? [];

  // --- Shared custom geometries (prevent duplicate allocations inside loops) ---
  const flameGeo = trackGeo(new THREE.ConeGeometry(0.24, 0.78, 6));
  const flameInnerGeo = trackGeo(new THREE.ConeGeometry(0.13, 0.45, 5));
  const brazierBaseGeo = trackGeo(new THREE.CylinderGeometry(0.36, 0.48, 0.95, 8));
  const torchCupGeo = trackGeo(new THREE.CylinderGeometry(0.2, 0.1, 0.24, 6));
  const flagClothGeo = trackGeo(new THREE.BoxGeometry(1.9, 0.96, 0.06));
  flagClothGeo.translate(0.95, 0, 0);
  const poleGeo = trackGeo(new THREE.CylinderGeometry(0.06, 0.075, 4.4, 6));
  const pennantPoleGeo = trackGeo(new THREE.CylinderGeometry(0.05, 0.065, 1.0, 6));
  const pennantGeo = trackGeo(new THREE.PlaneGeometry(1.2, 0.44));
  pennantGeo.translate(0.6, 0, 0);

  const tentStiltGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.24, 2.35, 7));
  const tentCornerPoleGeo = trackGeo(new THREE.CylinderGeometry(0.08, 0.1, 1.55, 6));
  const tentRidgeBeamGeo = trackGeo(new THREE.CylinderGeometry(0.065, 0.065, 1.0, 6));
  tentRidgeBeamGeo.rotateX(Math.PI / 2);
  const tentCrossPoleGeo = trackGeo(new THREE.CylinderGeometry(0.055, 0.065, 1.35, 5));
  const tentDoorPostGeo = trackGeo(new THREE.CylinderGeometry(0.075, 0.085, 1.82, 6));
  const tentRopeGeo = trackGeo(new THREE.CylinderGeometry(0.015, 0.015, 1.18, 4));
  const tentMiniPoleGeo = trackGeo(new THREE.CylinderGeometry(0.035, 0.04, 1.25, 5));
  const tentFlagGeo = trackGeo(new THREE.PlaneGeometry(0.95, 0.38));
  tentFlagGeo.translate(0.475, 0, 0);

  const gatePostGeo = trackGeo(new THREE.CylinderGeometry(0.22, 0.34, 8.3, 7));
  const gateCrossGeo = trackGeo(new THREE.CylinderGeometry(0.2, 0.22, 1.0, 7));

  const wtRubbleGeo = trackGeo(new THREE.DodecahedronGeometry(0.42, 0));
  const wtPilingGeo = trackGeo(new THREE.CylinderGeometry(0.14, 0.2, 2.7, 6));
  const wtSlitFrameGeo = trackGeo(new THREE.BoxGeometry(0.44, 1.18, 0.22));
  const wtSlitGlowGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.86, 0.26));
  const wtVineGeo = trackGeo(new THREE.BoxGeometry(0.26, 1.0, 0.07));
  const wtBeltGeo = trackGeo(new THREE.CylinderGeometry(2.58, 2.58, 0.22, 8));
  wtBeltGeo.rotateY(Math.PI / 8);
  const wtTopBeltGeo = trackGeo(new THREE.CylinderGeometry(2.64, 2.56, 0.24, 8));
  wtTopBeltGeo.rotateY(Math.PI / 8);
  const wtRimGeo = trackGeo(new THREE.CylinderGeometry(2.60, 2.52, 0.34, 8));
  wtRimGeo.rotateY(Math.PI / 8);
  const wtDeckFloorGeo = trackGeo(new THREE.CylinderGeometry(2.40, 2.40, 0.06, 8));
  wtDeckFloorGeo.rotateY(Math.PI / 8);

  // --- Animated & instanced collectors ---
  const animatedFlames: Array<{ mesh: THREE.Mesh; baseScaleY: number; phase: number }> = [];
  const animatedFlags: Array<{ mesh: THREE.Object3D; baseRotY: number; phase: number; amp: number }> = [];
  const mudBubbles: Array<{ mesh: THREE.Mesh; baseScale: number; phase: number }> = [];
  const merlons = createMatrixCollector();
  const stakes = createMatrixCollector();
  let captureRingMesh: THREE.Mesh | null = null;

  // --- 1. Terrain with lagoon bed, mud pits, village dirt, moss & cliff vertex colors ---
  const pos = map.terrain.positions;
  const vCount = pos.length / 3;
  const colors = new Float32Array(vCount * 3);

  const cBed = new THREE.Color('#0f3a38');
  const cShore = new THREE.Color('#426146');
  const cMud = new THREE.Color('#3a2c20');
  const cGrass = new THREE.Color('#547a4e');
  const cCampDirt = new THREE.Color('#6e5c45');
  const cPath = new THREE.Color('#8e8268');
  const cFort = new THREE.Color('#9a9586');
  const cCliff = new THREE.Color('#3e504e');
  const cTmp = new THREE.Color();

  for (let i = 0; i < vCount; i++) {
    const x = pos[i * 3];
    const y = pos[i * 3 + 1];
    const z = pos[i * 3 + 2];
    const n = hash2D(x * 0.11, z * 0.11);

    if (y < waterY - 0.05) {
      cTmp.copy(cBed);
    } else if (y < waterY + 0.18) {
      cTmp.copy(cBed).lerp(cShore, smoothstep(waterY - 0.05, waterY + 0.18, y));
    } else if (y < 0.85) {
      cTmp.copy(cShore).lerp(cGrass, smoothstep(0.18, 0.45, y));
      if (y > 0.48) {
        cTmp.lerp(cPath, smoothstep(0.48, 0.68, y) * 0.62);
      }
    } else if (y < 1.95) {
      cTmp.copy(cGrass).lerp(cFort, smoothstep(0.95, 1.6, y) * 0.72);
    } else {
      cTmp.copy(cFort).lerp(cCliff, smoothstep(2.1, 5.2, y));
    }

    // Packed damp earth inside the goblin village island
    const dCamp = Math.hypot(x, z);
    if (dCamp < 15.2) {
      cTmp.lerp(cCampDirt, (1 - smoothstep(9.5, 15.2, dCamp)) * 0.72);
    }

    // Dark peat-mud slow zones
    for (const sw of swamps) {
      const d = Math.hypot((x - sw.x) / sw.rx, (z - sw.z) / sw.rz);
      if (d < 1.18) {
        cTmp.lerp(cMud, (1 - smoothstep(0.55, 1.18, d)) * 0.92);
      }
    }

    const lum = 0.92 + n * 0.16;
    colors[i * 3] = clamp01(cTmp.r * lum);
    colors[i * 3 + 1] = clamp01(cTmp.g * lum);
    colors[i * 3 + 2] = clamp01(cTmp.b * lum);
  }

  const terrainMesh = new THREE.Mesh(createTerrainGeometry(tracker, map.terrain, colors), matTerrain);
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);

  // --- 2. Animated turquoise lagoon water sheet ---
  const waterGeo = trackGeo(new THREE.PlaneGeometry(168, 176, 1, 1));
  waterGeo.rotateX(-Math.PI / 2);
  const waterPlane = new THREE.Mesh(waterGeo, matWater);
  waterPlane.position.set(0, waterY, 0);
  waterPlane.receiveShadow = true;
  group.add(waterPlane);

  // --- 3. Local flame / brazier / banner helpers (preserves Blackmire sizes & cyan flames) ---
  const addFlame = (x: number, y: number, z: number, color: 'cyan' | 'amber', scale = 1.0, phase = 0) => {
    const outer = new THREE.Mesh(flameGeo, color === 'cyan' ? matFlameCyan : matFlameAmber);
    outer.position.set(x, y + 0.36 * scale, z);
    outer.scale.setScalar(scale);
    group.add(outer);
    animatedFlames.push({ mesh: outer, baseScaleY: scale, phase });

    if (color === 'amber') {
      const inner = new THREE.Mesh(flameInnerGeo, matFlameCore);
      inner.position.set(x, y + 0.25 * scale, z);
      inner.scale.setScalar(scale);
      group.add(inner);
      animatedFlames.push({ mesh: inner, baseScaleY: scale * 1.05, phase: phase + 1.2 });
    }
  };

  const addBrazier = (x: number, y: number, z: number, color: 'cyan' | 'amber', phase = 0) => {
    const stand = new THREE.Mesh(brazierBaseGeo, matIron);
    stand.position.set(x, y + 0.47, z);
    stand.castShadow = true;
    group.add(stand);
    addFlame(x, y + 0.94, z, color, 0.95, phase);
  };

  const addBanner = (x: number, y: number, z: number, team: 'blue' | 'red', phase: number) => {
    const pole = new THREE.Mesh(poleGeo, matTimber);
    pole.position.set(x, y + 2.2, z);
    const pivot = new THREE.Group();
    pivot.position.set(x, y + 3.85, z);
    const cloth = new THREE.Mesh(flagClothGeo, team === 'blue' ? matBannerBlue : matBannerRed);
    pivot.add(cloth);
    group.add(pole, pivot);
    animatedFlags.push({ mesh: pivot, baseRotY: team === 'blue' ? 0.5 : Math.PI + 0.5, phase, amp: 0.22 });
  };

  const addGoblinPennant = (x: number, y: number, z: number, poleH: number, alt: boolean, phase: number, dir = 1) => {
    const pole = new THREE.Mesh(pennantPoleGeo, matTimber);
    pole.scale.set(1, poleH, 1);
    pole.position.set(x, y + poleH * 0.5, z);
    const pivot = new THREE.Group();
    pivot.position.set(x, y + poleH - 0.3, z);
    const cloth = new THREE.Mesh(pennantGeo, alt ? matGoblinFlagAlt : matGoblinFlag);
    cloth.rotation.y = dir > 0 ? 0 : Math.PI;
    pivot.add(cloth);
    group.add(pole, pivot);
    animatedFlags.push({ mesh: pivot, baseRotY: dir > 0 ? 0 : Math.PI * 0.2, phase, amp: 0.3 });
  };

  // --- 4. Swamp Goblin Stilt-Tents + Palisade Screens ---
  const buildSwampGoblinTent = (b: BoxBlock, idx: number) => {
    const g = new THREE.Group();
    g.position.set(b.cx, TENT_DECK_Y, b.cz);
    g.rotation.y = b.rotY ?? 0;

    const halfW = b.sx * 0.5;
    const halfD = b.sz * 0.5;
    const wallH = 1.15;
    const roofPeak = 2.4;
    const eaveX = 0.32;
    const eaveZ = 0.42;
    const fabricMat = tentMats[idx % tentMats.length];
    const patchMat = tentMats[(idx + 2) % tentMats.length];

    // Timber plank stilt-deck sitting cleanly over shallow marsh water
    const deckGeo = trackGeo(new THREE.BoxGeometry(b.sx + 0.9, 0.24, b.sz + 1.15));
    scaleBoxUVs(deckGeo, b.sx + 0.9, 0.24, b.sz + 1.15, 2.8);
    const deck = new THREE.Mesh(deckGeo, matPlank);
    deck.position.set(0, -0.06, 0.12);
    deck.castShadow = true;
    deck.receiveShadow = true;
    g.add(deck);

    // 4 heavy timber pilings driven straight down into the lagoon bed
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const stilt = new THREE.Mesh(tentStiltGeo, matTimber);
        stilt.position.set(sx * (halfW + 0.2), -1.18, sz * (halfD + 0.28));
        stilt.castShadow = true;
        g.add(stilt);
      }
    }

    // Main canvas tent body
    const baseWall = new THREE.Mesh(props.unitBoxGeo, fabricMat);
    baseWall.scale.set(b.sx - 0.14, wallH, b.sz - 0.14);
    baseWall.position.y = wallH * 0.5 + 0.04;
    baseWall.castShadow = true;
    baseWall.receiveShadow = true;
    g.add(baseWall);

    // Corner support poles
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const p = new THREE.Mesh(tentCornerPoleGeo, matTimber);
        p.position.set(sx * (halfW - 0.08), (wallH + 0.24) * 0.5, sz * (halfD - 0.08));
        g.add(p);
      }
    }

    // Sagging pitched tarp roof with weathered patch
    const roofShape = new THREE.Shape();
    roofShape.moveTo(-(halfW + eaveX), 0);
    roofShape.quadraticCurveTo(-halfW * 0.42, roofPeak * 0.36, 0, roofPeak);
    roofShape.quadraticCurveTo(halfW * 0.42, roofPeak * 0.36, halfW + eaveX, 0);
    roofShape.closePath();

    const roofDepth = b.sz + eaveZ * 2;
    const roofGeo = trackGeo(new THREE.ExtrudeGeometry(roofShape, { depth: roofDepth, bevelEnabled: false }));
    roofGeo.translate(0, 0, -roofDepth * 0.5);
    const roofMesh = new THREE.Mesh(roofGeo, fabricMat);
    roofMesh.position.y = wallH - 0.04;
    roofMesh.castShadow = true;
    roofMesh.receiveShadow = true;
    g.add(roofMesh);

    const patchSlope = Math.atan2(roofPeak, halfW + eaveX) * 0.85;
    const patch = new THREE.Mesh(props.unitBoxGeo, patchMat);
    patch.scale.set(0.95, 0.05, 0.8);
    const sideSign = idx % 2 === 0 ? -1 : 1;
    patch.position.set(sideSign * 1.15, wallH + roofPeak * 0.4, -0.35);
    patch.rotation.z = sideSign * -patchSlope;
    g.add(patch);

    // Ridge beam & crossed tribal poles at front/rear gable peaks
    const ridgeBeam = new THREE.Mesh(tentRidgeBeamGeo, matTimber);
    ridgeBeam.scale.set(1, 1, roofDepth + 0.65);
    ridgeBeam.position.set(0, wallH + roofPeak - 0.1, 0);
    g.add(ridgeBeam);

    for (const endZ of [-1, 1]) {
      for (const tilt of [-1, 1]) {
        const crossPole = new THREE.Mesh(tentCrossPoleGeo, matTimber);
        crossPole.position.set(tilt * 0.24, wallH + roofPeak + 0.12, endZ * (halfD + eaveZ - 0.02));
        crossPole.rotation.z = tilt * 0.44;
        g.add(crossPole);
      }
    }

    // Recessed dark entrance facing +Z (into central capture ring)
    const doorW = 1.65;
    const doorH = 1.6;
    const door = new THREE.Mesh(props.unitBoxGeo, matDarkCanvas);
    door.scale.set(doorW, doorH, 0.14);
    door.position.set(0, doorH * 0.5 + 0.04, halfD - 0.04);
    const lintel = new THREE.Mesh(props.unitBoxGeo, matTimber);
    lintel.scale.set(doorW + 0.46, 0.14, 0.26);
    lintel.position.set(0, doorH + 0.08, halfD + 0.04);
    g.add(door, lintel);

    for (const sx of [-1, 1]) {
      const post = new THREE.Mesh(tentDoorPostGeo, matTimber);
      post.position.set(sx * (doorW * 0.5 + 0.12), doorH * 0.5 + 0.04, halfD + 0.06);
      const flap = new THREE.Mesh(props.unitBoxGeo, patchMat);
      flap.scale.set(0.54, doorH * 0.88, 0.08);
      flap.position.set(sx * (doorW * 0.5 + 0.05), doorH * 0.5, halfD + 0.1);
      flap.rotation.z = sx * -0.18;
      g.add(post, flap);
    }

    // Hanging cyan witchlight charm beside the doorway
    const charmLantern = new THREE.Mesh(props.unitBoxGeo, matFlameCyan);
    charmLantern.scale.set(0.24, 0.34, 0.24);
    charmLantern.position.set(doorW * 0.5 + 0.42, 1.48, halfD + 0.25);
    g.add(charmLantern);

    // Guy ropes anchored to the stilt deck corners
    for (const sx of [-1, 1]) {
      const rope = new THREE.Mesh(tentRopeGeo, matRope);
      rope.position.set(sx * (halfW + 0.32), 0.65, 0.2);
      rope.rotation.z = sx * 0.42;
      g.add(rope);
    }

    // Tattered goblin roof flag
    const flagTopY = wallH + roofPeak;
    const miniPole = new THREE.Mesh(tentMiniPoleGeo, matTimber);
    miniPole.position.set(0, flagTopY + 0.52, 0.22);
    const pivot = new THREE.Group();
    pivot.position.set(0, flagTopY + 0.96, 0.22);
    const fMesh = new THREE.Mesh(tentFlagGeo, idx % 2 === 0 ? matGoblinFlag : matGoblinFlagAlt);
    pivot.add(fMesh);
    g.add(miniPole, pivot);
    animatedFlags.push({ mesh: pivot, baseRotY: idx * 0.9, phase: idx * 1.3, amp: 0.32 });

    group.add(g);

    // Tall curved jagged palisade screen behind the tent to break sightlines into the swamp
    const rot = b.rotY ?? 0;
    const sinR = Math.sin(rot);
    const cosR = Math.cos(rot);
    for (let s = -4; s <= 4; s++) {
      const lx = s * 0.78;
      const lz = -(halfD + 0.95) - Math.abs(s) * 0.14;
      const wx = b.cx + lx * cosR + lz * sinR;
      const wz = b.cz - lx * sinR + lz * cosR;
      const h = 3.0 + (Math.abs(s) % 2) * 0.68 + 1.0;
      stakes.push(wx, -0.45 + h * 0.42, wz, 0.18, h, 0.18, -0.14 * cosR, rot, 0.14 * sinR);
    }
  };

  // --- 5. Timber Boardwalk Bridges with pilings & small cyan/amber lanterns ---
  const pileGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.24, 1, 7));
  const armGeo = trackGeo(new THREE.BoxGeometry(0.65, 0.14, 0.14));
  const lanternGlassGeo = trackGeo(new THREE.BoxGeometry(0.28, 0.4, 0.28));
  const lanternCapGeo = trackGeo(new THREE.ConeGeometry(0.3, 0.24, 4));

  const piles = createMatrixCollector();
  const arms = createMatrixCollector();
  const cyanLanterns = createMatrixCollector();
  const amberLanterns = createMatrixCollector();
  const lanternCaps = createMatrixCollector();

  for (const link of BOARDWALK_LINKS) {
    const dx = link.bx - link.ax;
    const dz = link.bz - link.az;
    const dy = link.hb - link.ha;
    const len = Math.hypot(dx, dz);
    const yaw = Math.atan2(dx, dz);
    const pitch = -Math.atan2(dy, len);
    const deckW = 5.4;

    const deckGeo = trackGeo(new THREE.BoxGeometry(deckW, 0.22, len + 0.6));
    scaleBoxUVs(deckGeo, deckW, 0.22, len + 0.6, 3.2);
    const deck = new THREE.Mesh(deckGeo, matPlank);
    deck.position.set((link.ax + link.bx) * 0.5, (link.ha + link.hb) * 0.5 - 0.05, (link.az + link.bz) * 0.5);
    deck.rotation.order = 'YXZ';
    deck.rotation.set(pitch, yaw, 0);
    deck.receiveShadow = true;
    deck.castShadow = true;
    group.add(deck);

    const rx = Math.cos(yaw);
    const rz = -Math.sin(yaw);
    for (const side of [-1, 1] as const) {
      const curb = new THREE.Mesh(props.unitBoxGeo, matTimber);
      curb.scale.set(0.26, 0.26, len + 0.6);
      curb.position.set(
        (link.ax + link.bx) * 0.5 + rx * side * 2.66,
        (link.ha + link.hb) * 0.5 + 0.08,
        (link.az + link.bz) * 0.5 + rz * side * 2.66
      );
      curb.rotation.order = 'YXZ';
      curb.rotation.set(pitch, yaw, 0);
      curb.castShadow = true;
      group.add(curb);
    }

    const steps = Math.max(2, Math.round(len / 5.2));
    for (let s = 1; s < steps; s++) {
      const t = s / steps;
      const cx = link.ax + dx * t;
      const cz = link.az + dz * t;
      const cy = link.ha + dy * t;
      for (const side of [-1, 1] as const) {
        const px = cx + rx * side * 2.84;
        const pz = cz + rz * side * 2.84;
        const hasLantern = s % 2 === 1 && side === (s % 4 === 1 ? 1 : -1);
        const topY = cy + (hasLantern ? 2.45 : 0.68);
        const bottomY = -1.35;

        piles.pushPosScale(px, (topY + bottomY) * 0.5, pz, 1, topY - bottomY, 1);

        if (hasLantern) {
          const inward = -side;
          arms.push(px + rx * inward * 0.25, topY - 0.12, pz + rz * inward * 0.25, 1, 1, 1, 0, yaw, 0);

          const lx = px + rx * inward * 0.5;
          const lz = pz + rz * inward * 0.5;
          if (s % 4 === 1) {
            cyanLanterns.push(lx, topY - 0.5, lz, 1, 1, 1, 0, yaw, 0);
          } else {
            amberLanterns.push(lx, topY - 0.5, lz, 1, 1, 1, 0, yaw, 0);
          }
          lanternCaps.push(lx, topY - 0.18, lz, 1, 1, 1, 0, yaw, 0);
        }
      }
    }
  }

  const buildIfAny = (geo: THREE.BufferGeometry, mat: THREE.Material, matrices: THREE.Matrix4[], castShadow = false) => {
    if (matrices.length === 0) return;
    tracker.buildInstanced(geo, mat, matrices, { castShadow, receiveShadow: true });
  };
  buildIfAny(pileGeo, matTimber, piles.matrices, true);
  buildIfAny(armGeo, matTimber, arms.matrices, false);
  buildIfAny(lanternGlassGeo, matFlameCyan, cyanLanterns.matrices, false);
  buildIfAny(lanternGlassGeo, matFlameAmber, amberLanterns.matrices, false);
  buildIfAny(lanternCapGeo, matIron, lanternCaps.matrices, false);

  // --- 6. Goblin Camp Entrance Totem Archways (high clearance, frames the village!) ---
  ENTRY_GATES.forEach((gate, gIdx) => {
    const g = new THREE.Group();
    const gy = map.getHeight(gate.x, gate.z);
    g.position.set(gate.x, gy, gate.z);
    g.rotation.y = gate.rotY;

    const beamY = 6.9;
    for (const side of [-1, 1] as const) {
      const post = new THREE.Mesh(gatePostGeo, matTimber);
      post.position.set(side * gate.halfSpan, (beamY + 0.6) * 0.5, 0);
      post.castShadow = true;
      g.add(post);

      // Diagonal corner brace
      const brace = new THREE.Mesh(props.unitBoxGeo, matTimber);
      brace.scale.set(0.2, 2.2, 0.2);
      brace.position.set(side * (gate.halfSpan - 0.72), beamY - 0.85, 0);
      brace.rotation.z = side * 0.78;
      g.add(brace);

      // Dangling cyan witchlight lantern framing the entry gap
      const lBox = new THREE.Mesh(props.unitBoxGeo, matFlameCyan);
      lBox.scale.set(0.32, 0.44, 0.32);
      lBox.position.set(side * (gate.halfSpan - 1.35), beamY - 0.72, 0);
      g.add(lBox);
    }

    const cross = new THREE.Mesh(gateCrossGeo, matTimber);
    cross.scale.set(1, gate.halfSpan * 2 + 2.2, 1);
    cross.rotation.z = Math.PI / 2;
    cross.position.set(0, beamY, 0);
    cross.castShadow = true;
    g.add(cross);

    // Tattered war banners hanging from top beam (outside center camera height)
    for (const bx of [-2.4, 2.4]) {
      const cloth = new THREE.Mesh(
        props.unitBoxGeo,
        (gIdx + (bx > 0 ? 1 : 0)) % 2 === 0 ? matGoblinFlag : matGoblinFlagAlt
      );
      cloth.scale.set(0.85, 1.5, 0.06);
      cloth.position.set(bx, beamY - 0.82, 0.04);
      g.add(cloth);
    }

    group.add(g);
  });

  // --- 7. Bubbling Mud Slick Indicators on SwampZones ---
  const rng = createSeededRng(map.seed + 707);
  const bubbleGeo = trackGeo(new THREE.SphereGeometry(0.45, 10, 7));
  for (const sw of swamps) {
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2 + rng() * 0.4;
      const dist = 0.22 + rng() * 0.56;
      const bx = sw.x + Math.cos(ang) * sw.rx * dist;
      const bz = sw.z + Math.sin(ang) * sw.rz * dist;
      const bScale = 0.45 + rng() * 0.8;
      const bubble = new THREE.Mesh(bubbleGeo, matMudBubble);
      bubble.position.set(bx, map.getHeight(bx, bz) + 0.01, bz);
      bubble.scale.set(bScale, bScale * 0.35, bScale);
      group.add(bubble);
      mudBubbles.push({ mesh: bubble, baseScale: bScale, phase: rng() * Math.PI * 2 });
    }
  }

  // --- 8. Shrine Islets ---
  const shrinePadGeo = trackGeo(new THREE.CylinderGeometry(4.4, 5.0, 0.22, 18));
  for (const isl of SHRINE_ISLETS) {
    const pad = new THREE.Mesh(shrinePadGeo, matRing);
    pad.position.set(isl.x, isl.height - 0.02, isl.z);
    pad.receiveShadow = true;
    group.add(pad);
    addBrazier(isl.x, isl.height + 0.08, isl.z, 'cyan', isl.x * 0.2);
  }

  // --- Helper: detailed octagonal ruined watchtower (replaces plain box mesh) ---
  const buildWatchtowerRuin = (b: BoxBlock) => {
    const rotY = b.rotY ?? 0;
    const topY = b.cy + b.sy * 0.5;
    const isBlue = b.team === 'blue';
    const isTeamTower = Boolean(b.team);
    const towerMat = isTeamTower ? matStone : matRuin;
    const bannerMat = isTeamTower ? (isBlue ? matBannerBlue : matBannerRed) : matGoblinFlagAlt;
    const slitGlowMat = isTeamTower ? matWindowGlow : matFlameCyan;
    const halfD = b.sz * 0.5;

    const g = new THREE.Group();
    g.position.set(b.cx, topY, b.cz);
    g.rotation.y = rotY;

    // 1. Tapered octagonal stone shaft (flat faces aligned to +Z, -Z, +X, -X)
    const shaftH = Math.max(2.0, b.sy - 0.34);
    const shaftGeo = trackGeo(new THREE.CylinderGeometry(2.42, 2.58, shaftH, 8));
    shaftGeo.rotateY(Math.PI / 8);
    scaleCylinderSideUVs(shaftGeo, 2.5, shaftH, 3.8);
    const shaft = new THREE.Mesh(shaftGeo, towerMat);
    shaft.position.set(0, -0.34 - shaftH * 0.5, 0);
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    g.add(shaft);

    // 2. Horizontal dark-stone belt courses breaking up the shaft height
    const beltMid = new THREE.Mesh(wtBeltGeo, matDarkStone);
    beltMid.position.set(0, -0.34 - shaftH * 0.48, 0);
    beltMid.castShadow = true;
    beltMid.receiveShadow = true;
    const beltTop = new THREE.Mesh(wtTopBeltGeo, matDarkStone);
    beltTop.position.set(0, -0.82, 0);
    beltTop.castShadow = true;
    beltTop.receiveShadow = true;
    g.add(beltMid, beltTop);

    // 3. Flush rear masonry ladder frame (keeps vertical ladder unclipped at local z = -2.40)
    const ladderBack = new THREE.Mesh(props.unitBoxGeo, towerMat);
    ladderBack.scale.set(1.9, b.sy, 0.46);
    ladderBack.position.set(0, -b.sy * 0.5, -halfD + 0.23);
    ladderBack.castShadow = true;
    ladderBack.receiveShadow = true;
    g.add(ladderBack);
    for (const sx of [-1, 1] as const) {
      const pilaster = new THREE.Mesh(props.unitBoxGeo, matDarkStone);
      pilaster.scale.set(0.28, b.sy - 0.08, 0.52);
      pilaster.position.set(sx * 0.94, -b.sy * 0.5 - 0.04, -halfD + 0.22);
      pilaster.castShadow = true;
      pilaster.receiveShadow = true;
      g.add(pilaster);
    }

    // 4. Four diagonal flared stone buttresses with sloped cap stones
    const buttressH = Math.max(1.8, b.sy - 1.05);
    const buttressAngles = [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75];
    for (const ang of buttressAngles) {
      const sub = new THREE.Group();
      sub.rotation.y = ang;
      const body = new THREE.Mesh(props.unitBoxGeo, matDarkStone);
      body.scale.set(0.68, buttressH, 0.62);
      body.position.set(0, -0.92 - buttressH * 0.5, 2.34);
      body.castShadow = true;
      body.receiveShadow = true;
      const skirt = new THREE.Mesh(props.unitBoxGeo, matDarkStone);
      skirt.scale.set(0.84, Math.min(2.1, b.sy * 0.34), 0.78);
      skirt.position.set(0, -b.sy + Math.min(2.1, b.sy * 0.34) * 0.5, 2.46);
      skirt.castShadow = true;
      skirt.receiveShadow = true;
      const cap = new THREE.Mesh(props.unitBoxGeo, towerMat);
      cap.scale.set(0.76, 0.28, 0.68);
      cap.position.set(0, -0.84, 2.34);
      cap.rotation.x = 0.28;
      sub.add(body, skirt, cap);
      g.add(sub);
    }

    // 5. Overhanging octagonal stone rim + recessed plank fighting deck (top flush at local y = 0)
    const rim = new THREE.Mesh(wtRimGeo, matDarkStone);
    rim.position.set(0, -0.17, 0);
    rim.castShadow = true;
    rim.receiveShadow = true;
    const deckFloor = new THREE.Mesh(wtDeckFloorGeo, matPlank);
    deckFloor.position.set(0, -0.02, 0);
    deckFloor.receiveShadow = true;
    g.add(rim, deckFloor);

    // 6. Machicolation corbels & diagonal timber knee-braces around front and side gallery faces
    const corbelAngles = [0, Math.PI * 0.25, -Math.PI * 0.25, Math.PI * 0.5, -Math.PI * 0.5];
    for (const ang of corbelAngles) {
      const faceSub = new THREE.Group();
      faceSub.rotation.y = ang;
      for (const cx of [-0.62, 0, 0.62]) {
        const topCorbel = new THREE.Mesh(props.unitBoxGeo, matDarkStone);
        topCorbel.scale.set(0.26, 0.2, 0.42);
        topCorbel.position.set(cx, -0.44, 2.44);
        const botCorbel = new THREE.Mesh(props.unitBoxGeo, matDarkStone);
        botCorbel.scale.set(0.22, 0.24, 0.26);
        botCorbel.position.set(cx, -0.66, 2.35);
        faceSub.add(topCorbel, botCorbel);
      }
      if (ang !== 0) {
        const brace = new THREE.Mesh(props.unitBoxGeo, matTimber);
        brace.scale.set(0.18, 1.32, 0.18);
        brace.position.set(0, -0.88, 2.42);
        brace.rotation.x = 0.36;
        brace.castShadow = true;
        faceSub.add(brace);
      }
      g.add(faceSub);
    }

    // 7. Recessed arrow slits (2 tiers on taller fort towers, 1 tier on lagoon ruins)
    const addSlit = (ang: number, y: number) => {
      const sSub = new THREE.Group();
      sSub.rotation.y = ang;
      const frame = new THREE.Mesh(wtSlitFrameGeo, matDarkStone);
      frame.position.set(0, y, 2.3);
      const glow = new THREE.Mesh(wtSlitGlowGeo, slitGlowMat);
      glow.position.set(0, y, 2.32);
      sSub.add(frame, glow);
      g.add(sSub);
    };
    if (b.sy > 6.2) {
      addSlit(Math.PI * 0.5, -2.2);
      addSlit(-Math.PI * 0.5, -2.2);
      addSlit(Math.PI * 0.5, -4.35);
      addSlit(-Math.PI * 0.5, -4.35);
      addSlit(0, -4.35);
    } else {
      addSlit(Math.PI * 0.5, -2.2);
      addSlit(-Math.PI * 0.5, -2.2);
      addSlit(0, -3.55);
    }

    // 8. Asymmetric ruined battlements (ultra-low 0.16m front lip, wide open rear for ladder & TPP camera)
    const frontLip = new THREE.Mesh(props.unitBoxGeo, matDarkStone);
    frontLip.scale.set(2.05, 0.16, 0.28);
    frontLip.position.set(0, 0.08, 2.28);
    frontLip.receiveShadow = true;
    g.add(frontLip);

    const addMerlonBlock = (ang: number, offsetX: number, w: number, h: number, d = 0.34) => {
      const mSub = new THREE.Group();
      mSub.rotation.y = ang;
      const stone = new THREE.Mesh(props.unitBoxGeo, towerMat);
      stone.scale.set(w, h, d);
      stone.position.set(offsetX, h * 0.5, 2.26);
      stone.castShadow = true;
      stone.receiveShadow = true;
      const cap = new THREE.Mesh(props.unitBoxGeo, matDarkStone);
      cap.scale.set(w + 0.08, 0.1, d + 0.06);
      cap.position.set(offsetX, h + 0.04, 2.26);
      cap.receiveShadow = true;
      mSub.add(stone, cap);
      g.add(mSub);
    };

    // Low crumbling front shoulders
    addMerlonBlock(Math.PI * 0.25, 0.35, 0.95, 0.34);
    addMerlonBlock(-Math.PI * 0.25, -0.35, 0.95, 0.42);
    // Taller notched side battlements giving a dramatic medieval crown silhouette
    addMerlonBlock(Math.PI * 0.5, -0.5, 0.85, isTeamTower ? 0.82 : 0.72);
    addMerlonBlock(Math.PI * 0.5, 0.55, 0.72, 0.56);
    addMerlonBlock(-Math.PI * 0.5, 0.5, 0.85, isTeamTower ? 0.88 : 0.66);
    addMerlonBlock(-Math.PI * 0.5, -0.55, 0.7, 0.52);
    // Stepped rear corner piers far outside the ladder & camera cone
    addMerlonBlock(Math.PI * 0.75, -0.3, 0.78, 0.68);
    addMerlonBlock(-Math.PI * 0.75, 0.3, 0.78, 0.58);

    // 9. Front draped banner & flank lighting below deck level
    const bannerH = isTeamTower ? 2.65 : 2.05;
    const barMat = isTeamTower ? matGold : matTimber;
    const topBar = new THREE.Mesh(props.unitBoxGeo, barMat);
    topBar.scale.set(1.9, 0.16, 0.18);
    topBar.position.set(0, -0.56, 2.48);
    const cloth = new THREE.Mesh(props.unitBoxGeo, bannerMat);
    cloth.scale.set(1.58, bannerH, 0.08);
    cloth.position.set(0, -0.62 - bannerH * 0.5, 2.45);
    g.add(topBar, cloth);

    if (isTeamTower) {
      // Twin front-flank amber torches + sideways pennant pole mounted below deck
      for (const sx of [-1, 1] as const) {
        const holder = new THREE.Mesh(props.unitBoxGeo, matIron);
        holder.scale.set(0.32, 0.12, 0.14);
        holder.position.set(sx * 1.48, -0.52, 2.44);
        const cup = new THREE.Mesh(torchCupGeo, matIron);
        cup.position.set(sx * 1.62, -0.4, 2.48);
        const flame = new THREE.Mesh(flameGeo, matFlameAmber);
        flame.position.set(sx * 1.62, -0.04, 2.48);
        flame.scale.setScalar(0.62);
        g.add(holder, cup, flame);
        animatedFlames.push({ mesh: flame, baseScaleY: 0.62, phase: b.cx * 0.19 + sx });
      }
      const trimBand = new THREE.Mesh(props.unitBoxGeo, barMat);
      trimBand.scale.set(1.58, 0.12, 0.1);
      trimBand.position.set(0, -0.62 - bannerH + 0.18, 2.46);
      g.add(trimBand);
    } else {
      // Crooked wooden crane arm + glowing cyan witchlight lantern on the right flank
      const beam = new THREE.Mesh(props.unitBoxGeo, matTimber);
      beam.scale.set(0.95, 0.14, 0.14);
      beam.position.set(2.72, -0.58, 0.3);
      const brace = new THREE.Mesh(props.unitBoxGeo, matTimber);
      brace.scale.set(0.7, 0.12, 0.12);
      brace.position.set(2.58, -0.82, 0.3);
      brace.rotation.z = 0.68;
      const chain = new THREE.Mesh(props.unitBoxGeo, matIron);
      chain.scale.set(0.05, 0.36, 0.05);
      chain.position.set(3.06, -0.8, 0.3);
      const lGlass = new THREE.Mesh(lanternGlassGeo, matFlameCyan);
      lGlass.position.set(3.06, -1.16, 0.3);
      const lCap = new THREE.Mesh(lanternCapGeo, matIron);
      lCap.position.set(3.06, -0.9, 0.3);
      g.add(beam, brace, chain, lGlass, lCap);

      // Half-submerged bracing timber pilings around the lagoon-facing base
      for (const pAng of [-0.95, -0.35, 0.35, 0.95, 1.48, -1.48]) {
        const piling = new THREE.Mesh(wtPilingGeo, matTimber);
        piling.position.set(Math.sin(pAng) * 3.12, -b.sy + 0.95, Math.cos(pAng) * 3.12);
        piling.rotation.set(-Math.cos(pAng) * 0.08, 0, Math.sin(pAng) * 0.08);
        piling.castShadow = true;
        g.add(piling);
      }

      // Hanging swamp moss vines draping from the weathered stone rim
      for (const [vx, vz, len, vRot] of [
        [-1.35, 2.38, 1.6, 0],
        [1.15, 2.42, 1.25, 0],
        [2.4, -0.8, 1.9, Math.PI * 0.5],
        [-2.4, 0.65, 1.5, Math.PI * 0.5],
      ] as const) {
        const vine = new THREE.Mesh(wtVineGeo, matMoss);
        vine.scale.set(1, len, 1);
        vine.position.set(vx, -0.25 - len * 0.5, vz);
        vine.rotation.y = vRot;
        g.add(vine);
      }
    }

    group.add(g);

    // 10. Grounded rubble blocks nestled around the visible tower base (never in front of ladder)
    const sinR = Math.sin(rotY);
    const cosR = Math.cos(rotY);
    const rubbleLocalAngles = [-1.45, -0.65, 0.55, 1.25, 1.85];
    for (let k = 0; k < rubbleLocalAngles.length; k++) {
      const ang = rubbleLocalAngles[k];
      const rad = 2.85 + (k % 2) * 0.32;
      const lx = Math.sin(ang) * rad;
      const lz = Math.cos(ang) * rad;
      const wx = b.cx + lx * cosR + lz * sinR;
      const wz = b.cz - lx * sinR + lz * cosR;
      const rScale = 0.72 + (k % 3) * 0.24;
      const rock = new THREE.Mesh(wtRubbleGeo, k % 2 === 0 ? matDarkStone : matRuin);
      rock.position.set(wx, map.getHeight(wx, wz) + 0.14 * rScale, wz);
      rock.scale.set(rScale * 1.15, rScale * 0.65, rScale * 0.95);
      rock.rotation.set(0.2 * k, rotY + k * 0.9, 0.15);
      rock.castShadow = true;
      rock.receiveShadow = true;
      group.add(rock);
    }
  };

  // --- 9. Boxes (keeps, wing walls, barbicans, watchtower ruins, camp tents, ruins, canyon walls) ---
  const windowGeo = trackGeo(new THREE.BoxGeometry(1.1, 1.75, 0.16));
  let campIdx = 0;

  for (const b of map.boxes) {
    if (b.kind === 'camp') {
      buildSwampGoblinTent(b, campIdx++);
      continue;
    }

    if (b.style === 'watch_platform') {
      buildWatchtowerRuin(b);
      continue;
    }

    const geo = trackGeo(new THREE.BoxGeometry(b.sx, b.sy, b.sz));
    const isPerimeter = b.kind === 'wall' && (b.sx > 80 || b.sz > 80);
    scaleBoxUVs(geo, b.sx, b.sy, b.sz, isPerimeter ? 8.5 : 4.5);
    const mat = isPerimeter ? matCliff : b.kind === 'ruin' ? matRuin : matStone;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(b.cx, b.cy, b.cz);
    if (b.rotY) mesh.rotation.y = b.rotY;
    mesh.castShadow = !isPerimeter;
    mesh.receiveShadow = true;
    group.add(mesh);

    const rotY = b.rotY ?? 0;
    const fx = Math.sin(rotY);
    const fz = Math.cos(rotY);
    const rx = Math.cos(rotY);
    const rz = -Math.sin(rotY);
    const topY = b.cy + b.sy * 0.5;
    const isBlue = b.team === 'blue';
    const bannerMat = isBlue ? matBannerBlue : matBannerRed;
    const roofMat = isBlue ? matRoofBlue : matRoofRed;

    if (b.style === 'barbican') {
      // Crest shield + 2 glowing torches framing the barbican facing the goblin camp
      const frame = new THREE.Mesh(props.unitBoxGeo, matGold);
      frame.scale.set(2.1, 2.25, 0.18);
      frame.position.set(b.cx + fx * (b.sz * 0.5 + 0.08), b.cy + 0.25, b.cz + fz * (b.sz * 0.5 + 0.08));
      frame.rotation.y = rotY;
      const core = new THREE.Mesh(props.unitBoxGeo, bannerMat);
      core.scale.set(1.75, 1.9, 0.22);
      core.position.set(b.cx + fx * (b.sz * 0.5 + 0.1), b.cy + 0.25, b.cz + fz * (b.sz * 0.5 + 0.1));
      core.rotation.y = rotY;
      group.add(frame, core);

      for (const tx of [-2.8, 2.8]) {
        const px = b.cx + rx * tx + fx * (b.sz * 0.5 + 0.22);
        const pz = b.cz + rz * tx + fz * (b.sz * 0.5 + 0.22);
        const cup = new THREE.Mesh(torchCupGeo, matIron);
        cup.position.set(px, b.cy + 0.72, pz);
        group.add(cup);
        addFlame(px, b.cy + 0.84, pz, 'amber', 0.65, tx + (isBlue ? 0.4 : 2.1));
      }

      for (let i = 0; i < 4; i++) {
        const mx = -2.85 + i * 1.9;
        merlons.push(
          b.cx + rx * mx + fx * (b.sz * 0.5 - 0.3),
          topY + 0.42,
          b.cz + rz * mx + fz * (b.sz * 0.5 - 0.3),
          1.1,
          0.82,
          0.55,
          0,
          rotY,
          0
        );
      }
      continue;
    }

    if (b.kind === 'keep') {
      const count = Math.max(3, Math.floor(b.sx / 2.9));
      for (let i = 0; i < count; i++) {
        const localX = -b.sx * 0.5 + 1.4 + (i / Math.max(1, count - 1)) * (b.sx - 2.8);
        for (const sideZ of [-1, 1]) {
          const localZ = sideZ * (b.sz * 0.5 - 0.42);
          merlons.push(
            b.cx + rx * localX + fx * localZ,
            topY + 0.45,
            b.cz + rz * localX + fz * localZ,
            1.15,
            0.9,
            0.72,
            0,
            rotY,
            0
          );
        }
      }

      // Pitched slate keep roof & team banners rotated cleanly with the diagonal fort
      const kShape = new THREE.Shape();
      kShape.moveTo(-(b.sz * 0.5 + 0.6), 0);
      kShape.lineTo(0, 3.8);
      kShape.lineTo(b.sz * 0.5 + 0.6, 0);
      kShape.closePath();
      const kDepth = b.sx + 0.9;
      const kGeo = trackGeo(new THREE.ExtrudeGeometry(kShape, { depth: kDepth, bevelEnabled: false }));
      kGeo.translate(0, 0, -kDepth * 0.5);
      kGeo.rotateY(Math.PI / 2);
      const keepRoof = new THREE.Mesh(kGeo, roofMat);
      keepRoof.position.set(b.cx, topY + 0.1, b.cz);
      keepRoof.rotation.y = rotY;
      keepRoof.castShadow = true;
      group.add(keepRoof);

      const bigBanner = new THREE.Mesh(props.unitBoxGeo, bannerMat);
      bigBanner.scale.set(3.2, 6.2, 0.14);
      bigBanner.position.set(b.cx + fx * (b.sz * 0.5 + 0.14), b.cy + 0.6, b.cz + fz * (b.sz * 0.5 + 0.14));
      bigBanner.rotation.y = rotY;
      group.add(bigBanner);

      for (const wx of [-5.2, 5.2]) {
        const win = new THREE.Mesh(windowGeo, matWindowGlow);
        win.position.set(b.cx + rx * wx + fx * (b.sz * 0.5 + 0.06), b.cy + 1.25, b.cz + rz * wx + fz * (b.sz * 0.5 + 0.06));
        win.rotation.y = rotY;
        group.add(win);
      }
    }
  }

  // --- 10. Cylinders (towers, king daises, goblin capture ring) ---
  const towerWinGeo = trackGeo(new THREE.BoxGeometry(0.55, 1.4, 0.14));
  for (const c of map.cylinders) {
    if (c.kind === 'capture_ring') {
      props.buildCaptureRingBase(
        c,
        { disc: matRing },
        {
          segments: 44,
          hearth: {
            radius: 1.5,
            emberRadius: 1.0,
            height: 0.08,
            y: c.cy + 0.06,
            hearthMat: matDarkStone,
            emberMat: matFlameCyan,
            segments: 12,
          },
        }
      );

      // Flat perimeter cobbles around the goblin war ring (zero knockback obstruction)
      for (let i = 0; i < 20; i++) {
        const a = (i / 20) * Math.PI * 2;
        const st = new THREE.Mesh(props.unitBoxGeo, i % 3 === 0 ? matDarkStone : matRuin);
        st.scale.set(1.15, 0.16, 0.5);
        st.position.set(Math.cos(a) * (c.radius + 0.1), c.cy + 0.04, Math.sin(a) * (c.radius + 0.1));
        st.rotation.y = -a + Math.PI * 0.5;
        st.receiveShadow = true;
        group.add(st);
      }

      // Soft pulsing witchlight ring just outside the stone circle
      const glowGeo = trackGeo(new THREE.RingGeometry(c.radius - 0.5, c.radius, 48));
      glowGeo.rotateX(-Math.PI / 2);
      captureRingMesh = new THREE.Mesh(glowGeo, matGlowRing);
      captureRingMesh.position.set(c.cx, c.cy + 0.1, c.cz);
      group.add(captureRingMesh);
      continue;
    }

    if (c.kind === 'dais') {
      props.buildKingDais(c, {
        base: matDarkStone,
        top: matStone,
        ring: c.team === 'blue' ? matBannerBlue : matBannerRed,
      });
      continue;
    }

    const tGeo = trackGeo(new THREE.CylinderGeometry(c.radius, c.radius + 0.14, c.height, 14));
    scaleCylinderSideUVs(tGeo, c.radius, c.height, 4.4);
    const tower = new THREE.Mesh(tGeo, matStone);
    tower.position.set(c.cx, c.cy, c.cz);
    tower.castShadow = true;
    tower.receiveShadow = true;
    group.add(tower);

    if (c.team) {
      const roof = new THREE.Mesh(
        trackGeo(new THREE.ConeGeometry(c.radius * 1.28, c.radius * 1.68, 14)),
        c.team === 'blue' ? matRoofBlue : matRoofRed
      );
      roof.position.set(c.cx, c.cy + c.height * 0.5 + c.radius * 0.8, c.cz);
      roof.castShadow = true;
      group.add(roof);

      const angToCenter = Math.atan2(-c.cx, -c.cz);
      const slit = new THREE.Mesh(towerWinGeo, matWindowGlow);
      slit.position.set(
        c.cx + Math.sin(angToCenter) * (c.radius + 0.04),
        c.cy + c.height * 0.22,
        c.cz + Math.cos(angToCenter) * (c.radius + 0.04)
      );
      slit.rotation.y = angToCenter;
      group.add(slit);
    }
  }

  // --- 11. Goblin Campfires (ONLY 2 PointLights in the whole scene!) & Village Props ---
  const addCampfire = (x: number, z: number, withPot: boolean, phase: number) => {
    props.addCampfire(x, map.getHeight(x, z), z, {
      stoneMat: matDarkStone,
      logMat: matTimber,
      ironMat: matIron,
      outerFlameMat: matFlameAmber,
      innerFlameMat: matFlameCore,
      withPot,
      flameScale: 1.1,
      phase,
      light: { color: 0xffb454, intensity: 2.8, distance: 22, decay: 1.5 },
    });
  };

  addCampfire(-10.0, 6.9, true, 0.4);
  addCampfire(10.0, -6.9, false, 2.2);

  // Crates & barrels tucked outside the ring in front of the other two tents
  const addCrate = (x: number, z: number, s: number, rotY: number) => {
    props.addCrate(x, map.getHeight(x, z), z, s, rotY, matPlank);
  };
  const addBarrel = (x: number, z: number) => {
    props.addBarrel(x, map.getHeight(x, z), z, matTimber, matIron);
  };

  addCrate(4.1, 12.1, 0.78, 0.35);
  addCrate(4.9, 11.4, 0.62, -0.4);
  addBarrel(3.4, 11.4);

  addBarrel(-4.1, -12.1);
  addBarrel(-4.8, -11.4);
  addCrate(-3.4, -11.6, 0.75, 0.55);

  // Fort banners framing both spawns
  for (const team of ['blue', 'red'] as const) {
    const spawns = team === 'blue' ? map.markers.blueSpawns : map.markers.redSpawns;
    const leftP = spawns[0];
    const rightP = spawns[spawns.length - 1];
    const sign = team === 'blue' ? 1 : -1;
    addBanner(leftP.x - 1.4 * sign, leftP.y, leftP.z, team, sign > 0 ? 0.2 : 2.1);
    addBanner(rightP.x + 1.4 * sign, rightP.y, rightP.z, team, sign > 0 ? 1.2 : 3.0);
  }

  // Side goblin pennants marking pier entrances into the camp
  addGoblinPennant(-11.4, CAMP_FLOOR_Y, -3.2, 3.6, false, 0.3, 1);
  addGoblinPennant(11.4, CAMP_FLOOR_Y, 3.2, 3.6, true, 1.8, -1);

  // Build instanced merlons & palisade stakes
  buildIfAny(props.unitBoxGeo, matStone, merlons.matrices, true);
  buildIfAny(trackGeo(new THREE.CylinderGeometry(0.06, 0.95, 1.0, 5)), matTimber, stakes.matrices, true);

  // --- 12. Stylized Swamp Cypress Trees (buttress trunks + layered moss canopy + hanging vines) ---
  if (map.trees.length > 0) {
    const barkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x4b3b2c, roughness: 0.96 }));
    const canopyMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92 }));
    const mossVineMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x62805e, roughness: 0.95 }));

    const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.24, 0.92, 1, 7));
    const puffGeo = trackGeo(new THREE.DodecahedronGeometry(1, 1));
    const vineGeo = trackGeo(new THREE.CylinderGeometry(0.035, 0.015, 1, 4));
    vineGeo.translate(0, -0.5, 0);

    const trunkM = createMatrixCollector();
    const canopyM = createMatrixCollector();
    const vineM = createMatrixCollector();
    const canopyCols: THREE.Color[] = [];
    const leafPalette = [
      new THREE.Color('#2f5c4d'),
      new THREE.Color('#3e7054'),
      new THREE.Color('#507c4f'),
    ];

    for (let i = 0; i < map.trees.length; i++) {
      const t = map.trees[i];
      const leanX = (hash2D(t.x, t.z) - 0.5) * 0.12;
      const leanZ = (hash2D(t.z, t.x) - 0.5) * 0.12;

      trunkM.push(t.x, t.y + t.trunkHeight * 0.45, t.z, t.trunkRadius * 1.85, t.trunkHeight, t.trunkRadius * 1.85, leanX, t.rotY, leanZ);

      const topX = t.x + leanZ * t.trunkHeight * 0.45;
      const topY = t.y + t.trunkHeight * 0.88;
      const topZ = t.z - leanX * t.trunkHeight * 0.45;

      for (let k = 0; k < 3; k++) {
        const ang = t.rotY + k * 2.15;
        const off = k === 0 ? 0 : t.canopyRadius * 0.45;
        const scaleR = t.canopyRadius * (k === 0 ? 0.96 : 0.68);
        canopyM.push(
          topX + Math.cos(ang) * off,
          topY + (k === 0 ? 0.55 : -0.15),
          topZ + Math.sin(ang) * off,
          scaleR,
          t.canopyHeight * (k === 0 ? 0.55 : 0.42),
          scaleR * 0.92,
          (k - 1) * 0.12,
          ang,
          k === 1 ? 0.1 : -0.08
        );
        canopyCols.push(leafPalette[(i + k) % leafPalette.length]);

        const vx = topX + Math.cos(ang + 0.5) * t.canopyRadius * 0.68;
        const vz = topZ + Math.sin(ang + 0.5) * t.canopyRadius * 0.68;
        const vLen = 1.6 + hash2D(t.x + k, t.z) * 1.4;
        vineM.pushPosScale(vx, topY - 0.1, vz, 1.2, vLen, 1.2);
      }
    }

    tracker.buildInstanced(trunkGeo, barkMat, trunkM.matrices, { castShadow: true, receiveShadow: true });
    tracker.buildInstanced(puffGeo, canopyMat, canopyM.matrices, { colors: canopyCols, castShadow: true, receiveShadow: false });
    tracker.buildInstanced(vineGeo, mossVineMat, vineM.matrices, { castShadow: false, receiveShadow: false });
  }

  // --- 13. Instanced mossy boulders ---
  if (map.boulders.length > 0) {
    const rockGeo = trackGeo(new THREE.DodecahedronGeometry(1, 0));
    const matRock = trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.94 }));
    const rockM = createMatrixCollector();
    const rockCols: THREE.Color[] = [];
    const rockEven = new THREE.Color('#5c6b66');
    const rockOdd = new THREE.Color('#4d574c');
    for (let i = 0; i < map.boulders.length; i++) {
      const r = map.boulders[i];
      rockM.push(r.x, r.y, r.z, r.sx, r.sy, r.sz, r.rotX, r.rotY, r.rotZ);
      rockCols.push(i % 2 === 0 ? rockEven : rockOdd);
    }
    tracker.buildInstanced(rockGeo, matRock, rockM.matrices, {
      colors: rockCols,
      castShadow: true,
      receiveShadow: true,
    });
  }

  // --- 14. Glowing Bioluminescent Swamp Mushrooms (mostly teal, sparse muted amber) ---
  const mushroomSpots: Array<{ x: number; y: number; z: number; s: number; cyan: boolean }> = [];
  for (let i = 0; i < 650 && mushroomSpots.length < 44; i++) {
    const x = (rng() * 2 - 1) * 54;
    const z = (rng() * 2 - 1) * 56;
    const gy = map.getHeight(x, z);
    if (gy < 0.1 || gy > 1.35) continue;
    if (Math.hypot(x, z) < 15.2) continue;
    let blocked = false;
    for (const l of BOARDWALK_LINKS) {
      if (distToSegment(x, z, l.ax, l.az, l.bx, l.bz) < 3.8) {
        blocked = true;
        break;
      }
    }
    if (!blocked) {
      for (const wt of WATCHTOWER_ISLETS) {
        if (Math.hypot(x - wt.x, z - wt.z) < wt.radius + 0.2) {
          blocked = true;
          break;
        }
      }
    }
    if (blocked) continue;
    mushroomSpots.push({ x, y: gy, z, s: 0.44 + rng() * 0.48, cyan: i % 4 !== 0 });
  }
  if (mushroomSpots.length > 0) {
    const stemGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.16, 0.7, 6));
    const capGeo = trackGeo(new THREE.SphereGeometry(0.44, 9, 6, 0, Math.PI * 2, 0, Math.PI * 0.55));
    const matStem = trackMat(new THREE.MeshStandardMaterial({ color: 0xd0c9bc, roughness: 0.9 }));
    const matCap = trackMat(new THREE.MeshBasicMaterial({ color: 0xffffff }));
    const stemM = createMatrixCollector();
    const capM = createMatrixCollector();
    const capCols: THREE.Color[] = [];
    const capCyan = new THREE.Color('#2dd4bf');
    const capAmber = new THREE.Color('#d99b38');

    for (const m of mushroomSpots) {
      stemM.pushPosScale(m.x, m.y + 0.34 * m.s, m.z, m.s, m.s, m.s);
      capM.pushPosScale(m.x, m.y + 0.64 * m.s, m.z, m.s * 1.15, m.s * 0.8, m.s * 1.15);
      capCols.push(m.cyan ? capCyan : capAmber);
    }
    tracker.buildInstanced(stemGeo, matStem, stemM.matrices, { castShadow: false, receiveShadow: false });
    tracker.buildInstanced(capGeo, matCap, capM.matrices, { colors: capCols, castShadow: false, receiveShadow: false });
  }

  // --- 15. Floating Lily Pads & Lotus Blossoms ---
  const lilySpots: Array<{ x: number; z: number; s: number; rot: number; lotus: boolean }> = [];
  for (let i = 0; i < 800 && lilySpots.length < 105; i++) {
    const x = (rng() * 2 - 1) * 54;
    const z = (rng() * 2 - 1) * 54;
    if (map.getHeight(x, z) > waterY - 0.16) continue;
    lilySpots.push({ x, z, s: 0.45 + rng() * 0.55, rot: rng() * Math.PI * 2, lotus: i % 5 === 0 });
  }
  if (lilySpots.length > 0) {
    const padGeo = trackGeo(new THREE.CylinderGeometry(0.9, 0.9, 0.04, 10, 1, false, 0, Math.PI * 1.88));
    const matPad = trackMat(new THREE.MeshStandardMaterial({ color: 0x2f7553, roughness: 0.72 }));
    const padM = createMatrixCollector();
    const lotusM = createMatrixCollector();

    for (const l of lilySpots) {
      padM.push(l.x, waterY + 0.03, l.z, l.s, 1, l.s, 0, l.rot, 0);
      if (l.lotus) {
        lotusM.pushPosScale(l.x, waterY + 0.12, l.z, l.s, l.s * 0.65, l.s);
      }
    }
    tracker.buildInstanced(padGeo, matPad, padM.matrices, { castShadow: false, receiveShadow: false });

    if (lotusM.matrices.length > 0) {
      const lotusGeo = trackGeo(new THREE.DodecahedronGeometry(0.28, 0));
      const matLotus = trackMat(new THREE.MeshBasicMaterial({ color: 0xf9a8d4 }));
      tracker.buildInstanced(lotusGeo, matLotus, lotusM.matrices, { castShadow: false, receiveShadow: false });
    }
  }

  // --- 16. Shoreline Reeds & Cattails ---
  const reedPositions: Array<{ x: number; y: number; z: number; h: number; rotY: number; tilt: number }> = [];
  for (let i = 0; i < 1800 && reedPositions.length < 340; i++) {
    const x = (rng() * 2 - 1) * 58;
    const z = (rng() * 2 - 1) * 62;
    const gy = map.getHeight(x, z);
    if (gy < waterY - 0.16 || gy > waterY + 0.24) continue;
    if (Math.hypot(x, z) < 13.8) continue;
    reedPositions.push({
      x,
      y: gy,
      z,
      h: 0.9 + rng() * 0.95,
      rotY: rng() * Math.PI * 2,
      tilt: (rng() - 0.5) * 0.25,
    });
  }
  if (reedPositions.length > 0) {
    const reedGeo = trackGeo(new THREE.CylinderGeometry(0.025, 0.055, 1, 4));
    reedGeo.translate(0, 0.5, 0);
    const cattailGeo = trackGeo(new THREE.CylinderGeometry(0.075, 0.075, 0.26, 6));
    const matReed = trackMat(new THREE.MeshStandardMaterial({ color: 0x4c7847, roughness: 0.92 }));
    const matCattail = trackMat(new THREE.MeshStandardMaterial({ color: 0x523420, roughness: 0.95 }));

    const reedM = createMatrixCollector();
    const headM = createMatrixCollector();
    const headCount = Math.floor(reedPositions.length * 0.7);

    reedPositions.forEach((r, idx) => {
      for (let k = 0; k < 3; k++) {
        const ang = r.rotY + k * 2.1;
        const h = r.h * (0.78 + (k % 2) * 0.3);
        const bx = r.x + Math.cos(ang) * 0.18;
        const bz = r.z + Math.sin(ang) * 0.18;
        const rx = r.tilt * (k === 1 ? -1 : 1);
        const rz = r.tilt * 0.55;
        reedM.push(bx, r.y - 0.05, bz, 1.1, h, 1.1, rx, ang, rz);

        if (k === 0 && idx < headCount) {
          headM.push(bx, r.y + h * 0.86, bz, 1, 1, 1, rx, ang, rz);
        }
      }
    });
    tracker.buildInstanced(reedGeo, matReed, reedM.matrices, { castShadow: false, receiveShadow: false });
    if (headM.matrices.length > 0) {
      tracker.buildInstanced(cattailGeo, matCattail, headM.matrices, { castShadow: false, receiveShadow: false });
    }
  }

  // --- 17. Subtle atmospheric particles (soft teal mist spores + minimal warm camp fireflies) ---
  const cyanPos: number[] = [];
  for (let i = 0; i < 420 && cyanPos.length < 140 * 3; i++) {
    const x = (rng() * 2 - 1) * 52;
    const z = (rng() * 2 - 1) * 52;
    if (map.getHeight(x, z) >= waterY - 0.02) continue;
    cyanPos.push(x, waterY + 0.14 + rng() * 0.72, z);
  }

  // Dramatically toned down: only 28 tiny warm fireflies clustered around the goblin camp
  const amberPos: number[] = [];
  const fireflyAnchors: Array<[number, number]> = [
    [-10.0, 6.9],
    [10.0, -6.9],
    [5.3, 14.0],
    [-5.3, -14.0],
  ];
  for (let i = 0; i < 28; i++) {
    const [ax, az] = fireflyAnchors[i % fireflyAnchors.length];
    const ang = rng() * Math.PI * 2;
    const rad = 1.2 + rng() * 4.5;
    amberPos.push(ax + Math.cos(ang) * rad, CAMP_FLOOR_Y + 0.9 + rng() * 1.9, az + Math.sin(ang) * rad);
  }

  const makePoints = (arr: number[], color: number, size: number, opacity: number) => {
    if (arr.length === 0) return null;
    const g = trackGeo(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
    const m = trackMat(
      new THREE.PointsMaterial({ color, size, transparent: true, opacity, depthWrite: false })
    );
    const pts = new THREE.Points(g, m);
    group.add(pts);
    return pts;
  };
  const cyanSpores = makePoints(cyanPos, 0x7ce8d8, 0.3, 0.42);
  const amberFireflies = makePoints(amberPos, 0xffcf70, 0.24, 0.44);

  return finalizeMapVisual(group, tracker, (time) => {
    anim.update(time);
    waterTex.offset.set(time * 0.018, time * 0.012);
    matWater.opacity = 0.72 + Math.sin(time * 1.15) * 0.04;

    if (captureRingMesh) {
      captureRingMesh.rotation.z = time * 0.2;
      matGlowRing.opacity = 0.36 + Math.sin(time * 2.1) * 0.12;
    }

    for (const fl of animatedFlames) {
      const flick = 0.86 + Math.sin(time * 11.5 + fl.phase) * 0.14 + Math.cos(time * 19.0 + fl.phase) * 0.08;
      fl.mesh.scale.y = fl.baseScaleY * flick;
    }
    for (const f of animatedFlags) {
      f.mesh.rotation.y = f.baseRotY + Math.sin(time * 3.8 + f.phase) * f.amp;
    }
    for (const mb of mudBubbles) {
      const pop = 0.7 + 0.45 * (0.5 + 0.5 * Math.sin(time * 2.4 + mb.phase));
      mb.mesh.scale.set(mb.baseScale * pop, mb.baseScale * 0.35 * pop, mb.baseScale * pop);
    }
    if (cyanSpores) {
      cyanSpores.position.y = Math.sin(time * 0.9) * 0.18;
    }
    if (amberFireflies) {
      amberFireflies.position.y = Math.cos(time * 0.7) * 0.22;
    }
  });
}