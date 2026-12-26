export interface PerfSnapshot {
  frameMs: number;
  simMs: number;
  renderMs: number;
  drawCalls: number;
  triangles: number;
  aliveUnits: number;
  totalUnits: number;
  projectiles: number;
}

export interface PerfOverlay {
  enabled: boolean;
  record: (snap: PerfSnapshot) => void;
  setVisible: (visible: boolean) => void;
}

const UPDATE_INTERVAL_MS = 250;

export function createPerfOverlay(): PerfOverlay {
  const enabled =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('perf') === '1';

  if (!enabled) {
    return {
      enabled: false,
      record() {},
      setVisible() {},
    };
  }

  let el = document.getElementById('perf-overlay');
  if (!el) {
    el = document.createElement('pre');
    el.id = 'perf-overlay';
    el.className = 'perf-overlay';
    document.body.appendChild(el);
  }

  let lastFlush = 0;
  let frames = 0;
  let sumFrameMs = 0;
  let sumSimMs = 0;
  let sumRenderMs = 0;

  return {
    enabled: true,

    setVisible(visible) {
      el!.style.display = visible ? 'block' : 'none';
    },

    record(snap) {
      frames++;
      sumFrameMs += snap.frameMs;
      sumSimMs += snap.simMs;
      sumRenderMs += snap.renderMs;

      const now = performance.now();
      if (now - lastFlush < UPDATE_INTERVAL_MS) return;

      const elapsedSec = Math.max(0.001, (now - (lastFlush || now - UPDATE_INTERVAL_MS)) / 1000);
      const fps = frames / elapsedSec;
      const avgFrame = sumFrameMs / frames;
      const avgSim = sumSimMs / frames;
      const avgRender = sumRenderMs / frames;

      el!.textContent =
        `FPS: ${fps.toFixed(0)} (${avgFrame.toFixed(1)} ms)\n` +
        `SIM: ${avgSim.toFixed(2)} ms | RND: ${avgRender.toFixed(2)} ms\n` +
        `DC: ${snap.drawCalls} | TRI: ${(snap.triangles / 1000).toFixed(1)}k\n` +
        `UNITS: ${snap.aliveUnits}/${snap.totalUnits} | PROJ: ${snap.projectiles}`;

      lastFlush = now;
      frames = 0;
      sumFrameMs = 0;
      sumSimMs = 0;
      sumRenderMs = 0;
    },
  };
}