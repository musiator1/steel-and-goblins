import type { Team, Vec3 } from '../../types';
import type {
  BallistaDef,
  BoulderProp,
  BoxBlock,
  CatapultDef,
  CylinderBlock,
  ExplosiveBarrelDef,
  LadderDef,
  MapAtmosphere,
  MapData,
  MapMarkers,
  SwampZone,
  TreeProp,
  WaterHazard,
} from '../types';
import { clamp01, createSeededRng, distToSegment, lerp, smoothstep } from '../shared/math';
import { buildTerrainBuffers } from '../shared/terrain';

export const BLACKMIRE_SEED = 20261227;

// Diagonal 180-degree rotational symmetry: fair 52m run to the goblin camp,
// while naturally breaking flat corridor sightlines across the bayou.
const BLUE_BASE = { x: -20, z: 48 };
const RED_BASE = { x: 20, z: -48 };
const BASE_DIST = Math.hypot(BLUE_BASE.x, BLUE_BASE.z);

// Unit basis from BLUE_BASE toward center (0, 0)
const BLUE_FWD_X = -BLUE_BASE.x / BASE_DIST;
const BLUE_FWD_Z = -BLUE_BASE.z / BASE_DIST;
const BLUE_RIGHT_X = -BLUE_FWD_Z;
const BLUE_RIGHT_Z = BLUE_FWD_X;

export const TENT_DECK_Y = 0.74;
export const CAMP_FLOOR_Y = 0.72;
export const FORT_HEIGHT = 1.65;

const WATCHTOWER_W = 4.8;
const WATCHTOWER_D = 4.8;
const WATCHTOWER_BALLISTA_FWD = 0.55;

export interface ElevatedLink {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  ha: number;
  hb: number;
  halfWidth: number;
  blendWidth: number;
}

export interface IslandDef {
  x: number;
  z: number;
  radius: number;
  height: number;
  blend?: number;
}

// Mid-lagoon stepping-stone shrine islets (180° symmetric)
export const SHRINE_ISLETS: IslandDef[] = [
  { x: -25, z: -19, radius: 5.8, height: 0.62, blend: 4.0 },
  { x: 25, z: 19, radius: 5.8, height: 0.62, blend: 4.0 },
];

// Dry mossy islets anchoring the two neutral ruined watchtowers along the outer lagoon flanks
export const WATCHTOWER_ISLETS: IslandDef[] = [
  { x: -38.5, z: -9.0, radius: 3.6, height: 0.45, blend: 2.3 },
  { x: 38.5, z: 9.0, radius: 3.6, height: 0.45, blend: 2.3 },
];

// Tall overgrown bluff islands placed strictly off the main lanes to BLOCK
// long base-to-base / base-to-flank sightlines naturally with cypress & rock.
export const BLUFF_ISLANDS: IslandDef[] = [
  { x: -21, z: 18, radius: 3.8, height: 2.35, blend: 3.4 },
  { x: 21, z: -18, radius: 3.8, height: 2.35, blend: 3.4 },
  { x: 7, z: 25, radius: 3.6, height: 2.15, blend: 3.2 },
  { x: -7, z: -25, radius: 3.6, height: 2.15, blend: 3.2 },
];

// Four swamp goblin stilt-tents tucked into the four quadrant gaps between
// the lagoon wading paths and boardwalk bridges (front doors face 0, 0).
export const CAMP_TENTS: Array<{ cx: number; cz: number; rotY: number }> = [
  { cx: -14.2, cz: 9.8, rotY: Math.atan2(14.2, -9.8) },
  { cx: 14.2, cz: -9.8, rotY: Math.atan2(-14.2, 9.8) },
  { cx: 5.3, cz: 16.4, rotY: Math.atan2(-5.3, -16.4) },
  { cx: -5.3, cz: -16.4, rotY: Math.atan2(5.3, 16.4) },
];

// High timber totem-archway frames marking the two diagonal camp entrances
export const ENTRY_GATES: Array<{ x: number; z: number; rotY: number; halfSpan: number }> = [
  {
    x: BLUE_FWD_X * -13.2,
    z: BLUE_FWD_Z * -13.2,
    rotY: Math.atan2(BLUE_FWD_X, BLUE_FWD_Z),
    halfSpan: 4.7,
  },
  {
    x: BLUE_FWD_X * 13.2,
    z: BLUE_FWD_Z * 13.2,
    rotY: Math.atan2(-BLUE_FWD_X, -BLUE_FWD_Z),
    halfSpan: 4.7,
  },
];

