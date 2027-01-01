import './style.css';
import { isAdInProgress, setAdHooks, showRewardedAd } from './ads';
import {
  BALLISTA_ELEV_MAX,
  BALLISTA_ELEV_MIN,
  DEFAULT_MATCH_CONFIG,
  FIXED_STEP,
  MAX_FRAME_TIME,
  PITCH_MAX,
  PITCH_MIN,
} from './config';
import { computeMatchReward, type MatchRewardBreakdown } from './economy';
import { createHud } from './hud';
import { createInput } from './input';
import { createMenu } from './menu';
import {
  isPortraitOrientation,
  isTouchDevice,
  onTouchModeChange,
  requestFullscreenAndLandscape,
} from './mobile';
import { createModals } from './modals';
import { generateMapData } from './maps/dataRegistry';
import { createOnboardingController } from './onboarding';
import { createPerfOverlay } from './perfOverlay';
import {
  getPortalConfig,
  notifyGameplayStart,
  notifyGameplayStop,
  notifyHappyTime,
  notifyLoadingFinished,
  notifyLoadingStart,
} from './portalAdapter';
import { createRenderer } from './render';
import {
  addGold,
  getSaveData,
  isMapUnlocked,
  isRoleUnlocked,
  recordMatchStats,
} from './saveService';
import {
  applyMatchConfig,
  computeCameraDistance,
  computePlayerAimDir,
  createSimulation,
  resetSimulation,
  setSimulationMap,
  setUnitRespawnRole,
  stepSimulation,
  triggerPlayerRespawn,
} from './sim';
import type { MapId, MatchConfig, Role } from './types';

const MAX_SUBSTEPS = 4;
const CONTEXT_LOST_RELOAD_DELAY_MS = 3500;

// 2. Helpery lokalne (np. pod CONTEXT_LOST_RELOAD_DELAY_MS):
function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function wrapAngle(a: number): number {
  let out = a % (Math.PI * 2);
  if (out > Math.PI) out -= Math.PI * 2;
  if (out < -Math.PI) out += Math.PI * 2;
  return out;
}

function hideLoadingOverlay() {
  const overlay = document.getElementById('loading-overlay');
  if (!overlay) return;
  overlay.classList.add('is-hidden');
  const removeOverlay = () => overlay.remove();
  overlay.addEventListener('transitionend', removeOverlay, { once: true });
  window.setTimeout(removeOverlay, 450);
}

function showLoadingError(err: unknown) {
  console.error('Failed to initialize game:', err);
  const overlay = document.getElementById('loading-overlay');
  const statusEl = document.getElementById('loading-status');
  const retryBtn = document.getElementById('loading-retry-btn');
  if (overlay) {
    overlay.classList.remove('is-hidden');
    overlay.classList.add('is-error');
  }
  if (statusEl) {
    statusEl.textContent =
      'Could not load 3D engine or physics. Please check WebGL support and reload.';
  }
  retryBtn?.addEventListener('click', () => window.location.reload(), { once: true });
}

function renderVersionBadge() {
  const portalConfig = getPortalConfig();
  const versionEl = document.getElementById('menu-version');
  if (!versionEl) return;
  const label = portalConfig.gameVersion.startsWith('v')
    ? portalConfig.gameVersion
    : `v${portalConfig.gameVersion}`;
  versionEl.textContent = portalConfig.playtestUnlockAll ? `${label} · PLAYTEST` : label;
  versionEl.classList.toggle('is-playtest', portalConfig.playtestUnlockAll);
}

