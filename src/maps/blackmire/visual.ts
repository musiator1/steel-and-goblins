import * as THREE from 'three';
import type { BoxBlock, MapData } from '../types';
import type { MapVisual } from '../visualTypes';
import {
  BOARDWALK_LINKS,
  CAMP_FLOOR_Y,
  ENTRY_GATES,
  SHRINE_ISLETS,
  TENT_DECK_Y,
  clamp01,
  createSeededRng,
  hash2D,
  smoothstep,
} from './data';
import {
  makeFabricTexture,
  makeMarshGroundTexture,
  makeMossStoneTexture,
  makeRoofSlateTexture,
  makeSwampRingTexture,
  makeWaterRippleTexture,
  makeWeatheredPlankTexture,
  scaleBoxUVs,
  scaleCylinderSideUVs,
} from './textures';

export function buildBlackmireVisual(map: MapData): MapVisual {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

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

  // --- Shared transform helpers ---
  const _mat = new THREE.Matrix4();
  const _q = new THREE.Quaternion();
  const _s = new THREE.Vector3();
  const _p = new THREE.Vector3();
  const _e = new THREE.Euler();

  // --- Animated & instanced collectors ---
  const animatedFlames: Array<{ mesh: THREE.Mesh; baseScaleY: number; phase: number }> = [];
  const animatedFlags: Array<{ mesh: THREE.Object3D; baseRotY: number; phase: number; amp: number }> = [];
  const flickerLights: Array<{ light: THREE.PointLight; base: number; phase: number }> = [];
  const mudBubbles: Array<{ mesh: THREE.Mesh; baseScale: number; phase: number }> = [];
  const merlonMatrices: THREE.Matrix4[] = [];
  const stakeMatrices: THREE.Matrix4[] = [];
  let captureRingMesh: THREE.Mesh | null = null;

  const pushMerlon = (x: number, y: number, z: number, sx: number, sy: number, sz: number, rotY = 0) => {
    _p.set(x, y, z);
    _e.set(0, rotY, 0);
    _q.setFromEuler(_e);
    _s.set(sx, sy, sz);
    _mat.compose(_p, _q, _s);
    merlonMatrices.push(_mat.clone());
  };

  const pushStake = (x: number, y: number, z: number, h: number, rotX: number, rotY: number, rotZ = 0) => {
    _p.set(x, y + h * 0.42, z);
    _e.set(rotX, rotY, rotZ);
    _q.setFromEuler(_e);
    _s.set(0.18, h, 0.18);
    _mat.compose(_p, _q, _s);
    stakeMatrices.push(_mat.clone());
  };

  // --- 1. Terrain with lagoon bed, mud pits, village dirt, moss & cliff vertex colors ---
  const tGeo = trackGeo(new THREE.BufferGeometry());
  tGeo.setAttribute('position', new THREE.BufferAttribute(map.terrain.positions, 3));
  tGeo.setAttribute('uv', new THREE.BufferAttribute(map.terrain.uvs, 2));
  tGeo.setIndex(new THREE.BufferAttribute(map.terrain.indices, 1));
  tGeo.computeVertexNormals();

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
  tGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const terrainMesh = new THREE.Mesh(tGeo, matTerrain);
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);

  // --- 2. Animated turquoise lagoon water sheet ---
  const waterGeo = trackGeo(new THREE.PlaneGeometry(168, 176, 1, 1));
  waterGeo.rotateX(-Math.PI / 2);
  const waterPlane = new THREE.Mesh(waterGeo, matWater);
  waterPlane.position.set(0, waterY, 0);
  waterPlane.receiveShadow = true;
  group.add(waterPlane);

  // --- 3. Reusable flame / brazier / pennant helpers ---
  const flameGeo = trackGeo(new THREE.ConeGeometry(0.24, 0.78, 6));
  const flameInnerGeo = trackGeo(new THREE.ConeGeometry(0.13, 0.45, 5));
  const brazierBaseGeo = trackGeo(new THREE.CylinderGeometry(0.36, 0.48, 0.95, 8));
  const flagClothGeo = trackGeo(new THREE.BoxGeometry(1.9, 0.96, 0.06));
  flagClothGeo.translate(0.95, 0, 0);
  const poleGeo = trackGeo(new THREE.CylinderGeometry(0.06, 0.075, 4.4, 6));
  const pennantGeo = trackGeo(new THREE.PlaneGeometry(1.2, 0.44));
  pennantGeo.translate(0.6, 0, 0);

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
    const pole = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.05, 0.065, poleH, 6)), matTimber);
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
    const stiltGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.24, 2.35, 7));
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const stilt = new THREE.Mesh(stiltGeo, matTimber);
        stilt.position.set(sx * (halfW + 0.2), -1.18, sz * (halfD + 0.28));
        stilt.castShadow = true;
        g.add(stilt);
      }
    }

    // Main canvas tent body
    const baseWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(b.sx - 0.14, wallH, b.sz - 0.14)), fabricMat);
    baseWall.position.y = wallH * 0.5 + 0.04;
    baseWall.castShadow = true;
    baseWall.receiveShadow = true;
    g.add(baseWall);

    // Corner support poles
    const cornerPoleGeo = trackGeo(new THREE.CylinderGeometry(0.08, 0.1, wallH + 0.4, 6));
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const p = new THREE.Mesh(cornerPoleGeo, matTimber);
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
    const patch = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.95, 0.05, 0.8)), patchMat);
    const sideSign = idx % 2 === 0 ? -1 : 1;
    patch.position.set(sideSign * 1.15, wallH + roofPeak * 0.4, -0.35);
    patch.rotation.z = sideSign * -patchSlope;
    g.add(patch);

    // Ridge beam & crossed tribal poles at front/rear gable peaks
    const ridgeBeam = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.065, 0.065, roofDepth + 0.65, 6)), matTimber);
    ridgeBeam.rotation.x = Math.PI / 2;
    ridgeBeam.position.set(0, wallH + roofPeak - 0.1, 0);
    g.add(ridgeBeam);

    for (const endZ of [-1, 1]) {
      for (const tilt of [-1, 1]) {
        const crossPole = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.055, 0.065, 1.35, 5)), matTimber);
        crossPole.position.set(tilt * 0.24, wallH + roofPeak + 0.12, endZ * (halfD + eaveZ - 0.02));
        crossPole.rotation.z = tilt * 0.44;
        g.add(crossPole);
      }
    }

    // Recessed dark entrance facing +Z (into central capture ring)
    const doorW = 1.65;
    const doorH = 1.6;
    const door = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(doorW, doorH, 0.14)), matDarkCanvas);
    door.position.set(0, doorH * 0.5 + 0.04, halfD - 0.04);
    const lintel = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(doorW + 0.46, 0.14, 0.26)), matTimber);
    lintel.position.set(0, doorH + 0.08, halfD + 0.04);
    g.add(door, lintel);

    for (const sx of [-1, 1]) {
      const post = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.075, 0.085, doorH + 0.22, 6)), matTimber);
      post.position.set(sx * (doorW * 0.5 + 0.12), doorH * 0.5 + 0.04, halfD + 0.06);
      const flap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.54, doorH * 0.88, 0.08)), patchMat);
      flap.position.set(sx * (doorW * 0.5 + 0.05), doorH * 0.5, halfD + 0.1);
      flap.rotation.z = sx * -0.18;
      g.add(post, flap);
    }

    // Hanging cyan witchlight charm beside the doorway
    const charmLantern = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.24, 0.34, 0.24)), matFlameCyan);
    charmLantern.position.set(doorW * 0.5 + 0.42, 1.48, halfD + 0.25);
    g.add(charmLantern);

    // Guy ropes anchored to the stilt deck corners
    for (const sx of [-1, 1]) {
      const rope = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.015, 0.015, 1.18, 4)), matRope);
      rope.position.set(sx * (halfW + 0.32), 0.65, 0.2);
      rope.rotation.z = sx * 0.42;
      g.add(rope);
    }

    // Tattered goblin roof flag
    const flagTopY = wallH + roofPeak;
    const miniPole = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.035, 0.04, 1.25, 5)), matTimber);
    miniPole.position.set(0, flagTopY + 0.52, 0.22);
    const pivot = new THREE.Group();
    pivot.position.set(0, flagTopY + 0.96, 0.22);
    const fMesh = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(0.95, 0.38)),
      idx % 2 === 0 ? matGoblinFlag : matGoblinFlagAlt
    );
    fMesh.position.x = 0.475;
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
      const h = 3.0 + (Math.abs(s) % 2) * 0.68;
      pushStake(wx, -0.45, wz, h + 1.0, -0.14 * cosR, rot, 0.14 * sinR);
    }
  };

  // --- 5. Timber Boardwalk Bridges with pilings & small cyan/amber lanterns ---
  const railGeoBase = trackGeo(new THREE.BoxGeometry(0.26, 0.26, 1));
  const pileGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.24, 1, 7));
  const armGeo = trackGeo(new THREE.BoxGeometry(0.65, 0.14, 0.14));
  const lanternGlassGeo = trackGeo(new THREE.BoxGeometry(0.28, 0.4, 0.28));
  const lanternCapGeo = trackGeo(new THREE.ConeGeometry(0.3, 0.24, 4));

  const pileMatrices: THREE.Matrix4[] = [];
  const armMatrices: THREE.Matrix4[] = [];
  const cyanLanternMatrices: THREE.Matrix4[] = [];
  const amberLanternMatrices: THREE.Matrix4[] = [];
  const lanternCapMatrices: THREE.Matrix4[] = [];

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
      const curb = new THREE.Mesh(railGeoBase, matTimber);
      curb.scale.set(1, 1, len + 0.6);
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

        _p.set(px, (topY + bottomY) * 0.5, pz);
        _q.identity();
        _s.set(1, topY - bottomY, 1);
        _mat.compose(_p, _q, _s);
        pileMatrices.push(_mat.clone());

        if (hasLantern) {
          const inward = -side;
          _p.set(px + rx * inward * 0.25, topY - 0.12, pz + rz * inward * 0.25);
          _e.set(0, yaw, 0);
          _q.setFromEuler(_e);
          _s.set(1, 1, 1);
          _mat.compose(_p, _q, _s);
          armMatrices.push(_mat.clone());

          const lx = px + rx * inward * 0.5;
          const lz = pz + rz * inward * 0.5;
          _p.set(lx, topY - 0.5, lz);
          _mat.compose(_p, _q, _s);
          if (s % 4 === 1) {
            cyanLanternMatrices.push(_mat.clone());
          } else {
            amberLanternMatrices.push(_mat.clone());
          }

          _p.set(lx, topY - 0.18, lz);
          _mat.compose(_p, _q, _s);
          lanternCapMatrices.push(_mat.clone());
        }
      }
    }
  }

  const buildInst = (geo: THREE.BufferGeometry, mat: THREE.Material, mats: THREE.Matrix4[], cast = false) => {
    if (mats.length === 0) return;
    const inst = new THREE.InstancedMesh(geo, mat, mats.length);
    inst.castShadow = cast;
    inst.receiveShadow = true;
    mats.forEach((m, i) => inst.setMatrixAt(i, m));
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    group.add(inst);
  };
  buildInst(pileGeo, matTimber, pileMatrices, true);
  buildInst(armGeo, matTimber, armMatrices, false);
  buildInst(lanternGlassGeo, matFlameCyan, cyanLanternMatrices, false);
  buildInst(lanternGlassGeo, matFlameAmber, amberLanternMatrices, false);
  buildInst(lanternCapGeo, matIron, lanternCapMatrices, false);

  // --- 6. Goblin Camp Entrance Totem Archways (high clearance, frames the village!) ---
  ENTRY_GATES.forEach((gate, gIdx) => {
    const g = new THREE.Group();
    const gy = map.getHeight(gate.x, gate.z);
    g.position.set(gate.x, gy, gate.z);
    g.rotation.y = gate.rotY;

    const beamY = 6.9;
    const pGeo = trackGeo(new THREE.CylinderGeometry(0.22, 0.34, beamY + 1.4, 7));
    for (const side of [-1, 1] as const) {
      const post = new THREE.Mesh(pGeo, matTimber);
      post.position.set(side * gate.halfSpan, (beamY + 0.6) * 0.5, 0);
      post.castShadow = true;
      g.add(post);

      // Diagonal corner brace
      const brace = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.2, 2.2, 0.2)), matTimber);
      brace.position.set(side * (gate.halfSpan - 0.72), beamY - 0.85, 0);
      brace.rotation.z = side * 0.78;
      g.add(brace);

      // Dangling cyan witchlight lantern framing the entry gap
      const lBox = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.32, 0.44, 0.32)), matFlameCyan);
      lBox.position.set(side * (gate.halfSpan - 1.35), beamY - 0.72, 0);
      g.add(lBox);
    }

    const cross = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.2, 0.22, gate.halfSpan * 2 + 2.2, 7)),
      matTimber
    );
    cross.rotation.z = Math.PI / 2;
    cross.position.set(0, beamY, 0);
    cross.castShadow = true;
    g.add(cross);

    // Tattered war banners hanging from top beam (outside center camera height)
    for (const bx of [-2.4, 2.4]) {
      const cloth = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.85, 1.5, 0.06)),
        (gIdx + (bx > 0 ? 1 : 0)) % 2 === 0 ? matGoblinFlag : matGoblinFlagAlt
      );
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

  // --- 9. Boxes (keeps, wing walls, barbicans, camp tents, ruins, canyon walls) ---
  const windowGeo = trackGeo(new THREE.BoxGeometry(1.1, 1.75, 0.16));
  let campIdx = 0;

  for (const b of map.boxes) {
    if (b.kind === 'camp') {
      buildSwampGoblinTent(b, campIdx++);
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
      const frame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.1, 2.25, 0.18)), matGold);
      frame.position.set(b.cx + fx * (b.sz * 0.5 + 0.08), b.cy + 0.25, b.cz + fz * (b.sz * 0.5 + 0.08));
      frame.rotation.y = rotY;
      const core = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.75, 1.9, 0.22)), bannerMat);
      core.position.set(b.cx + fx * (b.sz * 0.5 + 0.1), b.cy + 0.25, b.cz + fz * (b.sz * 0.5 + 0.1));
      core.rotation.y = rotY;
      group.add(frame, core);

      for (const tx of [-2.8, 2.8]) {
        const px = b.cx + rx * tx + fx * (b.sz * 0.5 + 0.22);
        const pz = b.cz + rz * tx + fz * (b.sz * 0.5 + 0.22);
        const cup = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.2, 0.1, 0.24, 6)), matIron);
        cup.position.set(px, b.cy + 0.72, pz);
        group.add(cup);
        addFlame(px, b.cy + 0.84, pz, 'amber', 0.65, tx + (isBlue ? 0.4 : 2.1));
      }

      for (let i = 0; i < 4; i++) {
        const mx = -2.85 + i * 1.9;
        pushMerlon(b.cx + rx * mx + fx * (b.sz * 0.5 - 0.3), topY + 0.42, b.cz + rz * mx + fz * (b.sz * 0.5 - 0.3), 1.1, 0.82, 0.55, rotY);
      }
      continue;
    }

    if (b.kind === 'keep') {
      const count = Math.max(3, Math.floor(b.sx / 2.9));
      for (let i = 0; i < count; i++) {
        const localX = -b.sx * 0.5 + 1.4 + (i / Math.max(1, count - 1)) * (b.sx - 2.8);
        for (const sideZ of [-1, 1]) {
          const localZ = sideZ * (b.sz * 0.5 - 0.42);
          pushMerlon(
            b.cx + rx * localX + fx * localZ,
            topY + 0.45,
            b.cz + rz * localX + fz * localZ,
            1.15,
            0.9,
            0.72,
            rotY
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

      const bigBanner = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.2, 6.2, 0.14)), bannerMat);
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
      const ringDisc = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(c.radius, c.radius, c.height, 44)),
        matRing
      );
      ringDisc.position.set(c.cx, c.cy, c.cz);
      ringDisc.receiveShadow = true;
      group.add(ringDisc);

      // Flat perimeter cobbles around the goblin war ring (zero knockback obstruction)
      const rimGeo = trackGeo(new THREE.BoxGeometry(1.15, 0.16, 0.5));
      for (let i = 0; i < 20; i++) {
        const a = (i / 20) * Math.PI * 2;
        const st = new THREE.Mesh(rimGeo, i % 3 === 0 ? matDarkStone : matRuin);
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

      // Flush flat ember hearth in center (purely visual, no collision)
      const hearth = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.5, 1.7, 0.08, 12)), matDarkStone);
      hearth.position.set(0, c.cy + 0.06, 0);
      const embers = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.0, 1.0, 0.09, 12)), matFlameCyan);
      embers.position.set(0, c.cy + 0.07, 0);
      group.add(hearth, embers);
      continue;
    }

    if (c.kind === 'dais') {
      const isBlue = c.team === 'blue';
      const base = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(c.radius + 0.4, c.radius + 0.65, 0.32, 18)), matDarkStone);
      base.position.set(c.cx, c.cy - 0.1, c.cz);
      base.receiveShadow = true;
      const top = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(c.radius, c.radius + 0.15, c.height, 18)), matStone);
      top.position.set(c.cx, c.cy, c.cz);
      top.receiveShadow = true;
      const ring = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(c.radius - 0.16, 0.1, 6, 32)),
        isBlue ? matBannerBlue : matBannerRed
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.set(c.cx, c.cy + c.height * 0.5 + 0.02, c.cz);
      group.add(base, top, ring);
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
    const y = map.getHeight(x, z);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const st = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(0.22, 0)), matDarkStone);
      st.position.set(x + Math.cos(a) * 0.78, y + 0.1, z + Math.sin(a) * 0.78);
      st.scale.set(1.2, 0.7, 1.0);
      group.add(st);
    }
    for (let i = 0; i < 3; i++) {
      const lg = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.075, 0.09, 1.15, 5)), matTimber);
      lg.position.set(x, y + 0.14, z);
      lg.rotation.set(Math.PI * 0.44, (i * Math.PI) / 3, 0);
      group.add(lg);
    }
    addFlame(x, y + 0.18, z, 'amber', 1.1, phase);

    if (withPot) {
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + 0.4;
        const leg = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.045, 0.055, 2.0, 5)), matTimber);
        leg.position.set(x + Math.cos(a) * 0.52, y + 0.85, z + Math.sin(a) * 0.52);
        leg.rotation.set(Math.sin(a) * 0.36, 0, -Math.cos(a) * 0.36);
        group.add(leg);
      }
      const pot = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.4, 8, 8)), matIron);
      pot.position.set(x, y + 0.84, z);
      pot.scale.set(1.0, 0.82, 1.0);
      group.add(pot);
    }

    const pt = new THREE.PointLight(0xffb454, 2.8, 22, 1.5);
    pt.position.set(x, y + 1.5, z);
    group.add(pt);
    flickerLights.push({ light: pt, base: 2.8, phase });
  };

  addCampfire(-10.0, 6.9, true, 0.4);
  addCampfire(10.0, -6.9, false, 2.2);

  // Crates & barrels tucked outside the ring in front of the other two tents
  const addCrate = (x: number, z: number, s: number, rotY: number) => {
    const y = map.getHeight(x, z);
    const c = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(s, s, s)), matPlank);
    c.position.set(x, y + s * 0.5, z);
    c.rotation.y = rotY;
    c.castShadow = true;
    c.receiveShadow = true;
    group.add(c);
  };
  const addBarrel = (x: number, z: number) => {
    const y = map.getHeight(x, z);
    const b = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.34, 0.3, 0.82, 8)), matTimber);
    b.position.set(x, y + 0.41, z);
    b.castShadow = true;
    const hoop = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.34, 0.03, 4, 10)), matIron);
    hoop.rotation.x = Math.PI / 2;
    hoop.position.set(x, y + 0.62, z);
    group.add(b, hoop);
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
  buildInst(trackGeo(new THREE.BoxGeometry(1, 1, 1)), matStone, merlonMatrices, true);
  buildInst(trackGeo(new THREE.CylinderGeometry(0.06, 0.95, 1.0, 5)), matTimber, stakeMatrices, true);

  // --- 12. Stylized Swamp Cypress Trees (buttress trunks + layered moss canopy + hanging vines) ---
  const nTrees = map.trees.length;
  if (nTrees > 0) {
    const barkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x4b3b2c, roughness: 0.96 }));
    const canopyMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92 }));
    const mossVineMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x62805e, roughness: 0.95 }));

    const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.24, 0.92, 1, 7));
    const puffGeo = trackGeo(new THREE.DodecahedronGeometry(1, 1));
    const vineGeo = trackGeo(new THREE.CylinderGeometry(0.035, 0.015, 1, 4));
    vineGeo.translate(0, -0.5, 0);

    const trunkInst = new THREE.InstancedMesh(trunkGeo, barkMat, nTrees);
    const canopyInst = new THREE.InstancedMesh(puffGeo, canopyMat, nTrees * 3);
    const vineInst = new THREE.InstancedMesh(vineGeo, mossVineMat, nTrees * 3);
    trunkInst.castShadow = true;
    trunkInst.receiveShadow = true;
    canopyInst.castShadow = true;

    const cLeaf = new THREE.Color();
    const leafPalette = ['#2f5c4d', '#3e7054', '#507c4f'];
    let cIdx = 0;
    let vIdx = 0;

    for (let i = 0; i < nTrees; i++) {
      const t = map.trees[i];
      const leanX = (hash2D(t.x, t.z) - 0.5) * 0.12;
      const leanZ = (hash2D(t.z, t.x) - 0.5) * 0.12;

      _p.set(t.x, t.y + t.trunkHeight * 0.45, t.z);
      _e.set(leanX, t.rotY, leanZ);
      _q.setFromEuler(_e);
      _s.set(t.trunkRadius * 1.85, t.trunkHeight, t.trunkRadius * 1.85);
      _mat.compose(_p, _q, _s);
      trunkInst.setMatrixAt(i, _mat);

      const topX = t.x + leanZ * t.trunkHeight * 0.45;
      const topY = t.y + t.trunkHeight * 0.88;
      const topZ = t.z - leanX * t.trunkHeight * 0.45;

      for (let k = 0; k < 3; k++) {
        const ang = t.rotY + k * 2.15;
        const off = k === 0 ? 0 : t.canopyRadius * 0.45;
        const scaleR = t.canopyRadius * (k === 0 ? 0.96 : 0.68);
        _p.set(topX + Math.cos(ang) * off, topY + (k === 0 ? 0.55 : -0.15), topZ + Math.sin(ang) * off);
        _e.set((k - 1) * 0.12, ang, k === 1 ? 0.1 : -0.08);
        _q.setFromEuler(_e);
        _s.set(scaleR, t.canopyHeight * (k === 0 ? 0.55 : 0.42), scaleR * 0.92);
        _mat.compose(_p, _q, _s);
        canopyInst.setMatrixAt(cIdx, _mat);
        canopyInst.setColorAt(cIdx, cLeaf.set(leafPalette[(i + k) % leafPalette.length]));
        cIdx++;

        const vx = topX + Math.cos(ang + 0.5) * t.canopyRadius * 0.68;
        const vz = topZ + Math.sin(ang + 0.5) * t.canopyRadius * 0.68;
        const vLen = 1.6 + hash2D(t.x + k, t.z) * 1.4;
        _p.set(vx, topY - 0.1, vz);
        _q.identity();
        _s.set(1.2, vLen, 1.2);
        _mat.compose(_p, _q, _s);
        vineInst.setMatrixAt(vIdx++, _mat);
      }
    }
    trunkInst.instanceMatrix.needsUpdate = true;
    canopyInst.instanceMatrix.needsUpdate = true;
    if (canopyInst.instanceColor) canopyInst.instanceColor.needsUpdate = true;
    vineInst.instanceMatrix.needsUpdate = true;
    trunkInst.computeBoundingSphere();
    canopyInst.computeBoundingSphere();
    vineInst.computeBoundingSphere();
    group.add(trunkInst, canopyInst, vineInst);
  }

  // --- 13. Instanced mossy boulders ---
  const nRocks = map.boulders.length;
  if (nRocks > 0) {
    const rockGeo = trackGeo(new THREE.DodecahedronGeometry(1, 0));
    const matRock = trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.94 }));
    const rockInst = new THREE.InstancedMesh(rockGeo, matRock, nRocks);
    rockInst.castShadow = true;
    rockInst.receiveShadow = true;
    const cRock = new THREE.Color();
    for (let i = 0; i < nRocks; i++) {
      const r = map.boulders[i];
      _p.set(r.x, r.y, r.z);
      _e.set(r.rotX, r.rotY, r.rotZ);
      _q.setFromEuler(_e);
      _s.set(r.sx, r.sy, r.sz);
      _mat.compose(_p, _q, _s);
      rockInst.setMatrixAt(i, _mat);
      rockInst.setColorAt(i, cRock.set(i % 2 === 0 ? '#5c6b66' : '#4d574c'));
    }
    rockInst.instanceMatrix.needsUpdate = true;
    if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
    rockInst.computeBoundingSphere();
    group.add(rockInst);
  }

  // --- 14. Glowing Bioluminescent Swamp Mushrooms (mostly teal, sparse muted amber) ---
  const mushroomSpots: Array<{ x: number; y: number; z: number; s: number; cyan: boolean }> = [];
  for (let i = 0; i < 650 && mushroomSpots.length < 44; i++) {
    const x = (rng() * 2 - 1) * 54;
    const z = (rng() * 2 - 1) * 56;
    const gy = map.getHeight(x, z);
    if (gy < 0.1 || gy > 1.35) continue;
    if (Math.hypot(x, z) < 15.2) continue;
    let nearBridge = false;
    for (const l of BOARDWALK_LINKS) {
      const abx = l.bx - l.ax;
      const abz = l.bz - l.az;
      const t = clamp01(((x - l.ax) * abx + (z - l.az) * abz) / (abx * abx + abz * abz));
      if (Math.hypot(x - (l.ax + abx * t), z - (l.az + abz * t)) < 3.8) {
        nearBridge = true;
        break;
      }
    }
    if (nearBridge) continue;
    mushroomSpots.push({ x, y: gy, z, s: 0.44 + rng() * 0.48, cyan: i % 4 !== 0 });
  }
  if (mushroomSpots.length > 0) {
    const stemGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.16, 0.7, 6));
    const capGeo = trackGeo(new THREE.SphereGeometry(0.44, 9, 6, 0, Math.PI * 2, 0, Math.PI * 0.55));
    const matStem = trackMat(new THREE.MeshStandardMaterial({ color: 0xd0c9bc, roughness: 0.9 }));
    const matCap = trackMat(new THREE.MeshBasicMaterial({ color: 0xffffff }));
    const stemInst = new THREE.InstancedMesh(stemGeo, matStem, mushroomSpots.length);
    const capInst = new THREE.InstancedMesh(capGeo, matCap, mushroomSpots.length);
    const cCap = new THREE.Color();

    mushroomSpots.forEach((m, i) => {
      _p.set(m.x, m.y + 0.34 * m.s, m.z);
      _q.identity();
      _s.set(m.s, m.s, m.s);
      _mat.compose(_p, _q, _s);
      stemInst.setMatrixAt(i, _mat);

      _p.set(m.x, m.y + 0.64 * m.s, m.z);
      _s.set(m.s * 1.15, m.s * 0.8, m.s * 1.15);
      _mat.compose(_p, _q, _s);
      capInst.setMatrixAt(i, _mat);
      capInst.setColorAt(i, cCap.set(m.cyan ? '#2dd4bf' : '#d99b38'));
    });
    stemInst.instanceMatrix.needsUpdate = true;
    capInst.instanceMatrix.needsUpdate = true;
    if (capInst.instanceColor) capInst.instanceColor.needsUpdate = true;
    stemInst.computeBoundingSphere();
    capInst.computeBoundingSphere();
    group.add(stemInst, capInst);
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
    const padInst = new THREE.InstancedMesh(padGeo, matPad, lilySpots.length);

    const lotusSpots = lilySpots.filter((l) => l.lotus);
    const lotusGeo = trackGeo(new THREE.DodecahedronGeometry(0.28, 0));
    const matLotus = trackMat(new THREE.MeshBasicMaterial({ color: 0xf9a8d4 }));
    const lotusInst = new THREE.InstancedMesh(lotusGeo, matLotus, lotusSpots.length);

    lilySpots.forEach((l, i) => {
      _p.set(l.x, waterY + 0.03, l.z);
      _e.set(0, l.rot, 0);
      _q.setFromEuler(_e);
      _s.set(l.s, 1, l.s);
      _mat.compose(_p, _q, _s);
      padInst.setMatrixAt(i, _mat);
    });
    lotusSpots.forEach((l, i) => {
      _p.set(l.x, waterY + 0.12, l.z);
      _q.identity();
      _s.set(l.s, l.s * 0.65, l.s);
      _mat.compose(_p, _q, _s);
      lotusInst.setMatrixAt(i, _mat);
    });
    padInst.instanceMatrix.needsUpdate = true;
    lotusInst.instanceMatrix.needsUpdate = true;
    padInst.computeBoundingSphere();
    lotusInst.computeBoundingSphere();
    group.add(padInst, lotusInst);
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

    const reedInst = new THREE.InstancedMesh(reedGeo, matReed, reedPositions.length * 3);
    const headCount = Math.floor(reedPositions.length * 0.7);
    const headInst = new THREE.InstancedMesh(cattailGeo, matCattail, headCount);

    let rIdx = 0;
    let hIdx = 0;
    reedPositions.forEach((r, idx) => {
      for (let k = 0; k < 3; k++) {
        const ang = r.rotY + k * 2.1;
        const h = r.h * (0.78 + (k % 2) * 0.3);
        const bx = r.x + Math.cos(ang) * 0.18;
        const bz = r.z + Math.sin(ang) * 0.18;
        _p.set(bx, r.y - 0.05, bz);
        _e.set(r.tilt * (k === 1 ? -1 : 1), ang, r.tilt * 0.55);
        _q.setFromEuler(_e);
        _s.set(1.1, h, 1.1);
        _mat.compose(_p, _q, _s);
        reedInst.setMatrixAt(rIdx++, _mat);

        if (k === 0 && idx < headCount) {
          _p.set(bx, r.y + h * 0.86, bz);
          _s.set(1, 1, 1);
          _mat.compose(_p, _q, _s);
          headInst.setMatrixAt(hIdx++, _mat);
        }
      }
    });
    reedInst.instanceMatrix.needsUpdate = true;
    headInst.instanceMatrix.needsUpdate = true;
    reedInst.computeBoundingSphere();
    headInst.computeBoundingSphere();
    group.add(reedInst, headInst);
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

  return {
    group,
    update(time: number) {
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
      for (const pl of flickerLights) {
        pl.light.intensity = pl.base * (0.9 + Math.sin(time * 8.5 + pl.phase) * 0.1);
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
    },
    dispose() {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      for (const t of textures) t.dispose();
    },
  };
}