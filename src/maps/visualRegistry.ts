import type { MapId } from '../types';
import { buildBlackmireVisual } from './blackmire/visual';
import { buildForestValleyVisual } from './forestValley/visual';
import type { MapData } from './types';
import type { MapVisual } from './visualTypes';

type MapVisualBuilder = (map: MapData) => MapVisual;

const MAP_VISUAL_BUILDERS: Record<MapId, MapVisualBuilder> = {
  courtyard: buildForestValleyVisual,
  blackmire: buildBlackmireVisual,
  // Placeholder until the 3rd final map is implemented
  citadel: buildForestValleyVisual,
};

export function buildMapVisual(map: MapData): MapVisual {
  const build = MAP_VISUAL_BUILDERS[map.id];
  return build(map);
}
