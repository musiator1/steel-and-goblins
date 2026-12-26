import type { MapId, Role, SimState } from './types';

export const ROLE_UNLOCK_COSTS: Record<Role, number> = {
  knight: 0,
  archer: 0,
  spearman: 150,
  mage: 250,
};

export const MAP_UNLOCK_COSTS: Record<MapId, number> = {
  courtyard: 0,
  blackmire: 200,
  citadel: 350,
};

export const REWARD_PARTICIPATION = 30;
export const REWARD_VICTORY = 40;
export const REWARD_PER_FLAG = 25;
export const REWARD_PER_KILL = 6;
export const REWARD_PER_ASSIST = 3;

export interface MatchRewardBreakdown {
  won: boolean;
  participation: number;
  victory: number;
  flags: number;
  kills: number;
  assists: number;
  total: number;
}

export function getRoleUnlockCost(role: Role): number {
  return ROLE_UNLOCK_COSTS[role];
}

export function getMapUnlockCost(mapId: MapId): number {
  return MAP_UNLOCK_COSTS[mapId];
}

export function computeMatchReward(state: SimState): MatchRewardBreakdown {
  const won = state.winner === 'blue';
  const blueCount = Math.max(1, state.config.blueCount);
  const redCount = Math.max(1, state.config.redCount);

  // Przy dużej przewadze liczebnej gracza (np. 20v1) nagroda za wygraną spada do 25%
  const teamScale = Math.min(1, Math.max(0.25, redCount / blueCount));
  const participation = REWARD_PARTICIPATION;
  const victory = won ? Math.round(REWARD_VICTORY * teamScale) : 0;
  const flags = Math.max(0, state.player.flags) * REWARD_PER_FLAG;
  const kills = Math.max(0, state.player.kills) * REWARD_PER_KILL;
  const assists = Math.max(0, state.player.assists) * REWARD_PER_ASSIST;

  return {
    won,
    participation,
    victory,
    flags,
    kills,
    assists,
    total: participation + victory + flags + kills + assists,
  };
}