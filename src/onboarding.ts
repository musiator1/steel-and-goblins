import { isTouchDevice } from './mobile';
import { getSaveData, markOnboardingSeen } from './saveService';

export interface OnboardingController {
  onMatchStart: () => void;
  onPlayerDeath: () => void;
  onReturnToMenu: () => void;
  update: (dt: number, ctx: { active: boolean; movedOrActed: boolean }) => void;
  reset: () => void;
}

const MAIN_TIP_DURATION_SEC = 7.5;
const ACTED_TIP_GRACE_SEC = 2.5;
const DEATH_TIP_DURATION_SEC = 4.0;

function ensureElements(): {
  root: HTMLElement;
  text: HTMLElement;
  dismissBtn: HTMLButtonElement;
} {
  let root = document.getElementById('onboarding-tip');
  let text = document.getElementById('onboarding-tip-text');
  let dismissBtn = document.getElementById('onboarding-tip-dismiss') as HTMLButtonElement | null;

  if (!root) {
    root = document.createElement('div');
    root.id = 'onboarding-tip';
    root.className = 'onboarding-tip';
    root.setAttribute('role', 'status');
    root.setAttribute('aria-live', 'polite');

    text = document.createElement('span');
    text.id = 'onboarding-tip-text';
    root.appendChild(text);

    dismissBtn = document.createElement('button');
    dismissBtn.id = 'onboarding-tip-dismiss';
    dismissBtn.className = 'onboarding-tip-btn';
    dismissBtn.type = 'button';
    dismissBtn.textContent = 'Got it';
    root.appendChild(dismissBtn);

    document.body.appendChild(root);
  }

  return {
    root,
    text: text!,
    dismissBtn: dismissBtn!,
  };
}

export function createOnboardingController(): OnboardingController {
  const { root, text, dismissBtn } = ensureElements();

  let activeTip: 'controls' | 'death' | null = null;
  let elapsed = 0;
  let actedElapsed = 0;
  let deathTipShownThisSession = false;

  function render() {
    if (!activeTip) {
      root.classList.remove('is-visible');
      root.style.display = 'none';
      return;
    }

    if (activeTip === 'controls') {
      text.textContent = isTouchDevice()
        ? 'Left thumb: Move · Right side: Look · ATK / BLK / Q · Capture the red flag & score'
        : 'WASD: Move · LMB/RMB: Attack / Block · Q: Special · Capture the red flag & return home';
    } else {
      text.textContent = 'Tip: You can switch class before respawning';
    }

    root.style.display = 'flex';
    root.classList.add('is-visible');
  }

  function dismissActive(markSeen: boolean) {
    if (markSeen) {
      markOnboardingSeen();
    }
    activeTip = null;
    elapsed = 0;
    actedElapsed = 0;
    render();
  }

  dismissBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    dismissActive(activeTip === 'controls');
  });

  render();

  return {
    onMatchStart() {
      elapsed = 0;
      actedElapsed = 0;
      if (!getSaveData().onboardingSeen) {
        activeTip = 'controls';
      } else {
        activeTip = null;
      }
      render();
    },

    onPlayerDeath() {
      if (deathTipShownThisSession || getSaveData().onboardingSeen) return;
      deathTipShownThisSession = true;
      activeTip = 'death';
      elapsed = 0;
      actedElapsed = 0;
      render();
    },

    onReturnToMenu() {
      activeTip = null;
      elapsed = 0;
      actedElapsed = 0;
      render();
    },

    update(dt, ctx) {
      if (!activeTip || !ctx.active) return;

      elapsed += dt;
      if (activeTip === 'controls') {
        if (ctx.movedOrActed) {
          actedElapsed += dt;
        }
        if (elapsed >= MAIN_TIP_DURATION_SEC || actedElapsed >= ACTED_TIP_GRACE_SEC) {
          dismissActive(true);
        }
      } else if (activeTip === 'death' && elapsed >= DEATH_TIP_DURATION_SEC) {
        dismissActive(false);
      }
    },

    reset() {
      deathTipShownThisSession = false;
      activeTip = null;
      elapsed = 0;
      actedElapsed = 0;
      render();
    },
  };
}