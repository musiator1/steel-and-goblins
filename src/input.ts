import { PITCH_MAX, PITCH_MIN, PITCH_SPEED, TURN_SPEED } from './config';
import { isTouchDevice } from './mobile';
import { getSaveData, subscribeSave } from './saveService';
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
  isInteractPressed: () => boolean;
  isScoreboardOpen: () => boolean;
  consumeActionBuffers: () => void;
  updateCameraKeys: (dt: number) => void;
  clearActiveInputs: () => void;
  resetView: () => void;
}

const JOYSTICK_MAX_RADIUS = 48;
const JOYSTICK_DEADZONE = 0.14;
const BASE_MOUSE_LOOK_SENS = 0.0025;
const TOUCH_LOOK_SENS = 0.0052;
const TOUCH_LOOK_MAX_DELTA = 80;
const BUTTON_AIM_DRAG_THRESHOLD = 6;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function capturePointerSafe(el: Element, pointerId: number) {
  try {
    el.setPointerCapture(pointerId);
  } catch {
    // Pointer mógł zostać zakończony przed przechwyceniem
  }
}

function releasePointerSafe(el: Element, pointerId: number) {
  try {
    if (el.hasPointerCapture?.(pointerId)) {
      el.releasePointerCapture(pointerId);
    }
  } catch {
    // ignore
  }
}

