import type { Team, Vec3 } from '../../types';
import type {
  BallistaDef,
  BoulderProp,
  BoxBlock,
  CatapultDef,
  CylinderBlock,
  ExplosiveBarrelDef,
  LadderDef,
  MapData,
  MapMarkers,
  TreeProp,
} from '../types';
import { band, createSeededRng, distToSegment, lerp, smoothstep } from '../shared/math';
import { buildTerrainBuffers } from '../shared/terrain';

export const FOREST_VALLEY_SEED = 20261225;

// ---------- Pomocnicze funkcje terenu ----------

export function streamCenterZAt(x: number): number {
  return Math.sin((x - 36) * 0.16) * 1.35;
}

// ---------- Profil wysokości terenu ----------

export function getForestValleyHeight(x: number, z: number): number {
  const castleHeight = 3.6;

  // Wywyższenia pod oba zamki (Z <= -38 i Z >= +38)
  const hCastles = band(x, 24, 38) * smoothstep(18, 38, Math.abs(z)) * castleHeight;

  // Zachodni grzbiet (X ~ -36) i wschodni wąwóz (X ~ +36)
  const hRidge = band(x + 36, 6, 17) * band(z, 11, 30) * 3.2;
  const hRavine = -band(x - 36, 5, 16) * band(z, 10, 28) * 1.7;

  // Maski płaskich stref: główna droga, polana goblinów, dziedzińce zamków
  const roadFlat = band(x, 6.5, 12.5) * band(z, 0, 44);
  const clearingFlat = band(Math.hypot(x, z), 13.5, 20.5);
  const castleFlat = band(x, 24, 32) * smoothstep(35, 39, Math.abs(z));
  const detailSuppression = Math.max(roadFlat, clearingFlat, castleFlat);

  const rolling =
    (Math.sin(x * 0.08 + 0.4) * Math.cos(z * 0.072 - 0.25) * 0.75 +
      Math.sin((x - z) * 0.048) * 0.45) *
    (1 - detailSuppression);

  let h = hCastles + (hRidge + hRavine) * (1 - detailSuppression) + rolling;

  // Wyrównanie kluczowych aren pod walkę
  h = lerp(h, 0.0, clearingFlat);
  h = lerp(h, castleHeight, castleFlat);

  // Naturalne koryto strumienia pod mostem we Wschodnim Wąwozie (płynie wzdłuż X przy Z ~ 0)
  const streamEnvX = smoothstep(21.5, 27.5, x) * (1 - smoothstep(50.0, 59.0, x));
  const streamCut = band(z - streamCenterZAt(x), 1.4, 3.8) * streamEnvX * 0.72;
  h -= streamCut;

  // Łagodne, zalesione wzgórza zamykające dolinę (bez stromych skalnych klifów)
  const rimX = smoothstep(52.5, 75.0, Math.abs(x));
  const rimZ = smoothstep(70.5, 92.0, Math.abs(z));
  const rim = Math.max(rimX, rimZ);
  const rimNoise =
    0.82 +
    0.22 * Math.sin(x * 0.13 + z * 0.11) +
    0.08 * Math.cos(x * 0.23 - z * 0.19);
  h += rim * 12.2 * rimNoise;

  return h;
}

// ---------- Stałe układu wioski goblinów ----------

export const CAMP_CORNERS: Array<[number, number, number]> = [
  [-14.5, -14.5, Math.PI * 0.25],
  [14.5, -14.5, -Math.PI * 0.25],
  [-14.5, 14.5, Math.PI * 0.75],
  [14.5, 14.5, -Math.PI * 0.75],
];

// ---------- Generowanie mapy (sztywna baza + seed) ----------

