import type { MapId } from '../types';
import { generateBlackmireMap } from './blackmire/data';
import { generateCitadelMap } from './citadel/data';
import { generateForestValleyMap } from './forestValley/data';
import type { MapData } from './types';

type MapDataGenerator = (seed?: number) => MapData;

const MAP_DATA_GENERATORS: Record<MapId, MapDataGenerator> = {
  courtyard: generateForestValleyMap,
  blackmire: generateBlackmireMap,
  citadel: generateCitadelMap,
};

export function generateMapData(mapId: MapId, seed?: number): MapData {
  const gen = MAP_DATA_GENERATORS[mapId];
  return gen(seed);
}