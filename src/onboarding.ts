import { isTouchDevice } from './mobile';
import { getSaveData, markOnboardingSeen } from './saveService';

export interface OnboardingController {
  onMatchStart: () => void;
  onPlayerDeath: () => void;
  onReturnToMenu: () => void;
  update: (dt: number, ctx: { active: boolean; movedOrActed: boolean }) => void;
  reset: () => void;
}

type TipStep = 'goal' | 'move' | 'combat';
type ActiveState = TipStep | 'death' | null;

const STEP_ORDER: readonly TipStep[] = ['goal', 'move', 'combat'];

const STEP_DURATION_SEC: Record<TipStep, number> = {
  goal: 8.0,
  move: 8.0,
  combat: 10.0,
};

const DEATH_TIP_DURATION_SEC = 8.0;
const HIDE_TRANSITION_MS = 180;

const ICON_FLAG =
  '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">' +
  '<path d="M5 3a1 1 0 0 1 2 0v1h11.5a.5.5 0 0 1 .4.8L16.5 8l2.4 3.2a.5.5 0 0 1-.4.8H7v9a1 1 0 1 1-2 0V3z" />' +
  '</svg>';

const ICON_MOVE =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<path d="M12 3v18M3 12h18" />' +
  '<path d="m9 6 3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3" />' +
  '</svg>';

const ICON_SWORD =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<path d="M14.5 17.5 3 6V3h3l11.5 11.5" />' +
  '<path d="M13 19l6-6" />' +
  '<path d="M16 16l4 4" />' +
  '<path d="M19 21l2-2" />' +
  '</svg>';

const ICON_SHIELD =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" aria-hidden="true">' +
  '<path d="M12 3 5 6v6c0 4.5 2.9 7.8 7 9 4.1-1.2 7-4.5 7-9V6l-7-3z" />' +
  '</svg>';

function ensureElements(): {
  root: HTMLElement;
  icon: HTMLElement;
  text: HTMLElement;
  counter: HTMLElement;
  nextBtn: HTMLButtonElement;
  closeBtn: HTMLButtonElement;
  progressFill: HTMLElement;
} {
  let root = document.getElementById('onboarding-tip');
  let icon = document.getElementById('onboarding-tip-icon');
  let text = document.getElementById('onboarding-tip-text');
  let counter = document.getElementById('onboarding-tip-counter');
  let nextBtn = document.getElementById('onboarding-tip-next') as HTMLButtonElement | null;
  let closeBtn = document.getElementById('onboarding-tip-close') as HTMLButtonElement | null;
  let progressFill = document.getElementById('onboarding-tip-progress');

  if (!root) {
    root = document.createElement('div');
    root.id = 'onboarding-tip';
    root.className = 'onboarding-tip';
    root.setAttribute('role', 'status');
    root.setAttribute('aria-live', 'polite');

    icon = document.createElement('span');
    icon.id = 'onboarding-tip-icon';
    icon.className = 'ob-icon';
    icon.setAttribute('aria-hidden', 'true');
    root.appendChild(icon);

    text = document.createElement('span');
    text.id = 'onboarding-tip-text';
    text.className = 'ob-text';
    root.appendChild(text);

    counter = document.createElement('span');
    counter.id = 'onboarding-tip-counter';
    counter.className = 'ob-counter';
    root.appendChild(counter);

    nextBtn = document.createElement('button');
    nextBtn.id = 'onboarding-tip-next';
    nextBtn.className = 'onboarding-tip-btn';
    nextBtn.type = 'button';
    nextBtn.textContent = 'Next';
    root.appendChild(nextBtn);

    closeBtn = document.createElement('button');
    closeBtn.id = 'onboarding-tip-close';
    closeBtn.className = 'ob-close-btn';
    closeBtn.type = 'button';
    closeBtn.textContent = '×';
    closeBtn.setAttribute('aria-label', 'Skip tips');
    root.appendChild(closeBtn);

    const progressTrack = document.createElement('div');
    progressTrack.className = 'ob-progress';
    progressTrack.setAttribute('aria-hidden', 'true');

    progressFill = document.createElement('div');
    progressFill.id = 'onboarding-tip-progress';
    progressFill.className = 'ob-progress-fill';
    progressTrack.appendChild(progressFill);
    root.appendChild(progressTrack);

    document.body.appendChild(root);
  }

  return {
    root,
    icon: icon!,
    text: text!,
    counter: counter!,
    nextBtn: nextBtn!,
    closeBtn: closeBtn!,
    progressFill: progressFill!,
  };
}

