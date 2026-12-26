import {
  DEFAULT_MATCH_CONFIG,
  MAP_DESCRIPTIONS,
  MAP_OPTIONS,
  MAX_TEAM_SIZE,
  MIN_TEAM_SIZE,
  MODE_OPTIONS,
  ROLE_DESCRIPTIONS,
  ROLE_ORDER,
  ROLE_STATS,
} from './config';
import { getMapUnlockCost, getRoleUnlockCost } from './economy';
import type { UnlockRequest } from './modals';
import { getPortalConfig } from './portalAdapter';
import {
  getSaveData,
  isMapUnlocked,
  isRoleUnlocked,
  setLastSelection,
  subscribeSave,
} from './saveService';
import type { MapId, MatchConfig, Role } from './types';

export interface MainMenu {
  show: () => void;
  hide: () => void;
  isVisible: () => boolean;
  getConfig: () => MatchConfig;
  selectUnlockedRole: (role: Role) => void;
  selectUnlockedMap: (mapId: MapId) => void;
}

const LOCK_ICON =
  '<svg class="lock-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<rect x="5" y="11" width="14" height="10" rx="2"/>' +
  '<path d="M8 11V7a4 4 0 0 1 8 0v4"/>' +
  '</svg>';

const ROLE_ICONS: Record<Role, string> = {
  knight:
    '<svg class="role-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M12 3 5 6v6c0 4.5 2.9 7.8 7 9 4.1-1.2 7-4.5 7-9V6l-7-3z"/>' +
    '</svg>',
  spearman:
    '<svg class="role-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M4 20 17 7"/>' +
    '<path d="M13 5h6v6l-3-3z"/>' +
    '</svg>',
  archer:
    '<svg class="role-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M7 4c6 2.5 8 13.5 0 16"/>' +
    '<path d="M7 4v16"/>' +
    '<path d="M4 12h14"/>' +
    '<path d="m15 9 3 3-3 3"/>' +
    '</svg>',
  mage:
    '<svg class="role-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="m12 3 1.9 5.6L19.5 10.5l-5.6 1.9L12 18l-1.9-5.6L4.5 10.5l5.6-1.9z"/>' +
    '</svg>',
};

const MAP_SCHEMATICS: Record<MapId, string> = {
  courtyard:
    '<svg viewBox="0 0 76 56" class="map-thumb" aria-hidden="true">' +
    '<rect x="14" y="4" width="48" height="48" rx="4" fill="#1e293b" fill-opacity="0.45" stroke="currentColor" stroke-width="1.8" />' +
    '<path d="M14 28h48" stroke="currentColor" stroke-width="1.2" stroke-dasharray="3 3" opacity="0.4" />' +
    '<path d="M38 14v28" stroke="currentColor" stroke-width="1.6" opacity="0.3" />' +
    '<rect x="26" y="21" width="8" height="4" rx="1" fill="currentColor" opacity="0.75" />' +
    '<rect x="42" y="31" width="8" height="4" rx="1" fill="currentColor" opacity="0.75" />' +
    '<circle cx="38" cy="11" r="4" fill="#ef4444" stroke="#0f172a" stroke-width="1.2" />' +
    '<circle cx="38" cy="45" r="4" fill="#3b82f6" stroke="#0f172a" stroke-width="1.2" />' +
    '</svg>',
  blackmire:
    '<svg viewBox="0 0 76 56" class="map-thumb" aria-hidden="true">' +
    '<rect x="14" y="4" width="48" height="48" rx="4" fill="#14532d" fill-opacity="0.35" stroke="currentColor" stroke-width="1.8" />' +
    '<path d="M38 45 C21 41, 20 26, 25 14 C27 10, 33 10, 38 11" fill="none" stroke="currentColor" stroke-width="2.6" opacity="0.55" />' +
    '<path d="M38 45 C55 41, 56 26, 51 14 C49 10, 43 10, 38 11" fill="none" stroke="currentColor" stroke-width="2.6" opacity="0.55" />' +
    '<ellipse cx="38" cy="28" rx="9" ry="7" fill="#3f6212" stroke="currentColor" stroke-width="1.3" />' +
    '<circle cx="38" cy="10" r="3.8" fill="#ef4444" stroke="#0f172a" stroke-width="1.2" />' +
    '<circle cx="38" cy="46" r="3.8" fill="#3b82f6" stroke="#0f172a" stroke-width="1.2" />' +
    '</svg>',
  citadel:
    '<svg viewBox="0 0 76 56" class="map-thumb" aria-hidden="true">' +
    '<rect x="14" y="4" width="48" height="48" rx="4" fill="#334155" fill-opacity="0.35" stroke="currentColor" stroke-width="1.8" />' +
    '<rect x="24" y="16" width="28" height="24" rx="2" fill="none" stroke="currentColor" stroke-width="2" />' +
    '<rect x="33" y="23" width="10" height="10" rx="1" fill="currentColor" opacity="0.45" />' +
    '<circle cx="24" cy="16" r="2.2" fill="currentColor" />' +
    '<circle cx="52" cy="16" r="2.2" fill="currentColor" />' +
    '<circle cx="24" cy="40" r="2.2" fill="currentColor" />' +
    '<circle cx="52" cy="40" r="2.2" fill="currentColor" />' +
    '<circle cx="38" cy="10" r="3.6" fill="#ef4444" stroke="#0f172a" stroke-width="1.1" />' +
    '<circle cx="38" cy="46" r="3.6" fill="#3b82f6" stroke="#0f172a" stroke-width="1.1" />' +
    '</svg>',
};

