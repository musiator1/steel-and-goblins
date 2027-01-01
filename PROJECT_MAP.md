# Steel & Goblins — PROJECT_MAP

## 1. Overview & Stack
- Browser 3D arena CTF game (desktop + touch landscape).
- Stack (wg `#credits-modal`, do ew. potwierdzenia w `package.json`): Three.js `^0.188.0`, `@dimforge/rapier3d-compat` `^0.21.0`, Vite `^8.4.5`, TypeScript `~7.1.2`.
- Entry: `index.html` -> `/src/main.ts` (`import './style.css'`).
- Na urządzeniach dotykowych gra wymusza układ landscape (`viewport-fit=cover`, `#rotate-overlay`).
- Zastosowana konwencja: w tym pliku nie ma implementacji — przed edycją konkretnego modułu wklej jego pełny plik źródłowy.

## 2. File Tree (`src/`, orientacyjne rozmiary)
src/
├── main.ts (20 KB)            # orkiestrator pętli gry i faz [zweryfikowano + patch wdrożony]
├── types.ts (6.5+ KB)         # współdzielone kontrakty danych (+ interactables) [zweryfikowano]
├── config.ts (9+ KB)          # stałe fizyki, balansu, interactables, CTF, AI, menu [zweryfikowano]
├── style.css (58 KB)          # wszystkie style (desktop + mobile + modale)
├── vite-env.d.ts (0.25 KB)
├── sim.ts (0.3 KB)            # barrel re-eksportujący `src/sim/*`
├── sim/
│   ├── step.ts (8+ KB)        # krok symulacji (+ drabiny, balisty, katapulty, launch) [zweryfikowano]
│   ├── spawn.ts (14+ KB)      # cykl życia świata, spawny (+ build/reset/release interactables) [zweryfikowano]
│   ├── combat.ts (17.5+ KB)   # obrażenia, blok, ataki (+ beczki, release on death) [zweryfikowano]
│   ├── projectiles.ts (12+ KB)# pociski (+ ballista_bolt, trafienia w beczki) [zweryfikowano + patch przekazany]
│   ├── ctf.ts (6.8 KB)
│   ├── interactables.ts       # drabiny, katapulty, balisty, beczki wybuchowe (rozmiar do uzupełnienia) [zweryfikowano + patch wdrożony]
│   └── helpers.ts (3.8 KB)
├── ai.ts (35 KB)              # boty + zahardkodowane lane waypoints
├── maps/                      # niezmieniane podczas prac nad interactables
│   ├── types.ts (2.5+ KB)     # geometria map + opcjonalne definicje interactables
│   ├── dataRegistry.ts (0.6 KB)
│   ├── visualTypes.ts (0.15 KB)
│   ├── visualRegistry.ts (0.65 KB)
│   ├── shared/                # współdzielone helpery map (rozmiary do uzupełnienia)
│   │   ├── math.ts
│   │   ├── terrain.ts
│   │   ├── textures.ts
│   │   └── visualKit.ts
│   ├── forestValley/  data.ts, textures.ts, visual.ts   # [na shared/; rozmiary do uzupełnienia]
│   ├── blackmire/     data.ts, textures.ts, visual.ts   # [na shared/; rozmiary do uzupełnienia]
│   └── citadel/       data.ts, textures.ts, visual.ts   # [na shared/; rozmiary do uzupełnienia]
├── render.ts (~22 KB, rozmiar do ew. odświeżenia) # renderer Three.js + kamera [zweryfikowano + patch przekazany]
│   ├── entities.ts (rozmiar do odświeżenia)       # meshe jednostek, flag, pocisków, FX i interactables [zweryfikowano + patch przekazany]
│   ├── characterModels.ts (54 KB)                # [exports only]
│   ├── characterAnim.ts (30 KB)                  # [exports only]
│   ├── particles.ts (5.8 KB)
│   └── overlay.ts (5.8 KB)
├── audio.ts (rozmiar do odświeżenia)
├── hud.ts (23+ KB)            # HUD + interact prompt / mobile button [zweryfikowano]
├── input.ts (18+ KB)          # wejście desktop/touch (+ KeyE / #btn-interact, KeyQ special) [zweryfikowano]
├── menu.ts (18 KB)
├── modals.ts (14.5 KB)
├── mobile.ts (4.1 KB)
├── onboarding.ts (10 KB)      # niezmieniany podczas prac nad interactables
├── saveService.ts (10 KB)
├── economy.ts (1.7 KB)
├── ads.ts (2.8 KB)
├── portalAdapter.ts (5 KB)
└── perfOverlay.ts (2.1 KB)

## 3. Core Types & Constants

### `src/types.ts` [zweryfikowano]
- Unions:
  - `Team`: `'blue' | 'red'`
  - `Role`: `'knight' | 'spearman' | 'archer' | 'mage'`
  - `FlagStatus`: `'home' | 'carried' | 'dropped'`
  - `MatchPhase`: `'playing' | 'ended'`
  - `EventTone`: `'blue' | 'red' | 'gold' | 'neutral'`
  - `GameMode`: `'ctf' | 'king'`
  - `MapId`: `'courtyard' | 'blackmire' | 'citadel'`
  - `ProjectileKind`: `'arrow' | 'magic_bolt' | 'thrown_spear' | 'frost_orb' | 'ballista_bolt'`
  - `AnimState`: `'idle' | 'run' | 'jump' | 'attack' | 'block' | 'special' | 'stun' | 'freeze' | 'dead'`
  - `FeedbackKind`: `'swing' | 'dash_start' | 'spear_throw' | 'spear_stick' | 'spear_pickup' | 'shoot_arrow' | 'arrow_stick' | 'volley_start' | 'cast_bolt' | 'magic_blast' | 'cast_frost' | 'frost_blast' | 'catapult_launch' | 'ballista_enter' | 'ballista_exit' | 'ballista_fire' | 'barrel_explode' | 'hit' | 'guard_break' | 'kill' | 'jump' | 'land' | 'flag_pickup' | 'flag_drop' | 'flag_return' | 'flag_score' | 'match_end'`
- Key Interfaces:
  - `MatchConfig`: `{ mode: GameMode; mapId: MapId; blueCount: number; redCount: number; playerRole?: Role }` *(nieaktualny komentarz przy `playerRole?: Role`: „do czasu aktualizacji menu.ts; domyślnie 'knight'”)*
  - `ModeOption` / `MapOption`: `{ id, label, available, note? }`
  - `Vec3`: `{ x, y, z }`; `CameraPose`: `{ pos: Vec3; dir: Vec3 }`
  - `Command`: `{ moveX, moveZ, jump, aimYaw, aimDirX, aimDirY, aimDirZ, attack, block, special, interact?: boolean }` *(nieaktualny komentarz przy `interact?: boolean`: „do czasu aktualizacji main.ts”, choć `main.ts` już go przekazuje)*
  - `RoleStats`: `{ label, specialLabel, maxHp, speed, attackRange, attackDamage, attackCooldown, preferredRange, projectileSpeed (0=melee), blockReduction (0..1), blockSpeedMult, specialCooldown, guardHitDamage }`
  - `UnitSpawnDef`: `{ team, role, x, z, isPlayer? }`
  - `Unit`: identity (`id, name, team, role, pendingRole, isPlayer`), vitals/guard (`alive, hp, maxHp, guard, maxGuard, guardRegenDelayTimer, isBlocking`), statuses/timers (`stunTimer, freezeTimer, chillTimer, specialCooldown, specialMaxCooldown, specialActiveTimer, attackSlowTimer, carrierSpeedBoostTimer, hasSpear`), pos/spawn (`x, y, z, yaw, spawnX, spawnZ`), stats (`kills, deaths, assists, flags`), combat/anim (`attackTimer, swingTimer, swingDuration, attackComboStep: 0|1, animState, speedNorm, hitFlashTimer, blockFlashTimer, respawnTimer, regenDelayTimer, recentDamagers: Map<number, number>`), AI (`focusTargetId, focusTimer, followPlayer, escortTimer, escortOrbitDir, escortFlipTimer, escortFlipCooldown`), physics/dash/launch/interact (`kbX, kbY, kbZ, kbTimer, launchVx, launchVz, launchTimer, launchMaxTimer, launchAirControl, onLadderId: number|null, occupiedBallistaId: number|null, dashTimer, dashDirX, dashDirZ, dashHitIds: Set<number>, body: RAPIER.RigidBody, collider: RAPIER.Collider, wasGrounded`).
  - `Projectile`: `{ id, kind, ownerId, team, damage, guardDamage, knockback, radius, gravity, splashRadius, x/y/z, vx/vy/vz, life }`
  - `DroppedSpear`: `{ id, ownerId, team, x/y/z, dirX/Y/Z, pickupX/Z, returnTimer, pickupDelay }`
  - `StuckArrow`: `{ id, team, x/y/z, dirX/Y/Z, life, maxLife }`
  - `AreaEffectFx`: `{ id, kind: 'magic_blast'|'frost_blast'|'barrel_blast', team, x/y/z, maxRadius, age, duration }`
  - `GameFlag`: `{ team, status, homeX/Z, x/y/z, carrierId, returnTimer }`
  - `LadderState`: `{ id, x, z, bottomY, topY, normalX, normalZ, halfWidth, reach, exitForward }`
  - `CatapultState`: `{ id, team?, x, y, z, facingYaw, landing: Vec3, arcHeight, cooldownDuration, cooldownTimer, armAnimTimer }`
  - `BallistaState`: `{ id, team?, x, y, z, baseYaw, yawHalfArc, yaw, pitch (+ = w górę, elewacja lufy), reloadDuration, reloadTimer, occupiedByUnitId: number|null }`
  - `BarrelState`: `{ id, x, y, z, alive, respawnDuration, respawnTimer, collider: RAPIER.Collider|null }`
  - `InteractPrompt`: `{ kind: 'catapult'|'ballista_enter'|'ballista_exit', label, key, blocked? }`
  - `HudEvent`: `{ id, text, tone }`; `KillNotice`: `{ id, role, victimName }`; `FlagMarker`: `{ id: 'blue'|'red'|'base', x, y, label, visible }`
  - `FeedbackEvent`: `{ id, kind, x/y/z, team?, role?, amount?, isBlocked?, isHeavy?, isFreeze?, isKill?, attackerIsPlayer?, targetIsPlayer?, isVictory? }`
  - `SimState`: `{ world: RAPIER.World, map: MapData, config, units, player, projectiles, droppedSpears, stuckArrows, effects, flags, ladders, catapults, ballistas, barrels, barrelColliderToId: Map<number, number>, interactPrompt: InteractPrompt|null, colliderToUnit: Map<number, Unit>, staticWallHandles: Set<number>, blueFlags, redFlags, blueKills, redKills, matchTimeLeft, isOvertime, matchPhase, winner, events, killNotice, simTime, blueWaveTimer, redWaveTimer, feedbackEvents, hitStopTimer, manualPlayerRespawn }`

### `src/config.ts` [zweryfikowano]
- Physics & unit capsule: `FIXED_STEP = 1/60`, `MAX_FRAME_TIME = 0.05`, `JUMP_IMPULSE = 6.5`, `UNIT_RADIUS = 0.45`, `UNIT_HALF_HEIGHT = 0.45`, `UNIT_FEET_OFFSET = 0.90`, `UNIT_CHEST_OFFSET = 0.35`, `GROUND_RAY_LENGTH = UNIT_FEET_OFFSET + 0.16`, `SWING_DURATION = 0.24`.
- Guard & block: `GUARD_MAX = 100`, `GUARD_REGEN_DELAY = 1.2`, `GUARD_REGEN_RATE = 25`, `GUARD_BREAK_STUN = 0.9`, `GUARD_BREAK_REGEN_DELAY = 1.6`, `BLOCK_HALF_ANGLE_DEG = 70` (`BLOCK_CONE_COS`), `BLOCK_KNOCKBACK_MULT = 0.45`.
- Roles (`ROLE_ORDER = ['knight','spearman','archer','mage']`, `ROLE_STATS`):
  - `knight`: 120 HP, spd 7.0, melee rng 2.8 / dmg 30 / cd 0.58, blk 0.75 / 0.55x, `DASH` cd 9.0 (`KNIGHT_CLEAVE_*`, `KNIGHT_DASH_*`, `KNIGHT_SPECIAL_*`).
  - `spearman`: 100 HP, spd 7.2, melee rng 4.3 / dmg 26 / cd 0.62, blk 0.45 / 0.65x, `THROW` cd 0.6 + retrieve / 5 s auto-return (`SPEAR_*`, `FIST_*`).
  - `archer`: 80 HP, spd 7.4, proj 38 / rng 30 / dmg 20 / cd 0.72, blk 0.25 / 0.70x, `VOLLEY` cd 11.0 dur 3.0 (`ARCHER_*`, `ARROW_*`).
  - `mage`: 75 HP, spd 6.9, proj 19 / rng 14 / dmg 22 / cd 0.85, blk 0.35 / 0.70x, `FROST` cd 10.0 (`MAGE_BOLT_*`, `MAGE_FROST_*`, `MAGIC_BOLT_GRAVITY`).
- Interactive map objects:
  - Drabiny: `LADDER_CLIMB_SPEED = 5.4`, `LADDER_DESCEND_SPEED = 4.0`, `LADDER_CLIMB_DOT_THRESHOLD = 0.35`, `LADDER_DEFAULT_REACH = 1.05`, `LADDER_DEFAULT_EXIT_FORWARD = 0.95`.
  - Katapulty: `CATAPULT_GRAVITY = 15.0` (zgodne z grawitacją świata Rapier), `CATAPULT_INTERACT_RADIUS = 2.8`, `CATAPULT_COOLDOWN = 14.0`, `CATAPULT_ARC_HEIGHT = 12.0`, `CATAPULT_AIR_CONTROL_SPEED = 4.5`, `CATAPULT_ARM_ANIM_DURATION = 0.65`.
  - Balisty: `BALLISTA_INTERACT_RADIUS = 2.5`, `BALLISTA_SEAT_BACK = 1.15`, `BALLISTA_MUZZLE_FORWARD = 1.25`, `BALLISTA_MUZZLE_HEIGHT = 1.15`, `BALLISTA_DEFAULT_YAW_HALF_ARC = Math.PI / 3` (`±60°`), `BALLISTA_ELEV_MIN = -0.35`, `BALLISTA_ELEV_MAX = 0.42`, `BALLISTA_RELOAD_TIME = 1.85`, `BALLISTA_BOLT_SPEED = 56`, `BALLISTA_BOLT_GRAVITY = 2.6`, `BALLISTA_BOLT_LIFE = 1.6`, `BALLISTA_BOLT_RADIUS = 0.24`, `BALLISTA_BOLT_DAMAGE = 95`, `BALLISTA_BOLT_GUARD_DAMAGE = GUARD_MAX`, `BALLISTA_BOLT_KNOCKBACK = 13.0`.
  - Beczki wybuchowe: `BARREL_RADIUS = 0.48`, `BARREL_HEIGHT = 1.05`, `BARREL_BLAST_RADIUS = 5.4`, `BARREL_DAMAGE = 55`, `BARREL_GUARD_DAMAGE = GUARD_MAX`, `BARREL_KNOCKBACK_H = 11.5`, `BARREL_KNOCKBACK_Y = 9.8`, `BARREL_AIR_CONTROL_SPEED = 2.6`, `BARREL_RESPAWN_TIME = 30.0`.
