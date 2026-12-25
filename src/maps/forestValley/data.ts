import type { Vec3 } from '../../types';
import type {
  BoulderProp,
  BoxBlock,
  CylinderBlock,
  MapData,
  MapMarkers,
  TerrainBuffers,
  TreeProp,
} from '../types';

export const FOREST_VALLEY_SEED = 20261225;

// ---------- Pomocnicze funkcje matematyczne ----------

export function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

export function band(v: number, inner: number, outer: number): number {
  return 1 - smoothstep(inner, outer, Math.abs(v));
}

function distToSegment(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const abx = bx - ax;
  const abz = bz - az;
  const lenSq = abx * abx + abz * abz;
  if (lenSq < 1e-6) return Math.hypot(px - ax, pz - az);
  const t = clamp01(((px - ax) * abx + (pz - az) * abz) / lenSq);
  return Math.hypot(px - (ax + abx * t), pz - (az + abz * t));
}

export function streamCenterZAt(x: number): number {
  return Math.sin((x - 36) * 0.16) * 1.35;
}

export function hash2D(x: number, z: number): number {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

export function createSeededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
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

  // Naturalna granica doliny (zbocza zamykające pole gry)
  const rimX = smoothstep(53, 74, Math.abs(x));
  const rimZ = smoothstep(69, 90, Math.abs(z));
  const rim = Math.max(rimX, rimZ);
  const rimNoise = 0.8 + 0.25 * Math.sin(x * 0.13 + z * 0.11);
  h += rim * 11.5 * rimNoise;

  return h;
}

function buildTerrainBuffers(width = 192, depth = 208, segsX = 64, segsZ = 72): TerrainBuffers {
  const vx = segsX + 1;
  const vz = segsZ + 1;
  const positions = new Float32Array(vx * vz * 3);
  const uvs = new Float32Array(vx * vz * 2);
  const indices = new Uint32Array(segsX * segsZ * 6);

  for (let iz = 0; iz < vz; iz++) {
    const v = iz / segsZ;
    const z = (v - 0.5) * depth;
    for (let ix = 0; ix < vx; ix++) {
      const u = ix / segsX;
      const x = (u - 0.5) * width;
      const y = getForestValleyHeight(x, z);
      const i = iz * vx + ix;
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;
      uvs[i * 2] = u * 16;
      uvs[i * 2 + 1] = v * 18;
    }
  }

  let k = 0;
  for (let iz = 0; iz < segsZ; iz++) {
    for (let ix = 0; ix < segsX; ix++) {
      const a = iz * vx + ix;
      const b = a + vx;
      const c = a + 1;
      const d = b + 1;
      indices[k++] = a;
      indices[k++] = b;
      indices[k++] = c;
      indices[k++] = c;
      indices[k++] = b;
      indices[k++] = d;
    }
  }

  return { positions, uvs, indices, width, depth, segsX, segsZ };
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

  // 1. Dwa symetryczne zamki (side = +1 Blue na +Z, -1 Red na -Z — zgodnie z sim.ts)
  for (const side of [-1, 1] as const) {
    const team: 'blue' | 'red' = side > 0 ? 'blue' : 'red';
    const frontZ = side * 39;
    const backZ = side * 65;
    const midZ = side * 52;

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

  // 3. Charakterystyczne punkty na flankach
  // Zachodni Grzbiet: obniżona kamienna platforma strażnicza + niskie osłony
  addBoxOnGround(-36, 0, 6.2, 0.72, 8.8, 'ruin', 0.42, 0, 'watch_platform');
  addBoxOnGround(-31.8, -3.5, 1.6, 2.0, 3.6, 'ruin', 0.45, 0.2, 'parapet');
  addBoxOnGround(-31.8, 3.5, 1.6, 2.0, 3.6, 'ruin', 0.45, -0.2, 'parapet');

  // Wschodni Wąwóz: drewniany most niemal równo ze ścieżką, ponad korytem strumienia
  const bridgeDeckY = Math.max(getForestValleyHeight(36, -5.0), getForestValleyHeight(36, 5.0)) + 0.06;
  boxes.push({ cx: 36, cy: bridgeDeckY - 0.21, cz: 0, sx: 8.6, sy: 0.42, sz: 9.8, kind: 'bridge' });
  boxes.push({ cx: 31.8, cy: bridgeDeckY + 0.15, cz: 0, sx: 1.0, sy: 1.35, sz: 9.6, kind: 'ruin', style: 'bridge_rail' });
  boxes.push({ cx: 40.2, cy: bridgeDeckY + 0.15, cz: 0, sx: 1.0, sy: 1.35, sz: 9.6, kind: 'ruin', style: 'bridge_rail' });

  // 4. Strefa wykluczeń dla drzew i głazów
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
  while (trees.length < 78 && attempts < 1600) {
    attempts++;
    const x = (rng() * 2 - 1) * 51;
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

  // Drzewa na zboczach dookoła mapy (sylwetka lasu na horyzoncie, bez kolizji)
  let rimAttempts = 0;
  const targetTotalTrees = trees.length + 115;
  while (trees.length < targetTotalTrees && rimAttempts < 1300) {
    rimAttempts++;
    const x = (rng() * 2 - 1) * 86;
    const z = (rng() * 2 - 1) * 94;
    if (Math.abs(x) < 55 && Math.abs(z) < 71) continue;
    if (Math.hypot(x, z) < 62) continue;
    if (trees.some((t) => Math.hypot(t.x - x, t.z - z) < 6.4)) continue;

    const scale = 1.05 + rng() * 0.55;
    trees.push({
      x,
      y: getForestValleyHeight(x, z),
      z,
      trunkRadius: 0.65 * scale,
      trunkHeight: 5.8 * scale,
      canopyRadius: 3.55 * scale,
      canopyHeight: 6.5 * scale,
      rotY: rng() * Math.PI * 2,
      collidable: false,
    });
  }

  // Głazy jako osłony w lesie
  let rockAttempts = 0;
  while (boulders.length < 22 && rockAttempts < 700) {
    rockAttempts++;
    const x = (rng() * 2 - 1) * 48;
    const z = (rng() * 2 - 1) * 56;
    if (isBlockedForProp(x, z, 0.8)) continue;
    if (trees.some((t) => Math.hypot(t.x - x, t.z - z) < 3.4)) continue;
    if (boulders.some((b) => Math.hypot(b.x - x, b.z - z) < 6.0)) continue;

    const sx = 2.0 + rng() * 2.4;
    const sy = 1.5 + rng() * 1.9;
    const sz = 2.0 + rng() * 2.4;
    const groundY = getForestValleyHeight(x, z);
    boulders.push({
      x,
      y: groundY + sy * 0.34,
      z,
      sx,
      sy,
      sz,
      rotX: (rng() - 0.5) * 0.25,
      rotY: rng() * Math.PI * 2,
      rotZ: (rng() - 0.5) * 0.25,
    });
  }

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
    terrain: buildTerrainBuffers(),
    boxes,
    cylinders,
    trees,
    boulders,
    markers,
    getHeight: getForestValleyHeight,
  };
}
