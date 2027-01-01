import * as THREE from 'three';
import { makeAshlarTexture, makeCanvasTexture } from '../shared/textures';

export function makeCitadelGroundTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(
    256,
    (ctx, rng) => {
      ctx.fillStyle = '#ece8df';
      ctx.fillRect(0, 0, 256, 256);

      // Subtelna siatka fug i piasku (kolorowanie przez vertexColors)
      ctx.strokeStyle = 'rgba(110, 95, 72, 0.14)';
      ctx.lineWidth = 2;
      const step = 64;
      for (let i = 0; i <= 256; i += step) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, 256);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, i);
        ctx.lineTo(256, i);
        ctx.stroke();
      }

      for (let i = 0; i < 900; i++) {
        const x = rng() * 256;
        const y = rng() * 256;
        const r = 1 + rng() * 4;
        const tone = Math.floor(205 + rng() * 45);
        ctx.fillStyle = `rgba(${tone},${tone - 4},${tone - 12},0.22)`;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    1101
  );
}

export function makeSandstoneAshlarTexture(): THREE.CanvasTexture {
  return makeAshlarTexture({
    bgHex: '#9b825e',
    rows: 8,
    cols: 4,
    shiftPx: 32,
    seed: 1202,
    fillBlock: (rng) => {
      const v = Math.floor(206 + (rng() - 0.5) * 30);
      return `rgb(${v},${Math.floor(v * 0.88)},${Math.floor(v * 0.69)})`;
    },
    topHighlight: { color: 'rgba(255, 246, 224, 0.22)', height: 4 },
    bottomShadow: { color: 'rgba(84, 58, 32, 0.16)', height: 3 },
  });
}

export function makeBasaltTrimTexture(): THREE.CanvasTexture {
  return makeAshlarTexture({
    bgHex: '#3b3530',
    rows: 6,
    cols: 4,
    shiftPx: 28,
    seed: 1303,
    fillBlock: (rng) => {
      const v = Math.floor(96 + (rng() - 0.5) * 22);
      return `rgb(${v + 4},${v},${v - 4})`;
    },
    topHighlight: { color: 'rgba(255,245,230,0.08)', height: 3 },
  });
}

export function makeCourtyardTileTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(
    256,
    (ctx, rng) => {
      ctx.fillStyle = '#8b7355';
      ctx.fillRect(0, 0, 256, 256);
      const grid = 4;
      const s = 256 / grid;
      for (let r = 0; r < grid; r++) {
        for (let c = 0; c < grid; c++) {
          const x = c * s;
          const y = r * s;
          const base = Math.floor(204 + (rng() - 0.5) * 26);
          ctx.fillStyle = `rgb(${base},${Math.floor(base * 0.9)},${Math.floor(base * 0.74)})`;
          ctx.fillRect(x + 3, y + 3, s - 6, s - 6);
          ctx.strokeStyle = 'rgba(120, 96, 68, 0.24)';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(x + 8, y + 8, s - 16, s - 16);
        }
      }
    },
    1404
  );
}

export function makeBannerTexture(mainHex: string, accentHex: string): THREE.CanvasTexture {
  return makeCanvasTexture(
    128,
    (ctx) => {
      ctx.fillStyle = mainHex;
      ctx.fillRect(0, 0, 128, 128);
      ctx.fillStyle = accentHex;
      ctx.fillRect(10, 0, 6, 128);
      ctx.fillRect(112, 0, 6, 128);
      // Centralny herb (gwiazda/romb królewski)
      ctx.beginPath();
      ctx.moveTo(64, 34);
      ctx.lineTo(84, 64);
      ctx.lineTo(64, 94);
      ctx.lineTo(44, 64);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = mainHex;
      ctx.beginPath();
      ctx.moveTo(64, 48);
      ctx.lineTo(74, 64);
      ctx.lineTo(64, 80);
      ctx.lineTo(54, 64);
      ctx.closePath();
      ctx.fill();
    },
    1505
  );
}

export function makeCaptureSunTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(
    512,
    (ctx) => {
      const cx = 256;
      const cy = 256;

      // Tło piaskowca
      ctx.fillStyle = '#c4a678';
      ctx.fillRect(0, 0, 512, 512);

      // Koncentryczne kręgi
      ctx.fillStyle = '#ab8858';
      ctx.beginPath();
      ctx.arc(cx, cy, 246, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#d8a644';
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.arc(cx, cy, 224, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#8b6d47';
      ctx.beginPath();
      ctx.arc(cx, cy, 188, 0, Math.PI * 2);
      ctx.fill();

      // Promienie róży wiatrów / słońca
      ctx.save();
      ctx.translate(cx, cy);
      for (let i = 0; i < 8; i++) {
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = i % 2 === 0 ? '#dfb354' : '#705536';
        ctx.beginPath();
        ctx.moveTo(0, -182);
        ctx.lineTo(24, -46);
        ctx.lineTo(-24, -46);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      ctx.strokeStyle = '#3b2e21';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(cx, cy, 128, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#5c4630';
      ctx.beginPath();
      ctx.arc(cx, cy, 56, 0, Math.PI * 2);
      ctx.fill();
    },
    1606
  );
}