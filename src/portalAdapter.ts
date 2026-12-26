export type PortalId =
  | 'web'
  | 'itch'
  | 'newgrounds'
  | 'gamejolt'
  | 'y8'
  | 'gx'
  | 'crazygames'
  | 'poki';

export interface PortalConfig {
  id: PortalId;
  gameVersion: string;
  adsEnabled: boolean;
  showSoonModes: boolean;
  allowExternalLinks: boolean;
  playtestUnlockAll: boolean;
  contactEmail: string;
  feedbackUrl: string;
}

export interface PortalLifecycleHooks {
  loadingStart?: () => void;
  loadingFinished?: () => void;
  gameplayStart?: () => void;
  gameplayStop?: () => void;
  happyTime?: () => void;
}

const VALID_PORTALS: ReadonlySet<string> = new Set<PortalId>([
  'web',
  'itch',
  'newgrounds',
  'gamejolt',
  'y8',
  'gx',
  'crazygames',
  'poki',
]);

// Docelowa wersja i dane kontaktowe — możesz nadpisać envem VITE_GAME_VERSION
const DEFAULT_GAME_VERSION = '0.1.0-alpha';
const CONTACT_EMAIL = ''; // uzupełnij przed publikacją, np. 'kontakt@twojadomena.pl'
const FEEDBACK_URL = '';  // np. link do Google Form / Discorda / wątku itch.io

const BASE_CONFIGS: Record<
  PortalId,
  Omit<PortalConfig, 'id' | 'gameVersion' | 'contactEmail' | 'feedbackUrl'>
> = {
  web: {
    adsEnabled: false,
    showSoonModes: true,
    allowExternalLinks: true,
    playtestUnlockAll: false,
  },
  itch: {
    adsEnabled: false,
    showSoonModes: true,
    allowExternalLinks: true,
    playtestUnlockAll: false,
  },
  newgrounds: {
    adsEnabled: false,
    showSoonModes: true,
    allowExternalLinks: true,
    playtestUnlockAll: false,
  },
  gamejolt: {
    adsEnabled: false,
    showSoonModes: true,
    allowExternalLinks: true,
    playtestUnlockAll: false,
  },
  y8: {
    adsEnabled: false, // przełączyć na true dopiero po podpięciu SDK
    showSoonModes: false,
    allowExternalLinks: false,
    playtestUnlockAll: false,
  },
  gx: {
    adsEnabled: false,
    showSoonModes: false,
    allowExternalLinks: true,
    playtestUnlockAll: false,
  },
  crazygames: {
    adsEnabled: false, // przełączyć na true dopiero po podpięciu SDK
    showSoonModes: false,
    allowExternalLinks: false,
    playtestUnlockAll: false,
  },
  poki: {
    adsEnabled: false, // przełączyć na true dopiero po podpięciu SDK
    showSoonModes: false,
    allowExternalLinks: false,
    playtestUnlockAll: false,
  },
};

function getEnv(): Record<string, unknown> | undefined {
  return (import.meta as { env?: Record<string, unknown> }).env;
}

function readEnvString(key: string): string | undefined {
  const val = getEnv()?.[key];
  return typeof val === 'string' ? val.trim() : undefined;
}

function resolveEnvFlag(key: string): boolean | null {
  const raw = readEnvString(key)?.toLowerCase();
  if (raw === '1' || raw === 'true') return true;
  if (raw === '0' || raw === 'false') return false;
  return null;
}

function resolveIsProd(): boolean {
  const val = getEnv()?.PROD;
  return val === true || val === 'true';
}

function resolvePortalId(): PortalId {
  const raw = readEnvString('VITE_PORTAL')?.toLowerCase() ?? 'web';
  return VALID_PORTALS.has(raw) ? (raw as PortalId) : 'web';
}

function buildConfig(): PortalConfig {
  const id = resolvePortalId();
  const base = BASE_CONFIGS[id];
  const isProd = resolveIsProd();
  const unlockOverride = resolveEnvFlag('VITE_PLAYTEST_UNLOCK');
  const showSoonOverride = resolveEnvFlag('VITE_SHOW_SOON');

  return {
    id,
    gameVersion: readEnvString('VITE_GAME_VERSION') || DEFAULT_GAME_VERSION,
    adsEnabled: base.adsEnabled,
    // W buildach produkcyjnych ukrywamy niedostępne tryby ("Soon"), chyba że wymuszono VITE_SHOW_SOON=1
    showSoonModes: showSoonOverride ?? (base.showSoonModes && !isProd),
    allowExternalLinks: base.allowExternalLinks,
    playtestUnlockAll: unlockOverride ?? base.playtestUnlockAll,
    contactEmail: CONTACT_EMAIL,
    feedbackUrl: FEEDBACK_URL,
  };
}

const activeConfig: PortalConfig = buildConfig();
let hooks: PortalLifecycleHooks = {};
let loadingStarted = false;
let loadingDone = false;
let gameplayActive = false;

export function getPortalConfig(): Readonly<PortalConfig> {
  return activeConfig;
}

export function setPortalLifecycleHooks(nextHooks: PortalLifecycleHooks): void {
  hooks = nextHooks;
}

export function notifyLoadingStart(): void {
  if (loadingStarted) return;
  loadingStarted = true;
  hooks.loadingStart?.();
}

export function notifyLoadingFinished(): void {
  if (loadingDone) return;
  loadingDone = true;
  hooks.loadingFinished?.();
}

export function notifyGameplayStart(): void {
  if (gameplayActive) return;
  gameplayActive = true;
  hooks.gameplayStart?.();
}

export function notifyGameplayStop(): void {
  if (!gameplayActive) return;
  gameplayActive = false;
  hooks.gameplayStop?.();
}

export function notifyHappyTime(): void {
  hooks.happyTime?.();
}