- Respawns & player: `RESPAWN_TIME = 3.0`, `BOT_WAVE_INTERVAL = 9.0`, `BOT_WAVE_MIN_WAIT = 3.0`, `BOT_WAVE_FLAG_AWAY_RATE = 0.78`, `BOT_RESPAWN_MIN = 6.5` / `BOT_RESPAWN_MAX = 10.5` *(nieużywane pozostałości obok aktywnych `BOT_WAVE_*`)*, `PLAYER_REGEN_DELAY = 4.0`, `PLAYER_REGEN_RATE = 10`, `ASSIST_WINDOW = 8.0`.
- Camera & menu defaults: `CAM_DIST = 5.5`, `CAM_HEIGHT = 2.2`, `TURN_SPEED = 2.4`, `PITCH_SPEED = 1.6`, `PITCH_MIN/MAX = -0.35/1.1`, `BASE_FOV = 65`, `DASH_FOV = 71.5`, `MIN/MAX_TEAM_SIZE = 1/20`, `DEFAULT_MATCH_CONFIG` (`ctf`, `courtyard`, `knight`, 8v8).
- Options: `MODE_OPTIONS` (`ctf` available, `king` unavailable `'Soon'`); `MAP_OPTIONS` (`courtyard` = Forest Valley, `blackmire` = Blackmire, `citadel` = Royal Citadel); `ROLE_DESCRIPTIONS`, `MAP_DESCRIPTIONS`, `BOT_NAMES`.
- CTF, AI & Feel: `CTF_SCORE_LIMIT = 3`, `CTF_TIME_LIMIT = 240`, `CTF_AUTO_RETURN_TIME = 15`, `CTF_CARRIER_SPEED_MULT = 0.92`, `CTF_PICKUP_RADIUS = 1.75`, `CTF_SCORE_RADIUS = 2.5`, `CTF_PICKUP_SPEED_MULT = 1.5`, `CTF_PICKUP_SPEED_DURATION = 2.5`; `AI_*` (`AI_BODYGUARD_TARGET_WEIGHT = 1.6`, `AI_ESCORT_*`, `AI_FOCUS_*`); `FEEDBACK_MAX_EVENTS = 64`, `HITSTOP_*` (`HITSTOP_KILL = 0.055`, `HITSTOP_HEAVY = 0.045`, `HITSTOP_BREAK = 0.05`).

## 4. Modules

### Core / Entry
#### `src/main.ts` [zweryfikowano + patch wdrożony]
- Role: bootstrap aplikacji, pętla gry (fixed timestep), spinanie modułów, `appPhase` (`'menu' | 'playing'`), pauza, pointer lock, orientacja, `webglcontextlost` i nagrody po meczu.
- Exports: brak (wywołuje `void start()`).
- Stałe lokalne: `MAX_SUBSTEPS = 4`, `CONTEXT_LOST_RELOAD_DELAY_MS = 3500`.
- Pomocnicze lokalne (dodane w patchu): `clamp(v, min, max)`, `wrapAngle(a)`.
- Kontrakty wywołań:
  - `stepSimulation(sim, { moveX, moveZ, jump, aimYaw, aimDirX, aimDirY, aimDirZ, attack, block, special, interact }, FIXED_STEP)`
  - `render.sync(sim, input.yaw, input.pitch, getCamDist, inMenu, menuTime)` + `render.draw()`
  - `hud.update(sim, inMenu, isPaused, input.isScoreboardOpen(), markers, now)`
  - `hud.setMatchReward?.(reward, { doubled, adBusy?, adError? })`
  - `onboarding.update(frameTime, { active, movedOrActed })`
  - `perfOverlay.record({ frameMs, simMs, renderMs, drawCalls, triangles, aliveUnits, totalUnits, projectiles })`
- Zachowanie & Gotchas:
  - Ustawia `sim.manualPlayerRespawn = true`; `interact` liczy się do `movedOrActedThisMatch`.
  - **Celowanie balistą (naprawione):** gdy gracz jest na baliście przed krokiem fizyki, `main.ts` omija `computePlayerAimDir(sim, render.getCameraPose())` (które powodowało sprzężenie zwrotne i dryf elewacji do `BALLISTA_ELEV_MAX`). Liczy `yawDiff = clamp(wrapAngle(input.yaw - b.baseYaw), -b.yawHalfArc, b.yawHalfArc)` i `aimPitch = clamp(b.pitch - input.pitch, BALLISTA_ELEV_MIN, BALLISTA_ELEV_MAX)` (`input.pitch` ma znak odwrotny względem `BallistaState.pitch`). Po kroku bez hitstopu: jeśli dalej na baliście -> `input.yaw = ballistaAfter.yaw`, `input.pitch = 0` (bufor delty, brak martwej strefy); jeśli opuścił/spadł/zginął -> `input.yaw = ballistaBefore.yaw`, `input.pitch = clamp(-ballistaBefore.pitch, PITCH_MIN, PITCH_MAX)`.
  - **Hitstop (naprawione):** `input.consumeActionBuffers()` uruchamia się wyłącznie gdy `!wasHitStop`, więc pojedyncze wciśnięcia `E`/`Q`/`Space`/`F`/`LMB` w trakcie ~45–55 ms hitstopu nie przepadają.
  - `hideLoadingOverlay()` po transition / 450 ms usuwa `#loading-overlay` z DOM (`overlay.remove()`).
  - Akumulator ograniczony przez `MAX_FRAME_TIME` i `MAX_SUBSTEPS = 4` (przy nadmiarze zeruje `accumulator = 0`).
  - `matchRunId` chroni async `showRewardedAd('double_match_reward')` przed przyznaniem nagrody po resecie/wyjściu do menu.
  - Podczas `contextLost` pętla pomija zarówno `render.sync(...)`, jak i `render.draw()`. Wyjście z pointer locka (desktop, żywy gracz, brak modala/reklamy), `blur`, `visibilitychange: hidden`, `pagehide` i `is-portrait-blocked` pauzują grę; po `onContextRestored` gra zostaje w pauzie.
  - `syncMapForConfig(config)` przebudowuje mapę (`generateMapData` + `setSimulationMap` + `render.setMap`) tylko przy zmianie `mapId`; inaczej woła `applyMatchConfig`.
  - `renderVersionBadge()` wpisuje wersję w `#menu-version` i przełącza `.is-playtest`.

### Simulation (`src/sim.ts` & `src/sim/*`)
#### `src/sim.ts` (barrel)
- Re-exports:
  - `./sim/combat`: `computeCameraDistance`, `computePlayerAimDir`
  - `./sim/spawn`: `applyMatchConfig`, `createSimulation`, `resetSimulation`, `respawnUnit`, `setSimulationMap`, `setUnitRespawnRole`, `switchUnitRole`, `triggerPlayerRespawn`
  - `./sim/step`: `stepSimulation`

#### `src/sim/helpers.ts`
- Role: alokacja ID, granice mapy, pozycje baz flag, LOS, zdarzenia HUD/feedback, wyszukiwanie jednostek, spawner pocisków.
- Exports: `allocUnitId`, `allocProjectileId`, `allocSpearId`, `allocStuckArrowId`, `allocFxId`, `allocKillNoticeId`, `clampX(state, v)`, `clampZ(state, v)` (margines `1.5`), `getFlagHomePos(map, team)`, `getFlagHomeY(map, team)` (`getHeight + 0.3`), `emitFeedback(state, ev)`, `pushEvent(state, text, tone)` (maks. `6`), `hasLineOfSight(state, x1, y1, z1, x2, y2, z2)`, `removeOwnerSpears(state, ownerId)`, `findClosestUnitInRadius(state, x, z, radius, filter)`, `spawnProjectile(state, shooter, cmd, kind, speed, damage, guardDamage, knockback, radius, gravity, life, splashRadius)`.
- Gotchas: liczniki ID są globalne na poziomie modułu (nie zerują się przy resecie/zmianie mapy); `hasLineOfSight` sprawdza wyłącznie `state.staticWallHandles`; `spawnProjectile` startuje `0.78` przed jednostką na `y + UNIT_CHEST_OFFSET`.

#### `src/sim/interactables.ts` [zweryfikowano + patch wdrożony]
- Role: budowa, reset, obsługa i prompt dla drabin, katapult, balist oraz beczek wybuchowych.
- Exports: `BarrelDamagePayload`, `BarrelDamageHandler`, `buildInteractables(state, map)`, `resetInteractables(state)`, `releaseUnitInteractables(state, u)`, `launchPlayerFromCatapult(state, u, c): boolean`, `exitBallista(state, u): boolean`, `tryInteractWithNearby(state, u): 'ballista_enter' | 'catapult_launch' | null`, `updateOccupiedBallista(state, u, cmd, allowFire): boolean`, `LadderStepResult`, `updateLadderForPlayer(state, u, cmd, grounded, velY)`, `detonateBarrel(state, startBarrel, detonatorTeam, sourceUnitId, onDamageUnit?): number`, `tryHitBarrelByHandle(state, colliderHandle, detonatorTeam, sourceUnitId, onDamageUnit?): boolean`, `tryHitBarrelsInSphere(state, x, y, z, radius, detonatorTeam, sourceUnitId, onDamageUnit?): number`, `updateInteractables(state, dt)`, `computeInteractPrompt(state)`.
- Zachowanie & Gotchas:
  - Drabiny, katapulty i balisty działają **tylko dla gracza** (`u.isPlayer`); boty z nich nie korzystają.
  - Globalny licznik `nextInteractId = 1` (nie zeruje się przy resecie).
  - Tolerancja wysokości przy szukaniu balisty/katapulty: `|u.y - UNIT_FEET_OFFSET - obj.y| <= 2.2`.
  - Priorytet `tryInteractWithNearby`: balista -> katapulta; priorytet `computeInteractPrompt`: `ballista_exit` -> `ballista_enter` -> `catapult` (z `blocked: true` przy niesionej fladze lub cooldownie ``Reloading ${Math.ceil(...)}s``).
  - **Drabina:** chwyt w strefie `|sideDist| <= halfWidth + 0.25`, `frontDist` w `[-0.25, reach]`, `feetY` w `[bottomY - 0.35, topY + 0.15]`; wspinaczka gdy ruch w stronę ściany (`intoWallDot > 0.35`), złapanie w locie przy `!grounded && velY < -0.5 && feetY > bottomY + 0.4`, odczepienie przy `intoWallDot < -0.35` lub na dole (`grounded && feetY <= bottomY + 0.12`), bez ruchu zsuwanie `LADDER_DESCEND_SPEED`; na szczycie (`feetY >= topY - 0.12`) teleport na `x - normalX * exitForward`, `y = topY + UNIT_FEET_OFFSET + 0.06`, `z - normalZ * exitForward`. **Nie blokuje nosiciela flagi**.
  - **Katapulta:** ograniczona do `def.team` (jeśli podane) i blokowana przy niesieniu flagi; trajektoria liczona wprost do `landing` (nie zależy od `facingYaw`) dla `CATAPULT_GRAVITY = 15.0`, `startY = c.y + UNIT_FEET_OFFSET + 0.35`, `apexY = Math.max(startY, targetY) + Math.max(4, arcHeight)`, `flightTime = Math.max(0.5, tUp + tDown)`, `launchMaxTimer = flightTime + 0.6`, air control `CATAPULT_AIR_CONTROL_SPEED`.
  - **Balista:** `def.team` to tylko kolor/sztandar (wejść może gracz dowolnej drużyny); **nie blokuje nosiciela flagi**. `setTranslation` sadza gracza w odległości `BALLISTA_SEAT_BACK` za balistą **bez sprawdzania kolizji ze ścianą/krawędzią** (`exitBallista` zostawia gracza w miejscu siedziska). `b.yaw` przycinany do `baseYaw ± yawHalfArc`, `b.pitch = asin(clamp(cmd.aimDirY, -1, 1))` przycinany do `BALLISTA_ELEV_MIN/MAX`; pocisk `kind: 'ballista_bolt'`, przy strzale `u.swingTimer = u.swingDuration = 0.24`.
  - **Beczka wybuchowa:** jeden stały `RigidBody` z koliderami cylindrycznymi **celowo poza `staticWallHandles`** (nie blokuje `hasLineOfSight`). `detonateBarrel` używa iteracyjnej kolejki BFS i natychmiast ustawia `alive = false` + wyłącza kolider (brak ryzyka nieskończonej pętli). Eksplozja (`barrel_blast`, `duration: 0.42`, `cy = y + BARREL_HEIGHT * 0.55`) odrzuca **obie drużyny** (w tym sojuszników, zwalnia z drabin/balist przez `releaseUnitInteractables`) w górę i na boki z `falloff = 1 - 0.35 * (dist / BARREL_BLAST_RADIUS)` (`launchMaxTimer = 0.85`, air control tylko dla gracza), a obrażenia (`unblockable: true`, na razie płaskie `BARREL_DAMAGE` w całym promieniu — sąsiadujące beczki kumulują obrażenia w łańcuchu, `threatDir = -n`) zadaje tylko wrogom (`u.team !== detonatorTeam`). Reakcja łańcuchowa w `BARREL_BLAST_RADIUS` dziedziczy drużynę i sprawcę. Respawn po `respawnDuration` (dom. `30 s`).
  - **`tryHitBarrelsInSphere` (naprawione):** sprawdza `hasLineOfSight(state, x, originY, z, barrel.x, barrelCy, barrel.z)` z `originY = Math.max(state.map.getHeight(x, z) + 0.6, y)`, więc zaklęcia maga nie detonują beczek przez cienkie mury (kolidery beczek nie są w `staticWallHandles`, więc promień nie blokuje się na samej beczce).

