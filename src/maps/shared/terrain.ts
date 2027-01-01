import type { TerrainBuffers } from '../types';

export interface TerrainGridOptions {
  width: number;
  depth: number;
  segsX: number;
  segsZ: number;
  uvScaleX: number;
  uvScaleY: number;
}

export function buildTerrainBuffers(
  getHeight: (x: number, z: number) => number,
  opts: TerrainGridOptions
): TerrainBuffers {
  const { width, depth, segsX, segsZ, uvScaleX, uvScaleY } = opts;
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
      const y = getHeight(x, z);
      const i = iz * vx + ix;
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;
      uvs[i * 2] = u * uvScaleX;
      uvs[i * 2 + 1] = v * uvScaleY;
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