function clampSize(n: number): number {
  return Math.max(MIN_TEAM_SIZE, Math.min(MAX_TEAM_SIZE, Math.round(n)));
}

function isComingSoonText(text: string | undefined): boolean {
  return Boolean(text && /coming\s*soon|\bsoon\b/i.test(text));
}

export function createMenu(callbacks: {
  onConfigChange: (config: MatchConfig) => void;
  onPlay: (config: MatchConfig) => void;
  onOpenSettings: () => void;
  onOpenCredits: () => void;
  onRequestUnlock: (req: UnlockRequest) => void;
  isModalOpen?: () => boolean;
}): MainMenu {
  const rootEl = document.getElementById('main-menu')!;
  const goldValEl = document.getElementById('menu-gold-val');
  const settingsBtn = document.getElementById('menu-settings-btn');
  const creditsBtn = document.getElementById('menu-credits-btn');
  const modesEl = document.getElementById('menu-modes')!;
  const mapsEl = document.getElementById('menu-maps')!;
  const classesEl = document.getElementById('menu-classes')!;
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

  const portal = getPortalConfig();
  const showSoon = portal.showSoonModes;
  const initialSave = getSaveData();

  let visible = true;
  const config: MatchConfig = {
    ...DEFAULT_MATCH_CONFIG,
    mapId: isMapUnlocked(initialSave.lastMapId) ? initialSave.lastMapId : 'courtyard',
    playerRole: isRoleUnlocked(initialSave.lastRole) ? initialSave.lastRole : 'knight',
  };

  function getSelectedRole(): Role {
    return config.playerRole ?? 'knight';
  }

  blueSlider.min = String(MIN_TEAM_SIZE);
  blueSlider.max = String(MAX_TEAM_SIZE);
  redSlider.min = String(MIN_TEAM_SIZE);
  redSlider.max = String(MAX_TEAM_SIZE);

  settingsBtn?.addEventListener('click', () => callbacks.onOpenSettings());
  creditsBtn?.addEventListener('click', () => callbacks.onOpenCredits());

  // Build Mode slots (w buildach produkcyjnych ukrywa opcje unavailable i pustą sekcję Mode)
  const modeButtons = new Map<string, HTMLButtonElement>();
  let visibleModeCount = 0;
  for (const mode of MODE_OPTIONS) {
    if (!mode.available && !showSoon) continue;
    visibleModeCount++;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'mode-btn';
    btn.disabled = !mode.available;
    const noteText = !showSoon && isComingSoonText(mode.note) ? undefined : mode.note;
    btn.innerHTML =
      `<span class="mode-name">${mode.label}</span>` +
      (noteText ? `<span class="tile-note">${noteText}</span>` : '');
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
  modesEl.classList.toggle('single-mode', visibleModeCount <= 1);
  const modeGroup = modesEl.closest('.menu-group') as HTMLElement | null;
  if (modeGroup && visibleModeCount <= 1 && !showSoon) {
    modeGroup.style.display = 'none';
  }

  // Build Map slots (odfiltrowuje niedostępne mapy w buildach produkcyjnych)
  const mapButtons = new Map<
    MapId,
    { btn: HTMLButtonElement; badge: HTMLSpanElement; label: string }
  >();
  for (const map of MAP_OPTIONS) {
    if (!map.available && !showSoon) continue;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'map-btn';
    btn.disabled = !map.available;
    const mapDesc = MAP_DESCRIPTIONS[map.id];
    btn.title = !showSoon && isComingSoonText(mapDesc) ? map.label : mapDesc;
    const noteText = !showSoon && isComingSoonText(map.note) ? undefined : map.note;
    btn.innerHTML =
      MAP_SCHEMATICS[map.id] +
      `<span class="map-name">${map.label}</span>` +
      (noteText ? `<span class="tile-note">${noteText}</span>` : '') +
      `<span class="lock-badge" aria-hidden="true">${LOCK_ICON}<span class="lock-cost">${getMapUnlockCost(map.id)}g</span></span>`;
    const badge = btn.querySelector('.lock-badge') as HTMLSpanElement;

    if (map.available) {
      btn.addEventListener('click', () => {
        if (!isMapUnlocked(map.id)) {
          callbacks.onRequestUnlock({
            kind: 'map',
            id: map.id,
            label: map.label,
            description: mapDesc,
            cost: getMapUnlockCost(map.id),
          });
          return;
        }
        if (config.mapId === map.id) return;
        config.mapId = map.id;
        setLastSelection(getSelectedRole(), config.mapId);
        renderSelection();
        callbacks.onConfigChange({ ...config });
      });
    }
    mapsEl.appendChild(btn);
    mapButtons.set(map.id, { btn, badge, label: map.label });
  }
  if (!mapButtons.has(config.mapId)) {
    config.mapId = 'courtyard';
  }

  // Build Class slots (Knight, Spearman, Archer, Mage)
  const roleButtons = new Map<Role, { btn: HTMLButtonElement; badge: HTMLSpanElement }>();
  for (const role of ROLE_ORDER) {
    const stats = ROLE_STATS[role];
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'role-btn';
    btn.title = ROLE_DESCRIPTIONS[role];
    btn.innerHTML =
      `${ROLE_ICONS[role]}` +
      `<span class="role-meta">` +
      `<span class="role-name">${stats.label}</span>` +
      `<span class="role-sub">${stats.maxHp} HP · ${stats.specialLabel}</span>` +
      `</span>` +
      `<span class="lock-badge" aria-hidden="true">${LOCK_ICON}<span class="lock-cost">${getRoleUnlockCost(role)}g</span></span>`;
    const badge = btn.querySelector('.lock-badge') as HTMLSpanElement;

    btn.addEventListener('click', () => {
      if (!isRoleUnlocked(role)) {
        callbacks.onRequestUnlock({
          kind: 'role',
          id: role,
          label: stats.label,
          description: ROLE_DESCRIPTIONS[role],
          cost: getRoleUnlockCost(role),
        });
        return;
      }
      if (getSelectedRole() === role) return;
      config.playerRole = role;
      setLastSelection(role, config.mapId);
      renderSelection();
      callbacks.onConfigChange({ ...config });
    });

    classesEl.appendChild(btn);
    roleButtons.set(role, { btn, badge });
  }

  function renderSelection() {
    const save = getSaveData();
    if (goldValEl) {
      goldValEl.textContent = String(save.gold);
    }

    for (const [id, btn] of modeButtons) {
      btn.classList.toggle('selected', id === config.mode);
    }

    for (const [id, entry] of mapButtons) {
      const available = !entry.btn.disabled;
      const unlocked = available && isMapUnlocked(id);
      entry.btn.classList.toggle('selected', unlocked && id === config.mapId);
      entry.btn.classList.toggle('is-locked', available && !unlocked);
      entry.badge.style.display = available && !unlocked ? 'inline-flex' : 'none';
      const baseTitle = !showSoon && isComingSoonText(MAP_DESCRIPTIONS[id])
        ? entry.label
        : MAP_DESCRIPTIONS[id];
      entry.btn.setAttribute(
        'aria-label',
        !available
          ? entry.label
          : unlocked
            ? baseTitle
            : `${entry.label} — Locked (${getMapUnlockCost(id)} gold)`
      );
    }

    const activeRole = getSelectedRole();
    for (const [role, entry] of roleButtons) {
      const unlocked = isRoleUnlocked(role);
      entry.btn.classList.toggle('selected', unlocked && role === activeRole);
      entry.btn.classList.toggle('is-locked', !unlocked);
      entry.badge.style.display = unlocked ? 'none' : 'inline-flex';
      entry.btn.setAttribute(
        'aria-label',
        unlocked
          ? `${ROLE_STATS[role].label} — ${ROLE_DESCRIPTIONS[role]}`
          : `${ROLE_STATS[role].label} — Locked (${getRoleUnlockCost(role)} gold)`
      );
    }

    summaryEl.textContent = `${config.blueCount} vs ${config.redCount}  ·  Recommended: 6–10`;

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

  function syncSelectionToUnlocks() {
    const save = getSaveData();
    let changed = false;
    if (!isRoleUnlocked(getSelectedRole())) {
      config.playerRole = isRoleUnlocked(save.lastRole) ? save.lastRole : 'knight';
      changed = true;
    }
    if (!isMapUnlocked(config.mapId) || !mapButtons.has(config.mapId)) {
      config.mapId =
        isMapUnlocked(save.lastMapId) && mapButtons.has(save.lastMapId)
          ? save.lastMapId
          : 'courtyard';
      changed = true;
    }
    renderSelection();
    if (changed) {
      callbacks.onConfigChange({ ...config });
    }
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
    if (!visible || callbacks.isModalOpen?.()) return;
    setLastSelection(getSelectedRole(), config.mapId);
    callbacks.onPlay({ ...config });
  });

  window.addEventListener('keydown', (e) => {
    if (!visible || callbacks.isModalOpen?.() || e.repeat || e.code !== 'Enter') return;
    if (document.activeElement instanceof HTMLButtonElement) return;
    setLastSelection(getSelectedRole(), config.mapId);
    callbacks.onPlay({ ...config });
  });

  subscribeSave(() => {
    syncSelectionToUnlocks();
  });

  renderSelection();

  return {
    show() {
      visible = true;
      rootEl.style.display = 'flex';
      syncSelectionToUnlocks();
    },
    hide() {
      visible = false;
      rootEl.style.display = 'none';
    },
    isVisible: () => visible,
    getConfig: () => ({ ...config }),
    selectUnlockedRole(role: Role) {
      if (!isRoleUnlocked(role)) return;
      config.playerRole = role;
      setLastSelection(role, config.mapId);
      renderSelection();
      callbacks.onConfigChange({ ...config });
    },
    selectUnlockedMap(mapId: MapId) {
      if (!isMapUnlocked(mapId) || !mapButtons.has(mapId)) return;
      config.mapId = mapId;
      setLastSelection(getSelectedRole(), mapId);
      renderSelection();
      callbacks.onConfigChange({ ...config });
    },
  };
}