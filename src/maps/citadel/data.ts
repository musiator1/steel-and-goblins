import type { Team, Vec3 } from '../../types';
import type {
  BallistaDef,
  BoxBlock,
  CatapultDef,
  CylinderBlock,
  ExplosiveBarrelDef,
  LadderDef,
  MapAtmosphere,
  MapData,
  MapMarkers,
} from '../types';
import { clamp01, lerp, smoothstep } from '../shared/math';
import { buildTerrainBuffers } from '../shared/terrain';

export const CITADEL_SEED = 20261226;
export const CITADEL_BASE_H = 3.8;

const WATCHTOWER_W = 4.8;
const WATCHTOWER_D = 4.8;
const WATCHTOWER_BALLISTA_FWD = 0.55;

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
  const ladders: LadderDef[] = [];
  const catapults: CatapultDef[] = [];
  const ballistas: BallistaDef[] = [];
  const explosiveBarrels: ExplosiveBarrelDef[] = [];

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

  // Ośmiokątna wieża obserwacyjna z balistą i tylną drabinką.
  // yawHalfArc pozostawiony opcjonalny — korzysta z BALLISTA_DEFAULT_YAW_HALF_ARC w config.ts.
  // Drabinka na istniejący mur + balista na samym murze (bez stawiania dodatkowej wieży)
  const addWallBallista = (
    cx: number,
    cz: number,
    fwdX: number,
    fwdZ: number,
    wallHalfThick: number,
    topY: number,
    team?: Team,
    yawHalfArc?: number
  ) => {
    const normalX = -fwdX;
    const normalZ = -fwdZ;
    const ladderX = cx + normalX * wallHalfThick;
    const ladderZ = cz + normalZ * wallHalfThick;

    ladders.push({
      x: ladderX,
      z: ladderZ,
      bottomY: getCitadelHeight(ladderX + normalX * 0.55, ladderZ + normalZ * 0.55),
      topY,
      normalX,
      normalZ,
      halfWidth: 0.75,
      reach: 1.2,
      exitForward: 0.9,
    });

    const def: BallistaDef = {
      team,
      x: cx + fwdX * 0.25,
      y: topY,
      z: cz + fwdZ * 0.25,
      baseYaw: Math.atan2(-fwdX, -fwdZ),
    };
    if (yawHalfArc !== undefined) def.yawHalfArc = yawHalfArc;
    ballistas.push(def);
  };

  const addCatapult = (
    team: Team,
    x: number,
    z: number,
    landingX: number,
    landingZ: number,
    arcHeight = 14.5
  ) => {
    const y = getCitadelHeight(x, z);
    const landingY = getCitadelHeight(landingX, landingZ);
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

  const addBarrel = (x: number, z: number, y = getCitadelHeight(x, z)) => {
    explosiveBarrels.push({ x, y, z });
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

    // Balista bezpośrednio na frontowym murze bastionu (wejście drabinką od strony bazy)
    addWallBallista(side * 22.4, side * 39.0, 0, -side, 1.2, 9.6, team);

    // Katapulta w osi szerokiej bramy (omija wieże bramne ±10.6), krótszy lot wprost na środek
    addCatapult(team, -side * 5.8, side * 46.5, -side * 1.5, side * 10.5, 16.5);

    // Beczka wybuchowa przy obejściu barbikanu
    addBarrel(side * 5.6, side * 44.0, CITADEL_BASE_H);
  }

  // 2. Neutralne wykusze strzeleckie wmurowane w zewnętrzną ścianę krużganków
  //    (środek korytarza pusty, a pełny mur X = ±50.0 uniemożliwia wypadnięcie za mapę!)
    const addGallerySconce = (sideX: -1 | 1) => {
    const cx = sideX * 47.2;
    const cz = 0;
    const halfW = 1.6;
    const halfD = 2.0;
    const topY = CITADEL_BASE_H + 3.4; // 7.2 — idealnie ponad murkiem parapetowym 4.8
    const bottomY = CITADEL_BASE_H - 0.5;
    const sy = topY - bottomY;

    boxes.push({
      cx,
      cy: bottomY + sy * 0.5,
      cz,
      sx: halfW * 2,
      sy,
      sz: halfD * 2,
      kind: 'wall',
      style: 'parapet',
    });

    // Wygodna drabinka od strony południowej/północnej równolegle do biegu krużganka
    const normalZ = 1;
    const ladderX = cx - sideX * 0.2;
    const ladderZ = cz + normalZ * halfD;
    ladders.push({
      x: ladderX,
      z: ladderZ,
      bottomY: CITADEL_BASE_H,
      topY,
      normalX: 0,
      normalZ,
      halfWidth: 0.78,
      reach: 1.45,
      exitForward: 0.9,
    });

    // Balista skierowana w stronę centrum Cytadeli
    ballistas.push({
      x: cx - sideX * 0.2,
      y: topY,
      z: cz,
      baseYaw: Math.atan2(sideX, 0),
      yawHalfArc: 1.5,
    });
  };

  addGallerySconce(-1);
  addGallerySconce(1);

  // Beczki wybuchowe na bocznych krużgankach
  addBarrel(-41.8, -11.5, CITADEL_BASE_H);
  addBarrel(41.8, 11.5, CITADEL_BASE_H);

  // 3. Wewnętrzna Cytadela (prostokątne mury z 4 szerokimi wyłomami)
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

  // 4. Centralny krąg przejęcia (przyszły obóz goblinów)
  addCylinderAbs(0, 0, 10.5, 0.0, 0.12, 'capture_ring', false);

  // Beczki wybuchowe na krawędzi centralnego kręgu
  addBarrel(-8.6, -3.8, 0.12);
  addBarrel(8.6, 3.8, 0.12);

  // 5. Atmosfera złotej godziny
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

  // 6. Spawny i trasy marszu botów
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
    terrain: buildTerrainBuffers(getCitadelHeight, {
      width: 192,
      depth: 208,
      segsX: 96,
      segsZ: 104,
      uvScaleX: 18,
      uvScaleY: 20,
    }),
    boxes,
    cylinders,
    trees: [],
    boulders: [],
    ladders,
    catapults,
    ballistas,
    explosiveBarrels,
    atmosphere,
    markers,
    getHeight: getCitadelHeight,
  };
}