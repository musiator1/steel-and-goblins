import * as THREE from 'three';
import { createSeededRng } from './data';

// ---------- Proceduralne tekstury Canvas (bez zewnętrznych plików) ----------

function makeCanvasTexture(
  size: number,
  draw: (ctx: CanvasRenderingContext2D, rng: () => number) => void,
  seed: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, createSeededRng(seed));
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  return tex;
}

export function makeGrassNoiseTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(
    256,
    (ctx, rng) => {
      ctx.fillStyle = '#e5e5e5';
      ctx.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 950; i++) {
        const x = rng() * 256;
        const y = rng() * 256;
        const r = 1.5 + rng() * 5.5;
        const tone = Math.floor(195 + rng() * 55);
        ctx.fillStyle = `rgba(${tone},${tone + Math.floor(rng() * 8)},${tone - 6},0.22)`;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(255,255,255,0.18)';
      ctx.lineWidth = 1.2;
      for (let i = 0; i < 240; i++) {
        const x = rng() * 256;
        const y = rng() * 256;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + (rng() - 0.5) * 4, y - 4 - rng() * 5);
        ctx.stroke();
      }
    },
    101
  );
}

export function makeStoneTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(
    256,
    (ctx, rng) => {
      ctx.fillStyle = '#6f6b62';
      ctx.fillRect(0, 0, 256, 256);
      const rows = 8;
      const rowH = 256 / rows;
      for (let r = 0; r < rows; r++) {
        const offset = (r % 2) * 32;
        const cols = 4;
        const colW = 256 / cols;
        for (let c = -1; c <= cols; c++) {
          const x = c * colW + offset;
          const y = r * rowH;
          const shade = Math.floor(165 + (rng() - 0.5) * 36);
          const warm = Math.floor(rng() * 10);
          ctx.fillStyle = `rgb(${shade + warm},${shade + warm - 3},${shade - 10})`;
          ctx.fillRect(x + 2, y + 2, colW - 4, rowH - 4);
          ctx.fillStyle = 'rgba(255,250,240,0.12)';
          ctx.fillRect(x + 3, y + 3, colW - 6, 4);
          ctx.fillStyle = 'rgba(0,0,0,0.1)';
          ctx.fillRect(x + 3, y + rowH - 6, colW - 6, 3);
        }
      }
    },
    202
  );
}

export function makeCobbleTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(
    256,
    (ctx, rng) => {
      ctx.fillStyle = '#6f5f46';
      ctx.fillRect(0, 0, 256, 256);
      const rows = 8;
      const rowH = 256 / rows;
      for (let r = 0; r < rows; r++) {
        const shift = (r % 2) * 18;
        const cols = 6;
        const colW = 256 / cols;
        for (let c = -1; c <= cols; c++) {
          const x = c * colW + shift + 2.5 + (rng() - 0.5) * 2;
          const y = r * rowH + 2.5;
          const v = Math.floor(148 + (rng() - 0.5) * 38);
          ctx.fillStyle = `rgb(${v + 8},${v + 2},${v - 10})`;
          ctx.beginPath();
          ctx.roundRect(x, y, colW - 5, rowH - 5, 5);
          ctx.fill();
        }
      }
    },
    303
  );
}

export function makeWoodPlankTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(
    256,
    (ctx, rng) => {
      ctx.fillStyle = '#5c3c22';
      ctx.fillRect(0, 0, 256, 256);
      const planks = 8;
      const ph = 256 / planks;
      for (let i = 0; i < planks; i++) {
        const y = i * ph;
        const v = Math.floor((rng() - 0.5) * 24);
        ctx.fillStyle = `rgb(${124 + v},${84 + v * 0.7},${48 + v * 0.5})`;
        ctx.fillRect(0, y + 1, 256, ph - 2);
        ctx.fillStyle = 'rgba(40,22,10,0.22)';
        for (let s = 0; s < 4; s++) {
          ctx.fillRect(0, y + 3 + rng() * (ph - 6), 256, 1.2);
        }
        // Gwoździe przy końcach desek
        ctx.fillStyle = '#2d2620';
        ctx.fillRect(10, y + ph * 0.35, 3, 3);
        ctx.fillRect(10, y + ph * 0.65, 3, 3);
        ctx.fillRect(242, y + ph * 0.35, 3, 3);
        ctx.fillRect(242, y + ph * 0.65, 3, 3);
      }
    },
    404
  );
}

