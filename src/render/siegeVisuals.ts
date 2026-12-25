import * as THREE from 'three';
import type { MapData } from '../maps/types';
import { BARREL_HEIGHT, BARREL_RADIUS, CATAPULT_LAND_RADIUS, sampleCatapultArc } from '../sim/siege';
import type { SimState } from '../types';

export interface SiegeVisuals {
  setMap: (map: MapData) => void;
  sync: (state: SimState, time: number, isMenu: boolean) => void;
  dispose: () => void;
}

interface BallistaRig {
  root: THREE.Group;
  yawGroup: THREE.Group;
  pitchGroup: THREE.Group;
  loadedBolt: THREE.Object3D;
}

interface CatapultRig {
  root: THREE.Group;
  yawGroup: THREE.Group;
  armPivot: THREE.Group;
}

export function createSiegeVisuals(scene: THREE.Scene, map: MapData): SiegeVisuals {
  const group = new THREE.Group();
  scene.add(group);

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const matWood = trackMat(new THREE.MeshStandardMaterial({ color: 0x7c502b, roughness: 0.88 }));
  const matDarkWood = trackMat(new THREE.MeshStandardMaterial({ color: 0x4d3119, roughness: 0.92 }));
  const matIron = trackMat(new THREE.MeshStandardMaterial({ color: 0x34383f, roughness: 0.45, metalness: 0.72 }));
  const matRedBand = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xd93829, emissive: 0x4a0c05, emissiveIntensity: 0.35, roughness: 0.55 })
  );
  const matFuse = trackMat(
    new THREE.MeshBasicMaterial({ color: 0xffe066 })
  );
  const matBlueAccent = trackMat(new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.65 }));
  const matRedAccent = trackMat(new THREE.MeshStandardMaterial({ color: 0xc92a2a, roughness: 0.65 }));
  const matRope = trackMat(new THREE.MeshStandardMaterial({ color: 0xc7ad7c, roughness: 0.95 }));
  const matTargetRing = trackMat(
    new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.82, side: THREE.DoubleSide })
  );
  const matArcDot = trackMat(
    new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.85 })
  );

  // Wspólne geometrie
  const barrelBodyGeo = trackGeo(new THREE.CylinderGeometry(BARREL_RADIUS * 0.94, BARREL_RADIUS * 0.88, BARREL_HEIGHT, 12));
  const barrelBandGeo = trackGeo(new THREE.CylinderGeometry(BARREL_RADIUS * 1.0, BARREL_RADIUS * 1.0, 0.24, 12));
  const barrelHoopGeo = trackGeo(new THREE.TorusGeometry(BARREL_RADIUS * 0.95, 0.032, 6, 14));
  const fuseSparkGeo = trackGeo(new THREE.SphereGeometry(0.11, 6, 6));

  const barrelMeshes = new Map<string, { root: THREE.Group; spark: THREE.Mesh }>();
  const ballistaRigs = new Map<string, BallistaRig>();
  const catapultRigs = new Map<string, CatapultRig>();

  // Podgląd lądowania i trajektorii aktywnej katapulty
  const targetRing = new THREE.Mesh(
    trackGeo(new THREE.RingGeometry(CATAPULT_LAND_RADIUS - 0.35, CATAPULT_LAND_RADIUS, 32)).rotateX(-Math.PI / 2),
    matTargetRing
  );
  targetRing.visible = false;
  group.add(targetRing);

  const ARC_DOTS = 18;
  const arcDotGeo = trackGeo(new THREE.SphereGeometry(0.18, 6, 6));
  const arcDots: THREE.Mesh[] = [];
  for (let i = 0; i < ARC_DOTS; i++) {
    const d = new THREE.Mesh(arcDotGeo, matArcDot);
    d.visible = false;
    group.add(d);
    arcDots.push(d);
  }

  function clearRigs() {
    for (const b of barrelMeshes.values()) group.remove(b.root);
    for (const r of ballistaRigs.values()) group.remove(r.root);
    for (const c of catapultRigs.values()) group.remove(c.root);
    barrelMeshes.clear();
    ballistaRigs.clear();
    catapultRigs.clear();
    targetRing.visible = false;
    for (const d of arcDots) d.visible = false;
  }

  function buildForMap(m: MapData) {
    clearRigs();

    // Beczki wybuchowe
    for (const def of m.barrels ?? []) {
      const y = def.y ?? m.getHeight(def.x, def.z);
      const root = new THREE.Group();
      root.position.set(def.x, y, def.z);

      const body = new THREE.Mesh(barrelBodyGeo, matDarkWood);
      body.position.y = BARREL_HEIGHT * 0.5;
      body.castShadow = true;
      body.receiveShadow = true;
      root.add(body);

      const band = new THREE.Mesh(barrelBandGeo, matRedBand);
      band.position.y = BARREL_HEIGHT * 0.5;
      root.add(band);

      for (const hy of [0.18, BARREL_HEIGHT - 0.18]) {
        const hoop = new THREE.Mesh(barrelHoopGeo, matIron);
        hoop.rotation.x = Math.PI / 2;
        hoop.position.y = hy;
        root.add(hoop);
      }

      const spark = new THREE.Mesh(fuseSparkGeo, matFuse);
      spark.position.y = BARREL_HEIGHT + 0.1;
      spark.visible = false;
      root.add(spark);

      group.add(root);
      barrelMeshes.set(def.id, { root, spark });
    }

    // Balisty (lokalne -Z = przód)
    for (const def of m.ballistas ?? []) {
      const root = new THREE.Group();
      root.position.set(def.x, def.y, def.z);

      const accent = def.team === 'blue' ? matBlueAccent : matRedAccent;
      const base = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.68, 0.92, 0.95, 8)), matDarkWood);
      base.position.y = 0.48;
      base.castShadow = true;
      root.add(base);

      const yawGroup = new THREE.Group();
      yawGroup.position.y = 1.15;
      root.add(yawGroup);

      const pitchGroup = new THREE.Group();
      yawGroup.add(pitchGroup);

      const rail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.34, 0.24, 2.75)), matWood);
      rail.position.set(0, 0.05, -0.35);
      rail.castShadow = true;
      pitchGroup.add(rail);

      const armLeft = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.55, 0.18, 0.2)), matDarkWood);
      armLeft.position.set(-0.82, 0.06, -1.35);
      armLeft.rotation.y = 0.28;
      armLeft.castShadow = true;
      const armRight = armLeft.clone();
      armRight.position.x = 0.82;
      armRight.rotation.y = -0.28;
      pitchGroup.add(armLeft, armRight);

      const stringBar = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.025, 0.025, 2.95, 5)), matRope);
      stringBar.rotation.z = Math.PI / 2;
      stringBar.position.set(0, 0.08, -0.78);
      pitchGroup.add(stringBar);

      const flag = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.42, 0.26, 0.06)), accent);
      flag.position.set(0, -0.22, -1.3);
      pitchGroup.add(flag);

      const loadedBolt = new THREE.Group();
      const shaft = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.05, 0.05, 2.4, 6)), matWood);
      shaft.rotation.x = Math.PI / 2;
      shaft.position.set(0, 0.22, -0.8);
      const tip = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.11, 0.42, 6)), matIron);
      tip.rotation.x = -Math.PI / 2;
      tip.position.set(0, 0.22, -2.1);
      loadedBolt.add(shaft, tip);
      pitchGroup.add(loadedBolt);

      group.add(root);
      ballistaRigs.set(def.id, { root, yawGroup, pitchGroup, loadedBolt });
    }

    // Katapulty (lokalne -Z = przód)
    for (const def of m.catapults ?? []) {
      const root = new THREE.Group();
      root.position.set(def.x, def.y, def.z);
      const accent = def.team === 'blue' ? matBlueAccent : matRedAccent;

      const yawGroup = new THREE.Group();
      root.add(yawGroup);

      const bed = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.3, 0.36, 3.6)), matDarkWood);
      bed.position.y = 0.56;
      bed.castShadow = true;
      bed.receiveShadow = true;
      yawGroup.add(bed);

      const wheelGeo = trackGeo(new THREE.CylinderGeometry(0.56, 0.56, 0.26, 10));
      wheelGeo.rotateZ(Math.PI / 2);
      for (const sx of [-1.25, 1.25]) {
        for (const sz of [-1.2, 1.2]) {
          const w = new THREE.Mesh(wheelGeo, matWood);
          w.position.set(sx, 0.56, sz);
          w.castShadow = true;
          yawGroup.add(w);
        }
      }

      for (const sx of [-0.95, 0.95]) {
        const post = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.28, 1.9, 0.4)), matWood);
        post.position.set(sx, 1.5, -0.3);
        post.castShadow = true;
        yawGroup.add(post);
      }
      const crossBeam = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.2, 0.28, 0.32)), accent);
      crossBeam.position.set(0, 2.35, -0.3);
      yawGroup.add(crossBeam);

      const armPivot = new THREE.Group();
      armPivot.position.set(0, 0.86, -0.3);
      yawGroup.add(armPivot);

      const arm = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.32, 0.28, 3.6)), matWood);
      arm.position.set(0, 0.1, 1.55);
      arm.castShadow = true;
      const spoon = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.68, 0.48, 0.36, 10)), matIron);
      spoon.position.set(0, 0.28, 3.05);
      armPivot.add(arm, spoon);

      group.add(root);
      catapultRigs.set(def.id, { root, yawGroup, armPivot });
    }
  }

  buildForMap(map);

  return {
    setMap(nextMap) {
      buildForMap(nextMap);
    },

    sync(state, time, isMenu) {
      for (const b of state.barrels) {
        const vis = barrelMeshes.get(b.id);
        if (!vis) continue;
        vis.root.visible = b.alive;
        if (b.alive && b.fuseTimer > 0) {
          vis.spark.visible = true;
          const pulse = 1.1 + Math.sin(time * 55) * 0.45;
          vis.spark.scale.setScalar(pulse);
        } else {
          vis.spark.visible = false;
        }
      }

      for (const bl of state.ballistas) {
        const rig = ballistaRigs.get(bl.id);
        if (!rig) continue;
        rig.yawGroup.rotation.y = bl.yaw;
        rig.pitchGroup.rotation.x = bl.pitch + (bl.recoilTimer > 0 ? 0.12 * (bl.recoilTimer / 0.25) : 0);
        rig.loadedBolt.visible = bl.cooldown <= 0;
      }

      let activeCatapult = null;
      for (const cat of state.catapults) {
        const rig = catapultRigs.get(cat.id);
        if (!rig) continue;
        rig.yawGroup.rotation.y = cat.yaw;
        if (cat.armSwingTimer > 0) {
          const p = 1 - cat.armSwingTimer / 0.55;
          const swing = p < 0.28 ? -1.15 * (p / 0.28) : -1.15 * (1 - (p - 0.28) / 0.72);
          rig.armPivot.rotation.x = swing;
        } else {
          rig.armPivot.rotation.x = 0.22;
        }

        if (!isMenu && state.player.mountedSiegeKind === 'catapult' && state.player.mountedSiegeId === cat.id) {
          activeCatapult = cat;
        }
      }

      if (activeCatapult) {
        targetRing.visible = true;
        targetRing.position.set(activeCatapult.targetX, activeCatapult.targetY + 0.18, activeCatapult.targetZ);
        const pulse = 1 + Math.sin(time * 6) * 0.04;
        targetRing.scale.setScalar(pulse);

        for (let i = 0; i < ARC_DOTS; i++) {
          const t = (i + 1) / (ARC_DOTS + 1);
          const pt = sampleCatapultArc(
            activeCatapult.x,
            activeCatapult.y + 1.8,
            activeCatapult.z,
            activeCatapult.targetX,
            activeCatapult.targetY,
            activeCatapult.targetZ,
            activeCatapult.peakY,
            t
          );
          arcDots[i].visible = true;
          arcDots[i].position.set(pt.x, pt.y, pt.z);
        }
      } else {
        targetRing.visible = false;
        for (const d of arcDots) d.visible = false;
      }
    },

    dispose() {
      scene.remove(group);
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
  };
}