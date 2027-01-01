import * as THREE from 'three';
import type { BoxBlock, CylinderBlock, TerrainBuffers } from '../types';
import type { MapVisual } from '../visualTypes';

const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _euler = new THREE.Euler();

export function composeMatrix(
  out: THREE.Matrix4,
  x: number,
  y: number,
  z: number,
  sx: number,
  sy: number,
  sz: number,
  rotX = 0,
  rotY = 0,
  rotZ = 0,
  order: THREE.EulerOrder = 'XYZ'
): THREE.Matrix4 {
  _pos.set(x, y, z);
  _euler.set(rotX, rotY, rotZ, order);
  _quat.setFromEuler(_euler);
  _scale.set(sx, sy, sz);
  return out.compose(_pos, _quat, _scale);
}

export interface MatrixCollector {
  readonly matrices: THREE.Matrix4[];
  push(
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    rotX?: number,
    rotY?: number,
    rotZ?: number,
    order?: THREE.EulerOrder
  ): void;
  pushPosScale(x: number, y: number, z: number, sx: number, sy: number, sz: number): void;
}

export function createMatrixCollector(): MatrixCollector {
  const matrices: THREE.Matrix4[] = [];
  return {
    matrices,
    push(x, y, z, sx, sy, sz, rotX = 0, rotY = 0, rotZ = 0, order = 'XYZ') {
      matrices.push(composeMatrix(new THREE.Matrix4(), x, y, z, sx, sy, sz, rotX, rotY, rotZ, order));
    },
    pushPosScale(x, y, z, sx, sy, sz) {
      matrices.push(composeMatrix(new THREE.Matrix4(), x, y, z, sx, sy, sz));
    },
  };
}

export interface InstancedBuildOptions {
  colors?: THREE.Color[];
  castShadow?: boolean;
  receiveShadow?: boolean;
  target?: THREE.Object3D;
}

export interface ResourceTracker {
  trackGeo<T extends THREE.BufferGeometry>(g: T): T;
  trackMat<T extends THREE.Material>(m: T): T;
  trackTex<T extends THREE.Texture>(t: T): T;
  trackInst<T extends THREE.InstancedMesh>(inst: T): T;
  buildInstanced(
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    matrices: THREE.Matrix4[],
    opts?: InstancedBuildOptions
  ): THREE.InstancedMesh | null;
  dispose(): void;
}

export function createResourceTracker(group: THREE.Group): ResourceTracker {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];
  const instancedMeshes: THREE.InstancedMesh[] = [];

  return {
    trackGeo<T extends THREE.BufferGeometry>(g: T): T {
      geometries.push(g);
      return g;
    },
    trackMat<T extends THREE.Material>(m: T): T {
      materials.push(m);
      return m;
    },
    trackTex<T extends THREE.Texture>(t: T): T {
      textures.push(t);
      return t;
    },
    trackInst<T extends THREE.InstancedMesh>(inst: T): T {
      instancedMeshes.push(inst);
      return inst;
    },
    buildInstanced(geo, mat, matrices, opts = {}) {
      if (matrices.length === 0) return null;
      const inst = new THREE.InstancedMesh(geo, mat, matrices.length);
      inst.castShadow = opts.castShadow ?? false;
      inst.receiveShadow = opts.receiveShadow ?? true;
      for (let i = 0; i < matrices.length; i++) {
        inst.setMatrixAt(i, matrices[i]);
        if (opts.colors && i < opts.colors.length) {
          inst.setColorAt(i, opts.colors[i]);
        }
      }
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.computeBoundingSphere();
      (opts.target ?? group).add(inst);
      instancedMeshes.push(inst);
      return inst;
    },
    dispose() {
      for (const inst of instancedMeshes) inst.dispose();
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      for (const t of textures) t.dispose();
    },
  };
}

export interface AnimatedFlag {
  mesh: THREE.Object3D;
  baseRotY: number;
  phase: number;
  amp: number;
}

export interface AnimatedFlame {
  mesh: THREE.Mesh;
  baseScaleY: number;
  phase: number;
}

export interface FlickerLight {
  light: THREE.PointLight;
  baseIntensity: number;
  phase: number;
}

export interface AnimTuning {
  flagFreq?: number;
  flameFreqA?: number;
  flameFreqB?: number;
  lightFreqA?: number;
  lightFreqB?: number;
}

export interface AnimRegistry {
  readonly flags: AnimatedFlag[];
  readonly flames: AnimatedFlame[];
  readonly flickerLights: FlickerLight[];
  update(time: number): void;
}

export function createAnimRegistry(tuning: AnimTuning = {}): AnimRegistry {
  const flagFreq = tuning.flagFreq ?? 3.6;
  const flameFreqA = tuning.flameFreqA ?? 13.0;
  const flameFreqB = tuning.flameFreqB ?? 21.0;
  const lightFreqA = tuning.lightFreqA ?? 9.5;
  const lightFreqB = tuning.lightFreqB ?? 17.0;

  const flags: AnimatedFlag[] = [];
  const flames: AnimatedFlame[] = [];
  const flickerLights: FlickerLight[] = [];

  return {
    flags,
    flames,
    flickerLights,
    update(time: number) {
      for (const f of flags) {
        f.mesh.rotation.y = f.baseRotY + Math.sin(time * flagFreq + f.phase) * f.amp;
      }
      for (const fl of flames) {
        const flick =
          0.86 +
          Math.sin(time * flameFreqA + fl.phase) * 0.14 +
          (flameFreqB > 0 ? Math.cos(time * flameFreqB + fl.phase) * 0.08 : 0);
        fl.mesh.scale.y = fl.baseScaleY * flick;
      }
      for (const pl of flickerLights) {
        const flick =
          0.9 +
          Math.sin(time * lightFreqA + pl.phase) * 0.1 +
          (lightFreqB > 0 ? Math.cos(time * lightFreqB + pl.phase) * 0.06 : 0);
        pl.light.intensity = pl.baseIntensity * flick;
      }
    },
  };
}

