import * as THREE from 'three';
import { createSeededRng } from './math';

export function makeCanvasTexture(
  size: number,
  draw: (ctx: CanvasRenderingContext2D, rng: () => number) => void,
  seed: number,
  repeatX = 1,
  repeatY = repeatX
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

export function scaleBoxUVs(
  geo: THREE.BoxGeometry,
  sx: number,
  sy: number,
  sz: number,
  tileMeters = 4.2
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

export interface AshlarTextureOptions {
  size?: number;
  rows?: number;
  cols?: number;
  shiftPx?: number;
  bgHex: string;
  seed: number;
  repeatX?: number;
  repeatY?: number;
  fillBlock: (rng: () => number) => string;
  topHighlight?: { color: string; height: number };
  bottomShadow?: { color: string; height: number };
  afterDraw?: (ctx: CanvasRenderingContext2D, rng: () => number, size: number) => void;
}

export function makeAshlarTexture(opts: AshlarTextureOptions): THREE.CanvasTexture {
  const size = opts.size ?? 256;
  const rows = opts.rows ?? 8;
  const cols = opts.cols ?? 4;
  const rowH = size / rows;
  const colW = size / cols;
  const shiftPx = opts.shiftPx ?? colW * 0.5;

  return makeCanvasTexture(
    size,
    (ctx, rng) => {
      ctx.fillStyle = opts.bgHex;
      ctx.fillRect(0, 0, size, size);

      for (let r = 0; r < rows; r++) {
        const offset = (r % 2) * shiftPx;
        for (let c = -1; c <= cols; c++) {
          const x = c * colW + offset;
          const y = r * rowH;
          ctx.fillStyle = opts.fillBlock(rng);
          ctx.fillRect(x + 2, y + 2, colW - 4, rowH - 4);

          if (opts.topHighlight) {
            ctx.fillStyle = opts.topHighlight.color;
            ctx.fillRect(x + 3, y + 3, colW - 6, opts.topHighlight.height);
          }
          if (opts.bottomShadow) {
            ctx.fillStyle = opts.bottomShadow.color;
            ctx.fillRect(x + 3, y + rowH - 6, colW - 6, opts.bottomShadow.height);
          }
        }
      }

      if (opts.afterDraw) {
        opts.afterDraw(ctx, rng, size);
      }
    },
    opts.seed,
    opts.repeatX ?? 1,
    opts.repeatY ?? opts.repeatX ?? 1
  );
}

export interface PlankTextureOptions {
  size?: number;
  planks?: number;
  bgHex: string;
  seed: number;
  padY?: number;
  seamColor?: string;
  seamHeight?: number;
  nailColor?: string;
  nailInset?: number;
  grainLinesPerPlank?: number;
  fillPlank: (rng: () => number) => string;
  grainColor?: (rng: () => number) => string;
  grainWidth?: (rng: () => number) => number;
}

export function makePlankTexture(opts: PlankTextureOptions): THREE.CanvasTexture {
  const size = opts.size ?? 256;
  const planks = opts.planks ?? 8;
  const ph = size / planks;
  const padY = opts.padY ?? 1;
  const nailColor = opts.nailColor ?? '#2d2620';
  const nailInset = opts.nailInset ?? 10;
  const grainLines = opts.grainLinesPerPlank ?? 4;

  return makeCanvasTexture(
    size,
    (ctx, rng) => {
      ctx.fillStyle = opts.bgHex;
      ctx.fillRect(0, 0, size, size);

      for (let i = 0; i < planks; i++) {
        const y = i * ph;
        ctx.fillStyle = opts.fillPlank(rng);
        ctx.fillRect(0, y + padY, size, ph - padY * 2);

        if (opts.seamColor && opts.seamHeight) {
          ctx.fillStyle = opts.seamColor;
          ctx.fillRect(0, y, size, opts.seamHeight);
        }

        if (opts.grainColor) {
          for (let g = 0; g < grainLines; g++) {
            ctx.fillStyle = opts.grainColor(rng);
            const w = opts.grainWidth ? opts.grainWidth(rng) : size;
            const gx = w < size ? rng() * size : 0;
            ctx.fillRect(gx, y + 3 + rng() * (ph - 6), w, 1.4);
          }
        }

        ctx.fillStyle = nailColor;
        ctx.fillRect(nailInset, y + ph * 0.35, 3, 3);
        ctx.fillRect(nailInset, y + ph * 0.65, 3, 3);
        ctx.fillRect(size - nailInset - 3, y + ph * 0.35, 3, 3);
        ctx.fillRect(size - nailInset - 3, y + ph * 0.65, 3, 3);
      }
    },
    opts.seed
  );
}

export interface RoofTileTextureOptions {
  size?: number;
  rows?: number;
  cols?: number;
  repeatX?: number;
  repeatY?: number;
  variant?: 'shingle' | 'slate' | 'rounded';
  darkChance?: number;
}

export function makeRoofTileTexture(
  baseHex: string,
  darkHex: string,
  seed: number,
  opts: RoofTileTextureOptions = {}
): THREE.CanvasTexture {
  const size = opts.size ?? 256;
  const rows = opts.rows ?? 8;
  const cols = opts.cols ?? 8;
  const variant = opts.variant ?? 'shingle';
  const rw = size / cols;
  const rh = size / rows;

  return makeCanvasTexture(
    size,
    (ctx, rng) => {
      ctx.fillStyle = darkHex;
      ctx.fillRect(0, 0, size, size);

      for (let r = 0; r < rows; r++) {
        const shift = (r % 2) * (rw * 0.5);
        for (let c = -1; c <= cols; c++) {
          const x = c * rw + shift;
          const y = r * rh;

          if (variant === 'slate') {
            ctx.fillStyle = baseHex;
            ctx.globalAlpha = 0.76 + rng() * 0.24;
            ctx.fillRect(x + 1, y + 1, rw - 2, rh - 2);
            continue;
          }

          if (variant === 'rounded') {
            ctx.fillStyle = baseHex;
            ctx.beginPath();
            ctx.roundRect(x + 1.5, y + 1, rw - 3, rh - 1.5, [2, 2, 10, 10]);
            ctx.fill();
            ctx.fillStyle = `rgba(255,245,220,${0.08 + rng() * 0.1})`;
            ctx.fillRect(x + 5, y + 3, rw - 10, 5);
            ctx.fillStyle = 'rgba(0,0,0,0.18)';
            ctx.fillRect(x + 3, y + rh - 5, rw - 6, 3);
            continue;
          }

          ctx.fillStyle = rng() < (opts.darkChance ?? 0.32) ? darkHex : baseHex;
          ctx.fillRect(x + 1, y + 1, rw - 2, rh - 3);
          ctx.fillStyle = 'rgba(255,255,255,0.08)';
          ctx.fillRect(x + 1, y + 1, rw - 2, 3);
        }
      }

      ctx.globalAlpha = 1;
    },
    seed,
    opts.repeatX ?? 1,
    opts.repeatY ?? opts.repeatX ?? 1
  );
}

export interface FabricTextureOptions {
  stripeAlpha?: number;
  stainAlpha?: number;
  stainColor?: string;
  altStainColor?: string;
  altStainChance?: number;
}

export function makeFabricTexture(
  baseHex: string,
  stripeHex: string,
  seed: number,
  opts: FabricTextureOptions = {}
): THREE.CanvasTexture {
  const stripeAlpha = opts.stripeAlpha ?? 0.25;
  const stainAlpha = opts.stainAlpha ?? 0.25;
  const stainColor = opts.stainColor ?? '#2d1e12';
  const altStainChance = opts.altStainChance ?? 0;

  return makeCanvasTexture(
    128,
    (ctx, rng) => {
      ctx.fillStyle = baseHex;
      ctx.fillRect(0, 0, 128, 128);
      ctx.fillStyle = stripeHex;
      ctx.globalAlpha = stripeAlpha;
      ctx.fillRect(0, 96, 128, 14);
      ctx.fillRect(0, 20, 128, 8);
      ctx.globalAlpha = 0.14;
      for (let i = 0; i < 64; i += 4) {
        ctx.fillStyle = '#000000';
        ctx.fillRect(i * 2, 0, 1, 128);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, i * 2, 128, 1);
      }
      ctx.globalAlpha = stainAlpha;
      for (let i = 0; i < 16; i++) {
        ctx.fillStyle =
          opts.altStainColor && rng() < altStainChance ? opts.altStainColor : stainColor;
        ctx.beginPath();
        ctx.arc(rng() * 128, rng() * 128, 2 + rng() * 7, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    },
    seed
  );
}

export interface WarRingTextureOptions {
  size?: number;
  seed: number;
  bgHex?: string;
  gradientStops: Array<[number, string]>;
  outerStroke: string;
  innerStroke: string;
  speckleCount?: number;
  speckleColors?: [string, string];
  ticks?: number;
}

export function makeWarRingTexture(opts: WarRingTextureOptions): THREE.CanvasTexture {
  const size = opts.size ?? 256;
  const s = size / 256;
  const cx = size * 0.5;
  const cy = size * 0.5;
  const ticks = opts.ticks ?? 12;
  const speckleCount = opts.speckleCount ?? 120;
  const [speckA, speckB] = opts.speckleColors ?? [
    'rgba(60,46,32,0.35)',
    'rgba(200,180,150,0.22)',
  ];

  return makeCanvasTexture(
    size,
    (ctx, rng) => {
      if (opts.bgHex) {
        ctx.fillStyle = opts.bgHex;
        ctx.fillRect(0, 0, size, size);
      }

      const grad = ctx.createRadialGradient(cx, cy, 10 * s, cx, cy, 126 * s);
      for (const [stop, color] of opts.gradientStops) {
        grad.addColorStop(stop, color);
      }
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, 126 * s, 0, Math.PI * 2);
      ctx.fill();

      for (let i = 0; i < speckleCount; i++) {
        const a = rng() * Math.PI * 2;
        const r = Math.sqrt(rng()) * 120 * s;
        ctx.fillStyle = rng() < 0.5 ? speckA : speckB;
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, (1 + rng() * 3.5) * s, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.strokeStyle = opts.outerStroke;
      ctx.lineWidth = 5.5 * s;
      ctx.setLineDash([15 * s, 9 * s]);
      ctx.beginPath();
      ctx.arc(cx, cy, 113 * s, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.strokeStyle = opts.innerStroke;
      ctx.lineWidth = 2.8 * s;
      ctx.beginPath();
      ctx.arc(cx, cy, 53 * s, 0, Math.PI * 2);
      ctx.stroke();

      for (let i = 0; i < ticks; i++) {
        const a = (i / ticks) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * 57 * s, cy + Math.sin(a) * 57 * s);
        ctx.lineTo(cx + Math.cos(a) * 76 * s, cy + Math.sin(a) * 76 * s);
        ctx.stroke();
      }
    },
    opts.seed
  );
}