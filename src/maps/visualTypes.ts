import type * as THREE from 'three';

export interface MapVisual {
  group: THREE.Group;
  update?: (time: number) => void;
  dispose: () => void;
}
