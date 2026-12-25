import * as THREE from 'three';
import type { MapData } from '../maps/types';

interface Particle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  grav: number;
  size: number;
  age: number;
  life: number;
  rx: number;
  ry: number;
  vrx: number;
  vry: number;
  color: THREE.Color;
}

interface TransientRing {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  age: number;
  duration: number;
  maxScale: number;
}

const MAX_PARTICLES = 180;

export interface ParticleSystem {
  spawnParticles: (
    x: number,
    y: number,
    z: number,
    count: number,
    palette: string[],
    speedMin: number,
    speedMax: number,
    grav: number,
    lifeMin: number,
    lifeMax: number,
    sizeMin: number,
    sizeMax: number,
    upBias?: number
  ) => void;
  spawnRing: (x: number, z: number, colorHex: string, maxScale: number, duration: number) => void;
  setMap: (map: MapData) => void;
  update: (renderDt: number) => void;
}

export function createParticleSystem(
  scene: THREE.Scene,
  map: MapData,
  shockRingGeo: THREE.BufferGeometry
): ParticleSystem {
  const particleGeo = new THREE.BoxGeometry(0.11, 0.11, 0.11);
  const particleMat = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false });
  const particleMesh = new THREE.InstancedMesh(particleGeo, particleMat, MAX_PARTICLES);
  particleMesh.frustumCulled = false;
  particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

  const _dummy = new THREE.Object3D();
  const _color = new THREE.Color();
  const particles: Particle[] = [];
  for (let i = 0; i < MAX_PARTICLES; i++) {
    _dummy.scale.setScalar(0);
    _dummy.updateMatrix();
    particleMesh.setMatrixAt(i, _dummy.matrix);
    particleMesh.setColorAt(i, _color.set('#ffffff'));
    particles.push({
      active: false,
      x: 0,
      y: -100,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      grav: 12,
      size: 1,
      age: 0,
      life: 0.4,
      rx: 0,
      ry: 0,
      vrx: 0,
      vry: 0,
      color: new THREE.Color('#ffffff'),
    });
  }
  scene.add(particleMesh);
  let activeMap = map;
  let particleCursor = 0;
  const transientRings: TransientRing[] = [];

  return {
    setMap(nextMap) {
      activeMap = nextMap;
    },

    spawnParticles(
      x,
      y,
      z,
      count,
      palette,
      speedMin,
      speedMax,
      grav,
      lifeMin,
      lifeMax,
      sizeMin,
      sizeMax,
      upBias = 2.0
    ) {
      for (let i = 0; i < count; i++) {
        const p = particles[particleCursor];
        particleCursor = (particleCursor + 1) % MAX_PARTICLES;

        const ang = Math.random() * Math.PI * 2;
        const spd = speedMin + Math.random() * (speedMax - speedMin);
        const lift = Math.random() * spd * 0.6 + upBias;

        p.active = true;
        p.x = x + (Math.random() - 0.5) * 0.22;
        p.y = y + (Math.random() - 0.5) * 0.22;
        p.z = z + (Math.random() - 0.5) * 0.22;
        p.vx = Math.cos(ang) * spd;
        p.vy = lift;
        p.vz = Math.sin(ang) * spd;
        p.grav = grav;
        p.size = sizeMin + Math.random() * (sizeMax - sizeMin);
        p.age = 0;
        p.life = lifeMin + Math.random() * (lifeMax - lifeMin);
        p.rx = Math.random() * Math.PI;
        p.ry = Math.random() * Math.PI;
        p.vrx = (Math.random() - 0.5) * 14;
        p.vry = (Math.random() - 0.5) * 14;
        p.color.set(palette[i % palette.length]);
      }
    },

    spawnRing(x, z, colorHex, maxScale, duration) {
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(shockRingGeo, mat);
      mesh.position.set(x, activeMap.getHeight(x, z) + 0.14, z);
      mesh.scale.setScalar(0.35);
      scene.add(mesh);
      transientRings.push({ mesh, mat, age: 0, duration, maxScale });
    },

    update(renderDt) {
      for (let i = transientRings.length - 1; i >= 0; i--) {
        const r = transientRings[i];
        r.age += renderDt;
        if (r.age >= r.duration) {
          scene.remove(r.mesh);
          r.mat.dispose();
          transientRings.splice(i, 1);
          continue;
        }
        const t = r.age / r.duration;
        r.mesh.scale.setScalar(0.35 + (r.maxScale - 0.35) * t);
        r.mat.opacity = (1 - t) * 0.9;
      }

      let dirtyParticles = false;
      for (let i = 0; i < MAX_PARTICLES; i++) {
        const p = particles[i];
        if (!p.active) continue;
        dirtyParticles = true;
        p.age += renderDt;
        if (p.age >= p.life) {
          p.active = false;
          _dummy.scale.setScalar(0);
          _dummy.updateMatrix();
          particleMesh.setMatrixAt(i, _dummy.matrix);
          continue;
        }
        p.vy -= p.grav * renderDt;
        p.x += p.vx * renderDt;
        p.y += p.vy * renderDt;
        p.z += p.vz * renderDt;
        const groundY = activeMap.getHeight(p.x, p.z) + 0.06;
        if (p.y < groundY) {
          p.y = groundY;
          p.vy = -p.vy * 0.32;
          p.vx *= 0.65;
          p.vz *= 0.65;
        }
        p.rx += p.vrx * renderDt;
        p.ry += p.vry * renderDt;
        const t = p.age / p.life;
        _dummy.position.set(p.x, p.y, p.z);
        _dummy.rotation.set(p.rx, p.ry, 0);
        _dummy.scale.setScalar(Math.max(0.01, p.size * (1 - t * t)));
        _dummy.updateMatrix();
        particleMesh.setMatrixAt(i, _dummy.matrix);
        particleMesh.setColorAt(i, p.color);
      }
      if (dirtyParticles) {
        particleMesh.instanceMatrix.needsUpdate = true;
        if (particleMesh.instanceColor) particleMesh.instanceColor.needsUpdate = true;
      }
    },
  };
}
