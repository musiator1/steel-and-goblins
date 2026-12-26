import * as THREE from 'three';

function seededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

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
  draw(ctx, seededRng(seed));
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  return tex;
}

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
  return makeCanvasTexture(
    256,
    (ctx, rng) => {
      ctx.fillStyle = '#9b825e';
      ctx.fillRect(0, 0, 256, 256);
      const rows = 8;
      const rowH = 256 / rows;
      for (let r = 0; r < rows; r++) {
        const shift = (r % 2) * 32;
        const cols = 4;
        const colW = 256 / cols;
        for (let c = -1; c <= cols; c++) {
          const x = c * colW + shift;
          const y = r * rowH;
          const v = Math.floor(206 + (rng() - 0.5) * 30);
          ctx.fillStyle = `rgb(${v},${Math.floor(v * 0.88)},${Math.floor(v * 0.69)})`;
          ctx.fillRect(x + 2, y + 2, colW - 4, rowH - 4);
          ctx.fillStyle = 'rgba(255, 246, 224, 0.22)';
          ctx.fillRect(x + 3, y + 3, colW - 6, 4);
          ctx.fillStyle = 'rgba(84, 58, 32, 0.16)';
          ctx.fillRect(x + 3, y + rowH - 6, colW - 6, 3);
        }
      }
    },
    1202
  );
}

export function makeBasaltTrimTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(
    256,
    (ctx, rng) => {
      ctx.fillStyle = '#3b3530';
      ctx.fillRect(0, 0, 256, 256);
      const rows = 6;
      const rowH = 256 / rows;
      for (let r = 0; r < rows; r++) {
        const shift = (r % 2) * 28;
        const cols = 4;
        const colW = 256 / cols;
        for (let c = -1; c <= cols; c++) {
          const x = c * colW + shift;
          const y = r * rowH;
          const v = Math.floor(96 + (rng() - 0.5) * 22);
          ctx.fillStyle = `rgb(${v + 4},${v},${v - 4})`;
          ctx.fillRect(x + 2, y + 2, colW - 4, rowH - 4);
          ctx.fillStyle = 'rgba(255,245,230,0.08)';
          ctx.fillRect(x + 3, y + 3, colW - 6, 3);
        }
      }
    },
    1303
  );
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

export function makeRoofTileTexture(primary: string, dark: string, seed: number): THREE.CanvasTexture {
  return makeCanvasTexture(
    256,
    (ctx, rng) => {
      ctx.fillStyle = dark;
      ctx.fillRect(0, 0, 256, 256);
      const rows = 8;
      const cols = 8;
      const rw = 256 / cols;
      const rh = 256 / rows;
      for (let r = 0; r < rows; r++) {
        const shift = (r % 2) * (rw * 0.5);
        for (let c = -1; c <= cols; c++) {
          const x = c * rw + shift;
          const y = r * rh;
          ctx.fillStyle = primary;
          ctx.beginPath();
          ctx.roundRect(x + 1.5, y + 1, rw - 3, rh - 1.5, [2, 2, 10, 10]);
          ctx.fill();
          ctx.fillStyle = `rgba(255,245,220,${0.08 + rng() * 0.1})`;
          ctx.fillRect(x + 5, y + 3, rw - 10, 5);
          ctx.fillStyle = 'rgba(0,0,0,0.18)';
          ctx.fillRect(x + 3, y + rh - 5, rw - 6, 3);
        }
      }
    },
    seed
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
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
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

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function scaleBoxUVs(
  geo: THREE.BoxGeometry,
  sx: number,
  sy: number,
  sz: number,
  tileMeters = 4.0
): void {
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

export function scaleCylinderSideUVs(
  geo: THREE.CylinderGeometry,
  radius: number,
  height: number,
  tileMeters = 4.4
): void {
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
  const ru = (Math.PI * 2 * radius) / tileMeters;
  const rv = height / tileMeters;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * ru, uv.getY(i) * rv);
  }
  uv.needsUpdate = true;
}