// Timber boardwalk bridges baked directly into getBlackmireHeight()
export const BOARDWALK_LINKS: ElevatedLink[] = [
  // Blue base -> SE curving boardwalk -> SE Shrine Islet
  { ax: -7, az: 44, bx: 10, bz: 38, ha: 1.52, hb: 0.56, halfWidth: 2.8, blendWidth: 4.8 },
  { ax: 10, az: 38, bx: 25, bz: 19, ha: 0.56, hb: 0.62, halfWidth: 2.8, blendWidth: 4.8 },
  // Red base -> NW curving boardwalk -> NW Shrine Islet (180° mirror)
  { ax: 7, az: -44, bx: -10, bz: -38, ha: 1.52, hb: 0.56, halfWidth: 2.8, blendWidth: 4.8 },
  { ax: -10, az: -38, bx: -25, bz: -19, ha: 0.56, hb: 0.62, halfWidth: 2.8, blendWidth: 4.8 },

  // Shrine Islets -> Goblin Village flank piers
  { ax: 25, az: 19, bx: 11, bz: 8, ha: 0.62, hb: CAMP_FLOOR_Y, halfWidth: 2.8, blendWidth: 4.8 },
  { ax: -25, az: -19, bx: -11, bz: -8, ha: 0.62, hb: CAMP_FLOOR_Y, halfWidth: 2.8, blendWidth: 4.8 },

  // High Ridges -> Goblin Village west/east flank piers
  { ax: -46, az: 0, bx: -29, bz: 0, ha: 1.56, hb: 0.56, halfWidth: 2.8, blendWidth: 4.8 },
  { ax: -29, az: 0, bx: -12, bz: 0, ha: 0.56, hb: CAMP_FLOOR_Y, halfWidth: 2.8, blendWidth: 4.8 },
  { ax: 46, az: 0, bx: 29, bz: 0, ha: 1.56, hb: 0.56, halfWidth: 2.8, blendWidth: 4.8 },
  { ax: 29, az: 0, bx: 12, bz: 0, ha: 0.56, hb: CAMP_FLOOR_Y, halfWidth: 2.8, blendWidth: 4.8 },

  // High Ridges -> Enemy Shrine Islet backdoor bridges
  { ax: -42, az: -18, bx: -25, bz: -19, ha: 1.5, hb: 0.62, halfWidth: 2.8, blendWidth: 4.8 },
  { ax: 42, az: 18, bx: 25, bz: 19, ha: 1.5, hb: 0.62, halfWidth: 2.8, blendWidth: 4.8 },
];

// Rocky mossy high-ground ridges framing the outer lagoon
const RIDGE_LINKS: ElevatedLink[] = [
  // West High Ridge (Blue side -> flank overlook onto Red's side)
  { ax: -31, az: 41, bx: -38, bz: 34, ha: 1.58, hb: 1.55, halfWidth: 4.0, blendWidth: 7.6 },
  { ax: -38, az: 34, bx: -45, bz: 22, ha: 1.55, hb: 1.62, halfWidth: 4.0, blendWidth: 7.8 },
  { ax: -45, az: 22, bx: -47, bz: 0, ha: 1.62, hb: 1.6, halfWidth: 4.2, blendWidth: 8.0 },
  { ax: -47, az: 0, bx: -42, bz: -18, ha: 1.6, hb: 1.5, halfWidth: 4.0, blendWidth: 7.8 },
  { ax: -42, az: -18, bx: -30, bz: -34, ha: 1.5, hb: 1.38, halfWidth: 3.8, blendWidth: 7.4 },

  // East High Ridge (180° mirror)
  { ax: 31, az: -41, bx: 38, bz: -34, ha: 1.58, hb: 1.55, halfWidth: 4.0, blendWidth: 7.6 },
  { ax: 38, az: -34, bx: 45, bz: -22, ha: 1.55, hb: 1.62, halfWidth: 4.0, blendWidth: 7.8 },
  { ax: 45, az: -22, bx: 47, bz: 0, ha: 1.62, hb: 1.6, halfWidth: 4.2, blendWidth: 8.0 },
  { ax: 47, az: 0, bx: 42, bz: 18, ha: 1.6, hb: 1.5, halfWidth: 4.0, blendWidth: 7.8 },
  { ax: 42, az: 18, bx: 30, bz: 34, ha: 1.5, hb: 1.38, halfWidth: 3.8, blendWidth: 7.4 },
];

// Glowing shallow healing lagoon: direct shortcut (+7.5 HP/s) at a real drag (x0.72)
export const BLACKMIRE_WATER: WaterHazard = {
  surfaceY: 0.0,
  speedMult: 0.72,
  healPerSec: 7.5,
};