#### `src/sim/spawn.ts` [zweryfikowano]
- Role: cykl życia `RAPIER.World` (`gravity y = -15`), budowa koliderów mapy, formacje spawnu, tworzenie/respawn/zmiana klas jednostek oraz inicjalizacja/reset obiektów interaktywnych.
- Exports: `createSimulation(initialConfig, map): Promise<SimState>`, `setSimulationMap(state, map, config)`, `applyMatchConfig(state, config)`, `resetSimulation(state)`, `respawnUnit(state, u): boolean`, `setUnitRespawnRole(state, unit, newRole): boolean`, `triggerPlayerRespawn(state): boolean`, `switchUnitRole(state, unit, newRole)`.
- Gotchas:
  - `'courtyard'` ma zahardkodowane spawny (Blue `z = 55.5..61.5`, Red `z = -55.5..-61.5` oraz wyjątki dla `redBots = 1/2/3`); inne mapy generują rzędy za `blueKingSpawn`/`redKingSpawn` (`back = 2.6 + row * 2.3`, maks. `10`/rz., krok X `2.2`). Gracz zawsze w środku pierwszego rzędu Blue.
  - Kolejność klas botów: Blue `['spearman', 'archer', 'mage', 'knight']`, Red `ROLE_ORDER`.
  - `buildMapColliders`: `trimesh` (`map.terrain`), `cuboid` (`map.boxes`, pomija `kind === 'road'`, ignoruje `rotX`, stosuje `rotY`), `cylinder` (`cylinders`/`trees` z `collidable`), `ball` (`Math.min(sx, sz) * 0.42` dla `boulders`) — wszystkie w `state.staticWallHandles`. Kolidery beczek buduje osobno `buildInteractables` (wywoływane w `createSimulation` i `setSimulationMap` zaraz po `buildMapColliders`).
  - `createUnit` inicjalizuje pola `kbY = 0`, `launchVx/Vz/Timer/MaxTimer/AirControl = 0`, `onLadderId = null`, `occupiedBallistaId = null`.
  - `resetSimulation` woła `applyMatchConfig`, które po usunięciu ciał jednostek wywołuje `resetInteractables(state)` (resetuje katapulty, balisty, beczki, `interactPrompt` i pola lotu/interakcji na jednostkach). `respawnUnit` woła `releaseUnitInteractables(state, u)` oraz `u.body.setGravityScale(1.0, true)`.
  - Kapsuła jednostki: zablokowane rotacje, `friction = 0` (`Min`), `restitution = 0` (`Min`). `main.ts` używa pary `setUnitRespawnRole` + `triggerPlayerRespawn` zamiast `switchUnitRole`.
  - Domyślnie `manualPlayerRespawn = false` (`main.ts` przestawia na `true`).

#### `src/sim/step.ts` [zweryfikowano]
- Role: pojedynczy krok symulacji (`dt`): hitstop, timery, regen, check podłoża, lot balistyczny, drabiny, balisty, katapulty, ruch, `animState`, `world.step()`, podsystemy i fale respawnów.
- Exports: `stepSimulation(state: SimState, playerCmd: Command, dt: number)`.
- Kolejność: `matchPhase` check -> `hitStopTimer` (przy `> 0` wraca na samym początku) -> pętla jednostek (timery, regen guard/HP gracza, raycast podłoża `GROUND_RAY_LENGTH` + `land` przy `vel.y < -3.0`, `kbY`, knockback decay `/ 0.22`, aktualizacja `launchTimer`, obsługa zajętej balisty -> `onBallista` / `stun||freeze` / `dash` / `computeBotCommand`/`playerCmd` z `tryInteractWithNearby`, special/block/attack, `launchTimer` air-control albo `updateLadderForPlayer` albo ruch naziemny/woda/bagno + skok, `gravityScale`, `setLinvel`, `animState`) -> `world.step()` -> sync `u.x/y/z` -> `updateInteractables` -> `updateProjectiles` -> `updateDroppedSpears` -> `updateStuckArrows` -> `updateAreaEffects` -> `updateFlagsAndTimer` -> `computeInteractPrompt` -> `blueWaveTimer`/`redWaveTimer` (przy fladze poza bazą tykają × `BOT_WAVE_FLAG_AWAY_RATE`).
- Gotchas:
  - Przód z `aimYaw`: `(-sin(yaw), -cos(yaw))`; prawo: `(cos(yaw), -sin(yaw))`.
  - **Interakcje:** wyjście z balisty (`playerCmd.interact`) ustawia `interactHandled = true`, co blokuje ponowne wejście w tej samej klatce, ale pozwala już w niej normalnie zaatakować/zablokować/użyć specjala. Przy wejściu na balistę (`ballista_enter`) `updateOccupiedBallista` idzie z `allowFire = false` (brak przypadkowego strzału). `stun`/`freeze` **nie wyrzucają** gracza z balisty (ustawiają tylko `allowFire = false`); operator balisty nadal otrzymuje obrażenia.
  - **Zachowanie na drabinie:** `cmd.jump` nie robi nic (brak zeskoku spacją); gracz może **blokować** (`u.isBlocking`) oraz **atakować** (`executeAttack`); blokada specjala dotyczy tylko `knight` (`spearman`, `archer`, `mage` mogą rzucać włócznią, odpalać `volley` i `frost`). `stunTimer > 0`, `freezeTimer > 0` i `dashTimer > 0` odczepiają od drabiny (`onLadderId = null`).
  - **Lot i grawitacja:** `launchTimer` kończy się przy `(grounded && vel.y <= 0 && elapsed > 0.2) || launchTimer <= 0`; podczas `stun`/`freeze` pęd `launchVx/launchVz` jest zachowywany. Boty odrzucone beczką mają `launchAirControl = 0`, więc AI nie nadpisuje wektora lotu `vx`/`vz`. `knight` ma zablokowanego `DASH` w locie (`launchTimer > 0`) i na drabinie (`onLadderId !== null`). `desiredGravity = (u.onLadderId !== null || onBallista) ? 0.0 : 1.0`.
  - W uziemieniu `waterHazard` (`feetY < surfaceY + 0.04` + `healPerSec`) jest w `if ... else if` przed `swamps` (woda wyłącza strefę bagna).
  - W samej klatce aktywacji szarży (`dash`) prędkość od razu idzie bez `kbVx/kbVz` (czyści też `onLadderId`), a `updateKnightDashHits` rusza od następnego kroku.
  - Priorytet `animState`: `freeze > stun > special (dash) > attack (swing) > idle (onBallista) > (onLadderId !== null ? (onLadderClimbing ? 'run' : 'idle') : ...) > block > jump > run (speedNorm > 0.35) > idle`.

#### `src/sim/combat.ts` [zweryfikowano]
- Role: raycast celowania i dystansu kamery, blok kierunkowy, `damageUnit`, handler obrażeń beczek, ataki podstawowe (w tym wręcz w beczki), specjale i trafienia szarży rycerza.
- Exports: `computePlayerAimDir(state, cam): Vec3`, `computeCameraDistance(state, target, dir, maxDist): number`, `getBlockStats(u): { reduction, speedMult }`, `interface DamageOptions`, `createBarrelDamageHandler(state): BarrelDamageHandler`, `damageUnit(state, target, opts)`, `executeSpecial(state, u, cmd)`, `executeAttack(state, u, cmd)`, `updateKnightDashHits(state, u)`.
- Gotchas:
  - `threatDirX/Z` w `DamageOptions` wskazuje **od celu w stronę zagrożenia** (`-nx, -nz`); wektor `< 0.001` liczy się jako blokowalny od przodu.
  - `createBarrelDamageHandler`: woła `damageUnit` z `knockX = 0, knockZ = 0` (pęd ustawia `detonateBarrel` w `launchVx/launchVz/kbY`), `attackerId: payload.attackerId ?? -1` (brak killa/asysty przy braku sprawcy), `unblockable: payload.unblockable`, `isHeavy: true`.
  - `computePlayerAimDir` celuje z kamery przesuniętej do klatki/głowy (`p.y + UNIT_CHEST_OFFSET` / `p.y + 1.15`, zasięg `95`, ignoruje martwych/sojuszników, fallback `50` gdy brak trafienia lub `<= 1.2`).
  - `computeCameraDistance` wyklucza wyłącznie `state.player.collider` (inne jednostki oraz beczka stojąca między graczem a kamerą mogą chwilowo przybliżyć kamerę).
  - Śmierć w `damageUnit` woła `releaseUnitInteractables(state, target)`, wyłącza `collider`/`body`, usuwa włócznie, nalicza `kills`/`assists` (`ASSIST_WINDOW`), ustawia `respawnTimer = isPlayer ? RESPAWN_TIME : BOT_WAVE_MIN_WAIT` i woła `dropCarriedFlags`. Stun/freeze nie zrzucają flagi.
  - `executeSpecial` dla łucznika emituje `volley_start` (brak obsługi w `audio.ts` i `render.ts`).
  - `updateKnightDashHits`: `unblockable: true`, `guardDamage = GUARD_MAX`, `isHeavy: true`, `stunDuration = KNIGHT_SPECIAL_STUN`, skraca `dashTimer` do `<= 0.045` po trafieniu; sprawdza też `state.barrels` (`dist <= KNIGHT_DASH_HIT_RANGE + BARREL_RADIUS`, `|dy| <= 2.0`, dot `>= 0.1` dla `dist > 1.25`, `hasLineOfSight` do `barrelCy = y + BARREL_HEIGHT * 0.5`) i przerywa pętlę warunkiem `if (!u.alive || u.dashTimer <= 0) break`.
  - Zasięgi/kształty wręcz (oba sprawdzają jednostki i `state.barrels` z `hasLineOfSight`): `spearman` — korytarz wprost (`along` w `[-0.1, range]` dla jednostek / `[-BARREL_RADIUS, range + BARREL_RADIUS]` dla beczek, `|dy| <= 2.0`, `perp <= (disarmed ? 0.52 : SPEAR_THRUST_HALF_WIDTH) + radius`); `knight` — stożek (`|dy| <= 2.2`, dot `> KNIGHT_CLEAVE_MIN_DOT`, dla beczek zasięg `+ BARREL_RADIUS`).

#### `src/sim/ctf.ts`
- Role: zegar meczu, dogrywka, stany flag (`home`/`carried`/`dropped`), punktowanie i `endMatch`.
- Exports: `getFlag(state, team): GameFlag`, `isCarryingAnyFlag(state, unitId): boolean`, `returnFlagHome(map, flag)`, `createInitialFlags(map): GameFlag[]`, `dropCarriedFlags(state, unit)`, `endMatch(state, winner: Team)`, `updateFlagsAndTimer(state, dt)`.
- Gotchas:
  - Zegar meczu i dogrywka siedzą w `updateFlagsAndTimer` razem z logiką flag — do wydzielenia dla trybu `king`.
  - Punktowanie nie wymaga, by własna flaga była `'home'`.
  - Awaryjne upuszczenie (gdy nosiciel zniknie poza `damageUnit`) nie zaciska XZ i nie emituje `flag_drop`.

#### `src/sim/projectiles.ts` [zweryfikowano + patch `updateProjectiles` przekazany]
- Role: fizyka i trafienia pocisków (w tym `ballista_bolt`), eksplozje obszarowe maga i odpalanie beczek, wbijanie i odzyskiwanie włóczni, wbite strzały oraz cykl życia `AreaEffectFx`.
- Exports: `updateProjectiles(state, dt)`, `updateDroppedSpears(state, dt)`, `updateStuckArrows(state, dt)`, `updateAreaEffects(state, dt)`.
- Zachowanie:
  - `magic_bolt` (`blastY = max(groundY + 0.25, ey)`, fx `0.28`, `|dy| <= 2.4`, równe obrażenia w `splashRadius`, `hasLineOfSight` dla nie-direct trafień, `tryHitBarrelsInSphere`).
  - `frost_orb` (`blastY = max(groundY + 0.18, ey)`, fx `0.48`, `|dy| <= 2.6`, direct = 100% + `isHeavy` + `MAGE_FROST_FREEZE_DURATION`, splash = `round(0.65x)` + chill + `hasLineOfSight`, `tryHitBarrelsInSphere`).
  - `thrown_spear` (`isHeavy: true`, `plantSpear`, `y >= ground + 0.25`, `returnTimer = SPEAR_AUTO_RETURN_TIME`, `pickupDelay = SPEAR_PICKUP_DELAY`).
  - `arrow` (`plantStuckArrow` tylko przy trafieniu środowiska bez beczki, limit FIFO `ARROW_STUCK_MAX`, cofnięcie `0.22`).
  - `ballista_bolt` (`isHeavy: true`, nie przebija wrogów — znika po pierwszym trafieniu w jednostkę, `guardDamage = GUARD_MAX`, przy `envHit` bez beczki emituje jedynie `arrow_stick` z `isHeavy: true` — nie tworzy `StuckArrow`).
- Gotchas:
  - **Patch przekazany (`updateProjectiles`):** w oryginale przy `stepDist < 0.0001` pętla pomijała dekrementację `p.life`; przekazana funkcja podmienia ten blok tak, by zmniejszała `p.life` i wyzwalała `explodeMagicBolt` / `explodeFrostOrb` / `plantSpear`.
  - Eksplozja odsuwana od ściany o `normal * 0.25`, punkt podniesienia włóczni o `normal * 0.75` na XZ; `plantSpear` zapisuje włócznię tylko dla żywego `spearman` bez włóczni.
  - `envHit` wyklucza jedynie `state.colliderToUnit` (więc kolidery beczek łapią się jako `envHit`) i najpierw wywołuje `tryHitBarrelByHandle`; gdy `hitBarrel === true`: `thrown_spear` spada na `getHeight(hitX, hitZ) + 0.35` (żeby nie wisieć w powietrzu), `arrow` i `ballista_bolt` pomijają wbijanie/`arrow_stick`, a `magic_bolt`/`frost_orb` nadal odpalają eksplozję sferyczną + `tryHitBarrelsInSphere` (z LOS po patchu w `interactables.ts`; już bez ponownego detonowania zniszczonej beczki).
  - Po wygaśnięciu `p.life <= 0` odpalają się jeszcze `magic_bolt`, `frost_orb` i `thrown_spear` (`arrow`/`ballista_bolt` po prostu znikają).
  - Nieblokujący drobiazg: `testProjectileHitUnit` przy idealnie pionowym locie (`xzLenSq <= 1e-8`) zostawia `t = 0`.

