import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCityRank,
  computeNetWorth,
  computePassiveIncomePerSecond,
  buyProperty,
  buyVehicle,
  createDefaultSaveData,
  loadGameFromStorage,
  saveGameToStorage,
} from './economy';
import {
  computeVehicleGrip,
  computeVisibilityMultiplier,
  computeWantedStarsFromHeat,
  createInitialWeather,
  evaluateNpcSocialReaction,
  getNpcRoutineTarget,
  getPoliceResponseForStars,
  isPositionSpawnSafe,
  pickNpcPairChatter,
  resolveBuildingCollision,
  setWeatherTarget,
  stepVehicleKinematics,
  stepWantedHeat,
  stepWeather,
} from './simulation';
import { CITY_BUILDINGS, PLAYER_SPAWN } from './worldData';

test('player spawn is clear of all buildings and on land', () => {
  assert.equal(isPositionSpawnSafe(PLAYER_SPAWN.x, PLAYER_SPAWN.z), true);
});

test('dynamic weather transitions across clear, rain, thunderstorm, and fog with gameplay modifiers', () => {
  let w = createInitialWeather('clear');
  assert.equal(computeVehicleGrip(w), 1);
  assert.ok(computeVisibilityMultiplier(w) > 0.9);

  w = setWeatherTarget(w, 'thunderstorm', false);
  let sawThunder = false;
  for (let i = 0; i < 120; i++) {
    const res = stepWeather(w, 0.08, () => 0.01);
    w = res.state;
    if (res.thunderTriggered) sawThunder = true;
  }
  assert.equal(w.current, 'thunderstorm');
  assert.ok(w.wetness > 0.85, 'roads should be wet during thunderstorm');
  assert.ok(computeVehicleGrip(w) < 0.72, 'rain/storm must reduce vehicle tire grip');
  assert.equal(sawThunder, true, 'thunderstorm should trigger lightning/thunder');

  w = setWeatherTarget(w, 'fog', false);
  for (let i = 0; i < 120; i++) {
    w = stepWeather(w, 0.08, () => 0.5).state;
  }
  assert.equal(w.current, 'fog');
  assert.ok(computeVisibilityMultiplier(w) < 0.55, 'fog must reduce visibility multiplier');
});

test('6-star wanted system escalates across 1..6 stars and cools down faster in fog', () => {
  assert.equal(computeWantedStarsFromHeat(0), 0);
  assert.equal(computeWantedStarsFromHeat(15), 1);
  assert.equal(computeWantedStarsFromHeat(50), 2);
  assert.equal(computeWantedStarsFromHeat(100), 3);
  assert.equal(computeWantedStarsFromHeat(170), 4);
  assert.equal(computeWantedStarsFromHeat(260), 5);
  assert.equal(computeWantedStarsFromHeat(380), 6);

  const sixStar = getPoliceResponseForStars(6);
  assert.equal(sixStar.tacticalUnits, true);
  assert.equal(sixStar.helicopterSupport, true);
  assert.ok(sixStar.maxPursuitVehicles >= 6);

  const clearWeather = createInitialWeather('clear');
  const fogWeather = setWeatherTarget(createInitialWeather('fog'), 'fog', false);
  const heatClear = stepWantedHeat(100, false, 2.0, clearWeather);
  const heatFog = stepWantedHeat(100, false, 2.0, fogWeather);
  assert.ok(heatFog < heatClear, 'fog should let wanted heat cool faster out of sight');
});

test('vehicle kinematics accelerate, steer, and resolve building collisions cleanly', () => {
  let state = {
    x: -24,
    y: 0,
    z: 24,
    yaw: 0,
    vx: 0,
    vz: 0,
    vy: 0,
    speed: 0,
    skidding: false,
  };
  for (let i = 0; i < 30; i++) {
    state = stepVehicleKinematics({
      ...state,
      throttle: 1,
      steer: 0.3,
      handbrake: false,
      ascend: 0,
      category: 'supercar',
      topSpeed: 46,
      accel: 24,
      handling: 3.1,
      grip: 1.0,
      dt: 0.04,
    });
  }
  assert.ok(state.speed > 10, 'supercar should accelerate smoothly');
  assert.ok(Number.isFinite(state.x) && Number.isFinite(state.z));

  const firstBank = CITY_BUILDINGS[0];
  const pushed = resolveBuildingCollision(firstBank.x, firstBank.z, 1.5);
  assert.equal(pushed.collided, true);
});

test('NPC social routines and reactions respond to time of day, luxury cars, and violence', () => {
  const dayClubber = getNpcRoutineTarget('clubber', 13, 0.4);
  const nightClubber = getNpcRoutineTarget('clubber', 22, 0.4);
  assert.notEqual(dayClubber.label, nightClubber.label);

  const admire = evaluateNpcSocialReaction(
    'commuter',
    6,
    {
      x: 0,
      z: 0,
      inVehicle: true,
      vehicleLuxury: 10,
      weaponDrawn: false,
      recentlyFired: false,
      wantedStars: 0,
      friendships: 1,
      rivalries: 0,
    },
    0.5,
  );
  assert.equal(admire?.tone, 'admire');

  const flee = evaluateNpcSocialReaction(
    'commuter',
    10,
    {
      x: 0,
      z: 0,
      inVehicle: false,
      vehicleLuxury: 0,
      weaponDrawn: true,
      recentlyFired: true,
      wantedStars: 2,
      friendships: 1,
      rivalries: 0,
    },
    0.5,
  );
  assert.equal(flee?.state, 'fleeing');
  assert.ok(pickNpcPairChatter(0.2).length > 5);
});

test('economy property purchase, net worth rank, and save/load roundtrip work', () => {
  let save = createDefaultSaveData();
  save.cash = 100000;
  const res = buyProperty(save, 'prop_nightclub');
  assert.equal(res.ok, true);
  save = res.save;
  assert.equal(save.cash, 55000);
  assert.ok(computePassiveIncomePerSecond(save.ownedProperties) > 0);

  const vehRes = buyVehicle(save, 'stern');
  assert.equal(vehRes.ok, true);
  save = vehRes.save;
  assert.ok(computeNetWorth(save) > 100000);
  assert.ok(computeCityRank(500000) === 1);

  const mem = new Map<string, string>();
  const mockStorage = {
    setItem: (k: string, v: string) => {
      mem.set(k, v);
    },
    getItem: (k: string) => mem.get(k) ?? null,
  };
  assert.equal(saveGameToStorage(save, mockStorage), true);
  const loaded = loadGameFromStorage(mockStorage);
  assert.ok(loaded);
  assert.equal(loaded.cash, save.cash);
  assert.deepEqual(loaded.ownedProperties, save.ownedProperties);
});
