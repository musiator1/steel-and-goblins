import type { Vec3 } from '../../types';
import type {
  BoxBlock,
  CylinderBlock,
  MapAtmosphere,
  MapData,
  MapMarkers,
  TerrainBuffers,
} from '../types';

export const CITADEL_SEED = 20261226;
export const CITADEL_BASE_H = 3.8;

// ---------- Funkcje pomocnicze ----------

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

// ---------- Profil wysokości terenu (ze schodami pod bazy i krużganki) ----------

export function getCitadelHeight(x: number, z: number): number {
  const ax = Math.abs(x);
  const az = Math.abs(z);

  // Podwyższone bastiony bazowe (|Z| >= 39) oraz boczne krużganki (|X| >= 34)
  const bastionRise = smoothstep(37.2, 39.2, az);
  const galleryRise = smoothstep(32.2, 34.2, ax);
  let h = Math.max(bastionRise, galleryRise) * CITADEL_BASE_H;

  // 1. Główne schody z dziedzińca do obu baz (|X| <= 7.5, |Z| = 27.5 -> 38.5)
  if (ax <= 8.2 && az >= 27.0 && az <= 39.2) {
    const t = clamp01((az - 27.5) / 11.0);
    const stairH = t * CITADEL_BASE_H;
    const mask = 1 - smoothstep(7.5, 8.2, ax);
    h = lerp(h, stairH, mask);
  }

  // 2. Centralne schody z wewnętrznej cytadeli na boczne krużganki (|Z| <= 5.5, |X| = 23 -> 34)
  if (az <= 6.2 && ax >= 22.5 && ax <= 34.5) {
    const t = clamp01((ax - 23.0) / 11.0);
    const stairH = t * CITADEL_BASE_H;
    const mask = 1 - smoothstep(5.5, 6.2, az);
    h = lerp(h, stairH, mask);
  }

  // 3. Flankowe schody na krużganki przy obu bazach (|Z| = 23.5 -> 29.5, |X| = 23 -> 34)
  if (az >= 22.8 && az <= 30.2 && ax >= 22.5 && ax <= 34.5) {
    const t = clamp01((ax - 23.0) / 11.0);
    const stairH = t * CITADEL_BASE_H;
    const mask = 1 - smoothstep(2.9, 3.6, Math.abs(az - 26.5));
    h = lerp(h, stairH, mask);
  }

  // Zewnętrzny płaskowyż/skarpa zamykająca mapę poza murami
  const rimX = smoothstep(52.5, 69.0, ax);
  const rimZ = smoothstep(69.0, 86.0, az);
  const rim = Math.max(rimX, rimZ);
  const rimNoise = 0.85 + 0.15 * Math.sin(x * 0.14 + z * 0.12);
  h += rim * 12.5 * rimNoise;

  return h;
}