### AI
#### `src/ai.ts`
- Role: sterowanie botami (`Command`), pamięć tras (`WeakMap<SimState, Map<number, BotRouteMemory>>`), priorytety flag/eskorty, omijanie ścian, ucieczka z zacięcia i taktyki per klasa.
- Exports: `notifyBotHit(target, attacker)`, `computeBotCommand(u, state, dt): Command`.
- Hardcoded lanes (Blue -> Red, odwracane w drodze do Blue):
  - `courtyard`: 3 (`cv_mid_road` 0.70, `cv_west_forest` 0.15, `cv_east_ravine` 0.15)
  - `blackmire`: 6 (`bm_boardwalk_main` 0.28, `bm_west_pier` 0.18, `bm_east_pier` 0.18, `bm_west_backdoor` 0.13, `bm_east_backdoor` 0.13, `bm_lagoon_shortcut` 0.10 — wyłączone dla nosiciela)
  - `citadel`: 7 (`ct_mid_west` 0.27, `ct_mid_east` 0.27, `ct_mid_cross_we` 0.12, `ct_mid_to_west_gallery` 0.09, `ct_mid_to_east_gallery` 0.09, `ct_west_gallery_flank` 0.08, `ct_east_gallery_flank` 0.08)
- Priorytety ruchu: (1) własna `droppedSpear` (`<= 16 m`) -> (2) nosiciel flagi / upuszczona własna flaga (`< 16 m`) -> (3) flaga wroga (`!followPlayer`, `id % 3 === 0 || dist < 12`) -> (4) eskorta gracza -> (5) fallback bojowy (`preferredRange`, kiting poniżej `-1.5`).
- Wagi wyboru celu (`pickEnemyTarget`): gracz (`1 / AI_PLAYER_TARGET_WEIGHT` lub `1 / AI_PLAYER_FLAG_TARGET_WEIGHT`), nosiciel flagi wroga (`0.85`), nosiciel własnej flagi (`0.55`), `knight -> archer` (`0.78`), wróg `< 7 m` od gracza dla sojusznika (`1 / AI_BODYGUARD_TARGET_WEIGHT`).
- Gotchas:
  - Nie używa `map.markers.marchToRed`/`marchToBlue` — trasy są zahardkodowane w `ai.ts`.
  - `state.flags.find(...)!` zakłada obecność obu flag CTF (tryb `king` wymaga odgałęzienia lub zaślepek).
  - Boty nigdy nie skaczą (`jump: false`) ani nie używają drabin/katapult/balist.
  - Na `citadel` raycast sprawdza dodatkowo niski poziom `LOW_WALL_OFFSET = -0.35`, a przy `stuckCount >= 2` przepina na najbliższą trasę (ucieczka `0.75 s` po `< 0.9 m` postępu w `0.7 s`).
  - Losowe użycie specjali sprawdzane jest co krok fizyki (`1/60 s`).

### Maps (`src/maps/*`) — niezmieniane, czekają na osadzenie interactables
#### `src/maps/types.ts`
- Exports: `BoxBlock`, `CylinderBlock`, `TreeProp`, `BoulderProp`, `LadderDef`, `CatapultDef`, `BallistaDef`, `ExplosiveBarrelDef`, `TerrainBuffers`, `MapMarkers` (`blueKingSpawn`, `redKingSpawn`, `blueSpawns[]`, `redSpawns[]`, `goblinCampCenter`, `goblinCaptureRadius`, `kingDuelCenter`, `marchToRed[]`, `marchToBlue[]`, `playableBounds`), `SwampZone`, `WaterHazard`, `MapAtmosphere`, `MapData` (`id`, `seed`, `terrain`, `boxes`, `cylinders`, `trees`, `boulders`, `ladders?`, `catapults?`, `ballistas?`, `explosiveBarrels?`, `swamps?`, `waterHazard?`, `atmosphere?`, `markers`, `getHeight(x, z)`).
- Kontrakt definicji interactables (do osadzania na mapach):
  - `LadderDef`: `{ x, z, bottomY, topY, normalX, normalZ, halfWidth, reach?, exitForward? }` (`normalX/Z` wskazuje **od** ściany w stronę gracza).
  - `CatapultDef`: `{ team?, x, y, z, facingYaw (0 = -Z), landing: Vec3, arcHeight?, cooldown? }`.
  - `BallistaDef`: `{ team? (tylko kolor/sztandar; wejść może dowolna drużyna), x, y, z, baseYaw (0 = -Z), yawHalfArc?, reloadTime? }`.
  - `ExplosiveBarrelDef`: `{ x, y (dół beczki), z, respawnTime? }`.
- Gotchas: `MapMarkers` ma już pola pod `Protect the King`; `getHeight(x, z)` pozostaje jednowarstwową mapą wysokości.

#### `src/maps/dataRegistry.ts`
- Exports: `generateMapData(mapId: MapId, seed?: number): MapData`.
- Mapping: `'courtyard'` -> `forestValley/data.ts`, `'blackmire'` -> `blackmire/data.ts`, `'citadel'` -> `citadel/data.ts`.

#### `src/maps/visualTypes.ts` & `src/maps/visualRegistry.ts`
- Exports: `interface MapVisual { group: THREE.Group; update?: (time: number) => void; dispose: () => void }`, `buildMapVisual(map: MapData): MapVisual`.

#### `src/maps/shared/`
- `math.ts`:
  - Exports: `clamp01(v)`, `lerp(a, b, t)`, `smoothstep(edge0, edge1, x)`, `band(v, inner, outer)` (`1 - smoothstep(inner, outer, |v|)`), `hash2D(x, z)`, `createSeededRng(seed): () => number`, `segmentDistAndT(px, pz, ax, az, bx, bz): [dist, t]`, `distToSegment(px, pz, ax, az, bx, bz)`.
- `terrain.ts`:
  - Exports: `interface TerrainGridOptions { width, depth, segsX, segsZ, uvScaleX, uvScaleY }`, `buildTerrainBuffers(getHeight, opts): TerrainBuffers` (`Float32Array` positions/uvs, `Uint32Array` indices w układzie `a, b, c, c, b, d`).
- `textures.ts`:
  - Exports:
    - `makeCanvasTexture(size, draw, seed, repeatX = 1, repeatY = repeatX): THREE.CanvasTexture` (`SRGBColorSpace`, `RepeatWrapping`).
    - `scaleBoxUVs(geo, sx, sy, sz, tileMeters = 4.2): void`.
    - `scaleCylinderSideUVs(geo, radius, height, tileMeters = 4.4): void`.
    - `interface AshlarTextureOptions`, `makeAshlarTexture(opts)` (dom. `256px`, `8×4`, `shiftPx: colW*0.5`, opcje `topHighlight`, `bottomShadow`, `afterDraw`).
    - `interface PlankTextureOptions`, `makePlankTexture(opts)` (dom. `256px`, `8` desek, gwoździe, słoje `grainColor`/`grainWidth`).
    - `interface RoofTileTextureOptions`, `makeRoofTileTexture(baseHex, darkHex, seed, opts?)` (`variant: 'shingle' | 'slate' | 'rounded'`, `darkChance`, `repeatX/Y`).
    - `interface FabricTextureOptions`, `makeFabricTexture(baseHex, stripeHex, seed, opts?)` (`128px`, paski + plamy `stainColor`/`altStainColor`).
    - `interface WarRingTextureOptions`, `makeWarRingTexture(opts)` (gradient promieniowy, nakrapianie, przerywany pierścień zewn. i znaczniki zegarowe `ticks = 12`).
- `visualKit.ts`:
  - Exports:
    - `composeMatrix(out, x, y, z, sx, sy, sz, rotX?, rotY?, rotZ?, order = 'XYZ'): THREE.Matrix4`.
    - `interface MatrixCollector`, `createMatrixCollector()` (`matrices`, `push(...)`, `pushPosScale(...)`).
    - `interface InstancedBuildOptions`, `interface ResourceTracker`, `createResourceTracker(group)` (`trackGeo`, `trackMat`, `trackTex`, `trackInst`, `buildInstanced(geo, mat, matrices, opts?)`, `dispose()` — zwalnia kolejno `instancedMeshes`, `geometries`, `materials`, `textures`).
    - `interface AnimatedFlag`, `interface AnimatedFlame`, `interface FlickerLight`, `interface AnimTuning`, `interface AnimRegistry`, `createAnimRegistry(tuning?)` (dom. `flagFreq: 3.6`, `flameFreqA: 13.0`, `flameFreqB: 21.0`, `lightFreqA: 9.5`, `lightFreqB: 17.0`).
    - `createTerrainGeometry(tracker, terrain, colors): THREE.BufferGeometry` (z `computeVertexNormals()`).
    - `finalizeMapVisual(group, tracker, onUpdate): MapVisual`.
    - `interface FlameOptions`, `BrazierOptions`, `PennantOptions`, `CampfireOptions`, `DaisOptions`, `CaptureRingBaseOptions`, `GoblinTentOptions`.
    - `createPropsKit(group, tracker, anim)` -> `{ unitBoxGeo, addFlame, addBrazier, addPennant, addCampfire, addCrate, addBarrel, buildKingDais, buildCaptureRingBase, buildGoblinTent }`.
  - Gotchas: `buildInstanced` domyślnie ma `castShadow: false, receiveShadow: true` i zwraca `null` dla pustej listy `matrices`; `unitFlagGeo` jest przesunięta o `(+0.5, 0, 0)` (zawias na maszcie); geometrie pomocnicze w `createPropsKit` są współdzielone (1 alokacja na builder mapy), natomiast `buildGoblinTent` nadal tworzy osobne `THREE.Mesh`e per namiot (palisadę przekazuje przez callback `palisade.pushStake` do instancjonowania przez mapę). Przy osadzaniu beczek wybuchowych warto zrobić sanity-check, czy dekoracyjne `addBarrel` nie mylą się wizualnie z wybuchowymi.

#### `src/maps/forestValley/` (MapId: `'courtyard'`, seed `20261225`, na `src/maps/shared/`)
- Wymiary i granice:
  - Siatka terenu: `192 × 208` (`72 × 80` segmentów, UV `16 × 18`).
  - `playableBounds`: `x: -52..52`, `z: -68..68`.
  - Niewidzialne ściany `style: 'forest_barrier'` (`y: -4..24`, grubość `4.0`, środki `x = ±54.0` i `z = ±72.5`): wewnętrzna krawędź na `|x| = 52.0` i `|z| = 70.5` (`visual.ts` je pomija).
- Profil wysokości (`getForestValleyHeight`):
  - Polana goblinów (`r <= 13.5..20.5`): płasko `y = 0`.
  - Zamki (`|x| <= 24..32`, `|z| >= 35..39`): płasko `y = 3.6`.
  - Zachodni grzbiet (`x ~ -36`): `+3.2`; wschodni wąwóz (`x ~ +36`): `-1.7`, z korytem strumienia (`-0.72`) wzdłuż `streamCenterZAt(x) = sin((x - 36) * 0.16) * 1.35` (`x = 21.5..59.0`).
  - Obrzeżne wzgórza (`|x| > 52.5..75`, `|z| > 70.5..92`): do ~`12.2 * rimNoise`.
- Kluczowy układ i przeszkody:
  - Symetryczne zamki (Blue `+Z`, Red `-Z`): mur frontowy `z = ±39`, prześwit bramy między wieżami (`±11.5, ±39, r=2.6`) ~`17.8 m`, barbikan `(0, ±33)`, wyrwy w bocznych murach `x = ±22` na `|z| = 44..52` (`8 m`), mur tylny `z = ±65`, donżon `z = ±67.5`, podest `(0, ±50, r=4.4)`.
  - Centrum: `capture_ring` `(0, 0, r=10.5)` + 4 namioty `camp` w `CAMP_CORNERS` (`[±14.5, ±14.5]`).
  - Flanki: zach. `watch_platform` (`-36, 0, 6.2 × 0.72 × 8.8`) + 2 parapety (`-31.8, ±3.5`); wsch. most (`36, 0, 8.6 × 0.42 × 9.8`) + 2 barierki (`x = 31.8, 40.2`).
  - Losowe osłony (wewnątrz): do `74` sosen (kolizyjne), `8` pniaków (`TreeProp` z `canopyRadius: 0`, kolizyjne), `8` kłód (`ruin`, `style: 'fallen_log'`), `7` głazów. Obrzeże (niekolizyjne): ściana świerków + `3` drzewa przy ujściu strumienia + do `145` drzew na wzgórzach + wizualne kłody wiatrołomu.
- Markery i strefy specjalne:
  - `blueKingSpawn` / `redKingSpawn`: `(0, h+0.3, ±50)`; `blueSpawns` / `redSpawns`: `x = [-8, -4, 0, 4, 8], z = ±59`; `marchToRed` / `marchToBlue`: `4` waypointy (nieużywane przez `ai.ts`).
  - Brak `swamps`, `waterHazard` i `atmosphere` (domyślna atmosfera z `render.ts`).
- Eksporty:
  - `data.ts`: `FOREST_VALLEY_SEED`, `streamCenterZAt`, `getForestValleyHeight`, `CAMP_CORNERS`, `generateForestValleyMap`.
  - `textures.ts`: `makeGrassNoiseTexture` (seed `101`), `makeStoneTexture` (`202`), `makeCobbleTexture` (`303`), `makeWoodPlankTexture` (`404`), `makeCaptureRingTexture` (`505`).
  - `visual.ts`: `buildForestValleyVisual(map): MapVisual` *(domyślne `createAnimRegistry()`; dachy przez `makeRoofTileTexture` wariant `'shingle'`; namioty przez `props.buildGoblinTent` z `guyStakes: true` i `palisade` -> instancjonowane `stakes`; instancjonuje `merlons`, `stakes`, sosny wnętrza [pień + 3 korony], świerki obrzeża [pień + 4 korony], kłody obrzeżne + mech, głazy, krzewy, paprocie [`buildFernGeometry`] i grzybki; `2` `PointLight`y ognisk `(-11.4, -11.4)` i `(11.4, 11.4)` o `intensity: 3.0, distance: 18`; woda strumienia statyczna)*.
