import './style.css';
import { DEFAULT_MATCH_CONFIG, FIXED_STEP, MAX_FRAME_TIME } from './config';
import { createHud } from './hud';
import { createInput } from './input';
import { createMenu } from './menu';
import { generateMapData } from './maps/dataRegistry';
import { createRenderer } from './render';
import {
  applyMatchConfig,
  computeCameraDistance,
  computePlayerAimDir,
  createSimulation,
  resetSimulation,
  setSimulationMap,
  stepSimulation,
  switchUnitRole,
} from './sim';
import type { MatchConfig } from './types';

function requestPointerLockSafe() {
  try {
    const req = document.body.requestPointerLock() as unknown as Promise<void> | undefined;
    req?.catch?.(() => {});
  } catch {
    // Browser may reject pointer lock without active user gesture
  }
}

function exitPointerLockSafe() {
  if (document.pointerLockElement === document.body) {
    document.exitPointerLock?.();
  }
}

async function start() {
  const map = generateMapData(DEFAULT_MATCH_CONFIG.mapId);
  const sim = await createSimulation(DEFAULT_MATCH_CONFIG, map);
  const render = createRenderer(map);

  let appPhase: 'menu' | 'playing' = 'menu';
  let isPaused = false;
  let wasEnded = false;
  let menuTime = 0;

  function syncMapForConfig(config: MatchConfig) {
    if (config.mapId !== sim.map.id) {
      const nextMap = generateMapData(config.mapId);
      setSimulationMap(sim, nextMap, config);
      render.setMap(nextMap);
    } else {
      applyMatchConfig(sim, config);
    }
  }

  const menu = createMenu({
    onConfigChange: (config) => {
      syncMapForConfig(config);
    },
    onPlay: (config) => {
      startMatch(config);
    },
  });

  const hud = createHud({
    onRestart: () => restartMatch(),
    onResume: () => {
      isPaused = false;
      requestPointerLockSafe();
    },
    onReturnToMenu: () => returnToMenu(),
  });

  const input = createInput({
    isMenu: () => appPhase === 'menu',
    canPlay: () => appPhase === 'playing' && !isPaused && sim.matchPhase === 'playing',
    isEnded: () => appPhase === 'playing' && sim.matchPhase === 'ended',
    onTogglePause: () => {
      isPaused = !isPaused;
      if (isPaused) {
        exitPointerLockSafe();
      } else {
        requestPointerLockSafe();
      }
    },
    onSwitchRole: (role) => {
      switchUnitRole(sim, sim.player, role);
    },
    onRestart: () => restartMatch(),
  });

  function startMatch(config: MatchConfig) {
    syncMapForConfig(config);
    input.resetView();
    hud.reset();
    menu.hide();
    appPhase = 'playing';
    isPaused = false;
    wasEnded = false;
    requestPointerLockSafe();
  }

  function restartMatch() {
    resetSimulation(sim);
    input.resetView();
    hud.reset();
    appPhase = 'playing';
    isPaused = false;
    wasEnded = false;
    requestPointerLockSafe();
  }

  function returnToMenu() {
    exitPointerLockSafe();
    appPhase = 'menu';
    isPaused = false;
    wasEnded = false;
    input.resetView();
    hud.reset();
    syncMapForConfig(menu.getConfig());
    menu.show();
  }

  const getCamDist = (
    target: { x: number; y: number; z: number },
    dir: { x: number; y: number; z: number },
    maxDist: number
  ) => computeCameraDistance(sim, target, dir, maxDist);

  render.sync(sim, input.yaw, input.pitch, getCamDist, true, 0);
  hud.update(sim, true, isPaused, false, [], 0);

  let accumulator = 0;
  let lastTime = performance.now();

  function gameLoop(now: number) {
    const frameTime = Math.min((now - lastTime) / 1000, MAX_FRAME_TIME);
    lastTime = now;

    if (appPhase === 'menu') {
      menuTime += frameTime;
    } else if (!isPaused && sim.matchPhase === 'playing') {
      accumulator += frameTime;
      while (accumulator >= FIXED_STEP) {
        input.updateCameraKeys(FIXED_STEP);
        const aim = computePlayerAimDir(sim, render.getCameraPose());

        stepSimulation(
          sim,
          {
            moveX: input.moveX(),
            moveZ: input.moveZ(),
            jump: input.jump(),
            aimYaw: input.yaw,
            aimDirX: aim.x,
            aimDirY: aim.y,
            aimDirZ: aim.z,
            attack: input.isAttacking(),
            block: input.isBlocking(),
            special: input.isSpecialPressed(),
          },
          FIXED_STEP
        );

        input.consumeActionBuffers();
        accumulator -= FIXED_STEP;
      }
    }

    if (appPhase === 'playing' && sim.matchPhase === 'ended' && !wasEnded) {
      wasEnded = true;
      exitPointerLockSafe();
    }

    const inMenu = appPhase === 'menu';
    render.sync(sim, input.yaw, input.pitch, getCamDist, inMenu, menuTime);
    render.draw();
    hud.update(
      sim,
      inMenu,
      isPaused,
      input.isScoreboardOpen(),
      inMenu ? [] : render.getScreenMarkers(sim),
      now
    );
    requestAnimationFrame(gameLoop);
  }

  requestAnimationFrame(gameLoop);
}

start();