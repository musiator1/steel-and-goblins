import { isAdInProgress, isRewardedAdAvailable, showRewardedAd } from './ads';
import { getPortalConfig } from './portalAdapter';
import {
  addGold,
  getSaveData,
  resetSave,
  spendGold,
  subscribeSave,
  unlockMap,
  unlockRole,
  updateSettings,
  type GraphicsQuality,
} from './saveService';
import type { MapId, Role } from './types';

export type UnlockRequest =
  | { kind: 'role'; id: Role; label: string; description: string; cost: number }
  | { kind: 'map'; id: MapId; label: string; description: string; cost: number };

export interface ModalsController {
  openSettings: () => void;
  openCredits: () => void;
  openUnlock: (req: UnlockRequest) => void;
  closeAll: () => void;
  isOpen: () => boolean;
}

function isSafeHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function createModals(callbacks: {
  onUnlocked?: (kind: 'role' | 'map', id: Role | MapId) => void;
  onSaveReset?: () => void;
}): ModalsController {
  const settingsModal = document.getElementById('settings-modal')!;
  const settingsCloseBtn = document.getElementById('settings-close-btn')!;
  const volumeSlider = document.getElementById('setting-volume') as HTMLInputElement;
  const volumeVal = document.getElementById('setting-volume-val')!;
  const muteToggleBtn = document.getElementById('setting-mute-btn') as HTMLButtonElement;
  const musicVolumeSlider = document.getElementById('setting-music-volume') as HTMLInputElement;
  const musicVolumeVal = document.getElementById('setting-music-volume-val')!;
  const musicMuteToggleBtn = document.getElementById('setting-music-mute-btn') as HTMLButtonElement;
  const qualityBtns = Array.from(
    document.querySelectorAll<HTMLButtonElement>('#setting-quality .quality-btn')
  );
  const mouseSensSlider = document.getElementById('setting-mouse-sens') as HTMLInputElement;
  const mouseSensVal = document.getElementById('setting-mouse-sens-val')!;
  const touchSensSlider = document.getElementById('setting-touch-sens') as HTMLInputElement;
  const touchSensVal = document.getElementById('setting-touch-sens-val')!;
  const resetBtn = document.getElementById('setting-reset-btn') as HTMLButtonElement;
  const resetStatus = document.getElementById('setting-reset-status')!;

  const creditsModal = document.getElementById('credits-modal')!;
  const creditsCloseBtn = document.getElementById('credits-close-btn')!;
  const creditsVersion = document.getElementById('credits-version')!;
  const creditsContact = document.getElementById('credits-contact')!;

  const unlockModal = document.getElementById('unlock-modal')!;
  const unlockTitle = document.getElementById('unlock-title')!;
  const unlockDesc = document.getElementById('unlock-desc')!;
  const unlockBalance = document.getElementById('unlock-balance')!;
  const unlockCost = document.getElementById('unlock-cost')!;
  const unlockStatus = document.getElementById('unlock-status')!;
  const unlockGoldBtn = document.getElementById('unlock-gold-btn') as HTMLButtonElement;
  const unlockAdBtn = document.getElementById('unlock-ad-btn') as HTMLButtonElement;
  const unlockCancelBtn = document.getElementById('unlock-cancel-btn') as HTMLButtonElement;

  let activeModal: 'settings' | 'credits' | 'unlock' | null = null;
  let activeUnlock: UnlockRequest | null = null;
  let resetArmed = false;
  let resetArmTimer: number | null = null;
  let adBusy = false;
  let devTapCount = 0;
  let devTapTimer: number | null = null;

  function syncBodyClass() {
    document.body.classList.toggle('modal-open', activeModal !== null);
  }

  function disarmReset() {
    resetArmed = false;
    if (resetArmTimer !== null) {
      window.clearTimeout(resetArmTimer);
      resetArmTimer = null;
    }
    resetBtn.classList.remove('is-armed');
    resetBtn.textContent = 'Reset Progress';
  }

  function resetDevTap() {
    devTapCount = 0;
    if (devTapTimer !== null) {
      window.clearTimeout(devTapTimer);
      devTapTimer = null;
    }
  }

  function closeAll() {
    if (adBusy || isAdInProgress()) return;
    activeModal = null;
    activeUnlock = null;
    settingsModal.style.display = 'none';
    creditsModal.style.display = 'none';
    unlockModal.style.display = 'none';
    disarmReset();
    resetDevTap();
    syncBodyClass();
  }

  function renderSettings() {
    const s = getSaveData().settings;
    const pct = Math.round(s.volume * 100);
    volumeSlider.value = String(pct);
    volumeVal.textContent = `${pct}%`;

    const isOff = s.muted || s.volume <= 0.001;
    muteToggleBtn.textContent = isOff ? 'MUTED' : 'ON';
    const musicPct = Math.round(s.musicVolume * 100);
    musicVolumeSlider.value = String(musicPct);
    musicVolumeVal.textContent = `${musicPct}%`;

    const isMusicOff = s.musicMuted || s.musicVolume <= 0.001;
    musicMuteToggleBtn.textContent = isMusicOff ? 'MUTED' : 'ON';
    musicMuteToggleBtn.classList.toggle('is-muted', isMusicOff);
    musicMuteToggleBtn.setAttribute('aria-pressed', String(isMusicOff));
    
    muteToggleBtn.classList.toggle('is-muted', isOff);
    muteToggleBtn.setAttribute('aria-pressed', String(isOff));

    for (const btn of qualityBtns) {
      btn.classList.toggle('selected', btn.dataset.quality === s.graphicsQuality);
    }

    mouseSensSlider.value = String(s.mouseSensitivity);
    mouseSensVal.textContent = `${s.mouseSensitivity.toFixed(2)}×`;

    touchSensSlider.value = String(s.touchSensitivity);
    touchSensVal.textContent = `${s.touchSensitivity.toFixed(2)}×`;
  }

  function renderCredits() {
    const portal = getPortalConfig();
    const ver = portal.gameVersion.startsWith('v')
      ? portal.gameVersion
      : `v${portal.gameVersion}`;
    creditsVersion.textContent = `${ver} · ${portal.id.toUpperCase()}`;

    creditsContact.innerHTML = '';
    let hasContactItem = false;

    if (portal.contactEmail) {
      hasContactItem = true;
      const row = document.createElement('div');
      row.className = 'credits-contact-row';
      const label = document.createElement('span');
      label.textContent = 'Email: ';
      row.appendChild(label);
      if (portal.allowExternalLinks) {
        const a = document.createElement('a');
        a.href = `mailto:${portal.contactEmail}`;
        a.textContent = portal.contactEmail;
        a.className = 'credits-link';
        row.appendChild(a);
      } else {
        const span = document.createElement('span');
        span.textContent = portal.contactEmail;
        row.appendChild(span);
      }
      creditsContact.appendChild(row);
    }

    if (portal.feedbackUrl && portal.allowExternalLinks && isSafeHttpUrl(portal.feedbackUrl)) {
      hasContactItem = true;
      const row = document.createElement('div');
      row.className = 'credits-contact-row';
      const a = document.createElement('a');
      a.href = portal.feedbackUrl;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.className = 'ui-btn secondary credits-feedback-btn';
      a.textContent = 'Report a Bug / Send Feedback';
      row.appendChild(a);
      creditsContact.appendChild(row);
    }

    if (!hasContactItem) {
      const note = document.createElement('div');
      note.className = 'credits-note';
      note.textContent =
        'Found a bug or have balance feedback? Leave a comment on the game page.';
      creditsContact.appendChild(note);
    }
  }

  function renderUnlock(statusText?: string) {
    if (!activeUnlock) return;
    const gold = getSaveData().gold;
    const canAfford = gold >= activeUnlock.cost;
    const canWatchAd = isRewardedAdAvailable();

    unlockTitle.textContent = `Unlock ${activeUnlock.label}`;
    unlockDesc.textContent = activeUnlock.description;
    unlockBalance.textContent = `${gold} Gold`;
    unlockCost.textContent = `${activeUnlock.cost} Gold`;

    unlockGoldBtn.textContent = `Unlock (${activeUnlock.cost} Gold)`;
    unlockGoldBtn.disabled = adBusy || !canAfford;

    unlockAdBtn.style.display = canWatchAd ? 'inline-flex' : 'none';
    unlockAdBtn.disabled = adBusy;
    unlockAdBtn.textContent = adBusy ? 'Loading Ad...' : 'Watch Ad to Unlock';

    unlockCancelBtn.disabled = adBusy;

    if (statusText !== undefined) {
      unlockStatus.textContent = statusText;
    } else if (!canAfford && !canWatchAd) {
      const missing = activeUnlock.cost - gold;
      unlockStatus.textContent = `Need ${missing} more gold — play matches to earn gold.`;
    } else if (!canAfford) {
      const missing = activeUnlock.cost - gold;
      unlockStatus.textContent = `Need ${missing} more gold, or watch an ad.`;
    } else {
      unlockStatus.textContent = '';
    }
  }

  // --- Events: Settings ---
  volumeSlider.addEventListener('input', () => {
    const vol = Number(volumeSlider.value) / 100;
    const current = getSaveData().settings;
    updateSettings({
      volume: vol,
      muted: vol > 0.001 && current.muted ? false : current.muted,
    });
  });

  muteToggleBtn.addEventListener('click', () => {
    const s = getSaveData().settings;
    if (s.muted && s.volume <= 0.001) {
      updateSettings({ muted: false, volume: 0.7 });
    } else {
      updateSettings({ muted: !s.muted });
    }
  });

  musicVolumeSlider.addEventListener('input', () => {
  const vol = Number(musicVolumeSlider.value) / 100;
  const current = getSaveData().settings;
  updateSettings({
    musicVolume: vol,
    musicMuted: vol > 0.001 && current.musicMuted ? false : current.musicMuted,
    });
  });

  musicMuteToggleBtn.addEventListener('click', () => {
    const s = getSaveData().settings;
    if (s.musicVolume <= 0.001) {
      updateSettings({ musicMuted: false, musicVolume: 0.7 });
    } else {
      updateSettings({ musicMuted: !s.musicMuted });
    }
  });

  for (const btn of qualityBtns) {
    btn.addEventListener('click', () => {
      const q = btn.dataset.quality as GraphicsQuality | undefined;
      if (!q) return;
      updateSettings({ graphicsQuality: q });
    });
  }

  mouseSensSlider.addEventListener('input', () => {
    updateSettings({ mouseSensitivity: Number(mouseSensSlider.value) });
  });

  touchSensSlider.addEventListener('input', () => {
    updateSettings({ touchSensitivity: Number(touchSensSlider.value) });
  });

  resetBtn.addEventListener('click', () => {
    if (!resetArmed) {
      resetArmed = true;
      resetBtn.classList.add('is-armed');
      resetBtn.textContent = 'Confirm Reset?';
      resetStatus.textContent = 'Clears gold, unlocks, stats & settings.';
      resetArmTimer = window.setTimeout(() => {
        disarmReset();
        resetStatus.textContent = '';
      }, 4000);
      return;
    }
    disarmReset();
    resetSave();
    resetStatus.textContent = 'Progress reset.';
    callbacks.onSaveReset?.();
  });

  settingsCloseBtn.addEventListener('click', closeAll);
  settingsModal.addEventListener('click', (e) => {
    if (e.target === settingsModal) closeAll();
  });

  // --- Events: Credits ---
  creditsVersion.addEventListener('click', () => {
    devTapCount++;
    if (devTapTimer !== null) {
      window.clearTimeout(devTapTimer);
    }
    if (devTapCount >= 7) {
      resetDevTap();
      addGold(10000);
      const base = creditsVersion.textContent?.replace(/ · \+\d+g$/, '') ?? '';
      creditsVersion.textContent = `${base} · +10000g`;
      return;
    }
    devTapTimer = window.setTimeout(() => {
      resetDevTap();
    }, 1500);
  });

  creditsCloseBtn.addEventListener('click', closeAll);
  creditsModal.addEventListener('click', (e) => {
    if (e.target === creditsModal) closeAll();
  });

  // --- Events: Unlock ---
  unlockCancelBtn.addEventListener('click', closeAll);
  unlockModal.addEventListener('click', (e) => {
    if (e.target === unlockModal) closeAll();
  });

  unlockGoldBtn.addEventListener('click', () => {
    if (!activeUnlock || adBusy) return;
    const req = activeUnlock;
    if (!spendGold(req.cost)) {
      renderUnlock('Not enough gold.');
      return;
    }
    if (req.kind === 'role') {
      unlockRole(req.id);
    } else {
      unlockMap(req.id);
    }
    closeAll();
    callbacks.onUnlocked?.(req.kind, req.id);
  });

  unlockAdBtn.addEventListener('click', async () => {
    if (!activeUnlock || adBusy) return;
    const req = activeUnlock;
    adBusy = true;
    renderUnlock('Opening ad...');
    const result = await showRewardedAd(`unlock_${req.kind}_${req.id}`);
    adBusy = false;

    if (result === 'rewarded') {
      if (req.kind === 'role') {
        unlockRole(req.id);
      } else {
        unlockMap(req.id);
      }
      closeAll();
      callbacks.onUnlocked?.(req.kind, req.id);
      return;
    }

    const msg =
      result === 'unavailable'
        ? 'Ad unavailable right now.'
        : result === 'skipped'
          ? 'Watch the full ad to unlock.'
          : 'Could not play ad. Please try again.';
    renderUnlock(msg);
  });

  window.addEventListener('keydown', (e) => {
    if (activeModal && e.code === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closeAll();
    }
  });

  subscribeSave(() => {
    if (activeModal === 'settings') renderSettings();
    if (activeModal === 'unlock') renderUnlock();
  });

  return {
    openSettings() {
      if (isAdInProgress()) return;
      closeAll();
      activeModal = 'settings';
      resetStatus.textContent = '';
      renderSettings();
      settingsModal.style.display = 'flex';
      syncBodyClass();
    },
    openCredits() {
      if (isAdInProgress()) return;
      closeAll();
      activeModal = 'credits';
      renderCredits();
      creditsModal.style.display = 'flex';
      syncBodyClass();
    },
    openUnlock(req) {
      if (isAdInProgress()) return;
      closeAll();
      activeModal = 'unlock';
      activeUnlock = req;
      renderUnlock();
      unlockModal.style.display = 'flex';
      syncBodyClass();
    },
    closeAll,
    isOpen: () => activeModal !== null,
  };
}