export function generateForestValleyMap(seed = FOREST_VALLEY_SEED): MapData {
  const rng = createSeededRng(seed);
  const boxes: BoxBlock[] = [];
  const cylinders: CylinderBlock[] = [];
  const trees: TreeProp[] = [];
  const boulders: BoulderProp[] = [];
  const ladders: LadderDef[] = [];
  const catapults: CatapultDef[] = [];
  const ballistas: BallistaDef[] = [];
  const explosiveBarrels: ExplosiveBarrelDef[] = [];

  const addBoxOnGround = (
    cx: number,
    cz: number,
    sx: number,
    sy: number,
    sz: number,
    kind: BoxBlock['kind'],
    sink = 0.6,
    rotY = 0,
    style?: BoxBlock['style'],
    team?: 'blue' | 'red'
  ) => {
    const groundY = getForestValleyHeight(cx, cz);
    boxes.push({ cx, cy: groundY - sink + sy / 2, cz, sx, sy, sz, rotY, kind, style, team });
  };

  const addCylinderOnGround = (
    cx: number,
    cz: number,
    radius: number,
    height: number,
    kind: CylinderBlock['kind'],
    collidable = true,
    sink = 0.6,
    team?: 'blue' | 'red'
  ) => {
    const groundY = getForestValleyHeight(cx, cz);
    cylinders.push({ cx, cy: groundY - sink + height / 2, cz, radius, height, kind, collidable, team });
  };

  const getLadderBottomY = (x: number, z: number, normalX: number, normalZ: number): number =>
    Math.min(
      getForestValleyHeight(x, z),
      getForestValleyHeight(x + normalX * 0.65, z + normalZ * 0.65)
    );

  const addCatapult = (
    team: Team,
    x: number,
    z: number,
    landingX: number,
    landingZ: number,
    arcHeight = 14.5
  ) => {
    const y = getForestValleyHeight(x, z);
    const landingY = getForestValleyHeight(landingX, landingZ);
    catapults.push({
      team,
      x,
      y,
      z,
      facingYaw: Math.atan2(-(landingX - x), -(landingZ - z)),
      landing: { x: landingX, y: landingY, z: landingZ },
      arcHeight,
    });
  };

  const addBarrel = (x: number, z: number, y = getForestValleyHeight(x, z)) => {
    explosiveBarrels.push({ x, y, z });
  };

  // 1. Dwa symetryczne zamki (side = +1 Blue na +Z, -1 Red na -Z — zgodnie z sim.ts)
  for (const side of [-1, 1] as const) {
    const team: 'blue' | 'red' = side > 0 ? 'blue' : 'red';
    const frontZ = side * 39;
    const backZ = side * 65;
    const midZ = side * 52;
    const frontWallTopY = getForestValleyHeight(-18.05, frontZ) - 0.6 + 6.2;

    // Frontowy mur (brama między wieżami przy X = ±11.5 daje ~17.8 m prześwitu)
    addBoxOnGround(-18.05, frontZ, 7.9, 6.2, 2.4, 'wall', 0.6, 0, undefined, team);
    addBoxOnGround(18.05, frontZ, 7.9, 6.2, 2.4, 'wall', 0.6, 0, undefined, team);

    // Wieże przy bramie
    addCylinderOnGround(-11.5, frontZ, 2.6, 9.8, 'tower', true, 0.6, team);
    addCylinderOnGround(11.5, frontZ, 2.6, 9.8, 'tower', true, 0.6, team);

    // Mur osłonowy (barbican) blokujący strzał prosto z polany na Króla/Flagę
    addBoxOnGround(0, side * 33, 7.4, 3.8, 1.9, 'wall', 0.6, 0, 'barbican', team);

    // Boczne mury z szerokimi wyrwami (|Z| od 44 do 52 -> 8 m przejścia)
    for (const sx of [-1, 1] as const) {
      const wallX = sx * 22;
      addBoxOnGround(wallX, side * 41.5, 2.2, 6.0, 5.0, 'wall', 0.6, 0, undefined, team);
      addBoxOnGround(wallX, side * 58.5, 2.2, 6.0, 13.0, 'wall', 0.6, 0, undefined, team);
      addCylinderOnGround(wallX, frontZ, 3.2, 10.6, 'tower', true, 0.6, team);
      addCylinderOnGround(wallX, backZ, 3.2, 11.8, 'tower', true, 0.6, team);
    }

    // Tylny mur i donżon
    addBoxOnGround(0, backZ, 44, 7.6, 2.6, 'wall', 0.6, 0, undefined, team);
    addBoxOnGround(0, side * 67.5, 18, 14.5, 5.5, 'keep', 0.6, 0, undefined, team);

    // Podest Króla / Flagi
    addCylinderOnGround(0, side * 50, 4.4, 0.55, 'dais', false, 0.25, team);

    // Drabiny wyłącznie od wewnętrznej strony murów frontowych (X = ±16.5 w prześwicie między wieżami i merlonami)
    const innerWallZ = side * 40.2;

    ladders.push(
      {
        x: -16.5,
        z: innerWallZ,
        bottomY: getLadderBottomY(-16.5, innerWallZ, 0, side),
        topY: frontWallTopY,
        normalX: 0,
        normalZ: side,
        halfWidth: 0.75,
        reach: 1.15,
        exitForward: 0.95,
      },
      {
        x: 16.5,
        z: innerWallZ,
        bottomY: getLadderBottomY(16.5, innerWallZ, 0, side),
        topY: frontWallTopY,
        normalX: 0,
        normalZ: side,
        halfWidth: 0.75,
        reach: 1.15,
        exitForward: 0.95,
      }
    );

    // Balista na zachodnim murze frontowym (z = ±38.3 zostawia pełny prześwit siedziska do ±40.2)
    ballistas.push({
      team,
      x: -16.5,
      y: frontWallTopY,
      z: side * 38.3,
      baseYaw: side > 0 ? 0 : Math.PI,
      yawHalfArc: 1.2,
    });

    // Katapulta we wschodniej części dziedzińca, przerzucająca nad murem prosto na skraj polany
    addCatapult(team, 16.5, side * 47.5, 16.0, side * 2.0, 14.5);

    // Beczki: w rogu zachodniego wyłomu oraz na poboczu głównej drogi poza torem botów
    addBarrel(-20.0, side * 44.8);
    addBarrel(side > 0 ? -5.2 : 5.2, side * 24.0);

    // Płyty głównej drogi schodzącej z bramy w stronę polany
    for (let zAbs = 14; zAbs < 38; zAbs += 4) {
      const z0 = side * zAbs;
      const z1 = side * (zAbs + 4);
      const y0 = getForestValleyHeight(0, z0);
      const y1 = getForestValleyHeight(0, z1);
      const midY = (y0 + y1) * 0.5;
      const dz = z1 - z0;
      const slope = Math.atan2(y1 - y0, Math.abs(dz)) * (side > 0 ? -1 : 1);
      boxes.push({
        cx: 0,
        cy: midY + 0.04,
        cz: (z0 + z1) * 0.5,
        sx: 8.4,
        sy: 0.16,
        sz: Math.hypot(4, y1 - y0) + 0.25,
        rotX: slope,
        kind: 'road',
      });
    }
    // Łącznik pod bramą + dziedziniec przed podestem
    boxes.push({
      cx: 0,
      cy: getForestValleyHeight(0, side * 40) + 0.04,
      cz: side * 40,
      sx: 9.0,
      sy: 0.14,
      sz: 4.8,
      kind: 'road',
    });
    addBoxOnGround(0, midZ - side * 1, 9.0, 0.14, 18.0, 'road', 0.08, 0, 'courtyard', team);
  }

  // 2. Centralna polana goblinów (puste wnętrze pod walkę i AoE)
  addCylinderOnGround(0, 0, 10.5, 0.16, 'capture_ring', false, 0.06);

  // Cztery główne namioty goblinów na przekątnych (wejściem skierowane do środka polany)
  for (const [cx, cz, rotY] of CAMP_CORNERS) {
    addBoxOnGround(cx, cz, 4.8, 3.0, 3.6, 'camp', 0.5, rotY);
  }

  // Beczki wybuchowe po przekątnej za obrzeżem kręgu (poza kamieniami r = 10.62, ogniskami i dekoracyjnymi stosami)
  addBarrel(-10.6, 5.4);
  addBarrel(10.6, -5.4);

  // 3. Charakterystyczne punkty na flankach
  // Zachodni Grzbiet: obniżona kamienna platforma strażnicza + niskie osłony + neutralna balista
  const watchPlatformTopY = getForestValleyHeight(-36, 0) - 0.42 + 0.72;
  addBoxOnGround(-36, 0, 6.2, 0.72, 8.8, 'ruin', 0.42, 0, 'watch_platform');
  addBoxOnGround(-31.8, -3.5, 1.6, 2.0, 3.6, 'ruin', 0.45, 0.2, 'parapet');
  addBoxOnGround(-31.8, 3.5, 1.6, 2.0, 3.6, 'ruin', 0.45, -0.2, 'parapet');
  ballistas.push({
    x: -34.5,
    y: watchPlatformTopY,
    z: 0,
    baseYaw: -Math.PI / 2,
    yawHalfArc: 0.52,
  });

  // Wschodni Wąwóz: drewniany most niemal równo ze ścieżką, ponad korytem strumienia
  const bridgeDeckY = Math.max(getForestValleyHeight(36, -5.0), getForestValleyHeight(36, 5.0)) + 0.06;
  boxes.push({ cx: 36, cy: bridgeDeckY - 0.21, cz: 0, sx: 8.6, sy: 0.42, sz: 9.8, kind: 'bridge' });
  boxes.push({ cx: 31.8, cy: bridgeDeckY + 0.15, cz: 0, sx: 1.0, sy: 1.35, sz: 9.6, kind: 'ruin', style: 'bridge_rail' });
  boxes.push({ cx: 40.2, cy: bridgeDeckY + 0.15, cz: 0, sx: 1.0, sy: 1.35, sz: 9.6, kind: 'ruin', style: 'bridge_rail' });
  addBarrel(33.5, 0, bridgeDeckY);

  // 4. Strefa wykluczeń dla drzew, pniaków, kłód i głazów
  const isBlockedForProp = (x: number, z: number, margin: number): boolean => {
    if (Math.abs(x) <= 27 + margin && Math.abs(z) >= 31 - margin && Math.abs(z) <= 71 + margin) {
      return true;
    }
    if (Math.abs(x) <= 10.5 + margin && Math.abs(z) <= 40 + margin) return true;
    if (Math.hypot(x, z) <= 18.2 + margin) return true;
    // Otoczenie namiotów i palisad goblinów
    for (const [cx, cz] of CAMP_CORNERS) {
      if (Math.hypot(x - cx, z - cz) <= 5.4 + margin) return true;
    }
    // Koryto strumienia
    if (x > 22 && x < 54 && Math.abs(z - streamCenterZAt(x)) < 3.6 + margin) return true;
    // Boczne flanki
    if (Math.abs(x + 36) <= 6.2 + margin && Math.abs(z) <= 32 + margin) return true;
    if (Math.abs(x - 36) <= 6.2 + margin && Math.abs(z) <= 32 + margin) return true;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        if (distToSegment(x, z, sx * 36, sz * 26, sx * 22, sz * 48) < 6.4 + margin) return true;
        if (distToSegment(x, z, sx * 12, 0, sx * 36, 0) < 5.6 + margin) return true;
      }
    }
    return false;
  };

  // Drzewa wewnątrz lasu (wysoko podniesione korony pod kamerę TPP)
  let attempts = 0;
  while (trees.length < 74 && attempts < 1600) {
    attempts++;
    const x = (rng() * 2 - 1) * 49.5;
    const z = (rng() * 2 - 1) * 63;
    if (isBlockedForProp(x, z, 1.4)) continue;
    if (trees.some((t) => Math.hypot(t.x - x, t.z - z) < 5.8)) continue;

    const scale = 0.85 + rng() * 0.45;
    trees.push({
      x,
      y: getForestValleyHeight(x, z),
      z,
      trunkRadius: 0.58 * scale,
      trunkHeight: 5.2 * scale,
      canopyRadius: 2.85 * scale,
      canopyHeight: 5.6 * scale,
      rotY: rng() * Math.PI * 2,
      collidable: true,
    });
  }

  // Szerokie, omszałe pniaki wewnątrz lasu jako naturalne osłony (canopyRadius = 0)
  let stumpAttempts = 0;
  let stumpsAdded = 0;
  while (stumpsAdded < 8 && stumpAttempts < 600) {
    stumpAttempts++;
    const x = (rng() * 2 - 1) * 47.5;
    const z = (rng() * 2 - 1) * 60;
    if (isBlockedForProp(x, z, 1.2)) continue;
    if (trees.some((t) => Math.hypot(t.x - x, t.z - z) < (t.canopyRadius <= 0.01 ? 6.5 : 4.4))) continue;

    trees.push({
      x,
      y: getForestValleyHeight(x, z),
      z,
      trunkRadius: 0.95 + rng() * 0.32,
      trunkHeight: 0.95 + rng() * 0.42,
      canopyRadius: 0,
      canopyHeight: 0,
      rotY: rng() * Math.PI * 2,
      collidable: true,
    });
    stumpsAdded++;
  }

  // Powalone, omszałe kłody wewnątrz lasu jako niska taktyczna osłona
  const logCenters: Array<[number, number]> = [];
  let logAttempts = 0;
  let logsAdded = 0;
  while (logsAdded < 8 && logAttempts < 700) {
    logAttempts++;
    const x = (rng() * 2 - 1) * 45.5;
    const z = (rng() * 2 - 1) * 57;
    const len = 4.6 + rng() * 1.6;
    const thickness = 1.0 + rng() * 0.28;
    const rotY = rng() * Math.PI;
    const cosR = Math.cos(rotY);
    const sinR = Math.sin(rotY);
    const halfL = len * 0.5;
    const end1X = x + halfL * cosR;
    const end1Z = z - halfL * sinR;
    const end2X = x - halfL * cosR;
    const end2Z = z + halfL * sinR;

    if (Math.abs(end1X) > 49.5 || Math.abs(end2X) > 49.5 || Math.abs(end1Z) > 65 || Math.abs(end2Z) > 65) {
      continue;
    }
    if (
      isBlockedForProp(x, z, 1.3) ||
      isBlockedForProp(end1X, end1Z, 1.1) ||
      isBlockedForProp(end2X, end2Z, 1.1)
    ) {
      continue;
    }
    if (trees.some((t) => distToSegment(t.x, t.z, end1X, end1Z, end2X, end2Z) < t.trunkRadius + 1.45)) {
      continue;
    }
    if (logCenters.some(([lx, lz]) => Math.hypot(lx - x, lz - z) < 9.0)) continue;

    addBoxOnGround(x, z, len, thickness, thickness * 1.05, 'ruin', 0.28, rotY, 'fallen_log');
    logCenters.push([x, z]);
    logsAdded++;
  }

  // Tylko kilka omszałych głazów jako subtelne urozmaicenie (zamiast 22 kamieni)
  let rockAttempts = 0;
  while (boulders.length < 7 && rockAttempts < 450) {
    rockAttempts++;
    const x = (rng() * 2 - 1) * 47.5;
    const z = (rng() * 2 - 1) * 56;
    if (isBlockedForProp(x, z, 0.9)) continue;
    if (trees.some((t) => Math.hypot(t.x - x, t.z - z) < 3.8)) continue;
    if (logCenters.some(([lx, lz]) => Math.hypot(lx - x, lz - z) < 4.8)) continue;
    if (boulders.some((b) => Math.hypot(b.x - x, b.z - z) < 8.5)) continue;

    const sx = 1.9 + rng() * 1.4;
    const sy = 1.1 + rng() * 0.7;
    const sz = 1.9 + rng() * 1.4;
    const groundY = getForestValleyHeight(x, z);
    boulders.push({
      x,
      y: groundY + sy * 0.26,
      z,
      sx,
      sy,
      sz,
      rotX: (rng() - 0.5) * 0.22,
      rotY: rng() * Math.PI * 2,
      rotZ: (rng() - 0.5) * 0.22,
    });
  }

  // ---------- Gęsta ściana prastarego lasu na obrzeżach doliny ----------
  const borderRng = createSeededRng(seed + 901);
  const streamOutZ = streamCenterZAt(53.0);

  // Rząd 1: zwarta kurtyna świerków tuż za powalonymi kłodami
  for (const side of [-1, 1] as const) {
    for (let z = -74; z <= 74; z += 4.4) {
      if (side > 0 && Math.abs(z - streamOutZ) < 2.8) continue;
      const x = side * (55.4 + borderRng() * 1.8);
      const tz = z + (borderRng() - 0.5) * 1.1;
      const scale = 1.0 + borderRng() * 0.45;
      trees.push({
        x,
        y: getForestValleyHeight(x, tz),
        z: tz,
        trunkRadius: 0.62 * scale,
        trunkHeight: 4.8 * scale,
        canopyRadius: 3.45 * scale,
        canopyHeight: 7.4 * scale,
        rotY: borderRng() * Math.PI * 2,
        collidable: false,
      });
    }

    for (let x = -53; x <= 53; x += 4.6) {
      const behindKeep = Math.abs(x) < 12.0;
      const tx = x + (borderRng() - 0.5) * 1.1;
      const z = side * ((behindKeep ? 75.6 : 74.4) + borderRng() * 1.6);
      const scale = (behindKeep ? 1.25 : 1.05) + borderRng() * 0.45;
      trees.push({
        x: tx,
        y: getForestValleyHeight(tx, z),
        z,
        trunkRadius: 0.66 * scale,
        trunkHeight: 5.2 * scale,
        canopyRadius: 3.65 * scale,
        canopyHeight: 7.8 * scale,
        rotY: borderRng() * Math.PI * 2,
        collidable: false,
      });
    }
  }

  // Drzewa obramowujące ujście strumienia + ciemny zagajnik w głębi za powalonym pniem
  for (const [tx, tz, scale] of [
    [56.0, streamOutZ - 3.6, 1.15],
    [56.0, streamOutZ + 3.6, 1.2],
    [61.2, streamOutZ + 0.3, 1.4],
  ] as const) {
    trees.push({
      x: tx,
      y: getForestValleyHeight(tx, tz),
      z: tz,
      trunkRadius: 0.68 * scale,
      trunkHeight: 5.2 * scale,
      canopyRadius: 3.8 * scale,
      canopyHeight: 8.2 * scale,
      rotY: borderRng() * Math.PI * 2,
      collidable: false,
    });
  }

  // Rząd 2+: gęsta puszcza wspinająca się po okolicznych wzgórzach (sylwetka na horyzoncie)
  let rimAttempts = 0;
  let rimAdded = 0;
  while (rimAdded < 145 && rimAttempts < 1800) {
    rimAttempts++;
    const x = (borderRng() * 2 - 1) * 90;
    const z = (borderRng() * 2 - 1) * 98;
    if (Math.abs(x) < 57.5 && Math.abs(z) < 76.5) continue;
    if (trees.some((t) => Math.hypot(t.x - x, t.z - z) < 5.8)) continue;

    const scale = 1.18 + borderRng() * 0.62;
    trees.push({
      x,
      y: getForestValleyHeight(x, z),
      z,
      trunkRadius: 0.72 * scale,
      trunkHeight: 5.8 * scale,
      canopyRadius: 3.9 * scale,
      canopyHeight: 8.2 * scale,
      rotY: borderRng() * Math.PI * 2,
      collidable: false,
    });
    rimAdded++;
  }

  // Niewidzialne ściany kolizyjne schowane w powalonych kłodach i gęstwinie
  // Wewnętrzne krawędzie: |X| = 52.0 oraz |Z| = 70.5
  const barrierBottom = -4.0;
  const barrierTop = 24.0;
  const barrierSy = barrierTop - barrierBottom;
  const barrierCy = barrierBottom + barrierSy * 0.5;
  boxes.push(
    { cx: -54.0, cy: barrierCy, cz: 0, sx: 4.0, sy: barrierSy, sz: 152.0, kind: 'wall', style: 'forest_barrier' },
    { cx: 54.0, cy: barrierCy, cz: 0, sx: 4.0, sy: barrierSy, sz: 152.0, kind: 'wall', style: 'forest_barrier' },
    { cx: 0, cy: barrierCy, cz: -72.5, sx: 116.0, sy: barrierSy, sz: 4.0, kind: 'wall', style: 'forest_barrier' },
    { cx: 0, cy: barrierCy, cz: 72.5, sx: 116.0, sy: barrierSy, sz: 4.0, kind: 'wall', style: 'forest_barrier' }
  );

  const spawnXs = [-8, -4, 0, 4, 8];
  const makeSpawns = (side: -1 | 1): Vec3[] =>
    spawnXs.map((x) => {
      const z = side * 59;
      return { x, y: getForestValleyHeight(x, z), z };
    });

  const markers: MapMarkers = {
    blueKingSpawn: { x: 0, y: getForestValleyHeight(0, 50) + 0.3, z: 50 },
    redKingSpawn: { x: 0, y: getForestValleyHeight(0, -50) + 0.3, z: -50 },
    blueSpawns: makeSpawns(1),
    redSpawns: makeSpawns(-1),
    goblinCampCenter: { x: 0, y: 0, z: 0 },
    goblinCaptureRadius: 10.5,
    kingDuelCenter: { x: 0, y: 0, z: 0 },
    marchToRed: [
      { x: 0, y: 0, z: -18 },
      { x: -6.4, y: getForestValleyHeight(-6.4, -33), z: -33 },
      { x: 0, y: 3.6, z: -45 },
      { x: 0, y: 3.9, z: -50 },
    ],
    marchToBlue: [
      { x: 0, y: 0, z: 18 },
      { x: 6.4, y: getForestValleyHeight(6.4, 33), z: 33 },
      { x: 0, y: 3.6, z: 45 },
      { x: 0, y: 3.9, z: 50 },
    ],
    playableBounds: { minX: -52, maxX: 52, minZ: -68, maxZ: 68 },
  };

  return {
    id: 'courtyard',
    seed,
    terrain: buildTerrainBuffers(getForestValleyHeight, {
      width: 192,
      depth: 208,
      segsX: 72,
      segsZ: 80,
      uvScaleX: 16,
      uvScaleY: 18,
    }),
    boxes,
    cylinders,
    trees,
    boulders,
    ladders,
    catapults,
    ballistas,
    explosiveBarrels,
    markers,
    getHeight: getForestValleyHeight,
  };
}