- Gotchas:
  - Rozdzielenie pniaków w `visual.ts` (`t.canopyRadius <= 0.01`) działa spójnie z `data.ts`.
  - Pniaki, powalone kłody (`buildFallenLog`), 20 obwodowych kamyków `capture_ring` oraz namioty to osobne `Mesh`/`Group` (nie `InstancedMesh`).
  - `watch_platform` brazier, 4 braziery przy bramach i płomienie mostu nie tworzą `PointLight`ów (`withLight: false`).

#### `src/maps/blackmire/` (MapId: `'blackmire'`, seed `20261227`, na `src/maps/shared/`)
- Wymiary, symetria i granice:
  - Siatka terenu: `172 × 180` (`88 × 92` segmentów, UV `18 × 19`).
  - Symetria obrotowa 180° po przekątnej: `BLUE_BASE (-20, 48)`, `RED_BASE (20, -48)` (`BASE_DIST = 52 m` do środka).
  - `playableBounds`: `x: -62.5..62.5`, `z: -68.5..68.5`.
  - Ściany graniczne (widoczne jako klify `matCliff`, `cy: 3.8, sy: 9.2`): `z = ±70.5` (`132 × 2.5`) i `x = ±64.5` (`2.5 × 142`) -> wewnętrzne krawędzie na `|x| = 63.25`, `|z| = 69.25`.
- Profil wysokości (`getBlackmireHeight`):
  - Dno laguny: `-0.58 + ripple` (pod poziomem wody `0.0`).
  - Strefy torfowego błota (`BLACKMIRE_SWAMPS`): `(-36, 17)` i `(36, -17)`, `rx: 6.2, rz: 4.8`, podniesione nad wodę do `y = 0.10`.
  - Centralna wyspa goblinów (`r <= 12.8..18.2`): płasko `CAMP_FLOOR_Y = 0.72`; platformy fortów (`r <= 15.5..22.0`): płasko `FORT_HEIGHT = 1.65`.
  - Wypieczone w heightmapę pomosty i granie: `BOARDWALK_LINKS` (`12` odcinków, `ha/hb: 0.56..1.56`, `halfWidth: 2.8`), `RIDGE_LINKS` (`10` odcinków po `5` na flankę, `h: 1.38..1.62`, `halfWidth: 3.8..4.2`).
  - Wysepki: `SHRINE_ISLETS` (`(-25, -19)` i `(25, 19)`, `r: 5.8, h: 0.62`); `BLUFF_ISLANDS` blokujące linię wzroku (`(±21, ∓18)`, `r: 3.8, h: 2.35` i `(±7, ∓25)`, `r: 3.6, h: 2.15`).
  - Zewnętrzne brzegi (`|x| > 54..64`, `|z| > 59..69`): do `1.2`; wzgórza horyzontu (`|x| > 63..83`, `|z| > 68..88`): `+9.8`.
- Kluczowy układ i przeszkody:
  - Otwarte forty (układ lokalny `fromBase(team, rightOff, fwdOff)`): `keep` `(0, -11.0, 18 × 9.8 × 5.2)`, `barbican` `(0, 12.5, 8 × 4 × 2, style: 'barbican')`, skośne mury boczne `style: 'parapet'` (`2.2 × 5.1 × 7.6`), wieże tylne `(±12.5, -10.0, r=3.1, h=11.6)` i frontowe `(±14.0, 2.0, r=2.6, h=9.0)`, `dais` `(0, 0, r=4.1, h=0.55, collidable: false)`.
  - Centrum: `capture_ring` `(0, 0, r=10.5, h=0.16, cy=0.76)`, 4 namioty na palach `camp` (`4.8 × 3.0 × 3.6`, `baseY: TENT_DECK_Y = 0.74`) w `CAMP_TENTS` (`(±14.2, ∓9.8)`, `(±5.3, ∓16.4)`).
  - Wizualne bramy-totemy (`ENTRY_GATES`, bez kolizji): `±13.2` wzdłuż osi `BLUE_FWD` (`halfSpan: 4.7`, belka `y = 6.9`).
  - Ruiny: 4 na `BLUFF_ISLANDS` (`3.8 × 3.2 × 1.5`) + 4 zewnętrzne `(±29.5, ±23.0)`, `(∓51.8, ±2.2)`.
  - Roślinność i głazy: `38` ręcznie ustawionych cyprysów bagiennych (kolizyjne: 12 na bluffach, 10 na lagunie, 16 przy obrzeżu) + do `52` niekolizyjnych na wzgórzach; `8` głazów przy bluffach + losowe do łącznie `38` (tylko dla `y >= -0.35`).
- Strefy specjalne, atmosfera i markery:
  - `BLACKMIRE_WATER`: `surfaceY: 0.0`, `speedMult: 0.72`, `healPerSec: 7.5`.
  - `BLACKMIRE_SWAMPS`: `speedMult: 0.6`, `maxY: 0.45`, bez leczenia.
  - `BLACKMIRE_ATMOSPHERE`: zmierzch turkusowo-szmaragdowy (`background: '#1c3b40'`, `fogColor: '#1f4448'`, `fogNear: 38..132`, `hemiIntensity: 1.12`, `sunIntensity: 1.52`, `sunPosition: (-56, 52, 40)`).
  - `blueKingSpawn` / `redKingSpawn`: `(-20, h+0.3, 48)` / `(20, h+0.3, -48)`; `blueSpawns` / `redSpawns`: `fromBase(team, [-7.2, -3.6, 0, 3.6, 7.2], -5.8)`.
  - `goblinCampCenter` / `kingDuelCenter`: `(0, 0.72, 0)`, `goblinCaptureRadius: 10.5`.
  - `marchToRed` / `marchToBlue`: 4 waypointy z obejściem barbikanu (`rightOff: -7.8, fwdOff: 12.5`), zgodne z `MARCH_SEGMENTS`.
- Eksporty:
  - `data.ts`: `BLACKMIRE_SEED`, `TENT_DECK_Y`, `CAMP_FLOOR_Y`, `FORT_HEIGHT`, `ElevatedLink`, `IslandDef`, `SHRINE_ISLETS`, `BLUFF_ISLANDS`, `CAMP_TENTS`, `ENTRY_GATES`, `BOARDWALK_LINKS`, `BLACKMIRE_WATER`, `BLACKMIRE_SWAMPS`, `BLACKMIRE_ATMOSPHERE`, `getBlackmireHeight`, `generateBlackmireMap`.
  - `textures.ts`: `makeMarshGroundTexture`, `makeMossStoneTexture`, `makeWeatheredPlankTexture`, `makeFabricTexture`, `makeWaterRippleTexture` (`repeat 10×10`), `makeRoofSlateTexture` (`repeat 2×2`), `makeSwampRingTexture`.
  - `visual.ts`: `buildBlackmireVisual(map): MapVisual` *(używa `shared/visualKit` + `finalizeMapVisual`, z poprawnym `dispose()` `InstancedMesh`; animuje scroll wody i jej przezroczystość, pulsowanie obwódki `capture_ring`, płomienie, flagi, 2 `PointLight` ognisk, bąbelki błota, do `140` zarodników i `28` świetlików przy obozie)*.
- Gotchas:
  - Lokalna kopia `segmentDistAndT` w `blackmire/data.ts` (wg poprzedniego stanu) to kandydat do deduplikacji z `shared/math.ts`.
  - `buildSwampGoblinTent` generuje 28 osobnych `THREE.Mesh` na namiot (112 draw calli na 4 namioty), a 20 obwodowych kamyków `capture_ring` oraz krawężniki kładek to osobne `Mesh`e.
  - Przy osadzaniu katapult/balist uwzględnić `BLUFF_ISLANDS` (`h: 2.15–2.35`, blokują LOS) i nie lądować na `CAMP_TENTS` / palisadach.

#### `src/maps/citadel/` (MapId: `'citadel'`, seed `20261226`, na `src/maps/shared/`)
- Wymiary i granice:
  - Siatka terenu: `192 × 208` (`96 × 104` segmentów, UV `18 × 20`).
  - `playableBounds`: `x: -52..52`, `z: -68..68`.
  - Mury zewnętrzne (widoczne): boczne `x = ±50.0` (`2.4 × 134.0, y: -0.6..10.0`, lico wewnętrzne `|x| = 48.8`), tylne `z = ±66.0` (`102.4 × 2.6, y: -0.6..11.0`, lico wewnętrzne `|z| = 64.7`), donżony `(0, ±68.2, 20.0 × 6.0, y: -0.6..15.8)`, wieże narożne `(±50.0, ±66.0, r=4.0, y: -0.6..14.2)`.
- Profil wysokości (`getCitadelHeight`, `CITADEL_BASE_H = 3.8`):
  - Bastiony bazowe (`|z| >= 37.2..39.2`) oraz boczne krużganki (`|x| >= 32.2..34.2`): poziom `3.8`.
  - Wypieczone rampy schodów (`0 -> 3.8`, `CITADEL_STAIRS`, `14` stopni): `2` główne `(0, ±27.5) -> (0, ±38.5)` szer. `15.0`, `2` centralne `(±23.0, 0) -> (±34.0, 0)` szer. `11.0`, `4` flankowe `(±23.0, ±26.5) -> (±34.0, ±26.5)` szer. `6.0`.
  - Zewnętrzna skarpa (`|x| > 52.5..69.0`, `|z| > 69.0..86.0`): `+12.5 * rimNoise`.
- Kluczowy układ i przeszkody:
  - Front bastionu (`z = ±39.0`): mury `(±22.4, ±39.0, 19.2 × 2.4, y: -0.6..9.6)`, wieże bramne `(±10.6, ±39.0, r=2.6, y: -0.6..12.0)` (prześwit `16 m`), wieże narożne krużganka `(±33.8, ±39.0, r=2.8, y: -0.6..10.8)` (`12.2 m` przejścia bokiem).
  - Baza i krużganki: `barbican` `(0, ±44.0, 7.4 × 1.6, y: 3.2..6.6)`, `dais` `(0, ±53.5, r=4.4, y: 3.55..4.10, collidable: false)`, filary arkadowe `(±16.5, ±51.0, 2.4 × 2.4, y: 3.2..8.4, kind: 'ruin')`, parapety krużganków (`x = ±33.8, y: -0.6..4.8`), murki policzkowe schodów (`style: 'parapet'`), osłony na krużgankach `(±42.0, ±14.0, 3.4 × 1.6, y: 3.3..5.4, kind: 'ruin', style: 'parapet')`.
  - Wewnętrzna cytadela: mury N/S `(±13.5, ±17.5, 14.0 × 2.2, y: -0.6..5.0)` (wyłom `13 m`), E/W `(±21.0, ±11.5, 2.2 × 11.0, y: -0.6..5.0)` (wyłom `12 m`), wieżyczki `(±21.0, ±17.5, r=2.3, y: -0.6..7.8)`, `4` cokoły/kolumny `(±12.0, ±10.0, 2.1 × 2.1, y: -0.6..4.0, kind: 'ruin')`.
  - Centrum: `capture_ring` `(0, 0, r=10.5, y: 0.0..0.12, collidable: false)`.
  - `trees: []`, `boulders: []` (`visual.ts` dodaje `34` dekoracyjne cyprysy za murami i `14` niekolizyjnych pilastrów).
- Atmosfera i markery:
  - `atmosphere` (złota godzina): `background: '#d8b98c'`, `fogColor: '#d2b082'`, `fogNear: 68..215`, `hemiSky: '#ffe3b3'`, `hemiGround: '#5d4632'`, `hemiIntensity: 0.92`, `sunColor: '#ffd28a'`, `sunIntensity: 2.35`, `sunPosition: (64, 52, 32)`.
  - `blueKingSpawn` / `redKingSpawn`: `(0, 4.1, ±53.5)`; `blueSpawns` / `redSpawns`: `x = [-8, -4, 0, 4, 8], z = ±60.5`.
  - `goblinCampCenter` / `kingDuelCenter`: `(0, 0, 0)`, `goblinCaptureRadius: 10.5`.
  - `marchToRed` / `marchToBlue`: `5` waypointów (`z = ∓18, ∓27.5, ∓39.5, (∓6.2, ∓44.0), (0, ∓53.5)`).
- Eksporty:
  - `data.ts`: `CITADEL_SEED`, `CITADEL_BASE_H`, `getCitadelHeight`, `interface StairDef`, `CITADEL_STAIRS`, `generateCitadelMap`.
  - `textures.ts`: `makeCitadelGroundTexture` (seed `1101`), `makeSandstoneAshlarTexture` (`1202`), `makeBasaltTrimTexture` (`1303`), `makeCourtyardTileTexture` (`1404`), `makeBannerTexture(mainHex, accentHex)` (`1505`), `makeCaptureSunTexture` (`512px`, `1606`).
  - `visual.ts`: `buildCitadelVisual(map): MapVisual` *(własne `AnimTuning`; dachówki `variant: 'rounded'`; instancjonuje `merlons` i `34` cyprysy; `6` `PointLight`ów)*.
- Gotchas:
  - `addGrandStaircase` tworzy `14` osobnych `tread` i `14` `nosing` na każde z `8` schodów = `224` osobne `Mesh`e.

### Rendering & Audio (`src/render.ts`, `src/render/*`, `src/audio.ts`)
#### `src/render.ts` [zweryfikowano + patch `projectToScreen` przekazany]
- Role: scena Three.js, oświetlenie, WebGLRenderer, presety jakości/DPR, `webglcontextlost`, kamera menu/gry (w tym balista i katapulta), screen-space markery, pady baz CTF i dystrybucja `FeedbackEvent`.
- Exports: `interface RendererOptions { onContextLost?; onContextRestored? }`, `interface GameRenderer { getCameraPose; setMap(map); unlockAudio; setAdMuted; setBackgroundMuted; isContextLost; getRenderInfo(): { calls, triangles }; sync(state, yaw, pitch, getCamDist, isMenu, menuTime); getScreenMarkers(state): FlagMarker[]; draw }`, `createRenderer(map, options?): GameRenderer`.
- Stałe lokalne: `BALLISTA_CAM_BACK = 0.28`, `BALLISTA_CAM_UP = 0.62`, `BALLISTA_FOV = BASE_FOV - 9`, `CATAPULT_FOV = DASH_FOV + 4.5`, `BARREL_SHAKE_RANGE = 26`.
- Presety `resolveQualityPreset` (subskrybuje `subscribeSave` i `onTouchModeChange`): `low` (`dprCap 1.0/1.15`, bez cieni, `shadowMapSize 512`), `medium` (`1.25/1.5`, cienie `512/1024`), `high` (`1.5/2.0`, cienie `1024/2048`); przełącza `html.gfx-low`.
- Kamera & FOV:
  - Na baliście (`!isMenu && p.alive && p.occupiedBallistaId !== null`) kamera czyta bezpośrednio `BallistaState.yaw`/`pitch` (teraz spójnie ze sterowaniem w `main.ts`), cofa się o `getCamDist(target, backDir, BALLISTA_CAM_BACK)` na wysokości `b.y + BALLISTA_MUZZLE_HEIGHT + BALLISTA_CAM_UP`, patrzy `20 m` przed lufę i ustawia `BALLISTA_FOV`.
  - Lot z katapulty (`launchTimer > 0 && launchAirControl >= CATAPULT_AIR_CONTROL_SPEED - 0.1`) przełącza na `CATAPULT_FOV`; `dashTimer > 0` lub inny `launchTimer > 0` na `DASH_FOV`. Lerp FOV: `14` podczas `dashTimer > 0`, inaczej `11` (próg `> 0.02`).
  - Menu: orbita `angle = 0.55 + menuTime * 0.12`, `radius = 66`, `y = 30`, `lookAt(0, 1.5, 0)`. `shadowBound = 84`, `camera.near/far = 0.1/260`, `sun.shadow.camera.near/far = 1/220`, `bias = -0.0005`, `normalBias = 0.04`.
  - Shake kamery (`shakeTrauma` w `[0, 1]`, zanik `renderDt * 3.0`, offset `s^2 * (0.42 right, 0.34 up)`).
