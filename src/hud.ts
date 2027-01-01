import { isRewardedAdAvailable } from './ads';
import { ROLE_ORDER, ROLE_STATS } from './config';
import type { MatchRewardBreakdown } from './economy';
import { isTouchDevice } from './mobile';
import { isRoleUnlocked, subscribeSave } from './saveService';
import type { FlagMarker, InteractPrompt, Role, SimState, Team, Unit } from './types';

export interface Hud {
  update: (
    state: SimState,
    inMenu: boolean,
    isPaused: boolean,
    scoreboardOpen: boolean,
    markers: FlagMarker[],
    now: number
  ) => void;
  setMatchReward: (
    reward: MatchRewardBreakdown | null,
    opts?: { doubled?: boolean; adBusy?: boolean; adError?: string }
  ) => void;
  reset: () => void;
}

const FLAG_ICON =
  '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">' +
  '<path d="M5 3a1 1 0 0 1 2 0v1h11.5a.5.5 0 0 1 .4.8L16.5 8l2.4 3.2a.5.5 0 0 1-.4.8H7v9a1 1 0 1 1-2 0V3z"/>' +
  '</svg>';

const LOCK_ICON =
  '<svg class="lock-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<rect x="5" y="11" width="14" height="10" rx="2"/>' +
  '<path d="M8 11V7a4 4 0 0 1 8 0v4"/>' +
  '</svg>';