// Dark bubbling peat-mud slow pockets peeking just above water (NO healing, x0.60 slow)
export const BLACKMIRE_SWAMPS: SwampZone[] = [
  { x: -36, z: 17, rx: 6.2, rz: 4.8, maxY: 0.45, speedMult: 0.6 },
  { x: 36, z: -17, rx: 6.2, rz: 4.8, maxY: 0.45, speedMult: 0.6 },
];

// Closer atmospheric emerald-teal dusk mist veils the enemy keep while keeping
// the immediate combat zone sharp and high-contrast for TPP readability.
export const BLACKMIRE_ATMOSPHERE: MapAtmosphere = {
  background: '#1c3b40',
  fogColor: '#1f4448',
  fogNear: 38,
  fogFar: 132,
  hemiSky: '#a4e3dc',
  hemiGround: '#3d3022',
  hemiIntensity: 1.12,
  sunColor: '#ffdfa0',
  sunIntensity: 1.52,
  sunPosition: { x: -56, y: 52, z: 40 },
};

function segmentDistAndT(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number
): [number, number] {
  const abx = bx - ax;
  const abz = bz - az;
  const lenSq = abx * abx + abz * abz;
  if (lenSq < 1e-6) return [Math.hypot(px - ax, pz - az), 0];
  const t = clamp01(((px - ax) * abx + (pz - az) * abz) / lenSq);
  return [Math.hypot(px - (ax + abx * t), pz - (az + abz * t)), t];
}

function applyLinkHeight(h: number, x: number, z: number, links: ElevatedLink[]): number {
  for (const l of links) {
    const [d, t] = segmentDistAndT(x, z, l.ax, l.az, l.bx, l.bz);
    if (d >= l.blendWidth) continue;
    const mask = 1 - smoothstep(l.halfWidth, l.blendWidth, d);
    const targetH = lerp(l.ha, l.hb, t);
    h = Math.max(h, lerp(-0.58, targetH, mask));
  }
  return h;
}

function minDistToLinks(x: number, z: number, links: ElevatedLink[]): number {
  let best = Infinity;
  for (const l of links) {
    const d = distToSegment(x, z, l.ax, l.az, l.bx, l.bz);
    if (d < best) best = d;
  }
  return best;
}

function fromBase(team: 'blue' | 'red', rightOff: number, fwdOff: number): { x: number; z: number } {
  const sign = team === 'blue' ? 1 : -1;
  return {
    x: BLUE_BASE.x * sign + BLUE_RIGHT_X * sign * rightOff + BLUE_FWD_X * sign * fwdOff,
    z: BLUE_BASE.z * sign + BLUE_RIGHT_Z * sign * rightOff + BLUE_FWD_Z * sign * fwdOff,
  };
}

export function getBlackmireHeight(x: number, z: number): number {
  // Flooded bayou lagoon floor below waterY (0.0)
  const ripple = Math.sin(x * 0.08 + Math.cos(z * 0.06) * 1.4) * 0.14;
  let h = -0.58 + ripple;

  // Dark peat-mud slow pits peeking just above water (0.10 > 0.0)
  for (const sw of BLACKMIRE_SWAMPS) {
    const d = Math.hypot((x - sw.x) / sw.rx, (z - sw.z) / sw.rz);
    const m = 1 - smoothstep(0.65, 1.25, d);
    h = Math.max(h, lerp(-0.58, 0.1, m));
  }

  // Outer banks tucking cleanly under the perimeter canyon walls
  const outerEdge = Math.max(smoothstep(54, 64, Math.abs(x)), smoothstep(59, 69, Math.abs(z)));
  h = Math.max(h, lerp(-0.58, 1.2, outerEdge));

  // Flanking cliff ridges + boardwalk earthen foundations
  h = applyLinkHeight(h, x, z, RIDGE_LINKS);
  h = applyLinkHeight(h, x, z, BOARDWALK_LINKS);

  // Shrine islets
  for (const isl of SHRINE_ISLETS) {
    const d = Math.hypot(x - isl.x, z - isl.z);
    const m = 1 - smoothstep(isl.radius, isl.radius + (isl.blend ?? 4.0), d);
    h = Math.max(h, lerp(-0.58, isl.height, m));
  }

  // Ruined outer-lagoon watchtower islets (flat dry stone floor bordering the ridges)
  for (const wt of WATCHTOWER_ISLETS) {
    const d = Math.hypot(x - wt.x, z - wt.z);
    const m = 1 - smoothstep(wt.radius, wt.radius + (wt.blend ?? 2.3), d);
    h = Math.max(h, lerp(-0.58, wt.height, m));
  }

  // Sightline-blocking cypress rock bluffs
  for (const bl of BLUFF_ISLANDS) {
    const d = Math.hypot(x - bl.x, z - bl.z);
    const m = 1 - smoothstep(bl.radius * 0.68, bl.radius + (bl.blend ?? 3.2), d);
    h = Math.max(h, lerp(-0.58, bl.height, m));
  }

  // Central dry Goblin Village island — flat wide interior (r = 12.8) for King AoE & Duel
  const cDist = Math.hypot(x, z);
  const centerIsland = 1 - smoothstep(12.8, 18.2, cDist);
  h = Math.max(h, lerp(-0.58, CAMP_FLOOR_Y, centerIsland));

  // Raised diagonal Blue (SW) & Red (NE) fort pads extending out under both barbicans
  const bDist = Math.hypot(x - BLUE_BASE.x, z - BLUE_BASE.z);
  const rDist = Math.hypot(x - RED_BASE.x, z - RED_BASE.z);
  const fortPad = Math.max(1 - smoothstep(15.5, 22.0, bDist), 1 - smoothstep(15.5, 22.0, rDist));
  h = Math.max(h, lerp(-0.58, FORT_HEIGHT, fortPad));

  // Canyon rim hills framing the horizon outside playable bounds
  const rim = Math.max(smoothstep(63, 83, Math.abs(x)), smoothstep(68, 88, Math.abs(z)));
  h += rim * 9.8;

  return h;
}

