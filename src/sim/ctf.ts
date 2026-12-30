import {
  CTF_AUTO_RETURN_TIME,
  CTF_PICKUP_RADIUS,
  CTF_SCORE_LIMIT,
  CTF_SCORE_RADIUS,
  CTF_PICKUP_SPEED_DURATION,
} from '../config';
import type { MapData } from '../maps/types';
import type { GameFlag, SimState, Team, Unit } from '../types';
import {
  clampX,
  clampZ,
  emitFeedback,
  findClosestUnitInRadius,
  getFlagHomePos,
  getFlagHomeY,
  pushEvent,
} from './helpers';

export function getFlag(state: SimState, team: Team): GameFlag {
  return state.flags.find((f) => f.team === team)!;
}

export function isCarryingAnyFlag(state: SimState, unitId: number): boolean {
  return state.flags.some((f) => f.status === 'carried' && f.carrierId === unitId);
}

export function returnFlagHome(map: MapData, flag: GameFlag) {
  flag.status = 'home';
  flag.x = flag.homeX;
  flag.y = getFlagHomeY(map, flag.team);
  flag.z = flag.homeZ;
  flag.carrierId = null;
  flag.returnTimer = 0;
}

export function createInitialFlags(map: MapData): GameFlag[] {
  const blueHome = getFlagHomePos(map, 'blue');
  const redHome = getFlagHomePos(map, 'red');
  const blueY = getFlagHomeY(map, 'blue');
  const redY = getFlagHomeY(map, 'red');
  return [
    {
      team: 'blue',
      status: 'home',
      homeX: blueHome.x,
      homeZ: blueHome.z,
      x: blueHome.x,
      y: blueY,
      z: blueHome.z,
      carrierId: null,
      returnTimer: 0,
    },
    {
      team: 'red',
      status: 'home',
      homeX: redHome.x,
      homeZ: redHome.z,
      x: redHome.x,
      y: redY,
      z: redHome.z,
      carrierId: null,
      returnTimer: 0,
    },
  ];
}

export function dropCarriedFlags(state: SimState, unit: Unit) {
  for (const flag of state.flags) {
    if (flag.status === 'carried' && flag.carrierId === unit.id) {
      flag.status = 'dropped';
      flag.carrierId = null;
      flag.x = clampX(state, unit.x);
      flag.z = clampZ(state, unit.z);
      flag.y = state.map.getHeight(flag.x, flag.z);
      flag.returnTimer = CTF_AUTO_RETURN_TIME;
      unit.carrierSpeedBoostTimer = 0;
      emitFeedback(state, {
        kind: 'flag_drop',
        x: flag.x,
        y: flag.y + 0.6,
        z: flag.z,
        team: flag.team,
        targetIsPlayer: unit.isPlayer,
      });
    }
  }
}

export function endMatch(state: SimState, winner: Team) {
  state.matchPhase = 'ended';
  state.winner = winner;
  emitFeedback(state, {
    kind: 'match_end',
    x: state.player.x,
    y: state.player.y,
    z: state.player.z,
    team: winner,
    isVictory: winner === state.player.team,
  });
}

