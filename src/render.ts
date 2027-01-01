import * as THREE from 'three';
import { createAudioSystem } from './audio';
import {
  BALLISTA_MUZZLE_HEIGHT,
  BARREL_BLAST_RADIUS,
  BASE_FOV,
  CAM_DIST,
  CAM_HEIGHT,
  CATAPULT_AIR_CONTROL_SPEED,
  CTF_SCORE_RADIUS,
  DASH_FOV,
} from './config';
import {
  getSafeAreaInsets,
  isTouchDevice,
  onTouchModeChange,
} from './mobile';
import type { MapData } from './maps/types';
import { buildMapVisual } from './maps/visualRegistry';
import { createEntityVisuals } from './render/entities';
import { createFxOverlay } from './render/overlay';
import { createParticleSystem } from './render/particles';
import { getSaveData, subscribeSave, type GraphicsQuality } from './saveService';
import type {
  CameraPose,
  FeedbackEvent,
  FlagMarker,
  GameFlag,
  SimState,
  Unit,
  Vec3,
} from './types';

export interface RendererOptions {
  onContextLost?: () => void;
  onContextRestored?: () => void;
}

export interface GameRenderer {
  getCameraPose: () => CameraPose;
  setMap: (map: MapData) => void;
  unlockAudio: () => void;
  setAdMuted: (muted: boolean) => void;
  setBackgroundMuted: (muted: boolean) => void;
  isContextLost: () => boolean;
  getRenderInfo: () => { calls: number; triangles: number };
  sync: (
    state: SimState,
    yaw: number,
    pitch: number,
    getCamDist: (target: Vec3, dir: Vec3, maxDist: number) => number,
    isMenu: boolean,
    menuTime: number
  ) => void;
  getScreenMarkers: (state: SimState) => FlagMarker[];
  draw: () => void;
}

interface QualityPreset {
  dprCap: number;
  shadowEnabled: boolean;
  shadowMapSize: number;
}

const BALLISTA_CAM_BACK = 0.28;
const BALLISTA_CAM_UP = 0.62;
const BALLISTA_FOV = BASE_FOV - 9;
const CATAPULT_FOV = DASH_FOV + 4.5;
const BARREL_SHAKE_RANGE = 26;

function resolveQualityPreset(q: GraphicsQuality, touch: boolean): QualityPreset {
  if (q === 'low') {
    return {
      dprCap: touch ? 1.0 : 1.15,
      shadowEnabled: false,
      shadowMapSize: 512,
    };
  }
  if (q === 'medium') {
    return {
      dprCap: touch ? 1.25 : 1.5,
      shadowEnabled: true,
      shadowMapSize: touch ? 512 : 1024,
    };
  }
  return {
    dprCap: touch ? 1.5 : 2.0,
    shadowEnabled: true,
    shadowMapSize: touch ? 1024 : 2048,
  };
}

function getViewportSize(): { w: number; h: number } {
  const vv = window.visualViewport;
  return {
    w: Math.max(1, Math.round(vv?.width ?? window.innerWidth)),
    h: Math.max(1, Math.round(vv?.height ?? window.innerHeight)),
  };
}