function formatTime(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function getMobileInteractLabel(prompt: InteractPrompt): string {
  if (prompt.kind === 'ballista_enter') return 'USE';
  if (prompt.kind === 'ballista_exit') return 'EXIT';
  if (prompt.blocked) {
    const match = prompt.label.match(/(\d+s)/);
    return match ? match[1] : 'FLAG';
  }
  return 'LAUNCH';
}

function sortTeamUnits(units: Unit[]): Unit[] {
  return [...units].sort((a, b) => {
    if (b.flags !== a.flags) return b.flags - a.flags;
    if (b.kills !== a.kills) return b.kills - a.kills;
    if (b.assists !== a.assists) return b.assists - a.assists;
    return a.deaths - b.deaths;
  });
}

function renderTeamPanel(state: SimState, team: Team): string {
  const isBlue = team === 'blue';
  const title = isBlue ? 'BLUE' : 'RED';
  const flagTotal = isBlue ? state.blueFlags : state.redFlags;
  const killTotal = isBlue ? state.blueKills : state.redKills;
  const sorted = sortTeamUnits(state.units.filter((u) => u.team === team));

  const rows = sorted
    .map((u) => {
      const classes = [u.isPlayer ? 'is-player' : '', !u.alive ? 'is-dead' : '']
        .filter(Boolean)
        .join(' ');
      return (
        `<tr class="${classes}">` +
        `<td>${u.name}</td>` +
        `<td class="num sb-flags">${u.flags}</td>` +
        `<td class="num">${u.kills}</td>` +
        `<td class="num">${u.deaths}</td>` +
        `<td class="num">${u.assists}</td>` +
        `</tr>`
      );
    })
    .join('');

  return (
    `<div class="sb-panel">` +
    `<div class="sb-head ${team}">` +
    `<span class="sb-team-name">${title}</span>` +
    `<span class="sb-team-score">` +
    `<span class="sb-score-kills">${killTotal} K</span>` +
    `<span class="sb-score-flags">${flagTotal}</span>` +
    `</span>` +
    `</div>` +
    `<div class="sb-table-wrap">` +
    `<table class="sb-table">` +
    `<thead><tr><th>Name</th><th class="num" title="Flags">${FLAG_ICON}</th><th class="num">K</th><th class="num">D</th><th class="num">A</th></tr></thead>` +
    `<tbody>${rows}</tbody>` +
    `</table>` +
    `</div>` +
    `</div>`
  );
}

function buildScoreboardHtml(state: SimState): string {
  return `<div class="sb-grid">${renderTeamPanel(state, 'blue')}${renderTeamPanel(state, 'red')}</div>`;
}

export function createHud(callbacks: {
  onRestart: () => void;
  onResume: () => void;
  onReturnToMenu: () => void;
  onOpenSettings: () => void;
  onSelectRespawnRole: (role: Role) => void;
  onRespawn: () => void;
  onClaimDoubleGold: () => void;
}): Hud {
  const crosshairEl = document.getElementById('crosshair')!;
  const markersLayerEl = document.getElementById('markers-layer')!;
  const topHudEl = document.getElementById('top-hud')!;
  const bottomHudEl = document.getElementById('bottom-hud')!;
  const hintEl = document.getElementById('hint')!;

  const mobileControlsEl = document.getElementById('mobile-controls');
  const btnSpecialEl = document.getElementById('btn-special');
  const btnSpecialTextEl = document.getElementById('btn-special-text');
  const btnInteractEl = document.getElementById('btn-interact');
  const btnInteractTextEl = document.getElementById('btn-interact-text');
  const btnScoresTouchEl = document.getElementById('btn-scores-touch');

  const flagsBlueEl = document.getElementById('flags-blue')!;
  const flagsRedEl = document.getElementById('flags-red')!;
  const killsBlueEl = document.getElementById('kills-blue')!;
  const killsRedEl = document.getElementById('kills-red')!;
  const timerEl = document.getElementById('timer')!;
  const bannerEl = document.getElementById('event-banner')!;
  const interactPromptEl = document.getElementById('interact-prompt');
  const killToastEl = document.getElementById('kill-toast')!;
  const killToastTextEl = document.getElementById('kill-toast-text')!;
  const statusBadgeEl = document.getElementById('status-badge')!;
  const carrierBadgeEl = document.getElementById('carrier-badge')!;
  const hpFillEl = document.getElementById('hp-fill')!;
  const hpTextEl = document.getElementById('hp-text')!;
  const guardFillEl = document.getElementById('guard-fill')!;
  const specialBoxEl = document.getElementById('special-box')!;
  const scoreboardEl = document.getElementById('scoreboard')!;
  const scoreboardContentEl = document.getElementById('scoreboard-content')!;
  const centerMsgEl = document.getElementById('center-msg');

  const respawnPanelEl = document.getElementById('respawn-panel')!;
  const respawnTimerTextEl = document.getElementById('respawn-timer-text')!;
  const respawnRolesEl = document.getElementById('respawn-roles')!;
  const respawnBtn = document.getElementById('respawn-btn') as HTMLButtonElement;

  const pauseMenuEl = document.getElementById('pause-menu')!;
  const resumeBtn = document.getElementById('resume-btn')!;
  const pauseSettingsBtn = document.getElementById('pause-settings-btn')!;
  const pauseRestartBtn = document.getElementById('pause-restart-btn')!;
  const pauseMenuBtn = document.getElementById('pause-menu-btn')!;

  const matchEndEl = document.getElementById('match-end')!;
  const matchEndTitleEl = document.getElementById('match-end-title')!;
  const matchEndStatsEl = document.getElementById('match-end-stats')!;
  const matchEndRewardEl = document.getElementById('match-end-reward')!;
  const matchEndDoubleBtn = document.getElementById('match-end-double-btn') as HTMLButtonElement;
  const matchEndBoardEl = document.getElementById('match-end-board')!;
  const endMenuBtn = document.getElementById('end-menu-btn')!;
  const restartBtn = document.getElementById('restart-btn')!;

  const markerEls: Record<FlagMarker['id'], HTMLElement> = {
    blue: document.getElementById('marker-blue')!,
    red: document.getElementById('marker-red')!,
    base: document.getElementById('marker-base')!,
  };
  const markerTextEls: Record<FlagMarker['id'], HTMLElement> = {
    blue: document.getElementById('marker-blue-text')!,
    red: document.getElementById('marker-red-text')!,
    base: document.getElementById('marker-base-text')!,
  };

  // Statyczne przyciski klas na panelu respawnu (tworzone raz, bez innerHTML w pętli)
  const respawnRoleButtons = new Map<Role, HTMLButtonElement>();
  ROLE_ORDER.forEach((role, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'respawn-role-btn';
    btn.dataset.role = role;
    btn.innerHTML =
      `<span class="respawn-key">${idx + 1}</span>` +
      `<span class="respawn-role-name">${ROLE_STATS[role].label}</span>` +
      `<span class="respawn-lock" aria-hidden="true">${LOCK_ICON}</span>`;
    btn.addEventListener('click', () => {
      if (!isRoleUnlocked(role)) return;
      callbacks.onSelectRespawnRole(role);
    });
    respawnRolesEl.appendChild(btn);
    respawnRoleButtons.set(role, btn);
  });

  function syncRespawnRoleButtons(activeRole: Role) {
    for (const [role, btn] of respawnRoleButtons) {
      const unlocked = isRoleUnlocked(role);
      btn.disabled = !unlocked;
      btn.classList.toggle('is-locked', !unlocked);
      btn.classList.toggle('selected', unlocked && role === activeRole);
      btn.title = unlocked ? ROLE_STATS[role].label : `${ROLE_STATS[role].label} — Unlock in Main Menu`;
    }
  }

  restartBtn.addEventListener('click', callbacks.onRestart);
  resumeBtn.addEventListener('click', callbacks.onResume);
  pauseSettingsBtn.addEventListener('click', callbacks.onOpenSettings);
  pauseRestartBtn.addEventListener('click', callbacks.onRestart);
  pauseMenuBtn.addEventListener('click', callbacks.onReturnToMenu);
  endMenuBtn.addEventListener('click', callbacks.onReturnToMenu);
  respawnBtn.addEventListener('click', () => {
    if (!respawnBtn.disabled) {
      callbacks.onRespawn();
    }
  });
  matchEndDoubleBtn.addEventListener('click', () => {
    if (!matchEndDoubleBtn.disabled) {
      callbacks.onClaimDoubleGold();
    }
  });

  let lastHudTime = 0;
  let lastTick = 0;
  let lastSeenEventId = 0;
  let bannerTimer = 0;
  let lastSeenKillNoticeId = 0;
  let killToastTimer = 0;
  let wasScoreboardOpen = false;
  let renderedEndBoard = false;
  let lastRenderedAlive = true;
  let lastRenderedPendingRole: Role | null = null;
  let lastRenderedRole: Role | null = null;
  let lastInteractKey = '';

  let currentReward: MatchRewardBreakdown | null = null;
  let rewardDoubled = false;
  let rewardAdBusy = false;
  let rewardAdError = '';

  subscribeSave(() => {
    syncRespawnRoleButtons(lastRenderedPendingRole ?? lastRenderedRole ?? 'knight');
  });

  function renderMatchReward() {
    if (!currentReward) {
      matchEndRewardEl.style.display = 'none';
      matchEndDoubleBtn.style.display = 'none';
      return;
    }

    const parts: string[] = [`+${currentReward.participation} Match`];
    if (currentReward.victory > 0) parts.push(`+${currentReward.victory} Win`);
    if (currentReward.flags > 0) parts.push(`+${currentReward.flags} Flags`);
    if (currentReward.kills > 0) parts.push(`+${currentReward.kills} Kills`);
    if (currentReward.assists > 0) parts.push(`+${currentReward.assists} Assists`);

    const totalEarned = rewardDoubled ? currentReward.total * 2 : currentReward.total;
    matchEndRewardEl.style.display = 'flex';
    matchEndRewardEl.innerHTML =
      `<span class="reward-total">+${totalEarned} Gold${rewardDoubled ? ' (×2!)' : ''}</span>` +
      `<span class="reward-breakdown">${parts.join(' · ')}</span>` +
      (rewardAdError ? `<span class="reward-error">${rewardAdError}</span>` : '');

    const canShowDouble = !rewardDoubled && isRewardedAdAvailable();
    matchEndDoubleBtn.style.display = canShowDouble ? 'inline-flex' : 'none';
    matchEndDoubleBtn.disabled = rewardAdBusy;
    matchEndDoubleBtn.textContent = rewardAdBusy
      ? 'Loading Ad...'
      : `×2 Gold (+${currentReward.total}) · Watch Ad`;
  }

  function syncSpecialButton(state: 'ready' | 'active' | 'on-cd', label: string) {
    if (!btnSpecialEl) return;
    btnSpecialEl.classList.toggle('ready', state === 'ready');
    btnSpecialEl.classList.toggle('active', state === 'active');
    btnSpecialEl.classList.toggle('on-cd', state === 'on-cd');
    if (btnSpecialTextEl) {
      btnSpecialTextEl.textContent = label;
    }
  }

  function syncInteractUI(prompt: InteractPrompt | null, touch: boolean) {
    if (!prompt) {
      if (interactPromptEl) {
        interactPromptEl.style.display = 'none';
        interactPromptEl.classList.remove('is-blocked');
      }
      if (btnInteractEl) {
        btnInteractEl.style.display = 'none';
        btnInteractEl.classList.remove('is-blocked', 'is-exit');
      }
      return;
    }

    if (touch) {
      if (interactPromptEl) interactPromptEl.style.display = 'none';
      if (btnInteractEl) {
        btnInteractEl.style.display = 'flex';
        btnInteractEl.classList.toggle('is-blocked', Boolean(prompt.blocked));
        btnInteractEl.classList.toggle('is-exit', prompt.kind === 'ballista_exit');
        if (btnInteractTextEl) {
          btnInteractTextEl.textContent = getMobileInteractLabel(prompt);
        }
      }
    } else {
      if (btnInteractEl) btnInteractEl.style.display = 'none';
      if (interactPromptEl) {
        interactPromptEl.style.display = 'inline-flex';
        interactPromptEl.classList.toggle('is-blocked', Boolean(prompt.blocked));
        interactPromptEl.innerHTML =
          `<kbd>${prompt.key}</kbd><span>${prompt.label}</span>`;
      }
    }
  }

  function reset() {
    lastSeenEventId = 0;
    bannerTimer = 0;
    lastSeenKillNoticeId = 0;
    killToastTimer = 0;
    wasScoreboardOpen = false;
    renderedEndBoard = false;
    lastRenderedAlive = true;
    lastRenderedPendingRole = null;
    lastRenderedRole = null;
    lastInteractKey = '';
    currentReward = null;
    rewardDoubled = false;
    rewardAdBusy = false;
    rewardAdError = '';
    bannerEl.className = '';
    killToastEl.classList.remove('visible');
    statusBadgeEl.style.display = 'none';
    carrierBadgeEl.style.display = 'none';
    scoreboardEl.style.display = 'none';
    respawnPanelEl.style.display = 'none';
    pauseMenuEl.style.display = 'none';
    matchEndEl.style.display = 'none';
    matchEndRewardEl.style.display = 'none';
    matchEndDoubleBtn.style.display = 'none';
    if (centerMsgEl) centerMsgEl.style.display = 'none';
    document.body.classList.remove('on-ballista');
    syncInteractUI(null, false);
    btnScoresTouchEl?.classList.remove('is-active');
    syncSpecialButton('ready', 'DASH');
    lastHudTime = 0;
  }

  return {
    reset,

    setMatchReward(reward, opts) {
      currentReward = reward;
      rewardDoubled = Boolean(opts?.doubled);
      rewardAdBusy = Boolean(opts?.adBusy);
      rewardAdError = opts?.adError ?? '';
      renderMatchReward();
    },

    update(state, inMenu, isPaused, scoreboardOpen, markers, now) {
      const touch = isTouchDevice();
      const p = state.player;
      const isRespawning = !inMenu && !isPaused && state.matchPhase === 'playing' && !p.alive;
      const showBoard = scoreboardOpen && !isPaused && state.matchPhase === 'playing';
      const showMobileControls =
        !inMenu && !isPaused && state.matchPhase === 'playing' && p.alive;
      const onBallista = showMobileControls && p.occupiedBallistaId !== null;

      document.body.classList.toggle('in-menu', inMenu);
      document.body.classList.toggle('is-paused', !inMenu && isPaused);
      document.body.classList.toggle('is-ended', !inMenu && state.matchPhase === 'ended');
      document.body.classList.toggle('is-respawning', isRespawning);
      document.body.classList.toggle('is-playing', showMobileControls);
      document.body.classList.toggle('on-ballista', onBallista);
      document.body.classList.toggle('scoreboard-open', showBoard);

      if (mobileControlsEl) {
        mobileControlsEl.style.display = showMobileControls ? '' : 'none';
        mobileControlsEl.setAttribute('aria-hidden', String(!showMobileControls));
      }
      btnScoresTouchEl?.classList.toggle('is-active', showBoard);

      if (inMenu) {
        crosshairEl.style.display = 'none';
        markersLayerEl.style.display = 'none';
        topHudEl.style.display = 'none';
        bottomHudEl.style.display = 'none';
        hintEl.style.display = 'none';
        bannerEl.className = '';
        scoreboardEl.style.display = 'none';
        respawnPanelEl.style.display = 'none';
        pauseMenuEl.style.display = 'none';
        matchEndEl.style.display = 'none';
        if (centerMsgEl) centerMsgEl.style.display = 'none';
        lastInteractKey = '';
        syncInteractUI(null, touch);
        lastTick = now;
        return;
      }

      crosshairEl.style.display = p.alive && !isPaused && state.matchPhase === 'playing' ? 'block' : 'none';
      markersLayerEl.style.display = 'block';
      topHudEl.style.display = 'flex';
      bottomHudEl.style.display = p.alive ? 'flex' : 'none';
      hintEl.style.display = touch || !p.alive ? 'none' : 'block';

      for (const m of markers) {
        const el = markerEls[m.id];
        if (!m.visible) {
          el.style.display = 'none';
          continue;
        }
        el.style.display = 'flex';
        el.style.left = `${m.x}px`;
        el.style.top = `${m.y}px`;
        markerTextEls[m.id].textContent = m.label;
      }

      const dt = lastTick ? Math.min((now - lastTick) / 1000, 0.1) : 0;
      lastTick = now;

      let latestEvent = null;
      for (const ev of state.events) {
        if (ev.id > lastSeenEventId) {
          lastSeenEventId = ev.id;
          latestEvent = ev;
        }
      }

      if (state.matchPhase === 'ended') {
        bannerTimer = 0;
        bannerEl.className = '';
      } else if (latestEvent) {
        bannerTimer = 1.6;
        bannerEl.textContent = latestEvent.text;
        bannerEl.className =
          latestEvent.tone === 'neutral' ? 'visible' : `${latestEvent.tone} visible`;
      } else if (!isPaused && bannerTimer > 0) {
        bannerTimer -= dt;
        if (bannerTimer <= 0) {
          bannerEl.classList.remove('visible');
        }
      }

      if (state.matchPhase === 'ended') {
        killToastTimer = 0;
        killToastEl.classList.remove('visible');
      } else if (state.killNotice && state.killNotice.id > lastSeenKillNoticeId) {
        lastSeenKillNoticeId = state.killNotice.id;
        killToastTimer = 2.0;
        const roleLabel = ROLE_STATS[state.killNotice.role].label;
        killToastTextEl.innerHTML =
          `Killed <span class="kill-role">${roleLabel}</span> ` +
          `<span class="kill-name">· ${state.killNotice.victimName}</span>`;
        killToastEl.classList.add('visible');
      } else if (!isPaused && killToastTimer > 0) {
        killToastTimer -= dt;
        if (killToastTimer <= 0) {
          killToastEl.classList.remove('visible');
        }
      }

      const boardJustOpened = showBoard && !wasScoreboardOpen;
      wasScoreboardOpen = showBoard;
      scoreboardEl.style.display = showBoard ? 'flex' : 'none';

      const activePrompt = showMobileControls ? state.interactPrompt : null;
      const interactKey = activePrompt
        ? `${activePrompt.kind}:${activePrompt.label}:${activePrompt.blocked ? 1 : 0}:${touch ? 1 : 0}`
        : '';
      const interactChanged = interactKey !== lastInteractKey;

      const roleChanged = p.role !== lastRenderedRole;
      const aliveChanged = p.alive !== lastRenderedAlive;
      const pendingChanged = p.pendingRole !== lastRenderedPendingRole;

      if (
        !boardJustOpened &&
        !roleChanged &&
        !aliveChanged &&
        !pendingChanged &&
        !interactChanged &&
        now - lastHudTime < 65 &&
        now !== 0
      ) {
        return;
      }
      lastHudTime = now;
      lastRenderedAlive = p.alive;
      lastRenderedPendingRole = p.pendingRole;
      lastRenderedRole = p.role;
      lastInteractKey = interactKey;

      syncInteractUI(activePrompt, touch);

      flagsBlueEl.textContent = String(state.blueFlags);
      flagsRedEl.textContent = String(state.redFlags);
      killsBlueEl.textContent = String(state.blueKills);
      killsRedEl.textContent = String(state.redKills);

      if (state.isOvertime) {
        timerEl.textContent = 'OVERTIME';
        timerEl.className = 'overtime';
      } else {
        timerEl.textContent = formatTime(state.matchTimeLeft);
        timerEl.className = '';
      }

      const roleStats = ROLE_STATS[p.role];
      const pct = Math.max(0, (p.hp / p.maxHp) * 100);
      hpFillEl.style.width = `${pct}%`;
      hpFillEl.style.background = pct > 35 ? '#2ed573' : '#ff5252';
      hpTextEl.textContent = `${Math.max(0, Math.ceil(p.hp))} / ${p.maxHp} · ${roleStats.label}${
        p.role === 'spearman' && !p.hasSpear ? ' (Fists)' : ''
      }`;

      const gPct = Math.max(0, (p.guard / p.maxGuard) * 100);
      guardFillEl.style.width = `${gPct}%`;
      guardFillEl.style.background = p.stunTimer > 0 ? '#f87171' : '#93c5fd';

      // Special indicator (desktop: #special-box, mobile: #btn-special)
      const keyPrefix = touch ? '' : 'Q · ';
      if (p.role === 'spearman' && !p.hasSpear) {
        const mySpear = state.droppedSpears.find((s) => s.ownerId === p.id);
        specialBoxEl.className = 'on-cd';
        specialBoxEl.textContent = mySpear
          ? `SPEAR ${mySpear.returnTimer.toFixed(1)}s`
          : 'THROWN';
        syncSpecialButton('on-cd', mySpear ? `${mySpear.returnTimer.toFixed(1)}s` : 'OUT');
      } else if (p.specialActiveTimer > 0) {
        specialBoxEl.className = 'active';
        specialBoxEl.textContent = `${roleStats.specialLabel} ${p.specialActiveTimer.toFixed(1)}s`;
        syncSpecialButton('active', `${p.specialActiveTimer.toFixed(1)}s`);
      } else if (p.specialCooldown > 0) {
        specialBoxEl.className = 'on-cd';
        specialBoxEl.textContent = `${keyPrefix}${p.specialCooldown.toFixed(1)}s`;
        syncSpecialButton('on-cd', `${p.specialCooldown.toFixed(1)}s`);
      } else {
        specialBoxEl.className = 'ready';
        specialBoxEl.textContent = `${keyPrefix}${roleStats.specialLabel}`;
        syncSpecialButton('ready', roleStats.specialLabel);
      }

      // Status badge (Frozen / Stunned / Chilled)
      if (p.alive && p.freezeTimer > 0) {
        statusBadgeEl.style.display = 'inline-flex';
        statusBadgeEl.className = 'frozen';
        statusBadgeEl.textContent = `FROZEN ${p.freezeTimer.toFixed(1)}s`;
      } else if (p.alive && p.stunTimer > 0) {
        statusBadgeEl.style.display = 'inline-flex';
        statusBadgeEl.className = 'stunned';
        statusBadgeEl.textContent = `STUNNED ${p.stunTimer.toFixed(1)}s`;
      } else if (p.alive && p.chillTimer > 0) {
        statusBadgeEl.style.display = 'inline-flex';
        statusBadgeEl.className = 'chilled';
        statusBadgeEl.textContent = `CHILLED ${p.chillTimer.toFixed(1)}s`;
      } else {
        statusBadgeEl.style.display = 'none';
      }

      const carryingRed = state.flags.some(
        (f) => f.team === 'red' && f.status === 'carried' && f.carrierId === p.id
      );
      carrierBadgeEl.style.display =
        carryingRed && state.matchPhase === 'playing' ? 'inline-flex' : 'none';

      if (showBoard) {
        scoreboardContentEl.innerHTML = buildScoreboardHtml(state);
      }

      if (state.matchPhase === 'ended') {
        respawnPanelEl.style.display = 'none';
        matchEndEl.style.display = 'flex';
        pauseMenuEl.style.display = 'none';
        if (centerMsgEl) centerMsgEl.style.display = 'none';
        const won = state.winner === 'blue';
        matchEndTitleEl.textContent = won ? 'VICTORY' : 'DEFEAT';
        matchEndTitleEl.style.color = won ? '#63b3ed' : '#fc8181';
        matchEndStatsEl.textContent =
          `Flags ${state.blueFlags} – ${state.redFlags}  ·  Kills ${state.blueKills} – ${state.redKills}`;
        if (!renderedEndBoard) {
          renderedEndBoard = true;
          matchEndBoardEl.innerHTML = buildScoreboardHtml(state);
          renderMatchReward();
        }
      } else {
        renderedEndBoard = false;
        matchEndEl.style.display = 'none';
        if (isPaused) {
          pauseMenuEl.style.display = 'flex';
          respawnPanelEl.style.display = 'none';
          if (centerMsgEl) centerMsgEl.style.display = 'none';
        } else if (!p.alive) {
          pauseMenuEl.style.display = 'none';
          if (centerMsgEl) centerMsgEl.style.display = 'none';
          respawnPanelEl.style.display = 'flex';
          const selectedRole = p.pendingRole ?? p.role;
          syncRespawnRoleButtons(selectedRole);

          if (p.respawnTimer > 0) {
            respawnTimerTextEl.textContent = `Respawning in ${p.respawnTimer.toFixed(1)}s`;
            respawnBtn.disabled = true;
            respawnBtn.textContent = `Wait ${p.respawnTimer.toFixed(1)}s`;
          } else {
            respawnTimerTextEl.textContent = 'Choose your class & redeploy';
            respawnBtn.disabled = false;
            respawnBtn.textContent = touch ? 'Respawn' : 'Respawn (Space)';
          }
        } else {
          pauseMenuEl.style.display = 'none';
          respawnPanelEl.style.display = 'none';
          if (centerMsgEl) centerMsgEl.style.display = 'none';
        }
      }
    },
  };
}