export function createOnboardingController(): OnboardingController {
  const { root, icon, text, counter, nextBtn, closeBtn, progressFill } = ensureElements();

  let activeState: ActiveState = null;
  let elapsed = 0;
  let lastProgress = 1;
  let deathTipShownThisSession = false;
  let firstMatchSession = false;
  let hideTimer: number | null = null;

  function setProgress(ratioRemaining: number, instant = false) {
    const clamped = Math.max(0, Math.min(1, ratioRemaining));
    if (!instant && Math.abs(clamped - lastProgress) < 0.005 && clamped !== 1 && clamped !== 0) {
      return;
    }
    lastProgress = clamped;
    if (instant) {
      progressFill.style.transition = 'none';
      progressFill.style.transform = `scaleX(${clamped.toFixed(3)})`;
      void progressFill.offsetWidth;
      progressFill.style.transition = '';
    } else {
      progressFill.style.transform = `scaleX(${clamped.toFixed(3)})`;
    }
  }

  function syncBodyClasses() {
    const body = document.body;
    body.classList.toggle('ob-step-goal', activeState === 'goal');
    body.classList.toggle('ob-step-move', activeState === 'move');
    body.classList.toggle('ob-step-combat', activeState === 'combat');
    body.classList.toggle('ob-step-death', activeState === 'death');
  }

  function getStepDuration(state: ActiveState): number {
    if (!state) return 1;
    if (state === 'death') return DEATH_TIP_DURATION_SEC;
    return STEP_DURATION_SEC[state];
  }

  function render() {
    syncBodyClasses();

    if (!activeState) {
      root.classList.remove('is-visible', 'is-death', 'is-goal', 'is-combat');
      if (hideTimer !== null) {
        window.clearTimeout(hideTimer);
      }
      hideTimer = window.setTimeout(() => {
        hideTimer = null;
        if (!activeState) {
          root.style.display = 'none';
        }
      }, HIDE_TRANSITION_MS);
      return;
    }

    if (hideTimer !== null) {
      window.clearTimeout(hideTimer);
      hideTimer = null;
    }

    const touch = isTouchDevice();
    root.classList.toggle('is-goal', activeState === 'goal');
    root.classList.toggle('is-combat', activeState === 'combat');
    root.classList.toggle('is-death', activeState === 'death');

    if (activeState === 'goal') {
      icon.innerHTML = ICON_FLAG;
      text.textContent = 'Steal the red flag and bring it to your base';
      counter.textContent = '1/3';
      counter.style.display = '';
      nextBtn.textContent = 'Next';
      closeBtn.style.display = '';
    } else if (activeState === 'move') {
      icon.innerHTML = ICON_MOVE;
      text.textContent = touch
        ? 'Left side: move · Right side: look around'
        : 'WASD: move · Mouse: look around';
      counter.textContent = '2/3';
      counter.style.display = '';
      nextBtn.textContent = 'Next';
      closeBtn.style.display = '';
    } else if (activeState === 'combat') {
      icon.innerHTML = ICON_SWORD;
      text.textContent = touch
        ? 'ATK: hit · BLK: block · Yellow: special'
        : 'LMB: hit · RMB: block · Q: special · Space: jump';
      counter.textContent = '3/3';
      counter.style.display = '';
      nextBtn.textContent = 'Got it';
      closeBtn.style.display = '';
    } else {
      icon.innerHTML = ICON_SHIELD;
      text.textContent = 'Tip: Pick another class below before respawning';
      counter.style.display = 'none';
      nextBtn.textContent = 'Got it';
      closeBtn.style.display = 'none';
    }

    setProgress(1, true);

    if (root.style.display !== 'flex') {
      root.style.display = 'flex';
      void root.offsetWidth;
    }
    root.classList.add('is-visible');
  }

  function advanceOrFinish() {
    if (!activeState) return;
    elapsed = 0;

    if (activeState === 'death') {
      activeState = null;
      render();
      return;
    }

    const idx = STEP_ORDER.indexOf(activeState);
    if (idx >= 0 && idx < STEP_ORDER.length - 1) {
      activeState = STEP_ORDER[idx + 1];
      render();
    } else {
      // Po ukończeniu kroków 1–3 zostawiamy firstMatchSession = true,
      // żeby wskazówka po pierwszej śmierci nadal mogła się pokazać
      markOnboardingSeen();
      activeState = null;
      render();
    }
  }

  function skipAll() {
    markOnboardingSeen();
    firstMatchSession = false;
    deathTipShownThisSession = true;
    activeState = null;
    elapsed = 0;
    render();
  }

  nextBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    advanceOrFinish();
  });

  closeBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    skipAll();
  });

  root.style.display = 'none';
  syncBodyClasses();

  return {
    onMatchStart() {
      elapsed = 0;
      firstMatchSession = !getSaveData().onboardingSeen;
      activeState = firstMatchSession ? 'goal' : null;
      render();
    },

    onPlayerDeath() {
      if (deathTipShownThisSession || (!firstMatchSession && getSaveData().onboardingSeen)) {
        return;
      }
      deathTipShownThisSession = true;
      activeState = 'death';
      elapsed = 0;
      render();
    },

    onReturnToMenu() {
      activeState = null;
      elapsed = 0;
      render();
    },

    update(dt, ctx) {
      if (!activeState || !ctx.active) return;

      elapsed += dt;
      const duration = getStepDuration(activeState);
      setProgress(1 - elapsed / duration);

      if (elapsed >= duration) {
        advanceOrFinish();
      }
    },

    reset() {
      deathTipShownThisSession = false;
      firstMatchSession = false;
      activeState = null;
      elapsed = 0;
      render();
    },
  };
}