// Keep direct diagonal wading lanes + barbican bypass clear for goblin rams & waves
const MARCH_SEGMENTS: Array<[number, number, number, number]> = [
  [0, 0, BLUE_FWD_X * -16.5, BLUE_FWD_Z * -16.5],
  [BLUE_FWD_X * -16.5, BLUE_FWD_Z * -16.5, fromBase('red', -7.8, 12.5).x, fromBase('red', -7.8, 12.5).z],
  [fromBase('red', -7.8, 12.5).x, fromBase('red', -7.8, 12.5).z, RED_BASE.x, RED_BASE.z],
  [0, 0, BLUE_FWD_X * 16.5, BLUE_FWD_Z * 16.5],
  [BLUE_FWD_X * 16.5, BLUE_FWD_Z * 16.5, fromBase('blue', -7.8, 12.5).x, fromBase('blue', -7.8, 12.5).z],
  [fromBase('blue', -7.8, 12.5).x, fromBase('blue', -7.8, 12.5).z, BLUE_BASE.x, BLUE_BASE.z],
];

function isClearForProp(x: number, z: number, extraPad = 0): boolean {
  if (Math.hypot(x, z) < 18.8 + extraPad) return false;
  if (Math.hypot(x - BLUE_BASE.x, z - BLUE_BASE.z) < 20.0 + extraPad) return false;
  if (Math.hypot(x - RED_BASE.x, z - RED_BASE.z) < 20.0 + extraPad) return false;
  for (const isl of SHRINE_ISLETS) {
    if (Math.hypot(x - isl.x, z - isl.z) < isl.radius + 2.2 + extraPad) return false;
  }
  for (const wt of WATCHTOWER_ISLETS) {
    if (Math.hypot(x - wt.x, z - wt.z) < wt.radius + 2.4 + extraPad) return false;
  }
  for (const bl of BLUFF_ISLANDS) {
    if (Math.hypot(x - bl.x, z - bl.z) < bl.radius + 2.8 + extraPad) return false;
  }
  for (const sw of BLACKMIRE_SWAMPS) {
    const d = Math.hypot((x - sw.x) / (sw.rx + 1.4 + extraPad), (z - sw.z) / (sw.rz + 1.4 + extraPad));
    if (d < 1.0) return false;
  }
  if (minDistToLinks(x, z, BOARDWALK_LINKS) < 4.8 + extraPad) return false;
  if (minDistToLinks(x, z, RIDGE_LINKS) < 5.2 + extraPad) return false;
  for (const [ax, az, bx, bz] of MARCH_SEGMENTS) {
    if (distToSegment(x, z, ax, az, bx, bz) < 6.4 + extraPad) return false;
  }
  return true;
}

