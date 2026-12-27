import { isTouchDevice } from './mobile';
import { getPortalConfig } from './portalAdapter';
import type { MapId, Role } from './types';

export type GraphicsQuality = 'low' | 'medium' | 'high';

export interface SaveSettings {
  volume: number;           // 0..1
  muted: boolean;
  musicVolume: number;      // 0..1
  musicMuted: boolean;
  graphicsQuality: GraphicsQuality;
  mouseSensitivity: number; // mnożnik 0.4..2.5
  touchSensitivity: number; // mnożnik 0.4..2.5
}

export interface SaveStats {
  matchesPlayed: number;
  matchesWon: number;
  totalKills: number;
  totalFlags: number;
}

export interface SaveData {
  version: number;
  gold: number;
  unlockedRoles: Role[];
  unlockedMaps: MapId[];
  lastRole: Role;
  lastMapId: MapId;
  onboardingSeen: boolean;
  settings: SaveSettings;
  stats: SaveStats;
}

const SAVE_KEY = 'medieval_battle_save_v1';
const LEGACY_MUTE_KEY = 'medieval_ctf_muted';
const SAVE_VERSION = 1;

export const STARTER_ROLES: readonly Role[] = ['knight', 'archer'];
export const STARTER_MAPS: readonly MapId[] = ['courtyard'];

const VALID_ROLES: ReadonlySet<string> = new Set<Role>(['knight', 'spearman', 'archer', 'mage']);
const VALID_MAPS: ReadonlySet<string> = new Set<MapId>(['courtyard', 'blackmire', 'citadel']);
const VALID_QUALITIES: ReadonlySet<string> = new Set<GraphicsQuality>(['low', 'medium', 'high']);

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function readNumber(val: unknown, fallback: number, min: number, max: number): number {
  return typeof val === 'number' && Number.isFinite(val) ? clamp(val, min, max) : fallback;
}

function readBool(val: unknown, fallback: boolean): boolean {
  return typeof val === 'boolean' ? val : fallback;
}

function readLegacyMute(): boolean {
  try {
    return window.localStorage.getItem(LEGACY_MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

function detectDefaultQuality(): GraphicsQuality {
  if (typeof window === 'undefined') return 'medium';
  if (isTouchDevice()) return 'low';
  const cores = typeof navigator !== 'undefined' ? (navigator.hardwareConcurrency || 8) : 8;
  return cores <= 4 ? 'low' : 'medium';
}

function createDefaultSave(muted = false): SaveData {
  return {
    version: SAVE_VERSION,
    gold: 0,
    unlockedRoles: [...STARTER_ROLES],
    unlockedMaps: [...STARTER_MAPS],
    lastRole: 'knight',
    lastMapId: 'courtyard',
    onboardingSeen: false,
    settings: {
      volume: 1.0,
      muted,
      musicVolume: 0.7,
      musicMuted: false,
      graphicsQuality: detectDefaultQuality(),
      mouseSensitivity: 1.0,
      touchSensitivity: 1.0,
    },
    stats: {
      matchesPlayed: 0,
      matchesWon: 0,
      totalKills: 0,
      totalFlags: 0,
    },
  };
}

function normalizeUnlocked<T extends string>(
  raw: unknown,
  validSet: ReadonlySet<string>,
  starters: readonly T[]
): T[] {
  const result = new Set<T>(starters);
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (typeof item === 'string' && validSet.has(item)) {
        result.add(item as T);
      }
    }
  }
  return Array.from(result);
}

function sanitizeSave(raw: unknown): SaveData {
  const defaults = createDefaultSave(readLegacyMute());
  if (!raw || typeof raw !== 'object') return defaults;

  const obj = raw as Record<string, unknown>;
  const unlockedRoles = normalizeUnlocked<Role>(obj.unlockedRoles, VALID_ROLES, STARTER_ROLES);
  const unlockedMaps = normalizeUnlocked<MapId>(obj.unlockedMaps, VALID_MAPS, STARTER_MAPS);

  const rawLastRole =
    typeof obj.lastRole === 'string' && VALID_ROLES.has(obj.lastRole)
      ? (obj.lastRole as Role)
      : defaults.lastRole;
  const rawLastMap =
    typeof obj.lastMapId === 'string' && VALID_MAPS.has(obj.lastMapId)
      ? (obj.lastMapId as MapId)
      : defaults.lastMapId;

  const s = (obj.settings && typeof obj.settings === 'object'
    ? obj.settings
    : {}) as Record<string, unknown>;
  const st = (obj.stats && typeof obj.stats === 'object'
    ? obj.stats
    : {}) as Record<string, unknown>;

  const rawQuality =
    typeof s.graphicsQuality === 'string' && VALID_QUALITIES.has(s.graphicsQuality)
      ? (s.graphicsQuality as GraphicsQuality)
      : defaults.settings.graphicsQuality;

  return {
    version: SAVE_VERSION,
    gold: Math.floor(readNumber(obj.gold, 0, 0, 9_999_999)),
    unlockedRoles,
    unlockedMaps,
    lastRole: unlockedRoles.includes(rawLastRole) ? rawLastRole : 'knight',
    lastMapId: unlockedMaps.includes(rawLastMap) ? rawLastMap : 'courtyard',
    onboardingSeen: readBool(obj.onboardingSeen, false),
    settings: {
      volume: readNumber(s.volume, defaults.settings.volume, 0, 1),
      muted: readBool(s.muted, defaults.settings.muted),
      musicVolume: readNumber(s.musicVolume, defaults.settings.musicVolume, 0, 1),
      musicMuted: readBool(s.musicMuted, defaults.settings.musicMuted),
      graphicsQuality: rawQuality,
      mouseSensitivity: readNumber(s.mouseSensitivity, 1.0, 0.4, 2.5),
      touchSensitivity: readNumber(s.touchSensitivity, 1.0, 0.4, 2.5),
    },
    stats: {
      matchesPlayed: Math.floor(readNumber(st.matchesPlayed, 0, 0, 9_999_999)),
      matchesWon: Math.floor(readNumber(st.matchesWon, 0, 0, 9_999_999)),
      totalKills: Math.floor(readNumber(st.totalKills, 0, 0, 9_999_999)),
      totalFlags: Math.floor(readNumber(st.totalFlags, 0, 0, 9_999_999)),
    },
  };
}

function readFromStorage(): SaveData {
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (!raw) {
      return createDefaultSave(readLegacyMute());
    }
    return sanitizeSave(JSON.parse(raw));
  } catch {
    return createDefaultSave(readLegacyMute());
  }
}

