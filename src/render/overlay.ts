import * as THREE from 'three';
import type { Unit } from '../types';

interface FloatingNum {
  active: boolean;
  el: HTMLDivElement;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
}

const MAX_FLOATING_NUMS = 24;

export interface FxOverlay {
  spawnFloatingText: (
    x: number,
    y: number,
    z: number,
    text: string,
    color: string,
    sizePx: number,
    life: number
  ) => void;
  triggerHitMarker: (color: string, duration: number) => void;
  triggerDamageFlash: (peak: number, duration: number) => void;
  resetTransient: () => void;
  update: (
    renderDt: number,
    isMenu: boolean,
    player: Unit,
    camera: THREE.Camera
  ) => void;
}

export function createFxOverlay(): FxOverlay {
  const fxLayer = document.createElement('div');
  fxLayer.style.cssText =
    'position:fixed;inset:0;pointer-events:none;overflow:hidden;z-index:15;';
  document.body.appendChild(fxLayer);

  const vignetteEl = document.createElement('div');
  vignetteEl.style.cssText =
    'position:absolute;inset:0;opacity:0;transition:none;';
  fxLayer.appendChild(vignetteEl);

  const hitMarkerEl = document.createElement('div');
  hitMarkerEl.style.cssText =
    'position:absolute;left:50%;top:50%;width:28px;height:28px;' +
    'transform:translate(-50%,-50%);opacity:0;';
  hitMarkerEl.innerHTML =
    '<svg viewBox="0 0 28 28" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round">' +
    '<line x1="4" y1="4" x2="10" y2="10"/>' +
    '<line x1="24" y1="4" x2="18" y2="10"/>' +
    '<line x1="4" y1="24" x2="10" y2="18"/>' +
    '<line x1="24" y1="24" x2="18" y2="18"/>' +
    '</svg>';
  fxLayer.appendChild(hitMarkerEl);

  const floatingNums: FloatingNum[] = [];
  for (let i = 0; i < MAX_FLOATING_NUMS; i++) {
    const el = document.createElement('div');
    el.style.cssText =
      'position:absolute;left:0;top:0;display:none;font:800 18px/1 system-ui,sans-serif;' +
      'text-shadow:0 2px 4px rgba(0,0,0,0.85),0 0 2px rgba(0,0,0,0.9);' +
      'white-space:nowrap;will-change:transform,opacity;';
    fxLayer.appendChild(el);
    floatingNums.push({ active: false, el, x: 0, y: 0, z: 0, vx: 0, vy: 0, age: 0, life: 0.7 });
  }
  let floatCursor = 0;
  let hitMarkerTimer = 0;
  let hitMarkerColor = '#ffffff';
  let damageFlashTimer = 0;
  let damageFlashPeak = 0;

  const _worldPos = new THREE.Vector3();
  const _camSpace = new THREE.Vector3();
  const _proj = new THREE.Vector3();

  return {
    spawnFloatingText(x, y, z, text, color, sizePx, life) {
      const f = floatingNums[floatCursor];
      floatCursor = (floatCursor + 1) % MAX_FLOATING_NUMS;
      f.active = true;
      f.x = x + (Math.random() - 0.5) * 0.45;
      f.y = y + 0.55;
      f.z = z + (Math.random() - 0.5) * 0.45;
      f.vx = (Math.random() - 0.5) * 0.65;
      f.vy = 2.0 + Math.random() * 0.5;
      f.age = 0;
      f.life = life;
      f.el.textContent = text;
      f.el.style.color = color;
      f.el.style.fontSize = `${sizePx}px`;
      f.el.style.display = 'block';
    },

    triggerHitMarker(color, duration) {
      hitMarkerColor = color;
      hitMarkerTimer = duration;
    },

    triggerDamageFlash(peak, duration) {
      damageFlashPeak = peak;
      damageFlashTimer = duration;
    },

    resetTransient() {
      hitMarkerTimer = 0;
      damageFlashTimer = 0;
    },

    update(renderDt, isMenu, player, camera) {
      // Hit marker & screen edge vignette (red damage / cyan frost)
      if (hitMarkerTimer > 0 && !isMenu) {
        hitMarkerTimer = Math.max(0, hitMarkerTimer - renderDt);
        hitMarkerEl.style.color = hitMarkerColor;
        hitMarkerEl.style.opacity = `${Math.min(1, hitMarkerTimer / 0.1)}`;
      } else {
        hitMarkerEl.style.opacity = '0';
      }

      if (damageFlashTimer > 0) {
        damageFlashTimer = Math.max(0, damageFlashTimer - renderDt);
      }
      if (isMenu || !player.alive) {
        vignetteEl.style.opacity = '0';
      } else if (damageFlashTimer > 0) {
        const a = (damageFlashTimer / 0.28) * damageFlashPeak;
        vignetteEl.style.boxShadow = `inset 0 0 115px rgba(239,68,68,${a.toFixed(3)})`;
        vignetteEl.style.opacity = '1';
      } else if (player.freezeTimer > 0) {
        vignetteEl.style.boxShadow = 'inset 0 0 125px rgba(125,211,252,0.58)';
        vignetteEl.style.opacity = '1';
      } else if (player.chillTimer > 0) {
        vignetteEl.style.boxShadow = 'inset 0 0 90px rgba(56,189,248,0.28)';
        vignetteEl.style.opacity = '1';
      } else {
        vignetteEl.style.opacity = '0';
      }

      // Floating damage numbers
      const w = window.innerWidth;
      const h = window.innerHeight;
      for (const f of floatingNums) {
        if (!f.active) continue;
        f.age += renderDt;
        if (isMenu || f.age >= f.life) {
          f.active = false;
          f.el.style.display = 'none';
          continue;
        }
        f.vy -= 2.8 * renderDt;
        f.x += f.vx * renderDt;
        f.y += f.vy * renderDt;

        _worldPos.set(f.x, f.y, f.z);
        _camSpace.copy(_worldPos).applyMatrix4(camera.matrixWorldInverse);
        if (_camSpace.z >= 0) {
          f.el.style.opacity = '0';
          continue;
        }
        _proj.copy(_worldPos).project(camera);
        const sx = (_proj.x * 0.5 + 0.5) * w;
        const sy = (-_proj.y * 0.5 + 0.5) * h;
        const t = f.age / f.life;
        const pop = t < 0.14 ? 1.32 - (t / 0.14) * 0.32 : 1.0;
        const alpha = t > 0.65 ? Math.max(0, (1 - t) / 0.35) : 1.0;
        f.el.style.transform = `translate3d(${sx.toFixed(1)}px,${sy.toFixed(1)}px,0) translate(-50%,-50%) scale(${pop.toFixed(2)})`;
        f.el.style.opacity = alpha.toFixed(2);
      }
    },
  };
}
