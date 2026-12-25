import * as THREE from 'three';
import { createSeededRng } from './data';

function makeCanvasTexture(
  size: number,
  draw: (ctx: CanvasRenderingContext2D, rng: () => number) => void,
  seed: number,
  repeat = 1
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, createSeededRng(seed));
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function makeMarshGroundTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(
    256,
    (ctx, rng) => {
      ctx.fillStyle = '#d4d8cf';
      ctx.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 680; i++) {
        const x = rng() * 256;
        const y = rng() * 256;
        const r = 3 + rng() * 13;
        ctx.fillStyle =
          rng() < 0.4
            ? 'rgba(70,84,68,0.16)'
            : rng() < 0.78
              ? 'rgba(130,136,112,0.14)'
              : 'rgba(84,70,54,0.14)';
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      for (let i = 0; i < 240; i++) {
        const x = rng() * 256;
        const y = rng() * 256;
        ctx.fillStyle = 'rgba(40,48,36,0.2)';
        ctx.fillRect(x, y, 2, 4 + rng() * 6);
      }
    },
    1101,
    1
  );
}

export function makeMossStoneTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(
    256,
    (ctx, rng) => {
      ctx.fillStyle = '#7b7f78';
      ctx.fillRect(0, 0, 256, 256);
      const rows = 8;
      const rowH = 256 / rows;
      for (let r = 0; r < rows; r++) {
        const offset = (r % 2) * 32;
        for (let x = -32; x < 288; x += 64) {
          const shade = 104 + Math.floor(rng() * 34);
          const moss = rng() < 0.38;
          ctx.fillStyle = moss
            ? `rgb(${shade - 12}, ${shade + 8}, ${shade - 10})`
            : `rgb(${shade + 4}, ${shade + 2}, ${shade - 4})`;
          ctx.fillRect(x + offset + 2, r * rowH + 2, 60, rowH - 4);
        }
      }
      for (let i = 0; i < 120; i++) {
        ctx.fillStyle = rng() < 0.55 ? 'rgba(54,90,68,0.24)' : 'rgba(34,36,34,0.22)';
        ctx.beginPath();
        ctx.arc(rng() * 256, rng() * 256, 3 + rng() * 10, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    1202,
    1
  );
}

export function makeWeatheredPlankTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(
    256,
    (ctx, rng) => {
      ctx.fillStyle = '#6b5038';
      ctx.fillRect(0, 0, 256, 256);
      const planks = 8;
      const ph = 256 / planks;
      for (let i = 0; i < planks; i++) {
        const s = 90 + Math.floor(rng() * 28);
        ctx.fillStyle = `rgb(${s + 22}, ${s + 1}, ${s - 19})`;
        ctx.fillRect(0, i * ph + 2, 256, ph - 4);
        ctx.fillStyle = 'rgba(28,19,12,0.46)';
        ctx.fillRect(0, i * ph, 256, 2);
        ctx.fillStyle = 'rgba(24,18,14,0.55)';
        ctx.fillRect(14, i * ph + ph * 0.35, 3, 3);
        ctx.fillRect(238, i * ph + ph * 0.35, 3, 3);
        for (let g = 0; g < 18; g++) {
          ctx.fillStyle = rng() < 0.22 ? 'rgba(64,108,74,0.24)' : 'rgba(38,24,14,0.2)';
          ctx.fillRect(rng() * 256, i * ph + 3 + rng() * (ph - 6), 14 + rng() * 44, 1.5);
        }
      }
    },
    1303,
    1
  );
}

export function makeFabricTexture(baseHex: string, stripeHex: string, seed: number): THREE.CanvasTexture {
  return makeCanvasTexture(
    128,
    (ctx, rng) => {
      ctx.fillStyle = baseHex;
      ctx.fillRect(0, 0, 128, 128);
      ctx.fillStyle = stripeHex;
      ctx.globalAlpha = 0.28;
      ctx.fillRect(0, 96, 128, 14);
      ctx.fillRect(0, 20, 128, 8);
      ctx.globalAlpha = 0.14;
      for (let i = 0; i < 64; i += 4) {
        ctx.fillStyle = '#000000';
        ctx.fillRect(i * 2, 0, 1, 128);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, i * 2, 128, 1);
      }
      ctx.globalAlpha = 0.26;
      for (let i = 0; i < 18; i++) {
        ctx.fillStyle = rng() < 0.45 ? '#263822' : '#261b12';
        ctx.beginPath();
        ctx.arc(rng() * 128, rng() * 128, 2 + rng() * 7, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    },
    seed,
    1
  );
}

export function makeWaterRippleTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(
    256,
    (ctx, rng) => {
      ctx.fillStyle = '#146f6a';
      ctx.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 85; i++) {
        const x = rng() * 256;
        const y = rng() * 256;
        const rx = 12 + rng() * 28;
        const ry = 5 + rng() * 14;
        ctx.strokeStyle = rng() < 0.5 ? 'rgba(94, 234, 212, 0.22)' : 'rgba(18, 62, 62, 0.3)';
        ctx.lineWidth = 2 + rng() * 2.5;
        ctx.beginPath();
        ctx.ellipse(x, y, rx, ry, rng() * Math.PI, 0, Math.PI * 2);
        ctx.stroke();
      }
      for (let i = 0; i < 120; i++) {
        ctx.fillStyle = 'rgba(153, 246, 228, 0.14)';
        ctx.beginPath();
        ctx.arc(rng() * 256, rng() * 256, 1.5 + rng() * 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    1606,
    10
  );
}

export function makeRoofSlateTexture(tintHex: string, darkHex: string, seed: number): THREE.CanvasTexture {
  return makeCanvasTexture(
    128,
    (ctx, rng) => {
      ctx.fillStyle = darkHex;
      ctx.fillRect(0, 0, 128, 128);
      for (let r = 0; r < 8; r++) {
        const ox = (r % 2) * 16;
        for (let x = -16; x < 144; x += 32) {
          ctx.fillStyle = tintHex;
          ctx.globalAlpha = 0.76 + rng() * 0.24;
          ctx.fillRect(x + ox + 1, r * 16 + 1, 30, 14);
        }
      }
      ctx.globalAlpha = 1;
    },
    seed,
    2
  );
}

export function makeSwampRingTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(
    512,
    (ctx, rng) => {
      const cx = 256;
      const cy = 256;
      const grad = ctx.createRadialGradient(cx, cy, 18, cx, cy, 250);
      grad.addColorStop(0, '#4d3d2c');
      grad.addColorStop(0.55, '#685942');
      grad.addColorStop(0.88, '#4e5246');
      grad.addColorStop(1, '#3d483e');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, 254, 0, Math.PI * 2);
      ctx.fill();

      for (let i = 0; i < 420; i++) {
        const a = rng() * Math.PI * 2;
        const r = Math.sqrt(rng()) * 246;
        ctx.fillStyle = rng() < 0.45 ? 'rgba(54,84,64,0.28)' : 'rgba(38,34,28,0.28)';
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 3 + rng() * 8, 0, Math.PI * 2);
        ctx.fill();
      }

      // Goblin war-ring rim painted in marsh witchlight & tarnished ochre
      ctx.strokeStyle = 'rgba(94, 234, 212, 0.72)';
      ctx.lineWidth = 9;
      ctx.setLineDash([28, 16]);
      ctx.beginPath();
      ctx.arc(cx, cy, 224, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.strokeStyle = 'rgba(182, 140, 74, 0.62)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(cx, cy, 108, 0, Math.PI * 2);
      ctx.stroke();

      for (let i = 0; i < 12; i++) {
        const ang = (i / 12) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(ang) * 116, cy + Math.sin(ang) * 116);
        ctx.lineTo(cx + Math.cos(ang) * 150, cy + Math.sin(ang) * 150);
        ctx.stroke();
      }
    },
    1404,
    1
  );
}

export function scaleBoxUVs(geo: THREE.BoxGeometry, sx: number, sy: number, sz: number, tileMeters = 4.6) {
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
  const dims: Array<[number, number]> = [
    [sz, sy],
    [sz, sy],
    [sx, sz],
    [sx, sz],
    [sx, sy],
    [sx, sy],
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