function isFormTarget(target: EventTarget | null): boolean {
  const tag = (target as HTMLElement | null)?.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

export function createInput(callbacks: {
  isMenu: () => boolean;
  canPlay: () => boolean;
  isRespawning: () => boolean;
  canRespawnNow: () => boolean;
  isModalOpen: () => boolean;
  isEnded: () => boolean;
  onTogglePause: () => void;
  onSelectRespawnRole: (role: Role) => void;
  onRespawn: () => void;
  onRestart: () => void;
}): InputController {
  const keys = new Set<string>();
  let mouseAttack = false;
  let mouseBlock = false;
  let touchAttack = false;
  let touchBlock = false;
  let touchJump = false;
  let touchSpecial = false;

  let attackBuffer = false;
  let jumpBuffer = false;
  let specialBuffer = false;
  let interactBuffer = false;
  let scoreboardOpen = false;

  const initialSettings = getSaveData().settings;
  let mouseSensMult = initialSettings.mouseSensitivity;
  let touchSensMult = initialSettings.touchSensitivity;

  subscribeSave((snapshot) => {
    mouseSensMult = snapshot.settings.mouseSensitivity;
    touchSensMult = snapshot.settings.touchSensitivity;
  });

  // Stan wirtualnego joysticka
  let movePointerId: number | null = null;
  let joyOriginX = 0;
  let joyOriginY = 0;
  let joyX = 0;
  let joyZ = 0;

  // Stan strefy obrotu kamery
  let lookPointerId: number | null = null;
  let lastLookX = 0;
  let lastLookY = 0;

  const moveZone = document.getElementById('touch-move-zone');
  const joyBase = document.getElementById('joystick-base');
  const joyThumb = document.getElementById('joystick-thumb');
  const lookZone = document.getElementById('touch-look-zone');

  const btnAttack = document.getElementById('btn-attack');
  const btnBlock = document.getElementById('btn-block');
  const btnJump = document.getElementById('btn-jump');
  const btnSpecial = document.getElementById('btn-special');
  const btnInteract = document.getElementById('btn-interact');

  const btnPauseTouch = document.getElementById('btn-pause-touch');
  const btnScoresTouch = document.getElementById('btn-scores-touch');
  const scoreboardEl = document.getElementById('scoreboard');

  const buttonResets: Array<() => void> = [];

  function resetJoystick() {
    if (movePointerId !== null && moveZone) {
      releasePointerSafe(moveZone, movePointerId);
    }
    movePointerId = null;
    joyX = 0;
    joyZ = 0;
    if (joyBase) {
      joyBase.classList.remove('active');
      joyBase.style.left = '';
      joyBase.style.top = '';
    }
    if (joyThumb) {
      joyThumb.style.transform = '';
    }
  }

  function resetLook() {
    if (lookPointerId !== null && lookZone) {
      releasePointerSafe(lookZone, lookPointerId);
    }
    lookPointerId = null;
  }

  function applyLookDelta(rawDx: number, rawDy: number) {
    const dx = clamp(rawDx, -TOUCH_LOOK_MAX_DELTA, TOUCH_LOOK_MAX_DELTA);
    const dy = clamp(rawDy, -TOUCH_LOOK_MAX_DELTA, TOUCH_LOOK_MAX_DELTA);
    const speed = Math.hypot(dx, dy);
    const accel = 1 + Math.min(0.85, Math.max(0, speed - 6) * 0.035);
    const sens = TOUCH_LOOK_SENS * touchSensMult * accel;

    input.yaw -= dx * sens;
    input.pitch = clamp(input.pitch + dy * sens * 0.85, PITCH_MIN, PITCH_MAX);
  }

  function clearActiveInputs() {
    keys.clear();
    mouseAttack = false;
    mouseBlock = false;
    touchAttack = false;
    touchBlock = false;
    touchJump = false;
    touchSpecial = false;
    attackBuffer = false;
    jumpBuffer = false;
    specialBuffer = false;
    interactBuffer = false;
    scoreboardOpen = false;
    resetJoystick();
    resetLook();
    for (const resetBtn of buttonResets) resetBtn();
  }

  const input: InputController = {
    yaw: 0,
    pitch: 0.25,
    moveX: () => {
      const kb = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
      return clamp(kb + joyX, -1, 1);
    },
    moveZ: () => {
      const kb = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0);
      return clamp(kb + joyZ, -1, 1);
    },
    jump: () => keys.has('Space') || touchJump || jumpBuffer,
    isAttacking: () =>
      mouseAttack || touchAttack || attackBuffer || keys.has('KeyF') || keys.has('KeyJ'),
    isBlocking: () =>
      mouseBlock || touchBlock || keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('KeyK'),
    isSpecialPressed: () => specialBuffer || touchSpecial || keys.has('KeyQ'),
    isInteractPressed: () => interactBuffer, // wyłącznie impuls pojedynczej klatki
    isScoreboardOpen: () => scoreboardOpen,
    consumeActionBuffers: () => {
      attackBuffer = false;
      jumpBuffer = false;
      specialBuffer = false;
      interactBuffer = false;
    },
    updateCameraKeys: (dt: number) => {
      if (keys.has('ArrowLeft')) input.yaw += TURN_SPEED * dt;
      if (keys.has('ArrowRight')) input.yaw -= TURN_SPEED * dt;
      if (keys.has('ArrowUp')) input.pitch = Math.max(PITCH_MIN, input.pitch - PITCH_SPEED * dt);
      if (keys.has('ArrowDown')) input.pitch = Math.min(PITCH_MAX, input.pitch + PITCH_SPEED * dt);
    },
    clearActiveInputs,
    resetView: () => {
      input.yaw = 0;
      input.pitch = 0.25;
      clearActiveInputs();
    },
  };

  // --- Pływający joystick (lewy kciuk) ---
  if (moveZone && joyBase && joyThumb) {
    moveZone.addEventListener(
      'pointerdown',
      (e: PointerEvent) => {
        if (!callbacks.canPlay()) return;
        if (e.pointerType !== 'touch' && !isTouchDevice()) return;
        if (movePointerId !== null) return;

        e.preventDefault();
        e.stopPropagation();

        movePointerId = e.pointerId;
        joyOriginX = e.clientX;
        joyOriginY = e.clientY;
        joyX = 0;
        joyZ = 0;

        const rect = moveZone.getBoundingClientRect();
        joyBase.style.left = `${e.clientX - rect.left}px`;
        joyBase.style.top = `${e.clientY - rect.top}px`;
        joyBase.classList.add('active');
        joyThumb.style.transform = 'translate3d(0, 0, 0)';

        capturePointerSafe(moveZone, e.pointerId);
      },
      { passive: false }
    );

    moveZone.addEventListener(
      'pointermove',
      (e: PointerEvent) => {
        if (e.pointerId !== movePointerId) return;
        e.preventDefault();

        const dx = e.clientX - joyOriginX;
        const dy = e.clientY - joyOriginY;
        const dist = Math.hypot(dx, dy);

        const visualDist = Math.min(dist, JOYSTICK_MAX_RADIUS);
        const nx = dist > 0.001 ? dx / dist : 0;
        const ny = dist > 0.001 ? dy / dist : 0;

        joyThumb.style.transform = `translate3d(${nx * visualDist}px, ${ny * visualDist}px, 0)`;

        const rawMag = Math.min(1, dist / JOYSTICK_MAX_RADIUS);
        if (rawMag < JOYSTICK_DEADZONE) {
          joyX = 0;
          joyZ = 0;
        } else {
          const mag = (rawMag - JOYSTICK_DEADZONE) / (1 - JOYSTICK_DEADZONE);
          joyX = nx * mag;
          joyZ = -ny * mag;
        }
      },
      { passive: false }
    );

    const endMove = (e: PointerEvent) => {
      if (e.pointerId !== movePointerId) return;
      resetJoystick();
    };
    moveZone.addEventListener('pointerup', endMove);
    moveZone.addEventListener('pointercancel', endMove);
    moveZone.addEventListener('lostpointercapture', endMove);
  }

  // --- Strefa obrotu kamery (prawy kciuk) ---
  if (lookZone) {
    lookZone.addEventListener(
      'pointerdown',
      (e: PointerEvent) => {
        if (!callbacks.canPlay()) return;
        if (e.pointerType !== 'touch' && !isTouchDevice()) return;
        if (lookPointerId !== null) return;

        e.preventDefault();
        e.stopPropagation();

        lookPointerId = e.pointerId;
        lastLookX = e.clientX;
        lastLookY = e.clientY;
        capturePointerSafe(lookZone, e.pointerId);
      },
      { passive: false }
    );

    lookZone.addEventListener(
      'pointermove',
      (e: PointerEvent) => {
        if (e.pointerId !== lookPointerId) return;
        e.preventDefault();
        if (!callbacks.canPlay()) {
          resetLook();
          return;
        }
        applyLookDelta(e.clientX - lastLookX, e.clientY - lastLookY);
        lastLookX = e.clientX;
        lastLookY = e.clientY;
      },
      { passive: false }
    );

    const endLook = (e: PointerEvent) => {
      if (e.pointerId !== lookPointerId) return;
      resetLook();
    };
    lookZone.addEventListener('pointerup', endLook);
    lookZone.addEventListener('pointercancel', endLook);
    lookZone.addEventListener('lostpointercapture', endLook);
  }

  // --- Przyciski akcji ---
  function bindHoldButton(
    el: HTMLElement | null,
    opts: {
      onDown: () => void;
      onUp: () => void;
      allowAimDrag?: boolean;
    }
  ) {
    if (!el) return;
    let activePointerId: number | null = null;
    let dragStartX = 0;
    let dragStartY = 0;
    let lastDragX = 0;
    let lastDragY = 0;
    let draggingAim = false;

    const release = () => {
      if (activePointerId !== null) {
        releasePointerSafe(el, activePointerId);
      }
      activePointerId = null;
      draggingAim = false;
      el.classList.remove('is-pressed');
      opts.onUp();
    };
    buttonResets.push(release);

    el.addEventListener(
      'pointerdown',
      (e: PointerEvent) => {
        if (!callbacks.canPlay()) return;
        if (activePointerId !== null) return;
        e.preventDefault();
        e.stopPropagation();

        activePointerId = e.pointerId;
        dragStartX = e.clientX;
        dragStartY = e.clientY;
        lastDragX = e.clientX;
        lastDragY = e.clientY;
        draggingAim = false;

        el.classList.add('is-pressed');
        capturePointerSafe(el, e.pointerId);
        opts.onDown();
      },
      { passive: false }
    );

    if (opts.allowAimDrag) {
      el.addEventListener(
        'pointermove',
        (e: PointerEvent) => {
          if (e.pointerId !== activePointerId) return;
          e.preventDefault();
          if (!callbacks.canPlay()) return;

          if (
            !draggingAim &&
            Math.hypot(e.clientX - dragStartX, e.clientY - dragStartY) > BUTTON_AIM_DRAG_THRESHOLD
          ) {
            draggingAim = true;
            lastDragX = e.clientX;
            lastDragY = e.clientY;
            return;
          }
          if (draggingAim) {
            applyLookDelta(e.clientX - lastDragX, e.clientY - lastDragY);
            lastDragX = e.clientX;
            lastDragY = e.clientY;
          }
        },
        { passive: false }
      );
    }

    const onEnd = (e: PointerEvent) => {
      if (e.pointerId !== activePointerId) return;
      release();
    };
    el.addEventListener('pointerup', onEnd);
    el.addEventListener('pointercancel', onEnd);
    el.addEventListener('lostpointercapture', onEnd);
  }

  bindHoldButton(btnAttack, {
    allowAimDrag: true,
    onDown: () => {
      touchAttack = true;
      attackBuffer = true;
    },
    onUp: () => {
      touchAttack = false;
    },
  });

  bindHoldButton(btnBlock, {
    allowAimDrag: true,
    onDown: () => {
      touchBlock = true;
    },
    onUp: () => {
      touchBlock = false;
    },
  });

  bindHoldButton(btnJump, {
    onDown: () => {
      touchJump = true;
      jumpBuffer = true;
    },
    onUp: () => {
      touchJump = false;
    },
  });

  bindHoldButton(btnSpecial, {
    onDown: () => {
      touchSpecial = true;
      specialBuffer = true;
    },
    onUp: () => {
      touchSpecial = false;
    },
  });

  bindHoldButton(btnInteract, {
    onDown: () => {
      interactBuffer = true;
    },
    onUp: () => {},
  });

  // --- Przyciski narzędziowe (górny lewy róg) ---
  function stopBubble(el: HTMLElement | null) {
    if (!el) return;
    for (const evt of ['pointerdown', 'mousedown']) {
      el.addEventListener(evt, (e) => e.stopPropagation());
    }
  }

  stopBubble(btnPauseTouch);
  btnPauseTouch?.addEventListener('click', (e) => {
    e.stopPropagation();
    if (callbacks.isMenu() || callbacks.isEnded() || callbacks.isModalOpen()) return;
    clearActiveInputs();
    callbacks.onTogglePause();
  });

  stopBubble(btnScoresTouch);
  btnScoresTouch?.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!callbacks.canPlay()) return;
    scoreboardOpen = !scoreboardOpen;
    if (scoreboardOpen) {
      resetJoystick();
      resetLook();
    }
  });

  scoreboardEl?.addEventListener('click', (e) => {
    if (e.target === scoreboardEl && scoreboardOpen) {
      scoreboardOpen = false;
    }
  });

  // --- Klawiatura i mysz (desktop) ---
  window.addEventListener('keydown', (e) => {
    // Nie przechwycaj klawisza już obsłużonego np. przez modals.ts (zamykanie modalu przez Esc)
    if (e.defaultPrevented) return;
    if (callbacks.isMenu() || callbacks.isModalOpen() || isFormTarget(e.target)) return;

    if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
      e.preventDefault();
    }
    if (e.code === 'Tab' && !callbacks.isEnded()) {
      scoreboardOpen = true;
      return;
    }
    if (e.code === 'KeyR' && !e.repeat && callbacks.isEnded()) {
      callbacks.onRestart();
      return;
    }
    if ((e.code === 'KeyP' || e.code === 'Escape') && !e.repeat && !callbacks.isEnded()) {
      e.preventDefault();
      callbacks.onTogglePause();
      return;
    }

    if (callbacks.isRespawning()) {
      if (e.code === 'Digit1') callbacks.onSelectRespawnRole('knight');
      if (e.code === 'Digit2') callbacks.onSelectRespawnRole('spearman');
      if (e.code === 'Digit3') callbacks.onSelectRespawnRole('archer');
      if (e.code === 'Digit4') callbacks.onSelectRespawnRole('mage');
      if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat && callbacks.canRespawnNow()) {
        callbacks.onRespawn();
      }
      return;
    }

    if (callbacks.canPlay()) {
      if (e.code === 'Space' && !e.repeat) jumpBuffer = true;
      if (e.code === 'KeyF' || e.code === 'KeyJ') attackBuffer = true;
      if (e.code === 'KeyQ' && !e.repeat) specialBuffer = true;
      if (e.code === 'KeyE' && !e.repeat) interactBuffer = true;
      keys.add(e.code);
    }
  });

  window.addEventListener('keyup', (e) => {
    if (e.code === 'Tab') {
      scoreboardOpen = false;
      return;
    }
    keys.delete(e.code);
  });

  window.addEventListener('blur', clearActiveInputs);
  window.addEventListener('contextmenu', (e) => e.preventDefault());

  document.addEventListener('mousemove', (e) => {
    if (isTouchDevice() || document.pointerLockElement !== document.body || !callbacks.canPlay()) {
      return;
    }
    const sens = BASE_MOUSE_LOOK_SENS * mouseSensMult;
    input.yaw -= e.movementX * sens;
    input.pitch = clamp(input.pitch + e.movementY * sens, PITCH_MIN, PITCH_MAX);
  });

  window.addEventListener('mousedown', (e) => {
    if (
      isTouchDevice() ||
      callbacks.isMenu() ||
      callbacks.isModalOpen() ||
      callbacks.isEnded() ||
      callbacks.isRespawning()
    ) {
      return;
    }
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, input, label, select, a, .modal-card, #respawn-panel, #onboarding-tip')) {
      return;
    }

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
      interactBuffer = false;
    }
  });

  return input;
}