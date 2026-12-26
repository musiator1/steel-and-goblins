import { getPortalConfig } from './portalAdapter';

export type AdResult = 'rewarded' | 'completed' | 'skipped' | 'unavailable' | 'error';

export interface AdProvider {
  isRewardedAvailable: () => boolean;
  isMidgameAvailable: () => boolean;
  showRewarded: (placement: string) => Promise<AdResult>;
  showMidgame: (placement: string) => Promise<AdResult>;
}

export interface AdHooks {
  onBeforeAd?: () => void;
  onAfterAd?: () => void;
}

const MIDGAME_COOLDOWN_MS = 120_000;

let provider: AdProvider | null = null;
let hooks: AdHooks = {};
let adInProgress = false;
let lastMidgameAt = 0;

export function setAdProvider(nextProvider: AdProvider | null): void {
  provider = nextProvider;
}

export function setAdHooks(nextHooks: AdHooks): void {
  hooks = nextHooks;
}

export function isAdInProgress(): boolean {
  return adInProgress;
}

export function isRewardedAdAvailable(): boolean {
  if (!getPortalConfig().adsEnabled || !provider) return false;
  try {
    return provider.isRewardedAvailable();
  } catch {
    return false;
  }
}

export function isMidgameAdAvailable(): boolean {
  if (!getPortalConfig().adsEnabled || !provider) return false;
  if (Date.now() - lastMidgameAt < MIDGAME_COOLDOWN_MS) return false;
  try {
    return provider.isMidgameAvailable();
  } catch {
    return false;
  }
}

export async function showRewardedAd(placement: string): Promise<AdResult> {
  if (adInProgress || !isRewardedAdAvailable() || !provider) {
    return 'unavailable';
  }
  adInProgress = true;
  hooks.onBeforeAd?.();
  try {
    return await provider.showRewarded(placement);
  } catch {
    return 'error';
  } finally {
    adInProgress = false;
    hooks.onAfterAd?.();
  }
}

export async function showMidgameAd(placement: string): Promise<AdResult> {
  if (adInProgress || !isMidgameAdAvailable() || !provider) {
    return 'unavailable';
  }
  adInProgress = true;
  hooks.onBeforeAd?.();
  try {
    const result = await provider.showMidgame(placement);
    if (result === 'completed' || result === 'skipped') {
      lastMidgameAt = Date.now();
    }
    return result;
  } catch {
    return 'error';
  } finally {
    adInProgress = false;
    hooks.onAfterAd?.();
  }
}

// Pomocnik do lokalnego testowania przycisków "Watch Ad" zanim podepniesz SDK portalu
export function createMockAdProvider(delayMs = 900): AdProvider {
  const wait = () => new Promise<void>((resolve) => window.setTimeout(resolve, delayMs));
  return {
    isRewardedAvailable: () => true,
    isMidgameAvailable: () => true,
    async showRewarded() {
      await wait();
      return 'rewarded';
    },
    async showMidgame() {
      await wait();
      return 'completed';
    },
  };
}