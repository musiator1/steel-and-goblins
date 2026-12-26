import type { MapId, Vec3 } from '../types';

export interface BoxBlock {
  cx: number;
  cy: number;
  cz: number;
  sx: number;
  sy: number;
  sz: number;
  rotY?: number;
  rotX?: number;
  kind: 'wall' | 'keep' | 'road' | 'camp' | 'ruin' | 'bridge';
  style?:
    | 'barbican'
    | 'bridge_rail'
    | 'watch_platform'
    | 'parapet'
    | 'courtyard'
    | 'forest_barrier'
    | 'fallen_log';
  team?: 'blue' | 'red';
}

export interface CylinderBlock {
  cx: number;
  cy: number;
  cz: number;
  radius: number;
  height: number;
  kind: 'tower' | 'dais' | 'capture_ring';
  collidable: boolean;
  team?: 'blue' | 'red';
}

export interface TreeProp {
  x: number;
  y: number;
  z: number;
  trunkRadius: number;
  trunkHeight: number;
  canopyRadius: number;
  canopyHeight: number;
  rotY: number;
  collidable: boolean;
}

export interface BoulderProp {
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
  rotX: number;
  rotY: number;
  rotZ: number;
}

export interface TerrainBuffers {
  positions: Float32Array;
  uvs: Float32Array;
  indices: Uint32Array;
  width: number;
  depth: number;
  segsX: number;
  segsZ: number;
}

export interface MapMarkers {
  blueKingSpawn: Vec3;
  redKingSpawn: Vec3;
  blueSpawns: Vec3[];
  redSpawns: Vec3[];
  goblinCampCenter: Vec3;
  goblinCaptureRadius: number;
  kingDuelCenter: Vec3;
  marchToRed: Vec3[];
  marchToBlue: Vec3[];
  playableBounds: { minX: number; maxX: number; minZ: number; maxZ: number };
}

export interface SwampZone {
  x: number;
  z: number;
  rx: number;
  rz: number;
  maxY: number; // unit feet below this height inside the ellipse get slowed
  speedMult: number;
}

export interface WaterHazard {
  surfaceY: number; // seamless basin water plane height
  speedMult: number; // gentle movement drag while wading
  healPerSec: number; // restorative marsh mist bonus (risk vs reward!)
}

export interface MapAtmosphere {
  background: string;
  fogColor: string;
  fogNear: number;
  fogFar: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  sunColor: string;
  sunIntensity: number;
  sunPosition: Vec3;
}

export interface MapData {
  id: MapId;
  seed: number;
  terrain: TerrainBuffers;
  boxes: BoxBlock[];
  cylinders: CylinderBlock[];
  trees: TreeProp[];
  boulders: BoulderProp[];
  swamps?: SwampZone[];
  waterHazard?: WaterHazard;
  atmosphere?: MapAtmosphere;
  markers: MapMarkers;
  getHeight: (x: number, z: number) => number;
}