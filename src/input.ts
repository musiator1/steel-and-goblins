import { PITCH_MAX, PITCH_MIN, PITCH_SPEED, TURN_SPEED } from './config';
import type { Role } from './types';

export interface InputController {
  yaw: number;
  pitch: number;
  moveX: () => number;
  moveZ: () => number;
  jump: () => boolean;
  isAttacking: () => boolean;
  isBlocking: () => boolean;
  isSpecialPressed: () => boolean;
  isScoreboardOpen: () => boolean;
  consumeActionBuffers: () => void;
  updateCameraKeys: (dt: number) => void;
  resetView: () => void;
}

export function createInput(callbacks: {
  isMenu: () => boolean;
  canPlay: () => boolean;
  isEnded: () => boolean;
  onTogglePause: () => void;
  onSwitchRole: (role: Role) => void;
  onRestart: () => void;
}): InputController {
  const keys = new Set<string>();
  let mouseAttack = false;
  let mouseBlock = false;
  let attackBuffer = false;
  let specialBuffer = false;
  let scoreboardOpen = false;

  const input: InputController = {
    yaw: 0,
    pitch: 0.25,
    moveX: () => (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0),
    moveZ: () => (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0),
    jump: () => keys.has('Space'),
    isAttacking: () => mouseAttack || attackBuffer || keys.has('KeyF') || keys.has('KeyJ'),
    isBlocking: () =>
      mouseBlock || keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('KeyK'),
    isSpecialPressed: () => specialBuffer || keys.has('KeyQ') || keys.has('KeyE'),
    isScoreboardOpen: () => scoreboardOpen,
    consumeActionBuffers: () => {
      attackBuffer = false;
      specialBuffer = false;
    },
    updateCameraKeys: (dt: number) => {
      if (keys.has('ArrowLeft')) input.yaw += TURN_SPEED * dt;
      if (keys.has('ArrowRight')) input.yaw -= TURN_SPEED * dt;
      if (keys.has('ArrowUp')) input.pitch = Math.max(PITCH_MIN, input.pitch - PITCH_SPEED * dt);
      if (keys.has('ArrowDown')) input.pitch = Math.min(PITCH_MAX, input.pitch + PITCH_SPEED * dt);
    },
    resetView: () => {
      input.yaw = 0;
      input.pitch = 0.25;
      mouseAttack = false;
      mouseBlock = false;
      attackBuffer = false;
      specialBuffer = false;
      scoreboardOpen = false;
      keys.clear();
    },
  };

  window.addEventListener('keydown', (e) => {
    if (callbacks.isMenu()) return;

    if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
      e.preventDefault();
    }
    if (e.code === 'Tab') {
      scoreboardOpen = true;
      return;
    }
    if (e.code === 'KeyR' && !e.repeat && callbacks.isEnded()) {
      callbacks.onRestart();
      return;
    }
    if (e.code === 'KeyP' && !e.repeat && !callbacks.isEnded()) {
      callbacks.onTogglePause();
      return;
    }
    if (callbacks.canPlay()) {
      if (e.code === 'Digit1') callbacks.onSwitchRole('knight');
      if (e.code === 'Digit2') callbacks.onSwitchRole('spearman');
      if (e.code === 'Digit3') callbacks.onSwitchRole('archer');
      if (e.code === 'Digit4') callbacks.onSwitchRole('mage');
      if (e.code === 'KeyF' || e.code === 'KeyJ') attackBuffer = true;
      if ((e.code === 'KeyQ' || e.code === 'KeyE') && !e.repeat) specialBuffer = true;
    }
    keys.add(e.code);
  });

  window.addEventListener('keyup', (e) => {
    if (e.code === 'Tab') {
      scoreboardOpen = false;
      return;
    }
    keys.delete(e.code);
  });

  window.addEventListener('blur', () => {
    keys.clear();
    mouseAttack = false;
    mouseBlock = false;
    attackBuffer = false;
    specialBuffer = false;
    scoreboardOpen = false;
  });

  window.addEventListener('contextmenu', (e) => e.preventDefault());

  document.addEventListener('mousemove', (e) => {
    if (document.pointerLockElement !== document.body || !callbacks.canPlay()) return;
    input.yaw -= e.movementX * 0.0025;
    input.pitch = Math.max(PITCH_MIN, Math.min(PITCH_MAX, input.pitch + e.movementY * 0.0025));
  });

  window.addEventListener('mousedown', (e) => {
    if (callbacks.isMenu() || callbacks.isEnded()) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('button')) return;

    if (document.pointerLockElement !== document.body) {
      if (e.button === 0 && callbacks.canPlay()) {
        try {
          const req = document.body.requestPointerLock() as unknown as Promise<void> | undefined;
          req?.catch?.(() => {});
        } catch {
          // Browser may reject pointer lock without active user gesture
        }
      }
      return;
    }

    if (!callbacks.canPlay()) return;
    if (e.button === 0) {
      mouseAttack = true;
      attackBuffer = true;
    } else if (e.button === 2) {
      mouseBlock = true;
    }
  });

  window.addEventListener('mouseup', (e) => {
    if (e.button === 0) mouseAttack = false;
    if (e.button === 2) mouseBlock = false;
  });

  document.addEventListener('pointerlockchange', () => {
    if (document.pointerLockElement !== document.body) {
      mouseAttack = false;
      mouseBlock = false;
      attackBuffer = false;
      specialBuffer = false;
    }
  });

  return input;
}