function buildTerrainBuffers(width = 192, depth = 208, segsX = 96, segsZ = 104): TerrainBuffers {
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
      const y = getCitadelHeight(x, z);
      const i = iz * vx + ix;
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;
      uvs[i * 2] = u * 18;
      uvs[i * 2 + 1] = v * 20;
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

// ---------- Opis wszystkich 8 schodów (współdzielony z visual.ts) ----------

export interface StairDef {
  startX: number;
  startZ: number;
  endX: number;
  endZ: number;
  y0: number;
  y1: number;
  width: number;
  steps: number;
  team: 'blue' | 'red' | 'neutral';
  isMain?: boolean;
}

export const CITADEL_STAIRS: StairDef[] = [
  // Główne monumentalne schody do baz
  { startX: 0, startZ: -27.5, endX: 0, endZ: -38.5, y0: 0, y1: CITADEL_BASE_H, width: 15.0, steps: 14, team: 'red', isMain: true },
  { startX: 0, startZ: 27.5, endX: 0, endZ: 38.5, y0: 0, y1: CITADEL_BASE_H, width: 15.0, steps: 14, team: 'blue', isMain: true },
  // Centralne schody z Cytadeli na górne krużganki
  { startX: 23.0, startZ: 0, endX: 34.0, endZ: 0, y0: 0, y1: CITADEL_BASE_H, width: 11.0, steps: 14, team: 'neutral' },
  { startX: -23.0, startZ: 0, endX: -34.0, endZ: 0, y0: 0, y1: CITADEL_BASE_H, width: 11.0, steps: 14, team: 'neutral' },
  // Flankowe schody przy bazach (szybkie wejście z zewnątrz na krużganki)
  { startX: 23.0, startZ: -26.5, endX: 34.0, endZ: -26.5, y0: 0, y1: CITADEL_BASE_H, width: 6.0, steps: 14, team: 'red' },
  { startX: -23.0, startZ: -26.5, endX: -34.0, endZ: -26.5, y0: 0, y1: CITADEL_BASE_H, width: 6.0, steps: 14, team: 'red' },
  { startX: 23.0, startZ: 26.5, endX: 34.0, endZ: 26.5, y0: 0, y1: CITADEL_BASE_H, width: 6.0, steps: 14, team: 'blue' },
  { startX: -23.0, startZ: 26.5, endX: -34.0, endZ: 26.5, y0: 0, y1: CITADEL_BASE_H, width: 6.0, steps: 14, team: 'blue' },
];

// ---------- Generowanie mapy Królewska Cytadela ----------

export function generateCitadelMap(seed = CITADEL_SEED): MapData {
  const boxes: BoxBlock[] = [];
  const cylinders: CylinderBlock[] = [];

  const addBoxAbs = (
    cx: number,
    cz: number,
    sx: number,
    sz: number,
    bottomY: number,
    topY: number,
    kind: BoxBlock['kind'],
    style?: BoxBlock['style'],
    team?: 'blue' | 'red'
  ) => {
    const sy = topY - bottomY;
    boxes.push({ cx, cy: bottomY + sy * 0.5, cz, sx, sy, sz, kind, style, team });
  };

  const addCylinderAbs = (
    cx: number,
    cz: number,
    radius: number,
    bottomY: number,
    topY: number,
    kind: CylinderBlock['kind'],
    collidable: boolean,
    team?: 'blue' | 'red'
  ) => {
    const height = topY - bottomY;
    cylinders.push({ cx, cy: bottomY + height * 0.5, cz, radius, height, kind, collidable, team });
  };

  // 1. Zewnętrzne mury obronne całej fortecy (krużganki wzdłuż X = ±50, tyły Z = ±66)
  addBoxAbs(-50.0, 0, 2.4, 134.0, -0.6, 10.0, 'wall');
  addBoxAbs(50.0, 0, 2.4, 134.0, -0.6, 10.0, 'wall');

  for (const side of [-1, 1] as const) {
    const team: 'blue' | 'red' = side > 0 ? 'blue' : 'red';
    const frontZ = side * 39.0;
    const backZ = side * 66.0;

    // Tylny mur i monumentalny donżon
    addBoxAbs(0, backZ, 102.4, 2.6, -0.6, 11.0, 'wall', undefined, team);
    addBoxAbs(0, side * 68.2, 20.0, 6.0, -0.6, 15.8, 'keep', undefined, team);

    // Narożne wieże zewnętrzne fortecy
    for (const sx of [-1, 1] as const) {
      addCylinderAbs(sx * 50.0, backZ, 4.0, -0.6, 14.2, 'tower', true, team);
    }

    // Frontowe mury bastionu (między bramą główną a narożną wieżą krużganka)
    for (const sx of [-1, 1] as const) {
      addBoxAbs(sx * 22.4, frontZ, 19.2, 2.4, -0.6, 9.6, 'wall', undefined, team);
      // Wieże przy bramie głównej (szeroki prześwit ~16 m nad głównymi schodami)
      addCylinderAbs(sx * 10.6, frontZ, 2.6, -0.6, 12.0, 'tower', true, team);
      // Wieże narożne oddzielające front bastionu od górnego krużganka (12.2 m przejścia z boku)
      addCylinderAbs(sx * 33.8, frontZ, 2.8, -0.6, 10.8, 'tower', true, team);

      // Stopniowane murki policzkowe głównych schodów
      addBoxAbs(sx * 8.3, side * 30.25, 1.6, 5.5, -0.6, 2.5, 'wall', 'parapet', team);
      addBoxAbs(sx * 8.3, side * 35.75, 1.6, 5.5, -0.6, 4.6, 'wall', 'parapet', team);

      // Oporowe murki parapetowe bocznego krużganka (1 m ponad poziomem 3.8)
      addBoxAbs(sx * 33.8, side * 13.8, 2.4, 16.6, -0.6, 4.8, 'wall', 'parapet', team);
      addBoxAbs(sx * 33.8, side * 33.7, 2.4, 5.6, -0.6, 4.8, 'wall', 'parapet', team);

      // Murki policzkowe centralnych schodów na krużganki (Z = ±6.2)
      addBoxAbs(sx * 25.75, side * 6.2, 5.5, 1.4, -0.6, 2.5, 'wall', 'parapet');
      addBoxAbs(sx * 31.25, side * 6.2, 5.5, 1.4, -0.6, 4.6, 'wall', 'parapet');

      // Murki policzkowe flankowych schodów na krużganki (Z = ±22.8 i ±30.2)
      for (const zEdge of [22.8, 30.2]) {
        addBoxAbs(sx * 25.75, side * zEdge, 5.5, 1.4, -0.6, 2.5, 'wall', 'parapet', team);
        addBoxAbs(sx * 31.25, side * zEdge, 5.5, 1.4, -0.6, 4.6, 'wall', 'parapet', team);
      }

      // Osłona taktyczna na górnym krużganku
      addBoxAbs(sx * 42.0, side * 14.0, 3.4, 1.6, 3.3, 5.4, 'ruin', 'parapet');

      // Ozdobne filary arkadowe na dziedzińcu bazowym
      addBoxAbs(sx * 16.5, side * 51.0, 2.4, 2.4, 3.2, 8.4, 'ruin', undefined, team);
    }

    // Mur osłonowy (barbican) na szczycie schodów przed flagą / Królem
    addBoxAbs(0, side * 44.0, 7.4, 1.6, 3.2, 6.6, 'wall', 'barbican', team);

    // Podest Króla / Flagi
    addCylinderAbs(0, side * 53.5, 4.4, CITADEL_BASE_H - 0.25, CITADEL_BASE_H + 0.3, 'dais', false, team);
  }

  // 2. Wewnętrzna Cytadela (prostokątne mury z 4 szerokimi wyłomami jak na ikonce menu)
  for (const sx of [-1, 1] as const) {
    for (const sz of [-1, 1] as const) {
      // Mury N/S (wyłom 13 m na środku)
      addBoxAbs(sx * 13.5, sz * 17.5, 14.0, 2.2, -0.6, 5.0, 'wall');
      // Mury E/W (wyłom 12 m na środku)
      addBoxAbs(sx * 21.0, sz * 11.5, 2.2, 11.0, -0.6, 5.0, 'wall');
      // Narożne wieżyczki wewnętrznej cytadeli
      addCylinderAbs(sx * 21.0, sz * 17.5, 2.3, -0.6, 7.8, 'tower', true);
      // Zniszczone kolumny / cokoły na narożnikach wewnętrznego placu (poza kręgiem 10.5 m)
      addBoxAbs(sx * 12.0, sz * 10.0, 2.1, 2.1, -0.6, 4.0, 'ruin');
    }
  }

  // 3. Centralny krąg przejęcia (przyszły obóz goblinów)
  addCylinderAbs(0, 0, 10.5, 0.0, 0.12, 'capture_ring', false);

  // 4. Atmosfera złotej godziny (kontrast dla zielonej doliny i ciemnych bagien)
  const atmosphere: MapAtmosphere = {
    background: '#d8b98c',
    fogColor: '#d2b082',
    fogNear: 68,
    fogFar: 215,
    hemiSky: '#ffe3b3',
    hemiGround: '#5d4632',
    hemiIntensity: 0.92,
    sunColor: '#ffd28a',
    sunIntensity: 2.35,
    sunPosition: { x: 64, y: 52, z: 32 },
  };

  // 5. Spawny i trasy marszu botów
  const spawnXs = [-8, -4, 0, 4, 8];
  const makeSpawns = (side: -1 | 1): Vec3[] =>
    spawnXs.map((x) => {
      const z = side * 60.5;
      return { x, y: getCitadelHeight(x, z), z };
    });

  const markers: MapMarkers = {
    blueKingSpawn: { x: 0, y: CITADEL_BASE_H + 0.3, z: 53.5 },
    redKingSpawn: { x: 0, y: CITADEL_BASE_H + 0.3, z: -53.5 },
    blueSpawns: makeSpawns(1),
    redSpawns: makeSpawns(-1),
    goblinCampCenter: { x: 0, y: 0, z: 0 },
    goblinCaptureRadius: 10.5,
    kingDuelCenter: { x: 0, y: 0, z: 0 },
    marchToRed: [
      { x: 0, y: 0, z: -18.0 },
      { x: 0, y: 0, z: -27.5 },
      { x: 0, y: CITADEL_BASE_H, z: -39.5 },
      { x: -6.2, y: CITADEL_BASE_H, z: -44.0 },
      { x: 0, y: CITADEL_BASE_H + 0.3, z: -53.5 },
    ],
    marchToBlue: [
      { x: 0, y: 0, z: 18.0 },
      { x: 0, y: 0, z: 27.5 },
      { x: 0, y: CITADEL_BASE_H, z: 39.5 },
      { x: 6.2, y: CITADEL_BASE_H, z: 44.0 },
      { x: 0, y: CITADEL_BASE_H + 0.3, z: 53.5 },
    ],
    playableBounds: { minX: -52, maxX: 52, minZ: -68, maxZ: 68 },
  };

  return {
    id: 'citadel',
    seed,
    terrain: buildTerrainBuffers(),
    boxes,
    cylinders,
    trees: [],
    boulders: [],
    atmosphere,
    markers,
    getHeight: getCitadelHeight,
  };
}