- `FeedbackEvent`: zawsze przekazuje do `audio.playEvent(...)`. Wizualnie (cząsteczki / ringi / overlay / shake) obsługuje: `dash_start` (shake `0.24`), `catapult_launch` (18 cząsteczek, ring `3.4` / `0.42`, shake `0.48`), `ballista_fire` (12 cząsteczek, shake `0.44`), `barrel_explode` (34 ognia + 14 dymu, ring `BARREL_BLAST_RADIUS * 1.1` / `0.46 s`, shake do `BARREL_SHAKE_RANGE = 26`: `0.2 + falloff^2 * 0.78`), `hit`, `guard_break`, `kill`, `magic_blast`, `frost_blast`, `arrow_stick`, `spear_stick`, `jump`, `land`, `flag_score`. Pozostałe (`swing`, `spear_throw`, `spear_pickup`, `shoot_arrow`, `cast_bolt`, `cast_frost`, `ballista_enter`, `ballista_exit`, `flag_pickup`, `flag_drop`, `flag_return`, `match_end`) idą wyłącznie do audio; brak obsługi `volley_start` (`default: break`).
- Gotchas:
  - Dopina `renderer.domElement` prosto do `document.body`; `antialias` ustalane raz przy starcie (`!isTouchDevice() && quality !== 'low'`).
  - Domyślna atmosfera (`!m.atmosphere`): tło `#9ec4e6`, mgła `#b7d2e8` (`68..205`), hemi `#e9f4ff` / `#4b6136` (`0.88`), słońce `#fff2d1` (`1.45`, `(42, 68, 28)`).
  - `orientationchange` powtarza `applyViewportSize()` po `120 ms`. W razie bezpośredniego wywołania `sync()` podczas `contextLost` przesuwa `lastFeedbackId`, pomija `handleFeedbackEvent` i natychmiast wraca (kamera/entities/particles/overlay nie biegną); w normalnej pętli `main.ts` w ogóle nie woła `sync()` ani `draw()` przy utracie kontekstu. `onContextRestored` odświeża viewport i `sun.shadow.needsUpdate`.
  - `rebuildBasePads()` rysuje koła/ringi CTF (`CTF_SCORE_RADIUS`) w `blueKingSpawn`/`redKingSpawn` (`getHeight + 0.3`).
  - `getScreenMarkers` ukrywa marker po końcu meczu, gdy niebieska flaga jest `'home'` lub niesiona przez gracza; `base` pokazuje się tylko gdy gracz niesie czerwoną flagę w fazie `'playing'` (`SCORE ${dist}m`); clamp do safe-area.
  - **Patch przekazany (`projectToScreen`):** w oryginale `_camSpace.z` bliskie `0` mogło dać `Infinity`/`NaN` z `project(camera)`; przekazana funkcja rzutuje bezpośrednio z `_camSpace` dla `_camSpace.z > -0.05` i sprawdza `Number.isFinite`.
  - `setMap()` wychodzi wcześnie tylko przy `nextMap.id === activeMap.id && nextMap === activeMap`; robi `mapVisual.dispose()`, `rebuildBasePads()`, `particles.setMap()`, `entities.setMap()`, `overlay.resetTransient()` i zeruje `lastFeedbackId = 0`.

#### `src/render/overlay.ts`
- Role: warstwa DOM nakładana na canvas (`fxLayer`, inline `z-index: 15`, `pointer-events: none`) obsługująca latające liczby obrażeń, hit marker i winietę (obrażenia, freeze, chill).
- Exports: `interface FxOverlay { spawnFloatingText(x, y, z, text, color, sizePx, life); triggerHitMarker(color, duration); triggerDamageFlash(peak, duration); resetTransient(); update(renderDt, isMenu, player, camera) }`, `createFxOverlay(): FxOverlay`.
- Gotchas: pula cykliczna `MAX_FLOATING_NUMS = 24`; `update()` czyta `window.innerWidth/innerHeight` (nie `visualViewport`); `resetTransient()` nie czyści aktywnych `floatingNums`; jasność damage vignette dzieli `damageFlashTimer` na sztywno przez `0.28`.

#### `src/render/particles.ts`
- Role: system cząsteczek 3D (`InstancedMesh`, `BoxGeometry(0.11, 0.11, 0.11)`, `toneMapped: false`, `frustumCulled = false`) z odbiciem od terenu oraz tymczasowe rozszerzające się pierścienie (`TransientRing`).
- Exports: `interface ParticleSystem { spawnParticles(x, y, z, count, palette, speedMin, speedMax, grav, lifeMin, lifeMax, sizeMin, sizeMax, upBias?); spawnRing(x, z, colorHex, maxScale, duration); setMap(map); update(renderDt) }`, `createParticleSystem(scene, map, shockRingGeo): ParticleSystem`.
- Gotchas: pula cykliczna `MAX_PARTICLES = 180`, domyślny `upBias = 2.0`; odbicie od `getHeight + 0.06` (`vy *= -0.32`, `vx/vz *= 0.65`); `spawnRing` alokuje `MeshBasicMaterial` + `Mesh` i robi `mat.dispose()` po wygaśnięciu; `setMap()` nie usuwa aktywnych cząsteczek ani pierścieni.

#### `src/render/entities.ts` *(skrócony opis — zweryfikowany + patch pliku przekazany)*
- Role: zarządzanie meshami 3D jednostek, pasków HP/guard, flag, pocisków, wbitych strzał, upuszczonych włóczni, efektów obszarowych oraz interactables (drabiny, katapulty, balisty, beczki).
- Exports: `interface EntityVisuals { setMap(map); syncAll(state, camera, isMenu, waveTime, renderDt?); dispose() }`, `createEntityVisuals(scene, map, shockRingGeo, blastSphereGeo): EntityVisuals`.
- Stałe lokalne: `FAR_ANIM_DIST_SQ = 38 * 38`, `BALLISTA_ARM_LEN = 0.96`, `BALLISTA_ARM_PIVOT_X = 0.42`, `BALLISTA_ARM_PIVOT_Z = -0.78`, `BALLISTA_ARM_PIVOT_Y = 0.02`.
- Obiekty & interactables:
  - Jednostki: `buildCharacterRig` (przebudowa przy zmianie `u.role` + `resetCharacterAnimState`), paski HP (`#4ade80`/`#ff4f4f`) i guard (`#93c5fd`, przy bloku lub ubytku).
  - Pociski/leżące: `arrow` (ze smugą), `ballista_bolt` (ciężki bełt + smuga `bBoltTrailMat`), `magic_bolt` (kula `0.24`), `frost_orb` (obrotowy rdzeń/skorupa/odłamki), `thrown_spear`, `droppedSpear` (z ringiem na `getHeight(pickupX, pickupZ) + 0.08`), `stuckArrow` (kurczy się przy `life < 0.45`).
  - Drabiny (`ladderMeshes`): drewniane szczeble (`rungStep = 0.42`) + górne haki po stronie `-Z` (chwytają mur), obrót `atan2(normalX, normalZ)` (szczeble wychodzą po stronie `+normal` w stronę gracza).
  - Katapulty (`catapultVisuals`): rama na 4 kołach + animowane ramię bijące w lokalne `-Z` (`armAnimTimer` wg `CATAPULT_ARM_ANIM_DURATION`, naciąg `-1.92 -> -0.16` na cooldownie), świecące gniazdo (tylko gdy gotowa) i `readyRing` (pulsuje `0.42 + sin(waveTime * 3.8 + c.id) * 0.14`, `#64748b` na cooldownie).
  - Balisty (`ballistaVisuals`): trójnóg + `yawGroup` (`yaw - baseYaw`) + `pitchGroup` (`BALLISTA_MUZZLE_HEIGHT`, lufa w lokalne `-Z`, dodatni `pitchGroup.rotation.x` unosi ją w `+Y`), dynamiczne ramiona/cięciwa (`updateBallistaStrings`), `loadedBolt` widoczny dla `reloadProgress > 0.32`, `readyRing` ukryty w menu lub gdy zajęta.
  - Beczki (`barrelVisuals`): czerwony korpus (`#b91c1c`) + żółty pas (`#f59e0b`) + pulsujący lont (`waveTime * 19`), wymiary z `BARREL_RADIUS` / `BARREL_HEIGHT`; po zniszczeniu ślad spalenizny (`scorch`, `radius * 1.45`) i `respawnRing` w ostatnich `3.0 s` respawnu.
  - Efekty (`state.effects`): `magic_blast`, `frost_blast` (ring + kopuła), `barrel_blast` (ease-out cubic `1 - (1-t)^3`: kopuła `#f97316`, rdzeń `#fef08a` `r * 0.62` `toneMapped: false`, ring `#fb923c` `r * 1.12`).
- Gotchas:
  - **Patch przekazany (pełny plik `entities.ts`):** przenosi 9 `Set<number>` poza `syncAll()` i dodaje `clearDynamicVisuals()` wywoływane w `setMap()` oraz `dispose()` (usuwa zależność od rosnących ID przy zmianie mapy i zdejmuje alokacje na klatkę).
  - Drobiazg kosmetyczny: kolor brzechw załadowanego bełtu na baliście bierze `b.team`, a wystrzelonego pocisku `proj.team` (jeśli wróg przejmie balistę, kolor zmienia się po strzale).
  - Kolor materiału `hpBarFill` (`hpFillBlueMat`/`hpFillRedMat`) ustalany jest jednorazowo w `createUnitVisual`.
  - `dispose()` zwalnia geometrie, współdzielone assety postaci oraz per-obiektowe materiały (`readyRingMat`, `respawnRingMat`, materiały efektów, `beaconMat`).

#### `src/render/characterModels.ts` *(tylko eksporty)*
- Exports: `interface SharedCharacterAssets`, `interface CharacterRig`, `createSharedCharacterAssets()`, `disposeSharedCharacterAssets(shared)`, `buildSpearMesh(shared, team)`, `buildCharacterRig(...)`, `disposeCharacterRig(rig)`.

#### `src/render/characterAnim.ts` *(tylko eksporty)*
- Exports: `interface CharacterAnimState`, `createCharacterAnimState(u)`, `resetCharacterAnimState(anim, u)`, `updateCharacterAnimation(...)`.

#### `src/audio.ts` *(skrócony opis — zweryfikowany pod interactables; nieczytany ponownie)*
- Role: proceduralny silnik Web Audio (SFX przestrzenne + muzyka w D-doryckiej na Karplus-Strong), tłumiki/pauza tła i reklam, zapis ustawień oraz dynamiczny przycisk `#mute-btn`.
- Exports: `interface AudioSystem { playEvent(ev, lx, ly, lz); unlock(); isMuted(); setMuted(m); isSfxMuted(); setSfxMuted(m); getVolume(); setVolume(v); getSfxVolume(); setSfxVolume(v); isMusicMuted(); setMusicMuted(m); getMusicVolume(); setMusicVolume(v); setAdMuted(m); setBackgroundMuted(m) }`, `createAudioSystem(): AudioSystem`.
- Stałe: `MAX_HEAR_DIST = 36`, `BARREL_MAX_HEAR_DIST = 58`, `FULL_VOL_DIST = 3.5`, `MASTER_VOLUME = 0.72`, `MUSIC_BUS_SCALE = 0.6`, `SNARE_VOL = 1.5`, `DEFAULT_VOL = 0.7`, `STEP_SEC = 0.32`, `BARS_IN_LOOP = 22`.
- `THROTTLE_MS` (dom. `65 ms`): `swing: 95`, `shoot_arrow: 90`, `arrow_stick: 110`, `spear_stick: 100`, `cast_bolt: 110`, `magic_blast: 110`, `hit: 70`, `land: 160`, `jump: 180`, `catapult_launch: 120`, `ballista_fire: 120`, `barrel_explode: 110`.
- Szyna audio & muzyka: `dryBus -> sfxGain -> LP 9600 -> WaveShaper(1.35, 2x) -> masterGain -> comp(-14 dB, 4:1) -> destination` + pogłos dziedzińca `ConvolverNode` (`1.25 s`, HP `180`, LP `3800`, wet `0.22`). 5 warstw muzycznych (`Flute`, `Lute`+bas KS, `Perc` z werblem polowym `ghost/hit/flam/roll`, `Bow`/tagelharpa, `Finale`: akordy lutni + psałterz KS), bufory szumu `white`/`pink`/`brown` (`1.6 s`).
- Zdarzenia: pełna obsługa interactables (`catapult_launch`, `ballista_enter`, `ballista_exit`, `ballista_fire`, `barrel_explode` z wagą tłumienia `1.0` zamiast `0.82`) oraz pozostałych zdarzeń poza **`volley_start`** (brak `case`). Bez tłumienia i throttlingu: `flag_score`, `flag_pickup`, `flag_drop`, `flag_return`, `match_end` oraz zdarzenia z `attackerIsPlayer || targetIsPlayer`.
- UI & cykl życia: tworzy `#mute-btn.mute-btn` w `document.body` (`SFX ON · M` / `SFX OFF · M`), podpina `KeyM` (SFX) i `KeyN` (muzyka), subskrybuje `subscribeSave`, reaguje na `visibilitychange`/`pagehide`/`pageshow`, `adMuted` i `bgMuted`; lazy init na `pointerdown`/`touchend`/`click` (oraz `keydown` gdy nie wymuszono ciszy).
- Gotchas:
  - W `playNoiseAt`, `playTagelharpaBow` i `playWarhorn` brakuje `setValueAtTime(..., t0)` przed `exponentialRampToValueAtTime` filtrów — przy dźwiękach planowanych w przyszłość (`tickMusic` do `0.22 s`, `roll` werbla) rampa rusza od `ctx.currentTime`.
  - `#mute-btn` wizualnie odzwierciedla tylko stan SFX (nie muzyki — tylko `title` wspomina `Muzyka (N)`).
  - `DEFAULT_VOL = 0.7` (przy odmutowaniu z `volume <= 0.001` wraca do `0.7`), podczas gdy domyślne `volume` w `saveService.ts` to `1.0` (`musicVolume` to `0.7`).
  - `makeNoiseBuffer` normalizuje szum `pink` i `brown` do `0.85`, ale zostawia `white` bez normalizacji.

