export interface SafeAreaInsets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface RenderQualityDefaults {
  dprCap: number;
  shadowMapSize: number;
  antialias: boolean;
}

type TouchModeListener = (isTouch: boolean) => void;

const listeners = new Set<TouchModeListener>();
let touchMode = false;

function syncRootClass() {
  if (typeof document !== 'undefined') {
    document.documentElement.classList.toggle('is-touch', touchMode);
  }
}

function setTouchMode(next: boolean) {
  if (touchMode === next) return;
  touchMode = next;
  syncRootClass();
  for (const cb of listeners) cb(touchMode);
}

function detectInitialTouch(): boolean {
  if (typeof window === 'undefined') return false;
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const noHover = window.matchMedia?.('(hover: none)').matches ?? false;
  return coarse || noHover;
}

if (typeof window !== 'undefined') {
  touchMode = detectInitialTouch();
  syncRootClass();

  window.addEventListener(
    'pointerdown',
    (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        setTouchMode(true);
      }
    },
    { passive: true, capture: true }
  );
}

export function isTouchDevice(): boolean {
  return touchMode;
}

export function onTouchModeChange(listener: TouchModeListener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function isPortraitOrientation(): boolean {
  if (typeof window === 'undefined') return false;
  return window.innerHeight > window.innerWidth;
}

export function getSafeAreaInsets(): SafeAreaInsets {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return { top: 0, right: 0, bottom: 0, left: 0 };
  }
  const style = window.getComputedStyle(document.documentElement);
  const parse = (prop: string) => {
    const val = Number.parseFloat(style.getPropertyValue(prop));
    return Number.isFinite(val) ? val : 0;
  };
  return {
    top: parse('--sat'),
    right: parse('--sar'),
    bottom: parse('--sab'),
    left: parse('--sal'),
  };
}

export function getRenderQualityDefaults(isTouch: boolean): RenderQualityDefaults {
  if (isTouch) {
    return {
      dprCap: 1.35,
      shadowMapSize: 1024,
      antialias: false,
    };
  }
  return {
    dprCap: 2,
    shadowMapSize: 2048,
    antialias: true,
  };
}

export async function requestFullscreenAndLandscape(): Promise<void> {
  if (typeof document === 'undefined') return;
  try {
    const docEl = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    };
    const isFs = Boolean(
      document.fullscreenElement ||
        (document as Document & { webkitFullscreenElement?: Element }).webkitFullscreenElement
    );
    if (!isFs) {
      if (docEl.requestFullscreen) {
        await docEl.requestFullscreen().catch(() => {});
      } else if (docEl.webkitRequestFullscreen) {
        await Promise.resolve(docEl.webkitRequestFullscreen()).catch(() => {});
      }
    }
  } catch {
    // Przeglądarka (np. iOS Safari) może zablokować Fullscreen API
  }

  try {
    const orientation = window.screen?.orientation as
      | (ScreenOrientation & { lock?: (mode: string) => Promise<void> })
      | undefined;
    await orientation?.lock?.('landscape').catch(() => {});
  } catch {
    // Brak wsparcia dla blokady orientacji — działa nakładka #rotate-overlay
  }
}

export function exitFullscreenSafe(): void {
  if (typeof document === 'undefined') return;
  try {
    const doc = document as Document & {
      webkitFullscreenElement?: Element;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    if (doc.fullscreenElement && doc.exitFullscreen) {
      doc.exitFullscreen().catch(() => {});
    } else if (doc.webkitFullscreenElement && doc.webkitExitFullscreen) {
      Promise.resolve(doc.webkitExitFullscreen()).catch(() => {});
    }
  } catch {
    // ignore
  }
}