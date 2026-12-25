import {
  DEFAULT_MATCH_CONFIG,
  MAP_OPTIONS,
  MAX_TEAM_SIZE,
  MIN_TEAM_SIZE,
  MODE_OPTIONS,
} from './config';
import type { MapId, MatchConfig } from './types';

export interface MainMenu {
  show: () => void;
  hide: () => void;
  isVisible: () => boolean;
  getConfig: () => MatchConfig;
}

const MAP_SCHEMATICS: Record<MapId, string> = {
  courtyard:
    '<svg viewBox="0 0 76 56" class="map-thumb" aria-hidden="true">' +
    '<rect x="14" y="4" width="48" height="48" fill="none" stroke="currentColor" stroke-width="1.8" />' +
    '<circle cx="38" cy="10" r="3.4" fill="#ef4444" />' +
    '<circle cx="38" cy="46" r="3.4" fill="#3b82f6" />' +
    '<rect x="33.5" y="21.5" width="9" height="2.4" fill="currentColor" />' +
    '<rect x="33.5" y="32.1" width="9" height="2.4" fill="currentColor" />' +
    '<rect x="23" y="26.8" width="8.5" height="2.4" fill="currentColor" />' +
    '<rect x="44.5" y="26.8" width="8.5" height="2.4" fill="currentColor" />' +
    '</svg>',
  blackmire:
    '<svg viewBox="0 0 76 56" class="map-thumb" aria-hidden="true">' +
    '<rect x="14" y="4" width="48" height="48" fill="#355e57" fill-opacity="0.38" stroke="currentColor" stroke-width="1.8" />' +
    '<path d="M38 46 C22 44, 19 28, 22 14 C24 10, 32 9, 38 10" fill="none" stroke="currentColor" stroke-width="3.2" opacity="0.55" />' +
    '<path d="M38 46 C54 44, 57 28, 54 14 C52 10, 44 9, 38 10" fill="none" stroke="currentColor" stroke-width="3.2" opacity="0.55" />' +
    '<circle cx="38" cy="28" r="6" fill="#5f7356" stroke="currentColor" stroke-width="1.4" />' +
    '<circle cx="38" cy="9" r="3.2" fill="#ef4444" />' +
    '<circle cx="38" cy="47" r="3.2" fill="#3b82f6" />' +
    '</svg>',
  citadel:
    '<svg viewBox="0 0 76 56" class="map-thumb" aria-hidden="true">' +
    '<rect x="14" y="4" width="48" height="48" fill="none" stroke="currentColor" stroke-width="1.8" />' +
    '<rect x="26" y="18" width="24" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-dasharray="9 5" />' +
    '<rect x="34" y="24" width="8" height="8" fill="currentColor" opacity="0.36" />' +
    '<circle cx="38" cy="10" r="3.4" fill="#ef4444" opacity="0.7" />' +
    '<circle cx="38" cy="46" r="3.4" fill="#3b82f6" opacity="0.7" />' +
    '</svg>',
};

function clampSize(n: number): number {
  return Math.max(MIN_TEAM_SIZE, Math.min(MAX_TEAM_SIZE, Math.round(n)));
}