function writeToStorage(data: SaveData): void {
  try {
    window.localStorage.setItem(SAVE_KEY, JSON.stringify(data));
    window.localStorage.setItem(LEGACY_MUTE_KEY, data.settings.muted ? '1' : '0');
  } catch {
    // Fallback w pamięci RAM (np. zablokowane localStorage w trybie prywatnym lub iframe)
  }
}

function cloneSave(data: SaveData): SaveData {
  return {
    ...data,
    unlockedRoles: [...data.unlockedRoles],
    unlockedMaps: [...data.unlockedMaps],
    settings: { ...data.settings },
    stats: { ...data.stats },
  };
}

let state: SaveData = readFromStorage();
const listeners = new Set<(snapshot: SaveData) => void>();

function commit(): void {
  writeToStorage(state);
  const snap = cloneSave(state);
  for (const cb of listeners) cb(snap);
}

export function getSaveData(): SaveData {
  return cloneSave(state);
}

export function subscribeSave(listener: (snapshot: SaveData) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function isRoleUnlocked(role: Role): boolean {
  if (getPortalConfig().playtestUnlockAll) return true;
  return state.unlockedRoles.includes(role);
}

export function isMapUnlocked(mapId: MapId): boolean {
  if (getPortalConfig().playtestUnlockAll) return true;
  return state.unlockedMaps.includes(mapId);
}

export function addGold(amount: number): number {
  const delta = Math.max(0, Math.floor(amount));
  if (delta === 0) return state.gold;
  state.gold = Math.min(9_999_999, state.gold + delta);
  commit();
  return state.gold;
}

export function spendGold(amount: number): boolean {
  const cost = Math.max(0, Math.floor(amount));
  if (state.gold < cost) return false;
  state.gold -= cost;
  commit();
  return true;
}

export function unlockRole(role: Role): boolean {
  if (state.unlockedRoles.includes(role)) return false;
  state.unlockedRoles = [...state.unlockedRoles, role];
  commit();
  return true;
}

export function unlockMap(mapId: MapId): boolean {
  if (state.unlockedMaps.includes(mapId)) return false;
  state.unlockedMaps = [...state.unlockedMaps, mapId];
  commit();
  return true;
}

export function setLastSelection(role: Role, mapId: MapId): void {
  let changed = false;
  if (isRoleUnlocked(role) && state.lastRole !== role) {
    state.lastRole = role;
    changed = true;
  }
  if (isMapUnlocked(mapId) && state.lastMapId !== mapId) {
    state.lastMapId = mapId;
    changed = true;
  }
  if (changed) commit();
}

export function markOnboardingSeen(): void {
  if (state.onboardingSeen) return;
  state.onboardingSeen = true;
  commit();
}

export function updateSettings(patch: Partial<SaveSettings>): SaveSettings {
  const next: SaveSettings = {
    volume: patch.volume !== undefined ? clamp(patch.volume, 0, 1) : state.settings.volume,
    muted: patch.muted !== undefined ? Boolean(patch.muted) : state.settings.muted,
    musicVolume:
      patch.musicVolume !== undefined
        ? clamp(patch.musicVolume, 0, 1)
        : state.settings.musicVolume,
    musicMuted:
      patch.musicMuted !== undefined ? Boolean(patch.musicMuted) : state.settings.musicMuted,
    graphicsQuality:
      patch.graphicsQuality && VALID_QUALITIES.has(patch.graphicsQuality)
        ? patch.graphicsQuality
        : state.settings.graphicsQuality,
    mouseSensitivity:
      patch.mouseSensitivity !== undefined
        ? clamp(patch.mouseSensitivity, 0.4, 2.5)
        : state.settings.mouseSensitivity,
    touchSensitivity:
      patch.touchSensitivity !== undefined
        ? clamp(patch.touchSensitivity, 0.4, 2.5)
        : state.settings.touchSensitivity,
  };
  state.settings = next;
  commit();
  return { ...next };
}

export function recordMatchStats(result: { won: boolean; kills: number; flags: number }): void {
  state.stats = {
    matchesPlayed: state.stats.matchesPlayed + 1,
    matchesWon: state.stats.matchesWon + (result.won ? 1 : 0),
    totalKills: state.stats.totalKills + Math.max(0, Math.floor(result.kills)),
    totalFlags: state.stats.totalFlags + Math.max(0, Math.floor(result.flags)),
  };
  commit();
}

export function resetSave(): SaveData {
  state = createDefaultSave(false);
  commit();
  return cloneSave(state);
}