### UI, Input & Mobile
#### `src/menu.ts`
- Role: obsługuje `#main-menu` (tryby, mapy SVG, klasy, balans drużyn, presety, blokady i złoto).
- Exports: `interface MainMenu { show; hide; isVisible; getConfig; selectUnlockedRole(role); selectUnlockedMap(mapId) }`, `createMenu(callbacks: { onConfigChange, onPlay, onOpenSettings, onOpenCredits, onRequestUnlock, isModalOpen? }): MainMenu`.
- Gotchas: `show()`/`hide()` ustawiają inline `rootEl.style.display = 'flex' | 'none'`; bez `showSoonModes` ukrywa opcje `unavailable` i sekcję `Mode` przy `<= 1` trybie; `Enter` startuje mecz bez modala i fokusu na `<button>`; subskrybuje `subscribeSave()`.

#### `src/hud.ts` [zweryfikowano]
- Role: HUD w meczu, podpowiedź interakcji (`#interact-prompt` / `#btn-interact`), baner zdarzeń (`1.6 s`), `kill-toast` (`2.0 s`), scoreboard, panele pauzy/respawnu/końca meczu (z nagrodą i ×2 ad) oraz przyciski dotykowe.
- Exports: `interface Hud { update(state, inMenu, isPaused, scoreboardOpen, markers, now); setMatchReward(reward, opts?); reset() }`, `createHud(callbacks: { onRestart; onResume; onReturnToMenu; onOpenSettings; onSelectRespawnRole(role); onRespawn; onClaimDoubleGold }): Hud`.
- Gotchas:
  - Co klatkę przełącza klasy `body`: `in-menu`, `is-paused`, `is-ended`, `is-respawning`, `is-playing`, `on-ballista` (`showMobileControls && p.occupiedBallistaId !== null`), `scoreboard-open`.
  - Reszta HUD-u ma throttle `65 ms` (omijany przy otwarciu scoreboardu, zmianie `role`, `alive`, `pendingRole`, `interactKey` — w tym `touch` — lub `now === 0`).
  - `syncInteractUI(prompt, touch)`: desktop renderuje `#interact-prompt` (`inline-flex`, `<kbd>${prompt.key}</kbd><span>${prompt.label}</span>`, `.is-blocked`); touch renderuje `#btn-interact` / `#btn-interact-text` (`flex`, `.is-blocked`, `.is-exit` dla `ballista_exit`, etykiety: `'USE'`, `'EXIT'`, dla zablokowanej katapulty regex `/(\d+s)/` lub `'FLAG'`, inaczej `'LAUNCH'`).
  - Prefiks klawisza specjala pokazuje aktualne `Q · ` (`touch ? '' : 'Q · '`); dla `spearman` bez włóczni wyświetla `SPEAR ${t}s` / `THROWN` (mobile: `${t}s` / `OUT`).
  - `#hint` jest ukrywany w trybie dotykowym lub po śmierci (`touch || !p.alive`). Status badge ma priorytet `frozen > stunned > chilled`.
  - `#carrier-badge` sprawdza sztywno `f.team === 'red'`, a `#match-end-title` zakłada `won = state.winner === 'blue'`.
  - `#respawn-roles` tworzy raz przyciski `.respawn-role-btn` (klawisze `1..4`, `.is-locked`, `.selected`, synchronizacja przez `subscribeSave()`). Przycisk `respawnBtn` ma etykietę `touch ? 'Respawn' : 'Respawn (Space)'`.
  - Tabela wyników sortuje po `flags > kills > assists > -deaths`.
  - `matchEndDoubleBtn` widoczny tylko gdy `!rewardDoubled && isRewardedAdAvailable()`. `reset()` i tryb `inMenu` czyszczą `lastInteractKey = ''` i UI interakcji; `reset()` zdejmuje też `body.on-ballista` i ustawia `#btn-special-text` na `'DASH'`.

#### `src/input.ts` [zweryfikowano]
- Role: zunifikowane wejście desktop (klawiatura + pointer lock) i dotyk (pływający joystick, strefa kamery, przyciski akcji z aim-drag oraz przycisk interakcji).
- Exports: `interface InputController { yaw; pitch; moveX(); moveZ(); jump(); isAttacking(); isBlocking(); isSpecialPressed(); isInteractPressed(); isScoreboardOpen(); consumeActionBuffers(); updateCameraKeys(dt); clearActiveInputs(); resetView() }`, `createInput(callbacks: { isMenu; canPlay; isRespawning; canRespawnNow; isModalOpen; isEnded; onTogglePause; onSelectRespawnRole; onRespawn; onRestart }): InputController`.
- Stałe: `JOYSTICK_MAX_RADIUS = 48`, `JOYSTICK_DEADZONE = 0.14`, `BASE_MOUSE_LOOK_SENS = 0.0025`, `TOUCH_LOOK_SENS = 0.0052`, `TOUCH_LOOK_MAX_DELTA = 80`, `BUTTON_AIM_DRAG_THRESHOLD = 6`.
- Bindings: `WASD`/joystick, `Arrow*`, mysz/look-zone (akceleracja dotyku, `dy * 0.85`), `Space` (jump), `LMB`/`F`/`J` (attack), `RMB`/`Shift`/`K` (block), `Q` (special), `E` / `#btn-interact` (interact — impuls jednoklatkowy `interactBuffer`, bez `allowAimDrag`), `Tab`/toggle (scoreboard), `P`/`Escape` (pauza), `R` (restart na `isEnded`), na respawnie `1..4` i `Space`/`Enter`; `#btn-attack` i `#btn-block` mają `allowAimDrag`.
- Gotchas:
  - `KeyE` zostało przeniesione ze `special` na `interactBuffer` (`!e.repeat`); `special` obsługuje już wyłącznie `KeyQ` i `#btn-special`.
  - `input.pitch` rośnie przy ruchu w dół (`ArrowDown` / dodatnie `dy`), a maleje przy ruchu w górę (`PITCH_MIN = -0.35`, `PITCH_MAX = 1.1`) — znak odwrotny względem `BallistaState.pitch` (uwzględnione w `main.ts`).
  - Subskrybuje `subscribeSave()` (czułości); `keydown` respektuje `e.defaultPrevented` i pola formularzy; blokuje `contextmenu`; pierwszy `LMB` bez locka tylko prosi o lock; `resetView()` ustawia `yaw = 0`, `pitch = 0.25`; `Digit1..4` nie sprawdzają odblokowania (robi to `main.ts`); `pointerlockchange` czyści `mouseAttack`, `mouseBlock`, `attackBuffer`, `specialBuffer` i `interactBuffer` (nie czyści `keys`/`jumpBuffer`; `keydown` dopisuje też `KeyE` do `keys`, co nie wpływa na `isInteractPressed()`).

#### `src/mobile.ts`
- Role: detekcja trybu dotykowego (`html.is-touch`), orientacji portretowej, safe-area (`--sat/--sar/--sab/--sal`), domyślnych profili jakości i Fullscreen/Orientation Lock API.
- Exports: `SafeAreaInsets`, `RenderQualityDefaults`, `isTouchDevice()`, `onTouchModeChange(listener)`, `isPortraitOrientation()`, `getSafeAreaInsets()`, `getRenderQualityDefaults(isTouch)`, `requestFullscreenAndLandscape()`, `exitFullscreenSafe()`.
- Gotchas: przy imporcie wykrywa `(pointer: coarse) || (hover: none)` i rejestruje `pointerdown` (`capture: true`), który jednostronnie włącza `touchMode = true`.

#### `src/modals.ts`
- Role: obsługa `#settings-modal`, `#credits-modal`, `#unlock-modal`, dwustopniowy reset postępu, odblokowania za złoto/reklamę.
- Exports: `UnlockRequest`, `ModalsController { openSettings; openCredits; openUnlock(req); closeAll; isOpen() }`, `createModals(callbacks: { onUnlocked?; onSaveReset? }): ModalsController`.
- Gotchas: ustawia `body.modal-open`; `Escape` wywołuje `preventDefault()` + `stopPropagation()`; `closeAll()` blokowane przy `adBusy || isAdInProgress()`; reset ma klasę `.is-armed` i timeout `4000 ms`; ukryty dev cheat: **7 kliknięć w `#credits-version`** (reset po `1500 ms`) wywołuje `addGold(10000)`. Przy głośności `<= 0.001` mute toggle przywraca `0.7` (dla SFX wymaga też `s.muted`).

#### `src/onboarding.ts` *(niezmieniany podczas prac nad interactables)*
- Role: jednoliniowy pasek podpowiedzi na dole nad paskiem HP (3 kroki: `goal` 8 s -> `move` 8 s -> `combat` 10 s, bez ucinania po pierwszym ruchu) + tip po śmierci (`death` 8 s u góry nad `#respawn-panel`).
- Exports: `interface OnboardingController { onMatchStart; onPlayerDeath; onReturnToMenu; update(dt, ctx: { active, movedOrActed }); reset }`, `createOnboardingController(): OnboardingController`.
- Dynamic DOM & classes: `#onboarding-tip` (`-icon`, `-text`, `-counter`, `-next`, `-close`, `-progress`); klasy `body.ob-step-goal`, `ob-step-move`, `ob-step-combat`, `ob-step-death`.
- Gotchas: `firstMatchSession` pozwala pokazać tip po śmierci po ukończeniu kroków 1–3; `skipAll()` (`×`) oznacza `onboardingSeen` i wyłącza też tip po śmierci. Przy testach warto sprawdzić, czy teksty podpowiedzi nie wspominają jeszcze starego `E` zamiast `Q`.

### Meta, Platform & Tools
#### `src/saveService.ts`
- Role: trwały zapis w `localStorage` (`medieval_battle_save_v1`, `medieval_ctf_muted`, `SAVE_VERSION = 1`), sanityzacja, fallback w RAM i pub/sub.
- Exports: `GraphicsQuality`, `SaveSettings`, `SaveStats`, `SaveData`, `STARTER_ROLES = ['knight', 'archer']`, `STARTER_MAPS = ['courtyard']`, `getSaveData()`, `subscribeSave()`, `isRoleUnlocked(role)`, `isMapUnlocked(mapId)`, `addGold(amount)` (cap `9_999_999`), `spendGold(amount)`, `unlockRole(role)`, `unlockMap(mapId)`, `setLastSelection(role, mapId)`, `markOnboardingSeen()`, `updateSettings(patch)`, `recordMatchStats({ won, kills, flags })`, `resetSave()`.
- Defaults: `volume: 1.0`, `musicVolume: 0.7`, `musicMuted: false`, `mouseSensitivity/touchSensitivity: 1.0`, jakość: touch -> `'low'`, desktop `hardwareConcurrency <= 4` -> `'low'`, inaczej `'medium'`.
- Gotchas: nowa klasa/mapa wymaga dopisania do `VALID_ROLES`/`VALID_MAPS`; `normalizeUnlocked` zawsze wymusza startery; `playtestUnlockAll` odblokowuje wszystko; zakres czułości to `0.4..2.5` (suwaki w `index.html` mają `max="2"`); `resetSave()` nie czyta ponownie `LEGACY_MUTE_KEY` (`muted = false`), po czym `commit()` go nadpisuje.

#### `src/economy.ts`
- Role: cennik odblokowań i przeliczanie nagrody w złocie po meczu.
- Exports: `ROLE_UNLOCK_COSTS` (`knight/archer: 0`, `spearman: 150`, `mage: 250`), `MAP_UNLOCK_COSTS` (`courtyard: 0`, `blackmire: 200`, `citadel: 350`), `REWARD_PARTICIPATION = 30`, `REWARD_VICTORY = 40`, `REWARD_PER_FLAG = 25`, `REWARD_PER_KILL = 6`, `REWARD_PER_ASSIST = 3`, `MatchRewardBreakdown`, `getRoleUnlockCost`, `getMapUnlockCost`, `computeMatchReward(state)`.
- Gotchas: `won` jest zahardkodowane jako `state.winner === 'blue'`; `teamScale = clamp(redCount / blueCount, 0.25, 1)` obniża wyłącznie bonus `victory`.

#### `src/ads.ts`
- Role: wrapper na SDK reklam portalu (`rewarded` i `midgame`), blokada równoległych reklam i hooki `onBeforeAd`/`onAfterAd`.
- Exports: `AdResult`, `AdProvider`, `AdHooks`, `setAdProvider`, `setAdHooks`, `isAdInProgress`, `isRewardedAdAvailable`, `isMidgameAdAvailable` (cooldown `120_000 ms`), `showRewardedAd(placement)`, `showMidgameAd(placement)`, `createMockAdProvider(delayMs = 900)`.
- Gotchas: przy `adsEnabled: false` w `portalAdapter.ts` zawsze zwraca `false`; `showMidgameAd` nie jest jeszcze podpięte w `main.ts`; wyjątek z `hooks.onBeforeAd?.()` nie wchodzi do `try ... finally` i może zostawić `adInProgress = true`.