export function createMenu(callbacks: {
  onConfigChange: (config: MatchConfig) => void;
  onPlay: (config: MatchConfig) => void;
}): MainMenu {
  const rootEl = document.getElementById('main-menu')!;
  const modesEl = document.getElementById('menu-modes')!;
  const mapsEl = document.getElementById('menu-maps')!;
  const summaryEl = document.getElementById('menu-teams-summary')!;
  const blueCountEl = document.getElementById('menu-blue-count')!;
  const blueSubEl = document.getElementById('menu-blue-sub')!;
  const blueMinusBtn = document.getElementById('menu-blue-minus') as HTMLButtonElement;
  const bluePlusBtn = document.getElementById('menu-blue-plus') as HTMLButtonElement;
  const blueSlider = document.getElementById('menu-blue-slider') as HTMLInputElement;
  const redCountEl = document.getElementById('menu-red-count')!;
  const redSubEl = document.getElementById('menu-red-sub')!;
  const redMinusBtn = document.getElementById('menu-red-minus') as HTMLButtonElement;
  const redPlusBtn = document.getElementById('menu-red-plus') as HTMLButtonElement;
  const redSlider = document.getElementById('menu-red-slider') as HTMLInputElement;
  const ratioBlueEl = document.getElementById('menu-ratio-blue')!;
  const ratioRedEl = document.getElementById('menu-ratio-red')!;
  const presetsEl = document.getElementById('menu-presets')!;
  const playBtn = document.getElementById('menu-play-btn') as HTMLButtonElement;

  let visible = true;
  const config: MatchConfig = { ...DEFAULT_MATCH_CONFIG };

  blueSlider.min = String(MIN_TEAM_SIZE);
  blueSlider.max = String(MAX_TEAM_SIZE);
  redSlider.min = String(MIN_TEAM_SIZE);
  redSlider.max = String(MAX_TEAM_SIZE);

  // Build Mode slots (2)
  const modeButtons = new Map<string, HTMLButtonElement>();
  for (const mode of MODE_OPTIONS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'mode-btn';
    btn.disabled = !mode.available;
    btn.innerHTML =
      `<span class="mode-name">${mode.label}</span>` +
      (mode.note ? `<span class="tile-note">${mode.note}</span>` : '');
    if (mode.available) {
      btn.addEventListener('click', () => {
        if (config.mode === mode.id) return;
        config.mode = mode.id;
        renderSelection();
        callbacks.onConfigChange({ ...config });
      });
    }
    modesEl.appendChild(btn);
    modeButtons.set(mode.id, btn);
  }

  // Build Map slots (3)
  const mapButtons = new Map<string, HTMLButtonElement>();
  for (const map of MAP_OPTIONS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'map-btn';
    btn.disabled = !map.available;
    btn.innerHTML =
      MAP_SCHEMATICS[map.id] +
      `<span class="map-name">${map.label}</span>` +
      (map.note ? `<span class="tile-note">${map.note}</span>` : '');
    if (map.available) {
      btn.addEventListener('click', () => {
        if (config.mapId === map.id) return;
        config.mapId = map.id;
        renderSelection();
        callbacks.onConfigChange({ ...config });
      });
    }
    mapsEl.appendChild(btn);
    mapButtons.set(map.id, btn);
  }

  function renderSelection() {
    for (const [id, btn] of modeButtons) {
      btn.classList.toggle('selected', id === config.mode);
    }
    for (const [id, btn] of mapButtons) {
      btn.classList.toggle('selected', id === config.mapId);
    }

    summaryEl.textContent = `${config.blueCount} vs ${config.redCount}`;

    blueCountEl.textContent = String(config.blueCount);
    blueSlider.value = String(config.blueCount);
    blueSubEl.textContent =
      config.blueCount === 1 ? '(You only)' : `(You + ${config.blueCount - 1})`;

    redCountEl.textContent = String(config.redCount);
    redSlider.value = String(config.redCount);
    redSubEl.textContent =
      config.redCount === 1 ? '(1 bot)' : `(${config.redCount} bots)`;

    const total = config.blueCount + config.redCount;
    ratioBlueEl.style.width = `${(config.blueCount / total) * 100}%`;
    ratioRedEl.style.width = `${(config.redCount / total) * 100}%`;
  }

  function setCounts(nextBlue: number, nextRed: number) {
    const b = clampSize(nextBlue);
    const r = clampSize(nextRed);
    if (b === config.blueCount && r === config.redCount) return;
    config.blueCount = b;
    config.redCount = r;
    renderSelection();
    callbacks.onConfigChange({ ...config });
  }

  blueMinusBtn.addEventListener('click', () => setCounts(config.blueCount - 1, config.redCount));
  bluePlusBtn.addEventListener('click', () => setCounts(config.blueCount + 1, config.redCount));
  blueSlider.addEventListener('input', () => setCounts(Number(blueSlider.value), config.redCount));

  redMinusBtn.addEventListener('click', () => setCounts(config.blueCount, config.redCount - 1));
  redPlusBtn.addEventListener('click', () => setCounts(config.blueCount, config.redCount + 1));
  redSlider.addEventListener('input', () => setCounts(config.blueCount, Number(redSlider.value)));

  presetsEl.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement | null)?.closest('button');
    if (!btn) return;
    if (btn.dataset.action === 'equal') {
      setCounts(config.blueCount, config.blueCount);
      return;
    }
    if (btn.dataset.blue && btn.dataset.red) {
      setCounts(Number(btn.dataset.blue), Number(btn.dataset.red));
    }
  });

  playBtn.addEventListener('click', () => {
    if (!visible) return;
    callbacks.onPlay({ ...config });
  });

  window.addEventListener('keydown', (e) => {
    if (!visible || e.repeat || e.code !== 'Enter') return;
    if (document.activeElement instanceof HTMLButtonElement) return;
    callbacks.onPlay({ ...config });
  });

  renderSelection();

  return {
    show() {
      visible = true;
      rootEl.style.display = 'flex';
      renderSelection();
    },
    hide() {
      visible = false;
      rootEl.style.display = 'none';
    },
    isVisible: () => visible,
    getConfig: () => ({ ...config }),
  };
}