export function updateFlagsAndTimer(state: SimState, dt: number) {
  if (!state.isOvertime) {
    state.matchTimeLeft = Math.max(0, state.matchTimeLeft - dt);
    if (state.matchTimeLeft <= 0) {
      if (state.blueFlags > state.redFlags) {
        endMatch(state, 'blue');
        return;
      }
      if (state.redFlags > state.blueFlags) {
        endMatch(state, 'red');
        return;
      }
      state.isOvertime = true;
      pushEvent(state, 'Overtime — next flag wins', 'gold');
    }
  }

  for (const flag of state.flags) {
    if (flag.status === 'carried') {
      const carrier = state.units.find((u) => u.id === flag.carrierId && u.alive);
      if (!carrier) {
        flag.status = 'dropped';
        flag.carrierId = null;
        flag.y = state.map.getHeight(flag.x, flag.z);
        flag.returnTimer = CTF_AUTO_RETURN_TIME;
        continue;
      }

      flag.x = carrier.x;
      flag.y = carrier.y;
      flag.z = carrier.z;

      const carrierOwnFlag = getFlag(state, carrier.team);
      const distHome = Math.hypot(carrier.x - carrierOwnFlag.homeX, carrier.z - carrierOwnFlag.homeZ);
      if (distHome <= CTF_SCORE_RADIUS) {
        carrier.flags++;
        carrier.carrierSpeedBoostTimer = 0;
        if (carrier.team === 'blue') state.blueFlags++;
        else state.redFlags++;

        emitFeedback(state, {
          kind: 'flag_score',
          x: carrierOwnFlag.homeX,
          y: getFlagHomeY(state.map, carrier.team) + 1.1,
          z: carrierOwnFlag.homeZ,
          team: carrier.team,
          attackerIsPlayer: carrier.isPlayer,
        });

        returnFlagHome(state.map, flag);
        const reachedLimit =
          state.isOvertime ||
          state.blueFlags >= CTF_SCORE_LIMIT ||
          state.redFlags >= CTF_SCORE_LIMIT;

        if (reachedLimit) {
          endMatch(state, carrier.team);
          return;
        }

        pushEvent(
          state,
          carrier.team === 'blue' ? 'Blue team scored' : 'Red team scored',
          carrier.team === 'blue' ? 'blue' : 'red'
        );
      }
      continue;
    }

    if (flag.status === 'dropped') {
      flag.returnTimer -= dt;
      if (flag.returnTimer <= 0) {
        emitFeedback(state, {
          kind: 'flag_return',
          x: flag.homeX,
          y: getFlagHomeY(state.map, flag.team) + 1.0,
          z: flag.homeZ,
          team: flag.team,
        });
        returnFlagHome(state.map, flag);
        continue;
      }

      const toucher = findClosestUnitInRadius(state, flag.x, flag.z, CTF_PICKUP_RADIUS, () => true);
      if (!toucher) continue;

      if (toucher.team === flag.team) {
        returnFlagHome(state.map, flag);
        emitFeedback(state, {
          kind: 'flag_return',
          x: flag.homeX,
          y: getFlagHomeY(state.map, flag.team) + 1.0,
          z: flag.homeZ,
          team: flag.team,
          attackerIsPlayer: toucher.isPlayer,
        });
        if (toucher.isPlayer) {
          pushEvent(state, 'Flag returned', 'blue');
        }
      } else {
        flag.status = 'carried';
        flag.carrierId = toucher.id;
        flag.returnTimer = 0;
        toucher.carrierSpeedBoostTimer = Math.max(
          toucher.carrierSpeedBoostTimer,
          CTF_PICKUP_SPEED_DURATION
        );
        emitFeedback(state, {
          kind: 'flag_pickup',
          x: flag.x,
          y: flag.y + 1.0,
          z: flag.z,
          team: flag.team,
          attackerIsPlayer: toucher.isPlayer,
        });
        if (toucher.isPlayer) {
          pushEvent(state, 'Return flag to base', 'gold');
        }
      }
      continue;
    }

    const picker = findClosestUnitInRadius(
      state,
      flag.x,
      flag.z,
      CTF_PICKUP_RADIUS,
      (u) => u.team !== flag.team
    );
    if (!picker) continue;

    flag.status = 'carried';
    flag.carrierId = picker.id;
    picker.carrierSpeedBoostTimer = Math.max(
      picker.carrierSpeedBoostTimer,
      CTF_PICKUP_SPEED_DURATION
    );
    emitFeedback(state, {
      kind: 'flag_pickup',
      x: flag.x,
      y: flag.y + 1.0,
      z: flag.z,
      team: flag.team,
      attackerIsPlayer: picker.isPlayer,
    });
    if (picker.isPlayer) {
      pushEvent(state, 'Return flag to base', 'gold');
    }
  }
}