export function makeRoofTexture(baseHex: string, darkHex: string, seed: number): THREE.CanvasTexture {
  return makeCanvasTexture(
    256,
    (ctx, rng) => {
      ctx.fillStyle = darkHex;
      ctx.fillRect(0, 0, 256, 256);
      const rows = 8;
      const cols = 8;
      const rw = 256 / cols;
      const rh = 256 / rows;
      for (let r = 0; r < rows; r++) {
        const offset = (r % 2) * (rw * 0.5);
        for (let c = -1; c <= cols; c++) {
          ctx.fillStyle = rng() < 0.32 ? darkHex : baseHex;
          ctx.fillRect(c * rw + offset + 1, r * rh + 1, rw - 2, rh - 3);
          ctx.fillStyle = 'rgba(255,255,255,0.08)';
          ctx.fillRect(c * rw + offset + 1, r * rh + 1, rw - 2, 3);
        }
      }
    },
    seed
  );
}

export function makeFabricTexture(baseHex: string, stripeHex: string, seed: number): THREE.CanvasTexture {
  return makeCanvasTexture(
    128,
    (ctx, rng) => {
      ctx.fillStyle = baseHex;
      ctx.fillRect(0, 0, 128, 128);
      ctx.fillStyle = stripeHex;
      ctx.globalAlpha = 0.25;
      ctx.fillRect(0, 96, 128, 14);
      ctx.fillRect(0, 20, 128, 8);
      ctx.globalAlpha = 0.14;
      for (let i = 0; i < 64; i += 4) {
        ctx.fillStyle = '#000000';
        ctx.fillRect(i * 2, 0, 1, 128);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, i * 2, 128, 1);
      }
      ctx.globalAlpha = 0.25;
      for (let i = 0; i < 16; i++) {
        ctx.fillStyle = '#2d1e12';
        ctx.beginPath();
        ctx.arc(rng() * 128, rng() * 128, 2 + rng() * 7, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    },
    seed
  );
}

export function makeCaptureRingTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(
    256,
    (ctx, rng) => {
      ctx.fillStyle = '#7b6344';
      ctx.fillRect(0, 0, 256, 256);
      const cx = 128;
      const cy = 128;

      const grad = ctx.createRadialGradient(cx, cy, 12, cx, cy, 126);
      grad.addColorStop(0, '#5a422b');
      grad.addColorStop(0.55, '#826a48');
      grad.addColorStop(0.88, '#6e5a3d');
      grad.addColorStop(1, '#584830');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, 126, 0, Math.PI * 2);
      ctx.fill();

      // Zewnętrzny malowany okrąg obozu goblinów
      ctx.strokeStyle = '#c89b54';
      ctx.lineWidth = 6;
      ctx.setLineDash([16, 10]);
      ctx.beginPath();
      ctx.arc(cx, cy, 114, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Wewnętrzny symbol słońca / kręgu wojennego
      ctx.strokeStyle = '#a0723b';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, 52, 0, Math.PI * 2);
      ctx.stroke();

      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * 56, cy + Math.sin(a) * 56);
        ctx.lineTo(cx + Math.cos(a) * 76, cy + Math.sin(a) * 76);
        ctx.stroke();
      }

      // Drobne kamyki w ziemi
      for (let i = 0; i < 120; i++) {
        const a = rng() * Math.PI * 2;
        const r = rng() * 116;
        ctx.fillStyle = rng() < 0.5 ? 'rgba(60,46,32,0.35)' : 'rgba(200,180,150,0.22)';
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 1 + rng() * 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    505
  );
}

// Skalowanie UV na sześcianie tak, aby cegły miały równy rozmiar na każdej ścianie
export function scaleBoxUVs(geo: THREE.BoxGeometry, sx: number, sy: number, sz: number, tileMeters = 4.2) {
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
  const dims: Array<[number, number]> = [
    [sz, sy], // +X
    [sz, sy], // -X
    [sx, sz], // +Y
    [sx, sz], // -Y
    [sx, sy], // +Z
    [sx, sy], // -Z
  ];
  for (let f = 0; f < 6; f++) {
    const [w, h] = dims[f];
    const ru = w / tileMeters;
    const rv = h / tileMeters;
    for (let v = 0; v < 4; v++) {
      const idx = f * 4 + v;
      uv.setXY(idx, uv.getX(idx) * ru, uv.getY(idx) * rv);
    }
  }
  uv.needsUpdate = true;
}

export function scaleCylinderSideUVs(geo: THREE.CylinderGeometry, radius: number, height: number, tileMeters = 4.4) {
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
  const ru = (Math.PI * 2 * radius) / tileMeters;
  const rv = height / tileMeters;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * ru, uv.getY(i) * rv);
  }
  uv.needsUpdate = true;
}