export function createTerrainGeometry(
  tracker: ResourceTracker,
  terrain: TerrainBuffers,
  colors: Float32Array
): THREE.BufferGeometry {
  const geo = tracker.trackGeo(new THREE.BufferGeometry());
  geo.setAttribute('position', new THREE.BufferAttribute(terrain.positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(terrain.uvs, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setIndex(new THREE.BufferAttribute(terrain.indices, 1));
  geo.computeVertexNormals();
  return geo;
}

// ---------- Static map mesh batching ----------

const PROBE_TIMES = [0.17, 0.91, 2.37, 5.13] as const;
const ALLOWED_ATTRS = new Set(['position', 'normal', 'uv', 'uv1', 'color']);
const MATRIX_EPS = 1e-5;

interface ObjSnapshot {
  obj: THREE.Object3D;
  pos: THREE.Vector3;
  quat: THREE.Quaternion;
  scale: THREE.Vector3;
  visible: boolean;
  matrixWorld: Float32Array;
}

interface LightSnapshot {
  light: THREE.Light;
  intensity: number;
}

interface MatSnapshot {
  mat: THREE.Material;
  opacity: number;
  version: number;
  color?: THREE.Color;
  emissive?: THREE.Color;
  emissiveIntensity?: number;
  map?: THREE.Texture | null;
  mapOffsetX?: number;
  mapOffsetY?: number;
  roughnessMap?: THREE.Texture | null;
  roughOffsetX?: number;
  roughOffsetY?: number;
}

interface GeoSnapshot {
  geo: THREE.BufferGeometry;
  posVersion: number;
  normVersion: number;
}

function matricesDiffer(a: Float32Array, b: ArrayLike<number>): boolean {
  for (let i = 0; i < 16; i++) {
    if (Math.abs(a[i] - b[i]) > MATRIX_EPS) return true;
  }
  return false;
}

function hasOnlyStandardAttrs(geo: THREE.BufferGeometry): boolean {
  for (const key of Object.keys(geo.attributes)) {
    if (!ALLOWED_ATTRS.has(key)) return false;
  }
  return true;
}

function getAttrVersion(
  attr: THREE.BufferAttribute | THREE.InterleavedBufferAttribute | undefined
): number {
  if (!attr) return -1;
  return 'version' in attr ? attr.version : attr.data.version;
}

function batchStaticMapMeshes(
  group: THREE.Group,
  tracker: ResourceTracker,
  onUpdate: (time: number) => void
): void {
  group.updateMatrixWorld(true);

  const objSnaps: ObjSnapshot[] = [];
  const lightSnaps: LightSnapshot[] = [];
  const matSnapMap = new Map<string, MatSnapshot>();
  const geoSnapMap = new Map<string, GeoSnapshot>();
  const allMeshes: THREE.Mesh[] = [];

  group.traverse((obj) => {
    objSnaps.push({
      obj,
      pos: obj.position.clone(),
      quat: obj.quaternion.clone(),
      scale: obj.scale.clone(),
      visible: obj.visible,
      matrixWorld: new Float32Array(obj.matrixWorld.elements),
    });

    if (obj instanceof THREE.Light) {
      lightSnaps.push({ light: obj, intensity: obj.intensity });
    }

    if (
      obj instanceof THREE.Mesh &&
      !(obj instanceof THREE.InstancedMesh) &&
      !(obj instanceof THREE.SkinnedMesh)
    ) {
      allMeshes.push(obj);

      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of mats) {
        if (matSnapMap.has(mat.uuid)) continue;
        const snap: MatSnapshot = {
          mat,
          opacity: mat.opacity,
          version: mat.version,
        };
        if ('color' in mat && mat.color instanceof THREE.Color) {
          snap.color = mat.color.clone();
        }
        if ('emissive' in mat && mat.emissive instanceof THREE.Color) {
          snap.emissive = mat.emissive.clone();
        }
        if ('emissiveIntensity' in mat && typeof mat.emissiveIntensity === 'number') {
          snap.emissiveIntensity = mat.emissiveIntensity;
        }
        if ('map' in mat && mat.map instanceof THREE.Texture) {
          snap.map = mat.map;
          snap.mapOffsetX = mat.map.offset.x;
          snap.mapOffsetY = mat.map.offset.y;
        }
        if ('roughnessMap' in mat && mat.roughnessMap instanceof THREE.Texture) {
          snap.roughnessMap = mat.roughnessMap;
          snap.roughOffsetX = mat.roughnessMap.offset.x;
          snap.roughOffsetY = mat.roughnessMap.offset.y;
        }
        matSnapMap.set(mat.uuid, snap);
      }

      const geo = obj.geometry;
      if (!geoSnapMap.has(geo.uuid)) {
        const pos = geo.getAttribute('position');
        const norm = geo.getAttribute('normal');
        geoSnapMap.set(geo.uuid, {
          geo,
          posVersion: getAttrVersion(pos),
          normVersion: getAttrVersion(norm),
        });
      }
    }
  });

  if (allMeshes.length < 2) return;

  const dynamicObjects = new Set<THREE.Object3D>();
  const dynamicMatUuids = new Set<string>();
  const dynamicGeoUuids = new Set<string>();

  let probeOk = true;
  try {
    for (const t of PROBE_TIMES) {
      onUpdate(t);
      group.updateMatrixWorld(true);

      for (const s of objSnaps) {
        if (s.obj.visible !== s.visible || matricesDiffer(s.matrixWorld, s.obj.matrixWorld.elements)) {
          dynamicObjects.add(s.obj);
        }
      }

      for (const [uuid, ms] of matSnapMap) {
        if (dynamicMatUuids.has(uuid)) continue;
        const m = ms.mat;
        if (m.opacity !== ms.opacity || m.version !== ms.version) {
          dynamicMatUuids.add(uuid);
          continue;
        }
        if (ms.color && 'color' in m && m.color instanceof THREE.Color && !m.color.equals(ms.color)) {
          dynamicMatUuids.add(uuid);
          continue;
        }
        if (
          ms.emissive &&
          'emissive' in m &&
          m.emissive instanceof THREE.Color &&
          !m.emissive.equals(ms.emissive)
        ) {
          dynamicMatUuids.add(uuid);
          continue;
        }
        if (
          ms.emissiveIntensity !== undefined &&
          'emissiveIntensity' in m &&
          typeof m.emissiveIntensity === 'number' &&
          m.emissiveIntensity !== ms.emissiveIntensity
        ) {
          dynamicMatUuids.add(uuid);
          continue;
        }
        if (
          ms.map &&
          (ms.map.offset.x !== ms.mapOffsetX || ms.map.offset.y !== ms.mapOffsetY)
        ) {
          dynamicMatUuids.add(uuid);
          continue;
        }
        if (
          ms.roughnessMap &&
          (ms.roughnessMap.offset.x !== ms.roughOffsetX || ms.roughnessMap.offset.y !== ms.roughOffsetY)
        ) {
          dynamicMatUuids.add(uuid);
        }
      }

      for (const [uuid, gs] of geoSnapMap) {
        if (dynamicGeoUuids.has(uuid)) continue;
        const pos = gs.geo.getAttribute('position');
        const norm = gs.geo.getAttribute('normal');
        if (
          getAttrVersion(pos) !== gs.posVersion ||
          getAttrVersion(norm) !== gs.normVersion
        ) {
          dynamicGeoUuids.add(uuid);
        }
      }
    }
  } catch {
    probeOk = false;
  } finally {
    for (const s of objSnaps) {
      s.obj.position.copy(s.pos);
      s.obj.quaternion.copy(s.quat);
      s.obj.scale.copy(s.scale);
      s.obj.visible = s.visible;
    }
    for (const ls of lightSnaps) {
      ls.light.intensity = ls.intensity;
    }
    for (const ms of matSnapMap.values()) {
      const m = ms.mat;
      m.opacity = ms.opacity;
      if (ms.color && 'color' in m && m.color instanceof THREE.Color) {
        m.color.copy(ms.color);
      }
      if (ms.emissive && 'emissive' in m && m.emissive instanceof THREE.Color) {
        m.emissive.copy(ms.emissive);
      }
      if (
        ms.emissiveIntensity !== undefined &&
        'emissiveIntensity' in m &&
        typeof m.emissiveIntensity === 'number'
      ) {
        m.emissiveIntensity = ms.emissiveIntensity;
      }
      if (ms.map && ms.mapOffsetX !== undefined && ms.mapOffsetY !== undefined) {
        ms.map.offset.set(ms.mapOffsetX, ms.mapOffsetY);
      }
      if (ms.roughnessMap && ms.roughOffsetX !== undefined && ms.roughOffsetY !== undefined) {
        ms.roughnessMap.offset.set(ms.roughOffsetX, ms.roughOffsetY);
      }
    }
    group.updateMatrixWorld(true);
  }

  if (!probeOk) return;

  const groupInv = group.matrixWorld.clone().invert();
  const buckets = new Map<string, THREE.Mesh[]>();

  for (const mesh of allMeshes) {
    if (!mesh.visible) continue;
    if (dynamicObjects.has(mesh)) continue;
    if (Array.isArray(mesh.material)) continue;
    if (Object.prototype.hasOwnProperty.call(mesh, 'onBeforeRender')) continue;

    const mat = mesh.material;
    if (mat.transparent) continue;
    if (dynamicMatUuids.has(mat.uuid)) continue;

    const geo = mesh.geometry;
    if (dynamicGeoUuids.has(geo.uuid)) continue;
    if (!hasOnlyStandardAttrs(geo)) continue;

    const posAttr = geo.getAttribute('position');
    if (!posAttr) continue;

    const hasNormal = Boolean(geo.getAttribute('normal'));
    const hasUv = Boolean(geo.getAttribute('uv'));
    const hasUv1 = Boolean(geo.getAttribute('uv1'));
    const colorAttr = geo.getAttribute('color');
    const colorSize = colorAttr ? colorAttr.itemSize : 0;

    const key = [
      mat.uuid,
      mesh.castShadow ? 1 : 0,
      mesh.receiveShadow ? 1 : 0,
      mesh.renderOrder,
      mesh.layers.mask,
      hasNormal ? 1 : 0,
      hasUv ? 1 : 0,
      hasUv1 ? 1 : 0,
      colorSize,
    ].join('|');

    let list = buckets.get(key);
    if (!list) {
      list = [];
      buckets.set(key, list);
    }
    list.push(mesh);
  }

  const relMat = new THREE.Matrix4();
  const normalMat = new THREE.Matrix3();
  const tmpPos = new THREE.Vector3();
  const tmpNorm = new THREE.Vector3();

  for (const bucket of buckets.values()) {
    if (bucket.length < 2) continue;

    const first = bucket[0];
    const hasNormal = Boolean(first.geometry.getAttribute('normal'));
    const hasUv = Boolean(first.geometry.getAttribute('uv'));
    const hasUv1 = Boolean(first.geometry.getAttribute('uv1'));
    const firstColor = first.geometry.getAttribute('color');
    const colorSize = firstColor ? firstColor.itemSize : 0;

    let totalVerts = 0;
    for (const mesh of bucket) {
      const idx = mesh.geometry.index;
      totalVerts += idx ? idx.count : mesh.geometry.getAttribute('position').count;
    }
    if (totalVerts === 0) continue;

    const positions = new Float32Array(totalVerts * 3);
    const normals = hasNormal ? new Float32Array(totalVerts * 3) : null;
    const uvs = hasUv ? new Float32Array(totalVerts * 2) : null;
    const uvs1 = hasUv1 ? new Float32Array(totalVerts * 2) : null;
    const colors = colorSize > 0 ? new Float32Array(totalVerts * colorSize) : null;

    let cursor = 0;
    for (const mesh of bucket) {
      const geo = mesh.geometry;
      const posAttr = geo.getAttribute('position');
      const normAttr = normals ? geo.getAttribute('normal') : null;
      const uvAttr = uvs ? geo.getAttribute('uv') : null;
      const uv1Attr = uvs1 ? geo.getAttribute('uv1') : null;
      const colorAttr = colors ? geo.getAttribute('color') : null;
      const idx = geo.index;

      relMat.multiplyMatrices(groupInv, mesh.matrixWorld);
      if (normAttr) normalMat.getNormalMatrix(relMat);
      const flip = relMat.determinant() < 0;

      const writeVert = (vi: number) => {
        const o3 = cursor * 3;
        tmpPos.fromBufferAttribute(posAttr, vi).applyMatrix4(relMat);
        positions[o3] = tmpPos.x;
        positions[o3 + 1] = tmpPos.y;
        positions[o3 + 2] = tmpPos.z;

        if (normals && normAttr) {
          tmpNorm.fromBufferAttribute(normAttr, vi).applyMatrix3(normalMat).normalize();
          normals[o3] = tmpNorm.x;
          normals[o3 + 1] = tmpNorm.y;
          normals[o3 + 2] = tmpNorm.z;
        }
        if (uvs && uvAttr) {
          const o2 = cursor * 2;
          uvs[o2] = uvAttr.getX(vi);
          uvs[o2 + 1] = uvAttr.getY(vi);
        }
        if (uvs1 && uv1Attr) {
          const o2 = cursor * 2;
          uvs1[o2] = uv1Attr.getX(vi);
          uvs1[o2 + 1] = uv1Attr.getY(vi);
        }
        if (colors && colorAttr) {
          const oc = cursor * colorSize;
          colors[oc] = colorAttr.getX(vi);
          if (colorSize >= 2) colors[oc + 1] = colorAttr.getY(vi);
          if (colorSize >= 3) colors[oc + 2] = colorAttr.getZ(vi);
          if (colorSize >= 4) colors[oc + 3] = colorAttr.getW(vi);
        }
        cursor++;
      };

      const count = idx ? idx.count : posAttr.count;
      for (let i = 0; i + 2 < count; i += 3) {
        const a = idx ? idx.getX(i) : i;
        const b = idx ? idx.getX(i + 1) : i + 1;
        const c = idx ? idx.getX(i + 2) : i + 2;
        writeVert(a);
        if (flip) {
          writeVert(c);
          writeVert(b);
        } else {
          writeVert(b);
          writeVert(c);
        }
      }

      mesh.parent?.remove(mesh);
    }

    const mergedGeo = tracker.trackGeo(new THREE.BufferGeometry());
    mergedGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    if (normals) mergedGeo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    if (uvs) mergedGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    if (uvs1) mergedGeo.setAttribute('uv1', new THREE.BufferAttribute(uvs1, 2));
    if (colors) mergedGeo.setAttribute('color', new THREE.BufferAttribute(colors, colorSize));
    mergedGeo.computeBoundingSphere();

    const mergedMesh = new THREE.Mesh(mergedGeo, first.material);
    mergedMesh.castShadow = first.castShadow;
    mergedMesh.receiveShadow = first.receiveShadow;
    mergedMesh.renderOrder = first.renderOrder;
    mergedMesh.layers.mask = first.layers.mask;
    group.add(mergedMesh);
  }
}

export function finalizeMapVisual(
  group: THREE.Group,
  tracker: ResourceTracker,
  onUpdate: (time: number) => void
): MapVisual {
  batchStaticMapMeshes(group, tracker, onUpdate);
  return {
    group,
    update: onUpdate,
    dispose: () => tracker.dispose(),
  };
}

export interface FlameOptions {
  outerMat: THREE.Material;
  innerMat?: THREE.Material | null;
  scale?: number;
  widthScale?: number;
  heightScale?: number;
  phase?: number;
}

export interface BrazierOptions {
  plinthMat: THREE.Material;
  bowlMat?: THREE.Material;
  outerFlameMat: THREE.Material;
  innerFlameMat?: THREE.Material | null;
  scale?: number;
  plinthRadiusScale?: number;
  plinthHeight?: number;
  bowlRadiusScale?: number;
  bowlHeight?: number;
  bowlYOffset?: number;
  flameYOffset?: number;
  flameScale?: number;
  phase?: number;
  light?: {
    color: number;
    intensity: number;
    distance: number;
    decay?: number;
    yOffset?: number;
  };
}

export interface PennantOptions {
  poleMat: THREE.Material;
  flagMat: THREE.Material;
  finialMat?: THREE.Material;
  poleRadius?: number;
  finialRadius?: number;
  flagWidth?: number;
  flagHeight?: number;
  flagOffsetFromTop?: number;
  dir?: number;
  negBaseRotY?: number;
  amp?: number;
  phase?: number;
}

export interface CampfireOptions {
  stoneMat: THREE.Material;
  logMat: THREE.Material;
  ironMat: THREE.Material;
  outerFlameMat: THREE.Material;
  innerFlameMat?: THREE.Material | null;
  stoneCount?: number;
  stoneRadius?: number;
  withPot?: boolean;
  flameScale?: number;
  phase?: number;
  light?: {
    color: number;
    intensity: number;
    distance: number;
    decay?: number;
  };
}

export interface DaisOptions {
  segments?: number;
  ringSegments?: number;
  baseRadiusPad?: [number, number];
  baseHeight?: number;
  baseYOffset?: number;
  topBottomPad?: number;
  ringInset?: number;
  ringTube?: number;
  ringYOffset?: number;
}

export interface CaptureRingBaseOptions {
  segments?: number;
  hearth?: {
    radius: number;
    emberRadius: number;
    height: number;
    y: number;
    hearthMat: THREE.Material;
    emberMat: THREE.Material;
    segments?: number;
  };
}

export interface GoblinTentOptions {
  fabricMat: THREE.Material;
  patchMat: THREE.Material;
  logMat: THREE.Material;
  ropeMat: THREE.Material;
  darkCanvasMat: THREE.Material;
  flagMat: THREE.Material;
  baseY: number;
  eaveX?: number;
  eaveZ?: number;
  roofPeak?: number;
  patchYFactor?: number;
  doorH?: number;
  stiltDeck?: {
    plankMat: THREE.Material;
    stiltMat: THREE.Material;
    scaleBoxUVs: (geo: THREE.BoxGeometry, sx: number, sy: number, sz: number, tileMeters?: number) => void;
    stiltHeight?: number;
  };
  doorLanternMat?: THREE.Material;
  guyStakes?: boolean;
  flagBaseRotY?: number;
  flagPhase?: number;
  palisade?: {
    halfCount: number;
    spacing: number;
    tilt: number;
    offsetZ: number;
    curveStep?: number;
    altOffsetZ?: number;
    baseY: (wx: number, wz: number) => number;
    heightFn: (s: number) => number;
    pushStake: (x: number, y: number, z: number, h: number, rotX: number, rotY: number, rotZ: number) => void;
  };
}

export function createPropsKit(
  group: THREE.Group,
  tracker: ResourceTracker,
  anim: AnimRegistry
) {
  // Współdzielone geometrie pomocnicze (jedna alokacja na cały builder mapy)
  const unitBoxGeo = tracker.trackGeo(new THREE.BoxGeometry(1, 1, 1));
  const unitPoleGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.75, 1.0, 1.0, 6));
  const unitFinialGeo = tracker.trackGeo(new THREE.SphereGeometry(1, 7, 7));
  const unitFlagGeo = tracker.trackGeo(new THREE.PlaneGeometry(1, 1));
  unitFlagGeo.translate(0.5, 0, 0);

  const flameOuterGeo = tracker.trackGeo(new THREE.ConeGeometry(0.19, 0.62, 6));
  const flameInnerGeo = tracker.trackGeo(new THREE.ConeGeometry(0.11, 0.36, 5));

  const brazierPlinthGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.36, 0.48, 1.0, 8));
  const brazierBowlGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.52, 0.3, 1.0, 8));

  const campfireStoneGeo = tracker.trackGeo(new THREE.DodecahedronGeometry(0.24, 0));
  const campfireLogGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.08, 0.1, 1.25, 5));
  const tripodLegGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.045, 0.055, 2.1, 5));
  const cauldronGeo = tracker.trackGeo(new THREE.SphereGeometry(0.42, 8, 8));

  const barrelBodyGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.36, 0.32, 0.86, 8));
  const barrelHoopGeo = tracker.trackGeo(new THREE.TorusGeometry(0.36, 0.03, 4, 10));

  const tentStiltGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.18, 0.24, 1.0, 7));
  const tentRopeGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.015, 0.015, 1.18, 4));
  const tentStakeGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.035, 0.05, 0.36, 5));
  const tentCrossPoleGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.055, 0.065, 1.32, 5));

  const addFlame = (x: number, y: number, z: number, opts: FlameOptions) => {
    const scale = opts.scale ?? 1.0;
    const widthScale = (opts.widthScale ?? 1.0) * scale;
    const heightScale = (opts.heightScale ?? 1.0) * scale;
    const phase = opts.phase ?? 0;

    const outer = new THREE.Mesh(flameOuterGeo, opts.outerMat);
    outer.scale.set(widthScale, heightScale, widthScale);
    outer.position.set(x, y + 0.28 * heightScale, z);
    group.add(outer);
    anim.flames.push({ mesh: outer, baseScaleY: heightScale, phase });

    if (opts.innerMat) {
      const inner = new THREE.Mesh(flameInnerGeo, opts.innerMat);
      inner.scale.set(widthScale, heightScale * 1.05, widthScale);
      inner.position.set(x, y + 0.2 * heightScale, z);
      group.add(inner);
      anim.flames.push({ mesh: inner, baseScaleY: heightScale * 1.05, phase: phase + 1.4 });
    }
  };

  const addBrazier = (x: number, y: number, z: number, opts: BrazierOptions) => {
    const scale = opts.scale ?? 1.0;
    const plinthR = (opts.plinthRadiusScale ?? 1.0) * scale;
    const plinthH = (opts.plinthHeight ?? 0.72) * scale;

    const plinth = new THREE.Mesh(brazierPlinthGeo, opts.plinthMat);
    plinth.scale.set(plinthR, plinthH, plinthR);
    plinth.position.set(x, y + plinthH * 0.5, z);
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    group.add(plinth);

    if (opts.bowlMat) {
      const bowlR = (opts.bowlRadiusScale ?? 1.0) * scale;
      const bowlH = (opts.bowlHeight ?? 0.36) * scale;
      const bowlY = (opts.bowlYOffset ?? 0.86) * scale;
      const bowl = new THREE.Mesh(brazierBowlGeo, opts.bowlMat);
      bowl.scale.set(bowlR, bowlH, bowlR);
      bowl.position.set(x, y + bowlY, z);
      group.add(bowl);
    }

    const flameY = y + (opts.flameYOffset ?? (opts.bowlMat ? 1.0 : 0.94)) * scale;
    addFlame(x, flameY, z, {
      outerMat: opts.outerFlameMat,
      innerMat: opts.innerFlameMat,
      scale: (opts.flameScale ?? 1.05) * scale,
      phase: opts.phase ?? 0,
    });

    if (opts.light) {
      const pt = new THREE.PointLight(
        opts.light.color,
        opts.light.intensity,
        opts.light.distance,
        opts.light.decay ?? 1.5
      );
      pt.position.set(x, y + (opts.light.yOffset ?? 1.65) * scale, z);
      group.add(pt);
      anim.flickerLights.push({
        light: pt,
        baseIntensity: opts.light.intensity,
        phase: opts.phase ?? 0,
      });
    }
  };

  const addPennant = (x: number, y: number, z: number, poleH: number, opts: PennantOptions) => {
    const r = opts.poleRadius ?? 0.075;
    const dir = opts.dir ?? 1;

    const pole = new THREE.Mesh(unitPoleGeo, opts.poleMat);
    pole.scale.set(r, poleH, r);
    pole.position.set(x, y + poleH * 0.5, z);
    group.add(pole);

    if (opts.finialMat) {
      const fr = opts.finialRadius ?? 0.12;
      const finial = new THREE.Mesh(unitFinialGeo, opts.finialMat);
      finial.scale.setScalar(fr);
      finial.position.set(x, y + poleH + fr * 0.5, z);
      group.add(finial);
    }

    const pivot = new THREE.Group();
    pivot.position.set(x, y + poleH - (opts.flagOffsetFromTop ?? 0.34), z);
    const flag = new THREE.Mesh(unitFlagGeo, opts.flagMat);
    flag.scale.set(opts.flagWidth ?? 1.5, opts.flagHeight ?? 0.52, 1);
    flag.rotation.y = dir > 0 ? 0 : Math.PI;
    pivot.add(flag);
    group.add(pivot);

    anim.flags.push({
      mesh: pivot,
      baseRotY: dir > 0 ? 0 : opts.negBaseRotY ?? Math.PI * 0.15,
      phase: opts.phase ?? 0,
      amp: opts.amp ?? 0.24,
    });
  };

  const addCampfire = (x: number, y: number, z: number, opts: CampfireOptions) => {
    const stoneCount = opts.stoneCount ?? 8;
    const stoneRadius = opts.stoneRadius ?? 0.85;

    for (let i = 0; i < stoneCount; i++) {
      const a = (i / stoneCount) * Math.PI * 2;
      const st = new THREE.Mesh(campfireStoneGeo, opts.stoneMat);
      st.position.set(x + Math.cos(a) * stoneRadius, y + 0.12, z + Math.sin(a) * stoneRadius);
      st.scale.set(1.2, 0.7, 1.0);
      group.add(st);
    }

    for (let i = 0; i < 3; i++) {
      const lg = new THREE.Mesh(campfireLogGeo, opts.logMat);
      lg.position.set(x, y + 0.15, z);
      lg.rotation.set(Math.PI * 0.44, (i * Math.PI) / 3, 0);
      group.add(lg);
    }

    addFlame(x, y + 0.18, z, {
      outerMat: opts.outerFlameMat,
      innerMat: opts.innerFlameMat,
      scale: opts.flameScale ?? 1.15,
      phase: opts.phase ?? 0,
    });

    if (opts.withPot) {
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + 0.4;
        const leg = new THREE.Mesh(tripodLegGeo, opts.logMat);
        leg.position.set(x + Math.cos(a) * 0.55, y + 0.9, z + Math.sin(a) * 0.55);
        leg.rotation.set(Math.sin(a) * 0.38, 0, -Math.cos(a) * 0.38);
        group.add(leg);
      }
      const pot = new THREE.Mesh(cauldronGeo, opts.ironMat);
      pot.position.set(x, y + 0.88, z);
      pot.scale.set(1.0, 0.82, 1.0);
      group.add(pot);
    }

    if (opts.light) {
      const pt = new THREE.PointLight(
        opts.light.color,
        opts.light.intensity,
        opts.light.distance,
        opts.light.decay ?? 1.5
      );
      pt.position.set(x, y + 1.45, z);
      group.add(pt);
      anim.flickerLights.push({
        light: pt,
        baseIntensity: opts.light.intensity,
        phase: opts.phase ?? 0,
      });
    }
  };

  const addCrate = (
    x: number,
    y: number,
    z: number,
    size: number,
    rotY: number,
    woodMat: THREE.Material
  ) => {
    const c = new THREE.Mesh(unitBoxGeo, woodMat);
    c.scale.setScalar(size);
    c.position.set(x, y + size * 0.5, z);
    c.rotation.y = rotY;
    c.castShadow = true;
    c.receiveShadow = true;
    group.add(c);
  };

  const addBarrel = (
    x: number,
    y: number,
    z: number,
    bodyMat: THREE.Material,
    ironMat: THREE.Material,
    scale = 1.0
  ) => {
    const body = new THREE.Mesh(barrelBodyGeo, bodyMat);
    body.scale.setScalar(scale);
    body.position.set(x, y + 0.43 * scale, z);
    body.castShadow = true;

    const hoop = new THREE.Mesh(barrelHoopGeo, ironMat);
    hoop.scale.setScalar(scale);
    hoop.rotation.x = Math.PI / 2;
    hoop.position.set(x, y + 0.65 * scale, z);
    group.add(body, hoop);
  };

  const buildKingDais = (
    c: CylinderBlock,
    mats: { base: THREE.Material; top: THREE.Material; ring: THREE.Material },
    opts: DaisOptions = {}
  ) => {
    const segs = opts.segments ?? 18;
    const [bTopPad, bBotPad] = opts.baseRadiusPad ?? [0.45, 0.7];
    const baseH = opts.baseHeight ?? 0.34;
    const base = new THREE.Mesh(
      tracker.trackGeo(new THREE.CylinderGeometry(c.radius + bTopPad, c.radius + bBotPad, baseH, segs)),
      mats.base
    );
    base.position.set(c.cx, c.cy + (opts.baseYOffset ?? -0.1), c.cz);
    base.receiveShadow = true;

    const top = new THREE.Mesh(
      tracker.trackGeo(new THREE.CylinderGeometry(c.radius, c.radius + (opts.topBottomPad ?? 0.15), c.height, segs)),
      mats.top
    );
    top.position.set(c.cx, c.cy, c.cz);
    top.receiveShadow = true;

    const ring = new THREE.Mesh(
      tracker.trackGeo(
        new THREE.TorusGeometry(c.radius - (opts.ringInset ?? 0.18), opts.ringTube ?? 0.1, 6, opts.ringSegments ?? 32)
      ),
      mats.ring
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.set(c.cx, c.cy + c.height * 0.5 + (opts.ringYOffset ?? 0.02), c.cz);
    group.add(base, top, ring);
  };

  const buildCaptureRingBase = (
    c: CylinderBlock,
    mats: { disc: THREE.Material },
    opts: CaptureRingBaseOptions = {}
  ) => {
    const disc = new THREE.Mesh(
      tracker.trackGeo(new THREE.CylinderGeometry(c.radius, c.radius, c.height, opts.segments ?? 44)),
      mats.disc
    );
    disc.position.set(c.cx, c.cy, c.cz);
    disc.receiveShadow = true;
    group.add(disc);

    if (opts.hearth) {
      const h = opts.hearth;
      const hSegs = h.segments ?? 12;
      const hearth = new THREE.Mesh(
        tracker.trackGeo(new THREE.CylinderGeometry(h.radius, h.radius + 0.2, h.height, hSegs)),
        h.hearthMat
      );
      hearth.position.set(c.cx, h.y, c.cz);
      hearth.receiveShadow = true;
      const embers = new THREE.Mesh(
        tracker.trackGeo(new THREE.CylinderGeometry(h.emberRadius, h.emberRadius, h.height + 0.02, hSegs)),
        h.emberMat
      );
      embers.position.set(c.cx, h.y + 0.01, c.cz);
      group.add(hearth, embers);
    }
  };

  const buildGoblinTent = (b: BoxBlock, idx: number, opts: GoblinTentOptions) => {
    const g = new THREE.Group();
    g.position.set(b.cx, opts.baseY, b.cz);
    g.rotation.y = b.rotY ?? 0;

    const halfW = b.sx * 0.5;
    const halfD = b.sz * 0.5;
    const wallH = 1.15;
    const roofPeak = opts.roofPeak ?? 2.35;
    const eaveX = opts.eaveX ?? 0.28;
    const eaveZ = opts.eaveZ ?? 0.38;
    const wallYOff = opts.stiltDeck ? 0.04 : 0;

    if (opts.stiltDeck) {
      const deckW = b.sx + 0.9;
      const deckD = b.sz + 1.15;
      const deckGeo = tracker.trackGeo(new THREE.BoxGeometry(deckW, 0.24, deckD));
      opts.stiltDeck.scaleBoxUVs(deckGeo, deckW, 0.24, deckD, 2.8);
      const deck = new THREE.Mesh(deckGeo, opts.stiltDeck.plankMat);
      deck.position.set(0, -0.06, 0.12);
      deck.castShadow = true;
      deck.receiveShadow = true;
      g.add(deck);

      const stiltH = opts.stiltDeck.stiltHeight ?? 2.35;
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const stilt = new THREE.Mesh(tentStiltGeo, opts.stiltDeck.stiltMat);
          stilt.scale.set(1, stiltH, 1);
          stilt.position.set(sx * (halfW + 0.2), -stiltH * 0.5, sz * (halfD + 0.28));
          stilt.castShadow = true;
          g.add(stilt);
        }
      }
    }

    const baseWall = new THREE.Mesh(unitBoxGeo, opts.fabricMat);
    baseWall.scale.set(b.sx - 0.16, wallH, b.sz - 0.16);
    baseWall.position.y = wallH * 0.5 + wallYOff;
    baseWall.castShadow = true;
    baseWall.receiveShadow = true;
    g.add(baseWall);

    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const p = new THREE.Mesh(unitPoleGeo, opts.logMat);
        p.scale.set(0.1, wallH + 0.35 + wallYOff, 0.1);
        p.position.set(sx * (halfW - 0.08), (wallH + 0.2 + wallYOff) * 0.5, sz * (halfD - 0.08));
        p.castShadow = true;
        g.add(p);
      }
    }

    const roofShape = new THREE.Shape();
    roofShape.moveTo(-(halfW + eaveX), 0);
    roofShape.quadraticCurveTo(-halfW * 0.42, roofPeak * 0.36, 0, roofPeak);
    roofShape.quadraticCurveTo(halfW * 0.42, roofPeak * 0.36, halfW + eaveX, 0);
    roofShape.closePath();

    const roofDepth = b.sz + eaveZ * 2;
    const roofGeo = tracker.trackGeo(new THREE.ExtrudeGeometry(roofShape, { depth: roofDepth, bevelEnabled: false }));
    roofGeo.translate(0, 0, -roofDepth * 0.5);
    const roofMesh = new THREE.Mesh(roofGeo, opts.fabricMat);
    roofMesh.position.y = wallH - (opts.stiltDeck ? 0.04 : 0.08);
    roofMesh.castShadow = true;
    roofMesh.receiveShadow = true;
    g.add(roofMesh);

    const patchSlope = Math.atan2(roofPeak, halfW + eaveX) * 0.85;
    const patch = new THREE.Mesh(unitBoxGeo, opts.patchMat);
    const sideSign = idx % 2 === 0 ? -1 : 1;
    patch.scale.set(0.95, 0.05, 0.78);
    patch.position.set(sideSign * 1.15, wallH + roofPeak * (opts.patchYFactor ?? 0.38), -0.35);
    patch.rotation.z = sideSign * -patchSlope;
    g.add(patch);

    const ridgeBeam = new THREE.Mesh(unitPoleGeo, opts.logMat);
    ridgeBeam.scale.set(0.065, roofDepth + 0.6, 0.065);
    ridgeBeam.rotation.x = Math.PI / 2;
    ridgeBeam.position.set(0, wallH + roofPeak - 0.12, 0);
    g.add(ridgeBeam);

    for (const endZ of [-1, 1]) {
      for (const tilt of [-1, 1]) {
        const crossPole = new THREE.Mesh(tentCrossPoleGeo, opts.logMat);
        crossPole.position.set(tilt * 0.24, wallH + roofPeak + 0.1, endZ * (halfD + eaveZ - 0.02));
        crossPole.rotation.z = tilt * 0.43;
        g.add(crossPole);
      }
    }

    const doorW = 1.65;
    const doorH = opts.doorH ?? 1.62;
    const door = new THREE.Mesh(unitBoxGeo, opts.darkCanvasMat);
    door.scale.set(doorW, doorH, 0.14);
    door.position.set(0, doorH * 0.5 + wallYOff, halfD - 0.04);
    const lintel = new THREE.Mesh(unitBoxGeo, opts.logMat);
    lintel.scale.set(doorW + 0.45, 0.14, 0.26);
    lintel.position.set(0, doorH + 0.04 + wallYOff, halfD + 0.04);
    g.add(door, lintel);

    for (const sx of [-1, 1]) {
      const post = new THREE.Mesh(unitPoleGeo, opts.logMat);
      post.scale.set(0.085, doorH + 0.2, 0.085);
      post.position.set(sx * (doorW * 0.5 + 0.12), doorH * 0.5 + wallYOff, halfD + 0.06);
      const flap = new THREE.Mesh(unitBoxGeo, opts.patchMat);
      flap.scale.set(0.55, doorH * 0.88, 0.08);
      flap.position.set(sx * (doorW * 0.5 + 0.05), doorH * 0.48 + wallYOff, halfD + 0.1);
      flap.rotation.z = sx * -0.18;
      g.add(post, flap);
    }

    if (opts.doorLanternMat) {
      const lantern = new THREE.Mesh(unitBoxGeo, opts.doorLanternMat);
      lantern.scale.set(0.24, 0.34, 0.24);
      lantern.position.set(doorW * 0.5 + 0.42, 1.48, halfD + 0.25);
      g.add(lantern);
    }

    if (opts.guyStakes) {
      for (const sx of [-1, 1]) {
        for (const sz of [-0.9, 0.9]) {
          const stake = new THREE.Mesh(tentStakeGeo, opts.logMat);
          stake.position.set(sx * (halfW + 0.72), 0.14, sz);
          stake.rotation.z = sx * -0.35;
          const rope = new THREE.Mesh(tentRopeGeo, opts.ropeMat);
          rope.position.set(sx * (halfW + 0.44), 0.62, sz);
          rope.rotation.z = sx * 0.55;
          g.add(stake, rope);
        }
      }
    } else {
      for (const sx of [-1, 1]) {
        const rope = new THREE.Mesh(tentRopeGeo, opts.ropeMat);
        rope.position.set(sx * (halfW + 0.32), 0.65, 0.2);
        rope.rotation.z = sx * 0.42;
        g.add(rope);
      }
    }

    const flagTopY = wallH + roofPeak;
    const miniPole = new THREE.Mesh(unitPoleGeo, opts.logMat);
    miniPole.scale.set(0.04, 1.15, 0.04);
    miniPole.position.set(0, flagTopY + 0.46, 0.24);
    const pivot = new THREE.Group();
    pivot.position.set(0, flagTopY + 0.85, 0.24);
    const flag = new THREE.Mesh(unitFlagGeo, opts.flagMat);
    flag.scale.set(0.94, 0.38, 1);
    pivot.add(flag);
    g.add(miniPole, pivot);
    anim.flags.push({
      mesh: pivot,
      baseRotY: opts.flagBaseRotY ?? idx * Math.PI * 0.25,
      phase: opts.flagPhase ?? idx * 1.35,
      amp: 0.32,
    });

    group.add(g);

    if (opts.palisade) {
      const p = opts.palisade;
      const rot = b.rotY ?? 0;
      const sinR = Math.sin(rot);
      const cosR = Math.cos(rot);
      for (let s = -p.halfCount; s <= p.halfCount; s++) {
        const lx = s * p.spacing;
        const curve = p.curveStep ? Math.abs(s) * p.curveStep : 0;
        const alt = p.altOffsetZ && s % 2 === 0 ? p.altOffsetZ : 0;
        const lz = -(halfD + p.offsetZ) - curve - alt;
        const wx = b.cx + lx * cosR + lz * sinR;
        const wz = b.cz - lx * sinR + lz * cosR;
        p.pushStake(wx, p.baseY(wx, wz), wz, p.heightFn(s), -p.tilt * cosR, rot, p.tilt * sinR);
      }
    }
  };

  return {
    unitBoxGeo,
    addFlame,
    addBrazier,
    addPennant,
    addCampfire,
    addCrate,
    addBarrel,
    buildKingDais,
    buildCaptureRingBase,
    buildGoblinTent,
  };
}