#### `src/portalAdapter.ts`
- Role: konfiguracja builda pod portale i hooki lifecycle (`loading*`, `gameplay*`, `happyTime`).
- Exports: `PortalId`, `PortalConfig`, `PortalLifecycleHooks`, `getPortalConfig()`, `setPortalLifecycleHooks`, `notifyLoadingStart`, `notifyLoadingFinished`, `notifyGameplayStart`, `notifyGameplayStop`, `notifyHappyTime`.
- Gotchas: env: `VITE_PORTAL` (dom. `'web'`), `VITE_GAME_VERSION`, `VITE_PLAYTEST_UNLOCK`, `VITE_SHOW_SOON`, `PROD`; `showSoonModes` wyłączane na prodzie bez `VITE_SHOW_SOON=1`; `adsEnabled` obecnie `false`; `CONTACT_EMAIL` i `FEEDBACK_URL` puste.

#### `src/perfOverlay.ts`
- Role: opcjonalny licznik wydajności (`?perf=1` w URL).
- Exports: `PerfSnapshot`, `PerfOverlay { enabled, record(snap), setVisible(visible) }`, `createPerfOverlay()`.
- Gotchas: tworzy `<pre id="perf-overlay" class="perf-overlay">` w `document.body`, odświeża co `250 ms`.

## 5. DOM & CSS Contract (`index.html` + `style.css`)
- Loading & errors: `#loading-overlay` (`#loading-status`, `#loading-retry-btn`, usuwany po starcie), `#webgl-lost-overlay` (`#webgl-lost-title`, `#webgl-lost-status`, `#webgl-lost-reload-btn`), `#rotate-overlay`.
- Main menu: `#main-menu` > `#menu-panel`; header: `#menu-version`, `#menu-gold-val`, `#menu-settings-btn`, `#menu-credits-btn`; selectors: `#menu-modes`, `#menu-maps`, `#menu-classes`; teams: `#menu-teams-summary`, `#menu-blue-sub`, `#menu-blue-minus`, `#menu-blue-count`, `#menu-blue-plus`, `#menu-blue-slider` (`min=1 max=20`), `#menu-red-sub`, `#menu-red-minus`, `#menu-red-count`, `#menu-red-plus`, `#menu-red-slider`, `#menu-ratio-blue`, `#menu-ratio-red`, `#menu-presets` (`[data-blue][data-red]`: 3v3, 6v6, 12v12, 1v8; `[data-action="equal"]`), `#menu-play-btn`.
- In-game HUD: `#crosshair`, `#markers-layer` (`#marker-blue`/`-text`, `#marker-red`/`-text`, `#marker-base`/`-text`), `#top-hud` (`#flags-blue`, `#kills-blue`, `#timer`, `#kills-red`, `#flags-red`), `#event-banner`, `#bottom-hud` (`#interact-prompt` [desktop, `.is-blocked`], `#kill-toast`/`-text`, `#status-badge`, `#carrier-badge`, `#hp-wrap`, `#hp-fill`, `#hp-text`, `#combat-row`, `#guard-wrap`, `#guard-fill`, `#special-box` z `Q · DASH`), `#scoreboard` (`#scoreboard-content`), `#hint` (`Q Special · E Interact`), `#center-msg`.
- Mobile controls: `#mobile-controls` (`#touch-move-zone` > `#joystick-base` > `#joystick-thumb`, `#touch-look-zone`, `#touch-top-left`: `#btn-pause-touch`, `#btn-scores-touch`, `#touch-actions`: `#btn-interact` + `#btn-interact-text` `USE` [`.is-blocked`, `.is-exit`], `#btn-special` + `#btn-special-text` `DASH`, `#btn-jump`, `#btn-block`, `#btn-attack`).
- Overlays & modals: `#respawn-panel` (`#respawn-timer-text`, `#respawn-roles`, `#respawn-btn`), `#pause-menu` (`#resume-btn`, `#pause-settings-btn`, `#pause-restart-btn`, `#pause-menu-btn`), `#match-end` (`#match-end-card`, `#match-end-title`, `#match-end-stats`, `#match-end-reward`, `#match-end-board`, `#match-end-actions`, `#end-menu-btn`, `#match-end-double-btn`, `#restart-btn`), `#settings-modal` (suwaki głośności dom. `value="70"`, czułość `min="0.4" max="2"`), `#credits-modal`, `#unlock-modal` (klasa `.modal-overlay`).
- Dynamiczne elementy spoza `index.html`: `.mute-btn` (`audio.ts`), `fxLayer` bez ID (`overlay.ts`, inline `z-index: 15`), `#onboarding-tip` (`onboarding.ts`), `#perf-overlay` (`perfOverlay.ts`), `<canvas>` (`render.ts`).
- `z-index` stack (rosnąco, stan przed dodaniem `#interact-prompt` / `#btn-interact`): `#crosshair` 6, `#markers-layer` 7, `#hint` 8, `#top-hud`/`#bottom-hud` 10, `#event-banner` 11, `#center-msg` 12, `#touch-move-zone`/`#touch-look-zone` & `fxLayer` 15, `#touch-actions` 18, `#respawn-panel` 22, `#scoreboard` 25, `#touch-top-left` 28, `#main-menu` 32, `#pause-menu` 35, `#match-end` 36, `.mute-btn` 40, `.onboarding-tip` 45, `.modal-overlay` 80, `#rotate-overlay` 100, `.perf-overlay` 180, `#webgl-lost-overlay` 210, `#loading-overlay` 220 *(dokładny `z-index` dla `#interact-prompt` i `#btn-interact` do potwierdzenia w `style.css`)*.
- Klasy stanu: `html.is-touch`, `html.gfx-low`, `body.in-menu`, `body.is-playing`, `body.is-paused`, `body.is-ended`, `body.is-respawning`, `body.on-ballista`, `body.scoreboard-open`, `body.modal-open`, `body.is-portrait-blocked`, `body.ob-step-goal`, `body.ob-step-move`, `body.ob-step-combat`, `body.ob-step-death`.
- Responsive (`style.css`): `@media (max-height: 540px) and (orientation: landscape)` (3-kolumnowe menu z otwartym środkiem `1fr`), `@media (max-height: 300px) and (orientation: landscape)` (ukrywa `.team-slider`, ścieśnia menu i onboarding), wyłączenie `backdrop-filter` pod `html.is-touch` i `html.gfx-low`, safe-area `--sat`/`--sar`/`--sab`/`--sal`.

## 6. Known Cross-Module Flows & Extension Points
- **Startup:** `index.html` -> `main.ts: start()` -> `notifyLoadingStart()` -> `generateMapData` -> `createSimulation` (Rapier init, `buildMapColliders`, `buildInteractables`) -> `createRenderer` (scena, audio, `mapVisual`, base pads, `overlay`, `particles`, `entities`) -> `onboarding`/`perfOverlay`/`modals`/`menu`/`input`/`hud` -> pierwszy `render.sync`/`draw`/`hud.update` -> `notifyLoadingFinished()` -> `overlay.remove()`.
- **Frame loop (`main.ts`):** `menu` kręci kamerą; `playing` (bez pauzy/reklamy/utraty kontekstu) wykonuje `0..4` kroków `FIXED_STEP` (`updateCameraKeys` -> dla balisty delta `input.yaw`/`input.pitch`, inaczej `computePlayerAimDir` -> `stepSimulation` z `interact` -> gdy `!wasHitStop`: `consumeActionBuffers` + sync/clamp `input.yaw`/`pitch` balisty), sprawdza śmierć gracza (`onboarding.onPlayerDeath()`), koniec meczu (`computeMatchReward` -> `addGold` -> `recordMatchStats` -> `hud.setMatchReward` -> `notifyHappyTime`), potem `render.sync`/`draw`, `hud.update`, `perfOverlay.record`.
- **Interactables (rdzeń, `sim/*`, UI, render i audio gotowe — mapy puste):**
  - *Zweryfikowane pliki:* `src/maps/types.ts`, `src/types.ts`, `src/config.ts`, `src/sim/interactables.ts`, `src/sim/spawn.ts`, `src/sim/step.ts`, `src/sim/combat.ts`, `src/sim/projectiles.ts`, `src/input.ts`, `src/hud.ts`, `src/main.ts`, `src/render.ts`, `src/render/entities.ts`, `src/audio.ts`.
  - *Patche wdrożone (potwierdzone):* `src/main.ts` (celowanie deltą na baliście + `!wasHitStop` dla buforów akcji), `src/sim/interactables.ts` (`hasLineOfSight` w `tryHitBarrelsInSphere`).
  - *Patche przekazane jako pełne funkcje/plik (do wklejenia/potwierdzenia przez `tsc --noEmit`):* `src/render.ts` (`projectToScreen`), `src/render/entities.ts` (cały plik: `clearDynamicVisuals()` + 9 reużywanych `Set<number>`), `src/sim/projectiles.ts` (`updateProjectiles` dla `stepDist < 0.0001`).
  - *Do potwierdzenia w CSS/HTML przy testach:* `z-index` oraz wygląd `#interact-prompt`, `#btn-interact` i `body.on-ballista` w `style.css` / `index.html`, plus ewentualne wzmianki o `E` zamiast `Q` w `onboarding.ts`.
  - *Kolejny krok:* `tsc --noEmit` / build -> osadzanie `ladders`, `catapults`, `ballistas` i `explosiveBarrels` w `src/maps/forestValley/data.ts`, `src/maps/blackmire/data.ts`, `src/maps/citadel/data.ts`.
  - *Zasady osadzania obiektów na mapach (wynikające z kodu):*
    - **Balisty:** zostaw wolny prześwit za siedziskiem (`BALLISTA_SEAT_BACK = 1.15` + promień kapsuły `0.45`) w całym łuku `±yawHalfArc` — `setTranslation` nie sprawdza kolizji ze ścianą ani krawędzią.
    - **Drabiny:** `normalX/Z` wskazuje **od** ściany w stronę gracza; górny teleport (`exitForward` w stronę `-normal`) musi wypadać na płaską powierzchnię bez parapetu.
    - **Katapulty:** lot zawsze trafia w `landing` niezależnie od `facingYaw`, więc ustaw `facingYaw = Math.atan2(-(landing.x - x), -(landing.z - z))`.
    - **Beczki:** sąsiednie beczki w promieniu `BARREL_BLAST_RADIUS = 5.4` kumulują płaskie obrażenia w łańcuchu i odrzucają sojuszników (w tym zrzucają ich z drabin/balist); nie stawiaj ich w wąskich gardłach spawnu (respawn włącza kolider w miejscu). Sprawdź wizualnie, czy dekoracyjne `addBarrel` z `visualKit.ts` nie mylą się z wybuchowymi.
  - *Otwarte drobiazgi (nieblokujące):*
    1. `src/audio.ts` (do sprawdzenia przy osobnym wklejeniu): brak `volley_start`, brak `setValueAtTime(..., t0)` przed rampami w `playNoiseAt`, `playTagelharpaBow` i `playWarhorn`.
    2. `src/render.ts`: brak wizualnego efektu dla `volley_start`.
    3. `src/render/entities.ts`: brzechwy `loadedBolt` biorą kolor z `b.team` zamiast `proj.team`.
    4. `src/types.ts`: 2 nieaktualne komentarze przy `MatchConfig.playerRole` i `Command.interact`.
    5. `src/config.ts`: stare stałe `BOT_RESPAWN_MIN` / `BOT_RESPAWN_MAX` (do sprawdzenia przed usunięciem).
    6. `src/sim/interactables.ts`: opcjonalny spadek obrażeń beczki od odległości (`falloff` liczony już dla odrzutu).
    7. `src/sim/combat.ts`: `computeCameraDistance` wyklucza wyłącznie `state.player.collider`.
    8. `src/sim/projectiles.ts`: `testProjectileHitUnit` zostawia `t = 0` przy idealnie pionowym locie.
- **Zmiana mapy:** `menu` -> `main.ts: syncMapForConfig` -> `generateMapData` -> `setSimulationMap` (`world.free()` + nowy świat/kolidery + `buildInteractables` + `applyMatchConfig`) -> `render.setMap` (`mapVisual.dispose()` -> `applyAtmosphere` -> `buildMapVisual` -> `rebuildBasePads` -> `particles.setMap` -> `entities.setMap` [po patchu czyści `clearDynamicVisuals()`] -> `overlay.resetTransient` -> `lastFeedbackId = 0`).
- **Feedback bus:** `sim/*` -> `state.feedbackEvents` (cap `64`, globalny `nextFeedbackId` niezerowany przy `resetSimulation`, gdzie sama tablica jest czyszczona) -> `render.ts` (`lastFeedbackId` niezerowane przy `resetSimulation`, zerowane przy `setMap`) -> `audio.playEvent` + `particles` + `overlay` + shake. Nie resetuj `nextFeedbackId` bez wyzerowania `lastFeedbackId`.
- **Śmierć i respawn:** `damageUnit` (`hp <= 0`) -> `releaseUnitInteractables`, wyłączenie `body`/`collider`, `removeOwnerSpears`, `dropCarriedFlags` -> `main.ts` czyści input, zdejmuje lock, `onboarding.onPlayerDeath()` -> wybór klasy `setUnitRespawnRole` -> po `respawnTimer <= 0` `triggerPlayerRespawn` -> `respawnUnit` (`releaseUnitInteractables`, `gravityScale = 1.0`). Boty odradzane falami w `step.ts`.
- **Save pub/sub:** `saveService.ts: commit()` -> `menu`, `modals`, `input` (czułości), `render` (jakość + `html.gfx-low`), `hud` (przyciski respawnu).
- **Punkty rozszerzenia — tryb `king` (`Protect the King`):** `MODE_OPTIONS` (`config.ts`), `MapMarkers` (`maps/types.ts`), `AI_BODYGUARD_TARGET_WEIGHT` (`config.ts`) i ograniczenie kąta balisty `yawHalfArc` już istnieją. Do rozbudowy: `sim/ctf.ts` (wydzielić timer/warunek zwycięstwa), `ai.ts` (`state.flags.find(...)!` i trasy), `render.ts` (`rebuildBasePads`, `getScreenMarkers`), `hud.ts` (`#carrier-badge`, `#match-end-title`), `economy.ts` (`won = winner === 'blue'`).

## 7. Intentionally Summarized Files (wklej w całości tylko przy edycji)
- `src/audio.ts` (62 KB)
- `src/render/entities.ts` (20 KB)
- `src/render/characterModels.ts` (54 KB)
- `src/render/characterAnim.ts` (30 KB)
- `src/maps/shared/*.ts` (`math.ts`, `terrain.ts`, `textures.ts`, `visualKit.ts`)
- `src/maps/*/data.ts`, `textures.ts`, `visual.ts`
- `src/style.css` (58 KB) — przy zmianach stylu wklej tylko właściwą sekcję.