async function start() {
  notifyLoadingStart();
  renderVersionBadge();

  let sim: Awaited<ReturnType<typeof createSimulation>>;
  let render: ReturnType<typeof createRenderer>;
  let handleContextLost: () => void = () => {};
  let handleContextRestored: () => void = () => {};

  const initialSave = getSaveData();
  const initialConfig: MatchConfig = {
    ...DEFAULT_MATCH_CONFIG,
    mapId: isMapUnlocked(initialSave.lastMapId) ? initialSave.lastMapId : 'courtyard',
    playerRole: isRoleUnlocked(initialSave.lastRole) ? initialSave.lastRole : 'knight',
  };

  try {
    const statusEl = document.getElementById('loading-status');
    const map = generateMapData(initialConfig.mapId);
    if (statusEl) statusEl.textContent = 'Loading physics...';
    sim = await createSimulation(initialConfig, map);
    sim.manualPlayerRespawn = true;
    if (statusEl) statusEl.textContent = 'Preparing arena...';
    render = createRenderer(map, {
      onContextLost: () => handleContextLost(),
      onContextRestored: () => handleContextRestored(),
    });
  } catch (err) {
    showLoadingError(err);
    return;
  }

  const onboarding = createOnboardingController();
  const perfOverlay = createPerfOverlay();

  const webglLostOverlay = document.getElementById('webgl-lost-overlay');
  const webglLostStatus = document.getElementById('webgl-lost-status');
  const webglLostReloadBtn = document.getElementById('webgl-lost-reload-btn');
  webglLostReloadBtn?.addEventListener('click', () => window.location.reload());

  let appPhase: 'menu' | 'playing' = 'menu';
  let isPaused = false;
  let wasEnded = false;
  let wasPointerLocked = false;
  let wasPlayerAlive = true;
  let movedOrActedThisMatch = false;
  let contextLost = false;
  let contextLostReloadTimer: number | null = null;
  let matchRunId = 0;
  let activeReward: MatchRewardBreakdown | null = null;
  let rewardDoubled = false;
  let rewardAdBusy = false;
  let menuTime = 0;
  let accumulator = 0;
  let lastTime = performance.now();

  function requestPointerLockSafe() {
    if (isTouchDevice() || contextLost) return;
    try {
      const req = document.body.requestPointerLock() as unknown as Promise<void> | undefined;
      req?.catch?.(() => {});
    } catch {
      // Browser may reject pointer lock without active user gesture
    }
  }

  function exitPointerLockSafe() {
    wasPointerLocked = false;
    if (isTouchDevice()) return;
    if (document.pointerLockElement === document.body) {
      document.exitPointerLock?.();
    }
  }

  function syncMapForConfig(config: MatchConfig) {
    if (config.mapId !== sim.map.id) {
      const nextMap = generateMapData(config.mapId);
      setSimulationMap(sim, nextMap, config);
      render.setMap(nextMap);
    } else {
      applyMatchConfig(sim, config);
    }
  }

  const modals = createModals({
    onUnlocked: (kind, id) => {
      if (kind === 'role') {
        menu.selectUnlockedRole(id as Role);
      } else {
        menu.selectUnlockedMap(id as MapId);
      }
    },
    onSaveReset: () => {
      onboarding.reset();
      if (appPhase === 'menu') {
        syncMapForConfig(menu.getConfig());
      }
    },
  });

  function openSettingsSafe() {
    if (isAdInProgress()) return;
    if (appPhase === 'playing' && sim.matchPhase === 'playing') {
      pauseGameplay();
    }
    exitPointerLockSafe();
    modals.openSettings();
  }

  const menu = createMenu({
    onConfigChange: (config) => {
      syncMapForConfig(config);
    },
    onPlay: (config) => {
      startMatch(config);
    },
    onOpenSettings: openSettingsSafe,
    onOpenCredits: () => {
      if (isAdInProgress()) return;
      exitPointerLockSafe();
      modals.openCredits();
    },
    onRequestUnlock: (req) => {
      if (isAdInProgress()) return;
      exitPointerLockSafe();
      modals.openUnlock(req);
    },
    isModalOpen: () => modals.isOpen(),
  });

  const isRespawningNow = () =>
    appPhase === 'playing' &&
    !isPaused &&
    !modals.isOpen() &&
    !isAdInProgress() &&
    !contextLost &&
    sim.matchPhase === 'playing' &&
    !sim.player.alive;

  const canPlayNow = () =>
    appPhase === 'playing' &&
    !isPaused &&
    !modals.isOpen() &&
    !isAdInProgress() &&
    !contextLost &&
    sim.matchPhase === 'playing' &&
    sim.player.alive;

  const input = createInput({
    isMenu: () => appPhase === 'menu',
    canPlay: canPlayNow,
    isRespawning: isRespawningNow,
    canRespawnNow: () => isRespawningNow() && sim.player.respawnTimer <= 0,
    isModalOpen: () => modals.isOpen(),
    isEnded: () => appPhase === 'playing' && sim.matchPhase === 'ended',
    onTogglePause: () => {
      if (isAdInProgress() || modals.isOpen()) return;
      if (isPaused) {
        resumeGameplay();
      } else {
        pauseGameplay();
      }
    },
    onSelectRespawnRole: (role) => {
      if (!isRoleUnlocked(role)) return;
      setUnitRespawnRole(sim, sim.player, role);
    },
    onRespawn: () => {
      if (!isRespawningNow()) return;
      if (triggerPlayerRespawn(sim)) {
        wasPlayerAlive = true;
        input.clearActiveInputs();
        requestPointerLockSafe();
      }
    },
    onRestart: () => restartMatch(),
  });

  function pauseGameplay() {
    if (appPhase !== 'playing' || sim.matchPhase !== 'playing' || isPaused) return;
    isPaused = true;
    accumulator = 0;
    input.clearActiveInputs();
    exitPointerLockSafe();
    notifyGameplayStop();
  }

  function resumeGameplay() {
    if (isAdInProgress() || modals.isOpen() || contextLost) return;
    if (isTouchDevice() && isPortraitOrientation()) return;
    render.unlockAudio();
    isPaused = false;
    accumulator = 0;
    lastTime = performance.now();
    input.clearActiveInputs();
    if (isTouchDevice()) {
      void requestFullscreenAndLandscape();
    }
    if (sim.player.alive) {
      requestPointerLockSafe();
    }
    notifyGameplayStart();
  }

  setAdHooks({
    onBeforeAd: () => {
      pauseGameplay();
      input.clearActiveInputs();
      render.setAdMuted(true);
    },
    onAfterAd: () => {
      render.setAdMuted(false);
      lastTime = performance.now();
      accumulator = 0;
    },
  });

  const hud = createHud({
    onRestart: () => restartMatch(),
    onResume: () => resumeGameplay(),
    onReturnToMenu: () => returnToMenu(),
    onOpenSettings: openSettingsSafe,
    onSelectRespawnRole: (role) => {
      if (!isRoleUnlocked(role)) return;
      setUnitRespawnRole(sim, sim.player, role);
    },
    onRespawn: () => {
      if (!isRespawningNow()) return;
      if (triggerPlayerRespawn(sim)) {
        wasPlayerAlive = true;
        input.clearActiveInputs();
        requestPointerLockSafe();
      }
    },
    onClaimDoubleGold: async () => {
      if (!activeReward || rewardDoubled || rewardAdBusy || isAdInProgress()) return;
      const runId = matchRunId;
      const reward = activeReward;
      rewardAdBusy = true;
      render.setAdMuted(true);
      hud.setMatchReward?.(reward, { doubled: false, adBusy: true });

      try {
        const result = await showRewardedAd('double_match_reward');
        if (runId !== matchRunId) return;

        if (result === 'rewarded') {
          addGold(reward.total);
          rewardDoubled = true;
          hud.setMatchReward?.(reward, { doubled: true });
        } else {
          const msg =
            result === 'unavailable'
              ? 'Ad unavailable right now.'
              : result === 'skipped'
                ? 'Watch the full ad to double gold.'
                : 'Could not play ad. Please try again.';
          hud.setMatchReward?.(reward, { doubled: false, adError: msg });
        }
      } finally {
        rewardAdBusy = false;
        render.setAdMuted(false);
        lastTime = performance.now();
        accumulator = 0;
      }
    },
  });

  handleContextLost = () => {
    contextLost = true;
    pauseGameplay();
    render.setBackgroundMuted(true);

    if (webglLostOverlay) {
      webglLostOverlay.style.display = 'flex';
    }
    if (webglLostStatus) {
      webglLostStatus.textContent = 'Graphics context lost — restoring...';
    }
    if (webglLostReloadBtn) {
      webglLostReloadBtn.style.display = 'none';
    }
    if (contextLostReloadTimer !== null) {
      window.clearTimeout(contextLostReloadTimer);
    }
    contextLostReloadTimer = window.setTimeout(() => {
      if (contextLost && webglLostReloadBtn) {
        if (webglLostStatus) {
          webglLostStatus.textContent = 'Could not restore graphics automatically.';
        }
        webglLostReloadBtn.style.display = 'inline-flex';
      }
    }, CONTEXT_LOST_RELOAD_DELAY_MS);
  };

  handleContextRestored = () => {
    contextLost = false;
    if (contextLostReloadTimer !== null) {
      window.clearTimeout(contextLostReloadTimer);
      contextLostReloadTimer = null;
    }
    if (webglLostOverlay) {
      webglLostOverlay.style.display = 'none';
    }
    if (document.visibilityState !== 'hidden') {
      render.setBackgroundMuted(false);
    }
    // Zostawiamy grę w pauzie po odzyskaniu kontekstu
    lastTime = performance.now();
    accumulator = 0;
  };

  function syncOrientationState() {
    const portraitBlocked = isTouchDevice() && isPortraitOrientation();
    document.body.classList.toggle('is-portrait-blocked', portraitBlocked);
    if (portraitBlocked) {
      pauseGameplay();
    }
  }

  window.addEventListener('resize', syncOrientationState);
  window.addEventListener('orientationchange', syncOrientationState);
  window.visualViewport?.addEventListener('resize', syncOrientationState);

  document.addEventListener('pointerlockchange', () => {
    if (document.pointerLockElement === document.body) {
      wasPointerLocked = true;
      return;
    }
    if (!wasPointerLocked) return;
    wasPointerLocked = false;
    input.clearActiveInputs();
    if (
      !isTouchDevice() &&
      appPhase === 'playing' &&
      !isPaused &&
      sim.matchPhase === 'playing' &&
      sim.player.alive &&
      !modals.isOpen() &&
      !isAdInProgress()
    ) {
      pauseGameplay();
    }
  });

  document.addEventListener('pointerlockerror', () => {
    wasPointerLocked = false;
  });

  window.addEventListener('blur', () => {
    if (
      appPhase === 'playing' &&
      !isPaused &&
      sim.matchPhase === 'playing' &&
      !isAdInProgress()
    ) {
      pauseGameplay();
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      render.setBackgroundMuted(true);
      pauseGameplay();
    } else if (!contextLost) {
      render.setBackgroundMuted(false);
    }
  });

  window.addEventListener('pagehide', () => {
    render.setBackgroundMuted(true);
    pauseGameplay();
  });

  window.addEventListener('pageshow', () => {
    if (!contextLost && document.visibilityState !== 'hidden') {
      render.setBackgroundMuted(false);
    }
  });

  onTouchModeChange((touch) => {
    if (touch) {
      exitPointerLockSafe();
    }
    syncOrientationState();
  });

  syncOrientationState();

  function beginMatchState() {
    matchRunId++;
    activeReward = null;
    rewardDoubled = false;
    rewardAdBusy = false;
    appPhase = 'playing';
    isPaused = false;
    wasEnded = false;
    wasPlayerAlive = true;
    movedOrActedThisMatch = false;
    accumulator = 0;
    lastTime = performance.now();
    input.resetView();
    hud.reset();
    onboarding.onMatchStart();
    syncOrientationState();
    if (!isPaused) {
      requestPointerLockSafe();
      notifyGameplayStart();
    }
  }

  function startMatch(config: MatchConfig) {
    if (isAdInProgress()) return;
    modals.closeAll();
    render.unlockAudio();
    if (isTouchDevice()) {
      void requestFullscreenAndLandscape();
    }
    syncMapForConfig(config);
    menu.hide();
    beginMatchState();
  }

  function restartMatch() {
    if (isAdInProgress()) return;
    modals.closeAll();
    render.unlockAudio();
    if (isTouchDevice()) {
      void requestFullscreenAndLandscape();
    }
    resetSimulation(sim);
    beginMatchState();
  }

  function returnToMenu() {
    if (isAdInProgress()) return;
    matchRunId++;
    activeReward = null;
    rewardDoubled = false;
    rewardAdBusy = false;
    modals.closeAll();
    exitPointerLockSafe();
    appPhase = 'menu';
    isPaused = false;
    wasEnded = false;
    wasPlayerAlive = true;
    movedOrActedThisMatch = false;
    accumulator = 0;
    input.resetView();
    hud.reset();
    onboarding.onReturnToMenu();
    notifyGameplayStop();
    syncMapForConfig(menu.getConfig());
    menu.show();
  }

  const getCamDist = (
    target: { x: number; y: number; z: number },
    dir: { x: number; y: number; z: number },
    maxDist: number
  ) => computeCameraDistance(sim, target, dir, maxDist);

  render.sync(sim, input.yaw, input.pitch, getCamDist, true, 0);
  render.draw();
  hud.update(sim, true, isPaused, false, [], 0);
  notifyLoadingFinished();
  hideLoadingOverlay();

  function gameLoop(now: number) {
    const rawFrameMs = now - lastTime;
    const frameTime = Math.min(rawFrameMs / 1000, MAX_FRAME_TIME);
    lastTime = now;

    let simMs = 0;
    let renderMs = 0;

    if (appPhase === 'menu') {
      menuTime += frameTime;
    } else if (!isPaused && !isAdInProgress() && !contextLost && sim.matchPhase === 'playing') {
      const simStart = performance.now();
      accumulator += frameTime;
      let steps = 0;

      while (accumulator >= FIXED_STEP && steps < MAX_SUBSTEPS) {
        input.updateCameraKeys(FIXED_STEP);

        const ballistaBefore =
          sim.player.alive && sim.player.occupiedBallistaId !== null
            ? sim.ballistas.find((b) => b.id === sim.player.occupiedBallistaId) ?? null
            : null;

        let aimYaw = input.yaw;
        let aim: { x: number; y: number; z: number };

        if (ballistaBefore) {
          const yawDiff = clamp(
            wrapAngle(input.yaw - ballistaBefore.baseYaw),
            -ballistaBefore.yawHalfArc,
            ballistaBefore.yawHalfArc
          );
          aimYaw = ballistaBefore.baseYaw + yawDiff;
          // input.pitch ma znak odwrotny (+ = w dół) niż BallistaState.pitch (+ = w górę)
          const aimPitch = clamp(
            ballistaBefore.pitch - input.pitch,
            BALLISTA_ELEV_MIN,
            BALLISTA_ELEV_MAX
          );
          const cosP = Math.cos(aimPitch);
          aim = {
            x: -Math.sin(aimYaw) * cosP,
            y: Math.sin(aimPitch),
            z: -Math.cos(aimYaw) * cosP,
          };
        } else {
          aim = computePlayerAimDir(sim, render.getCameraPose());
        }

        const moveX = input.moveX();
        const moveZ = input.moveZ();
        const attacking = input.isAttacking();
        const special = input.isSpecialPressed();
        const interact = input.isInteractPressed();
        if (
          sim.player.alive &&
          (Math.abs(moveX) > 0.1 || Math.abs(moveZ) > 0.1 || attacking || special || interact)
        ) {
          movedOrActedThisMatch = true;
        }

        const wasHitStop = sim.hitStopTimer > 0;

        stepSimulation(
          sim,
          {
            moveX,
            moveZ,
            jump: input.jump(),
            aimYaw,
            aimDirX: aim.x,
            aimDirY: aim.y,
            aimDirZ: aim.z,
            attack: attacking,
            block: input.isBlocking(),
            special,
            interact,
          },
          FIXED_STEP
        );

        if (!wasHitStop) {
          input.consumeActionBuffers();

          const ballistaAfter =
            sim.player.alive && sim.player.occupiedBallistaId !== null
              ? sim.ballistas.find((b) => b.id === sim.player.occupiedBallistaId) ?? null
              : null;

          if (ballistaAfter) {
            input.yaw = ballistaAfter.yaw;
            input.pitch = 0;
          } else if (ballistaBefore) {
            input.yaw = ballistaBefore.yaw;
            input.pitch = clamp(-ballistaBefore.pitch, PITCH_MIN, PITCH_MAX);
          }
        }

        accumulator -= FIXED_STEP;
        steps++;
      }

      if (steps === MAX_SUBSTEPS && accumulator >= FIXED_STEP) {
        accumulator = 0;
      }
      simMs = performance.now() - simStart;
    }

    if (appPhase === 'playing' && sim.matchPhase === 'playing') {
      if (wasPlayerAlive && !sim.player.alive) {
        wasPlayerAlive = false;
        input.clearActiveInputs();
        exitPointerLockSafe();
        onboarding.onPlayerDeath();
      } else if (!wasPlayerAlive && sim.player.alive) {
        wasPlayerAlive = true;
      }
    }

    const onboardingActive =
      appPhase === 'playing' &&
      !isPaused &&
      !modals.isOpen() &&
      !isAdInProgress() &&
      !contextLost &&
      !(isTouchDevice() && isPortraitOrientation()) &&
      sim.matchPhase === 'playing';
    onboarding.update(frameTime, {
      active: onboardingActive,
      movedOrActed: movedOrActedThisMatch,
    });

    if (appPhase === 'playing' && sim.matchPhase === 'ended' && !wasEnded) {
      wasEnded = true;
      accumulator = 0;
      input.clearActiveInputs();
      exitPointerLockSafe();
      notifyGameplayStop();

      const reward = computeMatchReward(sim);
      activeReward = reward;
      rewardDoubled = false;
      addGold(reward.total);
      recordMatchStats({
        won: reward.won,
        kills: sim.player.kills,
        flags: sim.player.flags,
      });
      hud.setMatchReward?.(reward, { doubled: false });

      if (sim.winner === 'blue') {
        notifyHappyTime();
      }
    }

    const inMenu = appPhase === 'menu';
    const renderStart = performance.now();
    if (!contextLost) {
      render.sync(sim, input.yaw, input.pitch, getCamDist, inMenu, menuTime);
      render.draw();
    }
    renderMs = performance.now() - renderStart;

    hud.update(
      sim,
      inMenu,
      isPaused,
      input.isScoreboardOpen(),
      inMenu || contextLost ? [] : render.getScreenMarkers(sim),
      now
    );

    if (perfOverlay.enabled) {
      const info = render.getRenderInfo();
      let aliveUnits = 0;
      for (const u of sim.units) {
        if (u.alive) aliveUnits++;
      }
      perfOverlay.record({
        frameMs: rawFrameMs,
        simMs,
        renderMs,
        drawCalls: info.calls,
        triangles: info.triangles,
        aliveUnits,
        totalUnits: sim.units.length,
        projectiles: sim.projectiles.length,
      });
    }

    requestAnimationFrame(gameLoop);
  }

  requestAnimationFrame(gameLoop);
}

void start();