export function createRenderer(map: MapData, options: RendererOptions = {}): GameRenderer {
  const audio = createAudioSystem();
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#9ec4e6');
  scene.fog = new THREE.Fog('#b7d2e8', 68, 205);

  let activeMap = map;
  let currentQualitySetting: GraphicsQuality = getSaveData().settings.graphicsQuality;
  let quality = resolveQualityPreset(currentQualitySetting, isTouchDevice());
  let { w: viewW, h: viewH } = getViewportSize();
  let lastDpr = Math.min(window.devicePixelRatio || 1, quality.dprCap);
  let contextLost = false;

  document.documentElement.classList.toggle('gfx-low', currentQualitySetting === 'low');

  const camera = new THREE.PerspectiveCamera(BASE_FOV, viewW / viewH, 0.1, 260);
  const renderer = new THREE.WebGLRenderer({
    antialias: !isTouchDevice() && currentQualitySetting !== 'low',
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(lastDpr);
  renderer.setSize(viewW, viewH);
  renderer.shadowMap.enabled = quality.shadowEnabled;
  document.body.appendChild(renderer.domElement);

  const hemiLight = new THREE.HemisphereLight('#e9f4ff', '#4b6136', 0.88);
  scene.add(hemiLight);
  const sun = new THREE.DirectionalLight('#fff2d1', 1.45);
  sun.position.set(42, 68, 28);
  sun.castShadow = quality.shadowEnabled;
  sun.shadow.mapSize.set(quality.shadowMapSize, quality.shadowMapSize);
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 220;
  const shadowBound = 84;
  sun.shadow.camera.left = -shadowBound;
  sun.shadow.camera.right = shadowBound;
  sun.shadow.camera.top = shadowBound;
  sun.shadow.camera.bottom = -shadowBound;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.04;
  scene.add(sun);

  function applyViewportSize(force = false) {
    const next = getViewportSize();
    const nextDpr = Math.min(window.devicePixelRatio || 1, quality.dprCap);
    const sizeChanged = next.w !== viewW || next.h !== viewH;
    const dprChanged = Math.abs(nextDpr - lastDpr) > 0.001;

    if (!force && !sizeChanged && !dprChanged) return;

    viewW = next.w;
    viewH = next.h;
    lastDpr = nextDpr;
    camera.aspect = viewW / viewH;
    camera.updateProjectionMatrix();

    if (!contextLost) {
      renderer.setPixelRatio(lastDpr);
      renderer.setSize(viewW, viewH);
    }
  }

  function applyGraphicsQuality(q: GraphicsQuality, touch: boolean) {
    currentQualitySetting = q;
    quality = resolveQualityPreset(q, touch);
    document.documentElement.classList.toggle('gfx-low', q === 'low');

    renderer.shadowMap.enabled = quality.shadowEnabled;
    sun.castShadow = quality.shadowEnabled;

    if (sun.shadow.mapSize.x !== quality.shadowMapSize) {
      sun.shadow.mapSize.set(quality.shadowMapSize, quality.shadowMapSize);
      if (!contextLost && sun.shadow.map) {
        sun.shadow.map.dispose();
        sun.shadow.map = null;
      }
    }
    if (!contextLost) {
      renderer.shadowMap.needsUpdate = true;
    }

    applyViewportSize(true);
  }

  renderer.domElement.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    contextLost = true;
    options.onContextLost?.();
  });

  renderer.domElement.addEventListener('webglcontextrestored', () => {
    contextLost = false;
    applyViewportSize(true);
    if (quality.shadowEnabled) {
      renderer.shadowMap.needsUpdate = true;
    }
    options.onContextRestored?.();
  });

  let orientationResizeTimer: number | null = null;
  window.addEventListener('resize', () => applyViewportSize());
  window.visualViewport?.addEventListener('resize', () => applyViewportSize());
  window.addEventListener('orientationchange', () => {
    applyViewportSize();
    if (orientationResizeTimer !== null) {
      window.clearTimeout(orientationResizeTimer);
    }
    orientationResizeTimer = window.setTimeout(() => {
      orientationResizeTimer = null;
      applyViewportSize();
    }, 120);
  });

  onTouchModeChange((touch) => {
    applyGraphicsQuality(currentQualitySetting, touch);
  });

  subscribeSave((snapshot) => {
    if (snapshot.settings.graphicsQuality !== currentQualitySetting) {
      applyGraphicsQuality(snapshot.settings.graphicsQuality, isTouchDevice());
    }
  });

  function applyAtmosphere(m: MapData) {
    const a = m.atmosphere;
    if (a) {
      scene.background = new THREE.Color(a.background);
      scene.fog = new THREE.Fog(a.fogColor, a.fogNear, a.fogFar);
      hemiLight.color.set(a.hemiSky);
      hemiLight.groundColor.set(a.hemiGround);
      hemiLight.intensity = a.hemiIntensity;
      sun.color.set(a.sunColor);
      sun.intensity = a.sunIntensity;
      sun.position.set(a.sunPosition.x, a.sunPosition.y, a.sunPosition.z);
    } else {
      scene.background = new THREE.Color('#9ec4e6');
      scene.fog = new THREE.Fog('#b7d2e8', 68, 205);
      hemiLight.color.set('#e9f4ff');
      hemiLight.groundColor.set('#4b6136');
      hemiLight.intensity = 0.88;
      sun.color.set('#fff2d1');
      sun.intensity = 1.45;
      sun.position.set(42, 68, 28);
    }
  }
  applyAtmosphere(activeMap);

  let mapVisual = buildMapVisual(activeMap);
  scene.add(mapVisual.group);

  const basePadGroup = new THREE.Group();
  scene.add(basePadGroup);

  function rebuildBasePads(m: MapData) {
    while (basePadGroup.children.length > 0) {
      const child = basePadGroup.children.pop() as THREE.Mesh;
      child.geometry.dispose();
      (child.material as THREE.Material).dispose();
    }
    const addPad = (x: number, z: number, color: string) => {
      const padY = m.getHeight(x, z) + 0.3;
      const disc = new THREE.Mesh(
        new THREE.CylinderGeometry(CTF_SCORE_RADIUS, CTF_SCORE_RADIUS, 0.08, 28),
        new THREE.MeshStandardMaterial({ color, transparent: true, opacity: 0.45 })
      );
      disc.position.set(x, padY + 0.04, z);
      disc.receiveShadow = true;
      basePadGroup.add(disc);

      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(CTF_SCORE_RADIUS, 0.12, 6, 32),
        new THREE.MeshBasicMaterial({ color })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.set(x, padY + 0.1, z);
      basePadGroup.add(ring);
    };
    addPad(m.markers.blueKingSpawn.x, m.markers.blueKingSpawn.z, '#4299e1');
    addPad(m.markers.redKingSpawn.x, m.markers.redKingSpawn.z, '#f56565');
  }
  rebuildBasePads(activeMap);

  const shockRingGeo = new THREE.RingGeometry(0.76, 1.0, 28);
  shockRingGeo.rotateX(-Math.PI / 2);
  const blastSphereGeo = new THREE.SphereGeometry(1.0, 14, 10);

  const overlay = createFxOverlay();
  const particles = createParticleSystem(scene, map, shockRingGeo);
  const entities = createEntityVisuals(scene, map, shockRingGeo, blastSphereGeo);

  let lastFeedbackId = 0;
  let lastRenderNow = performance.now();
  let shakeTrauma = 0;

  const _yAxis = new THREE.Vector3(0, 1, 0);
  const _camDir = new THREE.Vector3();
  const _camRight = new THREE.Vector3();
  const _camUp = new THREE.Vector3();
  const _worldPos = new THREE.Vector3();
  const _camSpace = new THREE.Vector3();
  const _proj = new THREE.Vector3();

  function addShake(amount: number) {
    shakeTrauma = Math.min(1, shakeTrauma + amount);
  }

  function handleFeedbackEvent(ev: FeedbackEvent, player: Unit) {
    audio.playEvent(ev, player.x, player.y, player.z);

    switch (ev.kind) {
      case 'dash_start':
        particles.spawnParticles(ev.x, ev.y, ev.z, 8, ['#cbd5e0', '#d6c5a3'], 1.4, 3.6, 4, 0.25, 0.45, 0.9, 1.5, 0.6);
        if (ev.attackerIsPlayer) addShake(0.24);
        break;

      case 'catapult_launch':
        particles.spawnParticles(
          ev.x,
          ev.y,
          ev.z,
          18,
          ['#d6c5a3', '#a39982', '#fde68a', '#78502b'],
          2.2,
          6.2,
          6,
          0.35,
          0.72,
          1.0,
          1.85,
          2.2
        );
        particles.spawnRing(ev.x, ev.z, ev.team === 'red' ? '#f87171' : '#60a5fa', 3.4, 0.42);
        if (ev.attackerIsPlayer) addShake(0.48);
        break;

      case 'ballista_fire':
        particles.spawnParticles(
          ev.x,
          ev.y,
          ev.z,
          12,
          ['#fef3c7', '#e2e8f0', '#b45309', '#94a3b8'],
          2.4,
          6.4,
          5,
          0.18,
          0.4,
          0.7,
          1.25,
          1.4
        );
        if (ev.attackerIsPlayer) addShake(0.44);
        break;

      case 'barrel_explode': {
        particles.spawnParticles(
          ev.x,
          ev.y,
          ev.z,
          34,
          ['#fef08a', '#fb923c', '#ef4444', '#78350f'],
          3.8,
          10.5,
          11,
          0.42,
          0.92,
          1.15,
          2.25,
          4.8
        );
        particles.spawnParticles(
          ev.x,
          ev.y + 0.4,
          ev.z,
          14,
          ['#57534e', '#44403c', '#292524'],
          1.4,
          4.2,
          0.5,
          0.65,
          1.25,
          1.6,
          2.8,
          2.4
        );
        particles.spawnRing(ev.x, ev.z, '#fb923c', BARREL_BLAST_RADIUS * 1.1, 0.46);

        const dist = Math.hypot(ev.x - player.x, ev.y - player.y, ev.z - player.z);
        if (dist < BARREL_SHAKE_RANGE) {
          const falloff = 1 - dist / BARREL_SHAKE_RANGE;
          addShake(0.2 + falloff * falloff * 0.78);
        }
        break;
      }

      case 'hit': {
        if (ev.isBlocked) {
          particles.spawnParticles(ev.x, ev.y, ev.z, 8, ['#93c5fd', '#e0f2fe', '#fef08a'], 2.4, 5.2, 14, 0.16, 0.3, 0.55, 0.95, 1.4);
          if (ev.attackerIsPlayer || ev.targetIsPlayer) addShake(0.16);
          if (ev.attackerIsPlayer) {
            overlay.triggerHitMarker('#93c5fd', 0.12);
            overlay.spawnFloatingText(ev.x, ev.y, ev.z, `${ev.amount ?? 0}`, '#93c5fd', 15, 0.62);
          } else if (ev.targetIsPlayer) {
            overlay.spawnFloatingText(ev.x, ev.y - 0.15, ev.z, `-${ev.amount ?? 0}`, '#93c5fd', 14, 0.55);
          }
        } else {
          const heavy = Boolean(ev.isHeavy);
          const colorSet = ev.isFreeze
            ? ['#e0f2fe', '#7dd3fc', '#38bdf8']
            : ['#ef4444', '#fb923c', '#fde047'];
          particles.spawnParticles(
            ev.x,
            ev.y,
            ev.z,
            heavy ? 14 : 7,
            colorSet,
            heavy ? 3.2 : 2.0,
            heavy ? 7.2 : 4.8,
            15,
            0.22,
            0.46,
            heavy ? 0.85 : 0.6,
            heavy ? 1.45 : 1.0,
            2.2
          );
          if (heavy) {
            particles.spawnRing(ev.x, ev.z, ev.isFreeze ? '#7dd3fc' : '#facc15', 2.4, 0.28);
          }
          if (ev.attackerIsPlayer) {
            addShake(heavy ? 0.55 : 0.22);
            overlay.triggerHitMarker(
              ev.isFreeze ? '#7dd3fc' : heavy || ev.isKill ? '#facc15' : '#ffffff',
              heavy || ev.isKill ? 0.18 : 0.12
            );
            const label = heavy ? `${ev.amount ?? 0}!` : `${ev.amount ?? 0}`;
            const numColor = ev.isFreeze ? '#bae6fd' : heavy ? '#fde047' : '#ffffff';
            overlay.spawnFloatingText(ev.x, ev.y, ev.z, label, numColor, heavy ? 24 : 18, heavy ? 0.85 : 0.68);
          } else if (ev.targetIsPlayer) {
            addShake(heavy ? 0.65 : 0.34);
            overlay.triggerDamageFlash(
              Math.min(0.65, ((ev.amount ?? 15) / Math.max(1, player.maxHp)) * 1.9 + 0.18),
              0.28
            );
            overlay.spawnFloatingText(ev.x, ev.y - 0.15, ev.z, `-${ev.amount ?? 0}`, '#fca5a5', 16, 0.6);
          }
        }
        break;
      }

      case 'guard_break':
        particles.spawnParticles(ev.x, ev.y, ev.z, 16, ['#facc15', '#fef08a', '#ffffff'], 3.2, 6.8, 12, 0.28, 0.55, 0.9, 1.5, 2.5);
        particles.spawnRing(ev.x, ev.z, '#facc15', 2.9, 0.36);
        if (ev.attackerIsPlayer || ev.targetIsPlayer) {
          addShake(0.6);
          overlay.spawnFloatingText(ev.x, ev.y + 0.35, ev.z, 'BREAK!', '#facc15', 22, 0.95);
        }
        break;

      case 'kill':
        particles.spawnParticles(
          ev.x,
          ev.y,
          ev.z,
          18,
          ev.team === 'red' ? ['#ef4444', '#f97316', '#fde047'] : ['#3b82f6', '#60a5fa', '#e0f2fe'],
          2.6,
          6.8,
          13,
          0.35,
          0.7,
          0.95,
          1.6,
          3.1
        );
        if (ev.attackerIsPlayer) {
          addShake(0.5);
          overlay.triggerHitMarker('#facc15', 0.22);
        }
        break;

      case 'magic_blast':
        particles.spawnParticles(
          ev.x,
          ev.y,
          ev.z,
          12,
          ev.team === 'blue' ? ['#38bdf8', '#bae6fd', '#e0f2fe'] : ['#fb7185', '#fda4af', '#fff1f2'],
          2.4,
          6.0,
          7,
          0.24,
          0.48,
          0.8,
          1.4,
          1.8
        );
        if (ev.attackerIsPlayer) addShake(0.2);
        break;

      case 'frost_blast':
        particles.spawnParticles(ev.x, ev.y, ev.z, 22, ['#e0f2fe', '#bae6fd', '#38bdf8'], 2.8, 7.6, 10, 0.32, 0.65, 0.85, 1.65, 2.6);
        if (ev.attackerIsPlayer) addShake(0.32);
        break;

      case 'arrow_stick':
        particles.spawnParticles(ev.x, ev.y, ev.z, 4, ['#cbd5e0', '#8c6b48'], 1.2, 2.8, 12, 0.14, 0.28, 0.45, 0.75, 1.0);
        break;

      case 'spear_stick':
        particles.spawnParticles(ev.x, ev.y, ev.z, 7, ['#cbd5e0', '#a89f91'], 1.6, 3.6, 12, 0.18, 0.34, 0.6, 1.0, 1.4);
        break;

      case 'jump':
      case 'land':
        particles.spawnParticles(
          ev.x,
          ev.y,
          ev.z,
          ev.kind === 'land' ? 7 : 4,
          ['#a39982', '#c2b9a5'],
          0.9,
          2.4,
          2.5,
          0.22,
          0.42,
          0.85,
          1.35,
          0.5
        );
        break;

      case 'flag_score':
        particles.spawnParticles(
          ev.x,
          ev.y + 1.2,
          ev.z,
          28,
          ev.team === 'blue' ? ['#60a5fa', '#facc15', '#e0f2fe'] : ['#f87171', '#facc15', '#fee2e2'],
          2.8,
          7.2,
          5.5,
          0.55,
          1.15,
          1.0,
          1.7,
          5.5
        );
        addShake(0.3);
        break;

      default:
        break;
    }
  }

  function projectToScreen(x: number, y: number, z: number): { sx: number; sy: number } {
    const w = viewW;
    const h = viewH;
    const touch = isTouchDevice();
    const safe = getSafeAreaInsets();

    const minX = Math.min(w * 0.5, safe.left + (touch ? 48 : 56));
    const maxX = Math.max(w * 0.5, w - safe.right - (touch ? 48 : 56));
    const minY = Math.min(h * 0.5, safe.top + (touch ? 58 : 92));
    const maxY = Math.max(h * 0.5, h - safe.bottom - (touch ? 64 : 46));

    _worldPos.set(x, y, z);
    _camSpace.copy(_worldPos).applyMatrix4(camera.matrixWorldInverse);

    if (_camSpace.z > -0.05) {
      let nx = _camSpace.x;
      let ny = _camSpace.y;
      if (Math.hypot(nx, ny) < 0.001) {
        nx = 0;
        ny = -1;
      }
      const scale = 1 / Math.max(Math.abs(nx), Math.abs(ny));
      _proj.set(nx * scale, ny * scale, 0);
    } else {
      _proj.copy(_worldPos).project(camera);
    }

    const rawX = (_proj.x * 0.5 + 0.5) * w;
    const rawY = (-_proj.y * 0.5 + 0.5) * h;

    return {
      sx: Number.isFinite(rawX) ? Math.max(minX, Math.min(maxX, rawX)) : w * 0.5,
      sy: Number.isFinite(rawY) ? Math.max(minY, Math.min(maxY, rawY)) : maxY,
    };
  }

  function makeFlagMarker(flag: GameFlag, state: SimState): FlagMarker {
    if (state.matchPhase === 'ended') {
      return { id: flag.team, x: 0, y: 0, label: '', visible: false };
    }
    if (flag.team === 'blue' && flag.status === 'home') {
      return { id: 'blue', x: 0, y: 0, label: '', visible: false };
    }
    const playerCarryingThis = flag.status === 'carried' && flag.carrierId === state.player.id;
    if (playerCarryingThis) {
      return { id: flag.team, x: 0, y: 0, label: '', visible: false };
    }

    const dist = Math.round(Math.hypot(flag.x - state.player.x, flag.z - state.player.z));
    let label = '';
    if (flag.team === 'blue') {
      label = flag.status === 'dropped' ? `DROP ${Math.ceil(flag.returnTimer)}s` : `STOLEN ${dist}m`;
    } else if (flag.status === 'dropped') {
      label = `FLAG ${Math.ceil(flag.returnTimer)}s`;
    } else if (flag.status === 'carried') {
      label = `ALLY ${dist}m`;
    } else {
      label = `FLAG ${dist}m`;
    }

    const { sx, sy } = projectToScreen(
      flag.x,
      flag.status === 'carried' ? flag.y + 3.1 : flag.y + 3.2,
      flag.z
    );
    return { id: flag.team, x: sx, y: sy, label, visible: true };
  }

  return {
    getCameraPose() {
      camera.getWorldDirection(_camDir);
      return {
        pos: { x: camera.position.x, y: camera.position.y, z: camera.position.z },
        dir: { x: _camDir.x, y: _camDir.y, z: _camDir.z },
      };
    },

    unlockAudio() {
      audio.unlock();
    },

    setAdMuted(muted) {
      audio.setAdMuted(muted);
    },

    setBackgroundMuted(muted) {
      audio.setBackgroundMuted(muted);
    },

    isContextLost() {
      return contextLost;
    },

    getRenderInfo() {
      return {
        calls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
      };
    },

    setMap(nextMap) {
      if (nextMap.id === activeMap.id && nextMap === activeMap) return;
      scene.remove(mapVisual.group);
      mapVisual.dispose();
      activeMap = nextMap;
      applyAtmosphere(activeMap);
      mapVisual = buildMapVisual(activeMap);
      scene.add(mapVisual.group);
      rebuildBasePads(activeMap);
      particles.setMap(activeMap);
      entities.setMap(activeMap);
      overlay.resetTransient();
      lastFeedbackId = 0;
    },

    sync(state, yaw, pitch, getCamDist, isMenu, menuTime) {
      const now = performance.now();
      const renderDt = Math.min(0.05, Math.max(0.001, (now - lastRenderNow) / 1000));
      lastRenderNow = now;

      for (const ev of state.feedbackEvents) {
        if (ev.id <= lastFeedbackId) continue;
        lastFeedbackId = ev.id;
        if (!isMenu && !contextLost) {
          handleFeedbackEvent(ev, state.player);
        }
      }

      if (contextLost) return;

      const p = state.player;
      const activeBallista =
        !isMenu && p.alive && p.occupiedBallistaId !== null
          ? state.ballistas.find((b) => b.id === p.occupiedBallistaId) ?? null
          : null;

      let targetFov = BASE_FOV;
      if (!isMenu && p.alive) {
        if (activeBallista) {
          targetFov = BALLISTA_FOV;
        } else if (p.launchTimer > 0 && p.launchAirControl >= CATAPULT_AIR_CONTROL_SPEED - 0.1) {
          targetFov = CATAPULT_FOV;
        } else if (p.dashTimer > 0 || p.launchTimer > 0) {
          targetFov = DASH_FOV;
        }
      }
      const fovSpeed = p.dashTimer > 0 ? 14 : 11;
      const nextFov = camera.fov + (targetFov - camera.fov) * Math.min(1, renderDt * fovSpeed);
      if (Math.abs(nextFov - camera.fov) > 0.02) {
        camera.fov = nextFov;
        camera.updateProjectionMatrix();
      }

      if (isMenu) {
        shakeTrauma = 0;
        overlay.resetTransient();
        const angle = 0.55 + menuTime * 0.12;
        const radius = 66;
        camera.position.set(Math.sin(angle) * radius, 30, Math.cos(angle) * radius);
        camera.lookAt(0, 1.5, 0);
        camera.updateMatrixWorld();
      } else {
        if (activeBallista) {
          const fx = -Math.sin(activeBallista.yaw);
          const fz = -Math.cos(activeBallista.yaw);
          const cosP = Math.cos(activeBallista.pitch);
          const aimX = fx * cosP;
          const aimY = Math.sin(activeBallista.pitch);
          const aimZ = fz * cosP;

          const target: Vec3 = {
            x: activeBallista.x,
            y: activeBallista.y + BALLISTA_MUZZLE_HEIGHT + BALLISTA_CAM_UP,
            z: activeBallista.z,
          };
          const backDir: Vec3 = { x: -fx, y: 0, z: -fz };
          const dist = getCamDist(target, backDir, BALLISTA_CAM_BACK);
          camera.position.set(
            target.x + backDir.x * dist,
            target.y,
            target.z + backDir.z * dist
          );
          camera.lookAt(
            camera.position.x + aimX * 20,
            camera.position.y + aimY * 20,
            camera.position.z + aimZ * 20
          );
        } else {
          const target: Vec3 = { x: p.x, y: p.y + CAM_HEIGHT * 0.65, z: p.z };
          const dir = new THREE.Vector3(
            Math.sin(yaw) * Math.cos(pitch),
            Math.sin(pitch),
            Math.cos(yaw) * Math.cos(pitch)
          ).normalize();

          const dist = getCamDist(target, { x: dir.x, y: dir.y, z: dir.z }, CAM_DIST);
          camera.position.set(
            target.x + dir.x * dist,
            target.y + dir.y * dist,
            target.z + dir.z * dist
          );
          camera.lookAt(target.x, target.y, target.z);
        }
        camera.updateMatrixWorld();

        if (shakeTrauma > 0) {
          shakeTrauma = Math.max(0, shakeTrauma - renderDt * 3.0);
          const s = shakeTrauma * shakeTrauma;
          camera.getWorldDirection(_camDir);
          _camRight.crossVectors(_camDir, _yAxis).normalize();
          _camUp.crossVectors(_camRight, _camDir).normalize();
          camera.position.addScaledVector(_camRight, (Math.random() * 2 - 1) * s * 0.42);
          camera.position.addScaledVector(_camUp, (Math.random() * 2 - 1) * s * 0.34);
          camera.updateMatrixWorld();
        }
      }

      const waveTime = isMenu ? menuTime : state.simTime;
      mapVisual.update?.(waveTime);
      entities.syncAll(state, camera, isMenu, waveTime, renderDt);
      particles.update(renderDt);
      overlay.update(renderDt, isMenu, state.player, camera);
    },

    getScreenMarkers(state) {
      const blueFlag = state.flags.find((f) => f.team === 'blue')!;
      const redFlag = state.flags.find((f) => f.team === 'red')!;
      const playerCarryingRed =
        redFlag.status === 'carried' && redFlag.carrierId === state.player.id;

      const baseMarker: FlagMarker = { id: 'base', x: 0, y: 0, label: '', visible: false };
      if (playerCarryingRed && state.matchPhase === 'playing') {
        const dist = Math.round(
          Math.hypot(blueFlag.homeX - state.player.x, blueFlag.homeZ - state.player.z)
        );
        const homeY = activeMap.getHeight(blueFlag.homeX, blueFlag.homeZ) + 0.3;
        const { sx, sy } = projectToScreen(blueFlag.homeX, homeY + 2.8, blueFlag.homeZ);
        baseMarker.x = sx;
        baseMarker.y = sy;
        baseMarker.label = `SCORE ${dist}m`;
        baseMarker.visible = true;
      }

      return [makeFlagMarker(blueFlag, state), makeFlagMarker(redFlag, state), baseMarker];
    },

    draw() {
      if (contextLost) return;
      renderer.render(scene, camera);
    },
  };
}