import type { MapId } from '../types';
import { generateBlackmireMap } from './blackmire/data';
import { generateForestValleyMap } from './forestValley/data';
import type { MapData } from './types';

type MapDataGenerator = (seed?: number) => MapData;

const MAP_DATA_GENERATORS: Record<MapId, MapDataGenerator> = {
  courtyard: generateForestValleyMap,
  blackmire: generateBlackmireMap,
  // Placeholder until the 3rd final map is implemented
  citadel: generateForestValleyMap,
};

export function generateMapData(mapId: MapId, seed?: number): MapData {
  const gen = MAP_DATA_GENERATORS[mapId];
  return gen(seed);
}