export function generateBlackmireMap(seed = BLACKMIRE_SEED): MapData {
  const rng = createSeededRng(seed);
  const boxes: BoxBlock[] = [];
  const cylinders: CylinderBlock[] = [];
  const trees: TreeProp[] = [];
  const boulders: BoulderProp[] = [];
  const ladders: LadderDef[] = [];
  const catapults: CatapultDef[] = [];
  const ballistas: BallistaDef[] = [];
  const explosiveBarrels: ExplosiveBarrelDef[] = [];

  const addBox = (
    cx: number,
    cz: number,
    sx: number,
    sy: number,
    sz: number,
    kind: BoxBlock['kind'],
    opts?: { rotY?: number; team?: 'blue' | 'red'; style?: BoxBlock['style']; sink?: number; baseY?: number }
  ) => {
    const gy = opts?.baseY ?? getBlackmireHeight(cx, cz);
    const sink = opts?.sink ?? 0.55;
    boxes.push({
      cx,
      cy: gy + sy / 2 - sink,
      cz,
      sx,
      sy,
      sz,
      rotY: opts?.rotY,
      kind,
      style: opts?.style,
      team: opts?.team,
    });
  };

  const getLadderBottomY = (x: number, z: number, normalX: number, normalZ: number): number =>
    Math.min(
      getBlackmireHeight(x, z),
      getBlackmireHeight(x + normalX * 0.65, z + normalZ * 0.65)
    );

  // Builds an octagonal stone watchtower ruin with a flush rear ladder climbing directly behind its ballista.
  const addWatchtowerRuin = (
    cx: number,
    cz: number,
    fwdX: number,
    fwdZ: number,
    topY: number,
    yawHalfArc: number,
    team?: Team
  ) => {
    const rightX = -fwdZ;
    const rightZ = fwdX;
    const halfW = WATCHTOWER_W * 0.5;
    const halfD = WATCHTOWER_D * 0.5;

    const minGround = Math.min(
      getBlackmireHeight(cx, cz),
      getBlackmireHeight(cx - fwdX * halfD - rightX * halfW, cz - fwdZ * halfD - rightZ * halfW),
      getBlackmireHeight(cx - fwdX * halfD + rightX * halfW, cz - fwdZ * halfD + rightZ * halfW),
      getBlackmireHeight(cx + fwdX * halfD - rightX * halfW, cz + fwdZ * halfD - rightZ * halfW),
      getBlackmireHeight(cx + fwdX * halfD + rightX * halfW, cz + fwdZ * halfD + rightZ * halfW)
    );
    const bottomY = minGround - 0.8;
    const sy = topY - bottomY;

    boxes.push({
      cx,
      cy: bottomY + sy * 0.5,
      cz,
      sx: WATCHTOWER_W,
      sy,
      sz: WATCHTOWER_D,
      rotY: Math.atan2(fwdX, fwdZ),
      kind: 'ruin',
      style: 'watch_platform',
      team,
    });

    // Rear ladder facing opposite the fire arc; exitForward lands 2.0 m behind the ballista center
    const normalX = -fwdX;
    const normalZ = -fwdZ;
    const ladderX = cx + normalX * halfD;
    const ladderZ = cz + normalZ * halfD;
    ladders.push({
      x: ladderX,
      z: ladderZ,
      bottomY: getLadderBottomY(ladderX, ladderZ, normalX, normalZ),
      topY,
      normalX,
      normalZ,
      halfWidth: 0.75,
      reach: 1.2,
      exitForward: 0.95,
    });

    // Ballista positioned forward so the operator's seat arc stays cleanly inside the parapet deck
    ballistas.push({
      team,
      x: cx + fwdX * WATCHTOWER_BALLISTA_FWD,
      y: topY,
      z: cz + fwdZ * WATCHTOWER_BALLISTA_FWD,
      baseYaw: Math.atan2(-fwdX, -fwdZ),
      yawHalfArc,
    });
  };

  const addCatapult = (
    team: Team,
    x: number,
    z: number,
    landingX: number,
    landingZ: number,
    arcHeight = 14.0
  ) => {
    const y = getBlackmireHeight(x, z);
    const landingY = getBlackmireHeight(landingX, landingZ);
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

  const addBarrel = (x: number, z: number, y = getBlackmireHeight(x, z)) => {
    explosiveBarrels.push({ x, y, z });
  };

  // --- Arena perimeter boundary slabs (tucked into rocky canyon walls) ---
  boxes.push(
    { cx: 0, cy: 3.8, cz: -70.5, sx: 132, sy: 9.2, sz: 2.5, kind: 'wall' },
    { cx: 0, cy: 3.8, cz: 70.5, sx: 132, sy: 9.2, sz: 2.5, kind: 'wall' },
    { cx: -64.5, cy: 3.8, cz: 0, sx: 2.5, sy: 9.2, sz: 142, kind: 'wall' },
    { cx: 64.5, cy: 3.8, cz: 0, sx: 2.5, sy: 9.2, sz: 142, kind: 'wall' }
  );

  // --- Diagonal 180°-Symmetric Open Bayou Forts + Barbican Shield Walls ---
  for (const team of ['blue', 'red'] as const) {
    const sign = team === 'blue' ? 1 : -1;
    const fwdX = BLUE_FWD_X * sign;
    const fwdZ = BLUE_FWD_Z * sign;
    const faceRotY = Math.atan2(fwdX, fwdZ);
    const daisPos = fromBase(team, 0, 0);

    // Keep hall framing back of base
    const keepPos = fromBase(team, 0, -11.0);
    addBox(keepPos.x, keepPos.z, 18.0, 9.8, 5.2, 'keep', { team, rotY: faceRotY });

    // Front barbican shield wall blocking direct shot onto King/Flag (wide 7.8m+ flank gaps!)
    const barbPos = fromBase(team, 0, 12.5);
    addBox(barbPos.x, barbPos.z, 8.0, 4.0, 2.0, 'wall', {
      team,
      rotY: faceRotY,
      style: 'barbican',
      sink: 0.6,
    });

    // Side wing walls + corner towers (open courtyard for King patrol & AoE fights)
    for (const side of [-1, 1] as const) {
      const rearT = fromBase(team, side * 12.5, -10.0);
      const frontT = fromBase(team, side * 14.0, 2.0);
      const midX = (rearT.x + frontT.x) * 0.5;
      const midZ = (rearT.z + frontT.z) * 0.5;
      const wallRot = Math.atan2(frontT.x - rearT.x, frontT.z - rearT.z);
      addBox(midX, midZ, 2.2, 5.1, 7.6, 'wall', { team, rotY: wallRot, style: 'parapet' });

      const rGy = getBlackmireHeight(rearT.x, rearT.z);
      const fGy = getBlackmireHeight(frontT.x, frontT.z);
      cylinders.push(
        {
          cx: rearT.x,
          cy: rGy + 5.2,
          cz: rearT.z,
          radius: 3.1,
          height: 11.6,
          kind: 'tower',
          collidable: true,
          team,
        },
        {
          cx: frontT.x,
          cy: fGy + 3.9,
          cz: frontT.z,
          radius: 2.6,
          height: 9.0,
          kind: 'tower',
          collidable: true,
          team,
        }
      );
    }

    // King / Flag Dais (non-collidable so units glide straight onto it, matching courtyard)
    const daisGy = getBlackmireHeight(daisPos.x, daisPos.z);
    cylinders.push({
      cx: daisPos.x,
      cy: daisGy - 0.25 + 0.55 / 2,
      cz: daisPos.z,
      radius: 4.1,
      height: 0.55,
      kind: 'dais',
      collidable: false,
      team,
    });

    // Raised fort watchtower (deck y = 7.85 clears barbican merlons at 5.87 & wing walls at 6.20)
    const towerPos = fromBase(team, 7.0, 4.8);
    addWatchtowerRuin(towerPos.x, towerPos.z, fwdX, fwdZ, FORT_HEIGHT + 6.2, 1.2, team);

    // Base catapult clear of the r=-7.8 bypass lane, arcs well over ENTRY_GATES onto the goblin ring
    const catapultPos = fromBase(team, -7.8, 4.2);
    addCatapult(team, catapultPos.x, catapultPos.z, -4.0 * sign, 5.0 * sign, 14.0);

    // Explosive barrel guarding the east corner outside the barbican (clear of bot bypass & spawns)
    const barbBarrelPos = fromBase(team, 5.4, 12.5);
    addBarrel(barbBarrelPos.x, barbBarrelPos.z);
  }

  // --- Neutral ruined watchtowers shifted out toward the outer lagoon flanks beside the high ridges ---
  for (const wt of WATCHTOWER_ISLETS) {
    const dist = Math.hypot(wt.x, wt.z);
    addWatchtowerRuin(
      wt.x,
      wt.z,
      -wt.x / dist,
      -wt.z / dist,
      CAMP_FLOOR_Y + 4.0,
      1.2
    );
  }

  // --- Central Goblin Village Capture Ring (open empty arena for AoE & King Duel!) ---
  cylinders.push({
    cx: 0,
    cy: CAMP_FLOOR_Y + 0.04,
    cz: 0,
    radius: 10.5,
    height: 0.16,
    kind: 'capture_ring',
    collidable: false,
  });

  // Ring-edge explosive barrels sitting flush on the capture ring disc (clear of campfires & deco props)
  addBarrel(-8.8, -4.2, CAMP_FLOOR_Y + 0.12);
  addBarrel(8.8, 4.2, CAMP_FLOOR_Y + 0.12);

  // Shrine islet explosive barrels sitting flush on the stone pads (clear of all 3 boardwalk approaches)
  addBarrel(-25.4, -15.0, SHRINE_ISLETS[0].height + 0.09);
  addBarrel(25.4, 15.0, SHRINE_ISLETS[1].height + 0.09);

  // --- Four Swamp Goblin Stilt-Tents framing the clearing rim ---
  for (const t of CAMP_TENTS) {
    addBox(t.cx, t.cz, 4.8, 3.0, 3.6, 'camp', {
      rotY: t.rotY,
      baseY: TENT_DECK_Y,
      sink: 0.5,
    });
  }

  // --- Ruined Sightline Screens perched atop the 4 Bluff Islands + ridge markers ---
  for (const bl of BLUFF_ISLANDS) {
    const ang = Math.atan2(-bl.x, -bl.z);
    addBox(bl.x, bl.z, 3.8, 3.2, 1.5, 'ruin', { rotY: ang + 0.35, sink: 0.7 });
  }

  const outerRuins: Array<[number, number, number, number, number, number]> = [
    [29.5, 23.0, 3.2, 3.6, 1.4, 0.72],
    [-29.5, -23.0, 3.2, 3.6, 1.4, 0.72],
    [-51.8, 2.2, 4.0, 3.0, 1.9, 0.12],
    [51.8, -2.2, 4.0, 3.0, 1.9, 0.12],
  ];
  for (const [rx, rz, sx, sy, sz, rotY] of outerRuins) {
    addBox(rx, rz, sx, sy, sz, 'ruin', { rotY });
  }

  // --- Swamp Cypress Trees: dense sightline clusters on Bluffs + lagoon rim + canyon ---
  const curatedTrees: Array<[number, number, number, boolean]> = [
    // Sightline-blocking cypress clusters crowning each bluff island (collidable)
    [-22.6, 19.2, 1.28, true], [-19.4, 17.6, 1.12, true], [-21.2, 15.8, 1.05, true],
    [22.6, -19.2, 1.28, true], [19.4, -17.6, 1.12, true], [21.2, -15.8, 1.05, true],
    [8.8, 26.2, 1.25, true], [5.4, 24.4, 1.1, true], [7.6, 22.8, 1.02, true],
    [-8.8, -26.2, 1.25, true], [-5.4, -24.4, 1.1, true], [-7.6, -22.8, 1.02, true],

    // Lagoon edge & mid-swamp silhouettes (kept well clear of boardwalks & wading lanes)
    [-35, 31, 0.96, true], [-35, -31, 0.9, true], [-19, -39, 0.92, true], [-3, 27, 0.85, true],
    [35, -31, 0.96, true], [35, 31, 0.9, true], [19, 39, 0.92, true], [3, -27, 0.85, true],
    [-31, -26, 0.92, true], [31, 26, 0.92, true],

    // Outer framing swamp cypresses inside bounds
    [-55, 38, 1.22, true], [-56, 18, 1.14, true], [-57, -12, 1.2, true], [-54, -34, 1.12, true],
    [-46, -50, 1.18, true], [-22, -58, 1.12, true], [-8, -56, 1.0, true], [-52, 54, 1.15, true],
    [55, -38, 1.22, true], [56, -18, 1.14, true], [57, 12, 1.2, true], [54, 34, 1.12, true],
    [46, 50, 1.18, true], [22, 58, 1.12, true], [8, 56, 1.0, true], [52, -54, 1.15, true],
  ];
  for (const [tx, tz, s, collidable] of curatedTrees) {
    trees.push({
      x: tx,
      y: getBlackmireHeight(tx, tz) - 0.18,
      z: tz,
      trunkRadius: 0.48 * s,
      trunkHeight: (5.8 + rng() * 1.9) * s,
      canopyRadius: 3.15 * s,
      canopyHeight: 2.35 * s,
      rotY: rng() * Math.PI * 2,
      collidable,
    });
  }

  // Horizon silhouette cypresses on the canyon rim (non-collidable, matching courtyard)
  let rimAttempts = 0;
  while (rimAttempts < 240 && trees.length < curatedTrees.length + 52) {
    rimAttempts++;
    const x = (rng() * 2 - 1) * 82;
    const z = (rng() * 2 - 1) * 86;
    if (Math.abs(x) < 60 && Math.abs(z) < 65) continue;
    if (trees.some((t) => Math.hypot(t.x - x, t.z - z) < 7.5)) continue;
    const s = 1.15 + rng() * 0.48;
    trees.push({
      x,
      y: getBlackmireHeight(x, z) - 0.2,
      z,
      trunkRadius: 0.55 * s,
      trunkHeight: 6.4 * s,
      canopyRadius: 3.6 * s,
      canopyHeight: 2.8 * s,
      rotY: rng() * Math.PI * 2,
      collidable: false,
    });
  }

  // --- Weathered mossy boulders framing banks & sightline bluff skirts ---
  for (const bl of BLUFF_ISLANDS) {
    for (let k = 0; k < 2; k++) {
      const ang = rng() * Math.PI * 2;
      const dist = bl.radius * 0.92;
      const bx = bl.x + Math.cos(ang) * dist;
      const bz = bl.z + Math.sin(ang) * dist;
      const s = 1.6 + rng() * 1.1;
      boulders.push({
        x: bx,
        y: getBlackmireHeight(bx, bz) + s * 0.14,
        z: bz,
        sx: s * 1.1,
        sy: s * 0.72,
        sz: s * 0.95,
        rotX: (rng() - 0.5) * 0.25,
        rotY: rng() * Math.PI * 2,
        rotZ: (rng() - 0.5) * 0.25,
      });
    }
  }

  for (let i = 0; i < 160 && boulders.length < 38; i++) {
    const x = (rng() * 2 - 1) * 58;
    const z = (rng() * 2 - 1) * 62;
    if (!isClearForProp(x, z, 0.8)) continue;
    if (getBlackmireHeight(x, z) < -0.35) continue;
    const s = 1.25 + rng() * 1.6;
    boulders.push({
      x,
      y: getBlackmireHeight(x, z) + s * 0.1,
      z,
      sx: s * (0.9 + rng() * 0.45),
      sy: s * (0.55 + rng() * 0.3),
      sz: s * (0.9 + rng() * 0.45),
      rotX: (rng() - 0.5) * 0.25,
      rotY: rng() * Math.PI * 2,
      rotZ: (rng() - 0.5) * 0.25,
    });
  }

  const makeSpawns = (team: 'blue' | 'red'): Vec3[] =>
    [-7.2, -3.6, 0, 3.6, 7.2].map((rOff) => {
      const p = fromBase(team, rOff, -5.8);
      return { x: p.x, y: getBlackmireHeight(p.x, p.z), z: p.z };
    });

  const redBypass = fromBase('red', -7.8, 12.5);
  const redCourtyard = fromBase('red', -1.8, 4.0);
  const blueBypass = fromBase('blue', -7.8, 12.5);
  const blueCourtyard = fromBase('blue', -1.8, 4.0);

  const markers: MapMarkers = {
    blueKingSpawn: {
      x: BLUE_BASE.x,
      y: getBlackmireHeight(BLUE_BASE.x, BLUE_BASE.z) + 0.3,
      z: BLUE_BASE.z,
    },
    redKingSpawn: {
      x: RED_BASE.x,
      y: getBlackmireHeight(RED_BASE.x, RED_BASE.z) + 0.3,
      z: RED_BASE.z,
    },
    blueSpawns: makeSpawns('blue'),
    redSpawns: makeSpawns('red'),
    goblinCampCenter: { x: 0, y: CAMP_FLOOR_Y, z: 0 },
    goblinCaptureRadius: 10.5,
    kingDuelCenter: { x: 0, y: CAMP_FLOOR_Y, z: 0 },
    // Clean bypass around the barbican shield wall so goblins & the 3rd-camp Battering Ram never snag
    marchToRed: [
      { x: BLUE_FWD_X * 16.5, y: 0.0, z: BLUE_FWD_Z * 16.5 },
      { x: redBypass.x, y: getBlackmireHeight(redBypass.x, redBypass.z), z: redBypass.z },
      { x: redCourtyard.x, y: getBlackmireHeight(redCourtyard.x, redCourtyard.z), z: redCourtyard.z },
      { x: RED_BASE.x, y: getBlackmireHeight(RED_BASE.x, RED_BASE.z) + 0.3, z: RED_BASE.z },
    ],
    marchToBlue: [
      { x: BLUE_FWD_X * -16.5, y: 0.0, z: BLUE_FWD_Z * -16.5 },
      { x: blueBypass.x, y: getBlackmireHeight(blueBypass.x, blueBypass.z), z: blueBypass.z },
      { x: blueCourtyard.x, y: getBlackmireHeight(blueCourtyard.x, blueCourtyard.z), z: blueCourtyard.z },
      { x: BLUE_BASE.x, y: getBlackmireHeight(BLUE_BASE.x, BLUE_BASE.z) + 0.3, z: BLUE_BASE.z },
    ],
    playableBounds: { minX: -62.5, maxX: 62.5, minZ: -68.5, maxZ: 68.5 },
  };

  return {
    id: 'blackmire',
    seed,
    terrain: buildTerrainBuffers(getBlackmireHeight, {
      width: 172,
      depth: 180,
      segsX: 88,
      segsZ: 92,
      uvScaleX: 18,
      uvScaleY: 19,
    }),
    boxes,
    cylinders,
    trees,
    boulders,
    ladders,
    catapults,
    ballistas,
    explosiveBarrels,
    swamps: BLACKMIRE_SWAMPS,
    waterHazard: BLACKMIRE_WATER,
    atmosphere: BLACKMIRE_ATMOSPHERE,
    markers,
    getHeight: getBlackmireHeight,
  };
}