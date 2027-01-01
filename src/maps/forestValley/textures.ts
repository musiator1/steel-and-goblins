import * as THREE from 'three';
import {
  makeAshlarTexture,
  makeCanvasTexture,
  makePlankTexture,
  makeWarRingTexture,
} from '../shared/textures';

// ---------- Proceduralne tekstury Canvas (bez zewnętrznych plików) ----------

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
  return makeAshlarTexture({
    bgHex: '#6f6b62',
    rows: 8,
    cols: 4,
    shiftPx: 32,
    seed: 202,
    fillBlock: (rng) => {
      const shade = Math.floor(165 + (rng() - 0.5) * 36);
      const warm = Math.floor(rng() * 10);
      return `rgb(${shade + warm},${shade + warm - 3},${shade - 10})`;
    },
    topHighlight: { color: 'rgba(255,250,240,0.12)', height: 4 },
    bottomShadow: { color: 'rgba(0,0,0,0.1)', height: 3 },
  });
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
  return makePlankTexture({
    bgHex: '#5c3c22',
    planks: 8,
    seed: 404,
    padY: 1,
    grainLinesPerPlank: 4,
    nailColor: '#2d2620',
    nailInset: 10,
    fillPlank: (rng) => {
      const v = Math.floor((rng() - 0.5) * 24);
      return `rgb(${124 + v},${84 + v * 0.7},${48 + v * 0.5})`;
    },
    grainColor: () => 'rgba(40,22,10,0.22)',
  });
}

export function makeCaptureRingTexture(): THREE.CanvasTexture {
  return makeWarRingTexture({
    size: 256,
    seed: 505,
    bgHex: '#7b6344',
    gradientStops: [
      [0, '#5a422b'],
      [0.55, '#826a48'],
      [0.88, '#6e5a3d'],
      [1, '#584830'],
    ],
    outerStroke: '#c89b54',
    innerStroke: '#a0723b',
    speckleCount: 120,
    speckleColors: ['rgba(60,46,32,0.35)', 'rgba(200,180,150,0.22)'],
    ticks: 12,
  });
}