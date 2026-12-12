import {
  BEACH_Z_START,
  CITY_BUILDINGS,
  OCEAN_LIMIT,
  PLAYER_SPAWN,
  ROAD_COORDS,
  WORLD_HALF_EXTENT,
} from './worldData';
import {
  CityBuilding,
  NpcRole,
  NpcSocialState,
  VehicleCategory,
  WeatherState,
  WeatherType,
} from './types';

export const WEATHER_SEQUENCE: WeatherType[] = [
  'clear',
  'rain',
  'thunderstorm',
  'fog',
];

export function createInitialWeather(start: WeatherType = 'clear'): WeatherState {
  const target = weatherTargets(start);
  return {
    current: start,
    next: start,
    transition: 1,
    timeUntilChange: 45,
    autoCycle: true,
    wetness: target.wetness,
    fogFactor: target.fogFactor,
    rainIntensity: target.rainIntensity,
    lightningFlash: 0,
  };
}

export function weatherTargets(type: WeatherType): {
  wetness: number;
  fogFactor: number;
  rainIntensity: number;
} {
  switch (type) {
    case 'clear':
      return { wetness: 0, fogFactor: 0.08, rainIntensity: 0 };
    case 'rain':
      return { wetness: 0.85, fogFactor: 0.35, rainIntensity: 0.72 };
    case 'thunderstorm':
      return { wetness: 1.0, fogFactor: 0.55, rainIntensity: 1.0 };
    case 'fog':
      return { wetness: 0.25, fogFactor: 0.95, rainIntensity: 0 };
  }
}

export function setWeatherTarget(
  state: WeatherState,
  nextWeather: WeatherType,
  autoCycle = state.autoCycle,
): WeatherState {
  return {
    ...state,
    next: nextWeather,
    transition: state.current === nextWeather ? 1 : 0,
    timeUntilChange: 50,
    autoCycle,
  };
}

export function stepWeather(
  state: WeatherState,
  dt: number,
  randomFn: () => number = Math.random,
): { state: WeatherState; thunderTriggered: boolean } {
  const clampedDt = Math.min(Math.max(dt, 0), 0.1);
  let { current, next, transition, timeUntilChange, autoCycle } = state;
  let thunderTriggered = false;

  if (autoCycle) {
    timeUntilChange -= clampedDt;
    if (timeUntilChange <= 0 && transition >= 1) {
      const idx = WEATHER_SEQUENCE.indexOf(current);
      next = WEATHER_SEQUENCE[(idx + 1) % WEATHER_SEQUENCE.length];
      transition = 0;
      timeUntilChange = 45 + randomFn() * 25;
    }
  }

  if (current !== next) {
    transition = Math.min(1, transition + clampedDt * 0.55);
    if (transition >= 1) {
      current = next;
    }
  }

  const fromT = weatherTargets(current);
  const toT = weatherTargets(next);
  const blend = current === next ? 1 : transition;

  const targetWetness = fromT.wetness + (toT.wetness - fromT.wetness) * blend;
  const targetFog = fromT.fogFactor + (toT.fogFactor - fromT.fogFactor) * blend;
  const targetRain =
    fromT.rainIntensity + (toT.rainIntensity - fromT.rainIntensity) * blend;

  // Wet roads dry slowly, wet quickly in rain
  const wetRate = targetWetness > state.wetness ? 0.35 : 0.12;
  const wetness = state.wetness + (targetWetness - state.wetness) * Math.min(1, clampedDt * wetRate * 3);
  const fogFactor = state.fogFactor + (targetFog - state.fogFactor) * Math.min(1, clampedDt * 1.4);
  const rainIntensity =
    state.rainIntensity + (targetRain - state.rainIntensity) * Math.min(1, clampedDt * 2.0);

  let lightningFlash = Math.max(0, state.lightningFlash - clampedDt * 3.2);
  if ((current === 'thunderstorm' || next === 'thunderstorm') && rainIntensity > 0.65) {
    if (lightningFlash <= 0.01 && randomFn() < clampedDt * 0.18) {
      lightningFlash = 1.0;
      thunderTriggered = true;
    }
  }

  return {
    state: {
      current,
      next,
      transition,
      timeUntilChange,
      autoCycle,
      wetness,
      fogFactor,
      rainIntensity,
      lightningFlash,
    },
    thunderTriggered,
  };
}

/**
 * Returns tire grip factor [0.58 .. 1.0]. Wet roads & thunderstorms reduce traction,
 * causing longer braking distances and wider drift angles.
 */
export function computeVehicleGrip(weather: WeatherState): number {
  const wetPenalty = weather.wetness * 0.32;
  const stormPenalty = weather.rainIntensity * 0.1;
  return Math.max(0.58, Math.min(1.0, 1.0 - wetPenalty - stormPenalty));
}

/**
 * Returns sight/detection visibility multiplier [0.42 .. 1.0].
 * Fog dramatically shortens police & NPC visual detection distance.
 */
export function computeVisibilityMultiplier(weather: WeatherState): number {
  return Math.max(0.42, 1.0 - weather.fogFactor * 0.56 - weather.rainIntensity * 0.12);
}

// --- Wanted & 6-Star Police Escalation ---

export const HEAT_THRESHOLDS = [0, 15, 45, 95, 165, 250, 360] as const;

export function computeWantedStarsFromHeat(heat: number): number {
  if (heat <= 0) return 0;
  for (let s = 6; s >= 1; s--) {
    if (heat >= HEAT_THRESHOLDS[s]) return s;
  }
  return 1;
}

export interface PoliceResponseSpec {
  stars: number;
  label: string;
  maxPursuitVehicles: number;
  maxFootOfficers: number;
  armedResponse: boolean;
  tacticalUnits: boolean;
  helicopterSupport: boolean;
  pursuitSpeedBonus: number;
}

export function getPoliceResponseForStars(stars: number): PoliceResponseSpec {
  const clamped = Math.max(0, Math.min(6, Math.round(stars)));
  switch (clamped) {
    case 0:
      return {
        stars: 0,
        label: 'Clear',
        maxPursuitVehicles: 0,
        maxFootOfficers: 0,
        armedResponse: false,
        tacticalUnits: false,
        helicopterSupport: false,
        pursuitSpeedBonus: 0,
      };
    case 1:
      return {
        stars: 1,
        label: 'Local Police Chase',
        maxPursuitVehicles: 1,
        maxFootOfficers: 2,
        armedResponse: false,
        tacticalUnits: false,
        helicopterSupport: false,
        pursuitSpeedBonus: 0,
      };
    case 2:
      return {
        stars: 2,
        label: 'Multiple Cruisers',
        maxPursuitVehicles: 2,
        maxFootOfficers: 3,
        armedResponse: true,
        tacticalUnits: false,
        helicopterSupport: false,
        pursuitSpeedBonus: 2,
      };
    case 3:
      return {
        stars: 3,
        label: 'Armed Police Response',
        maxPursuitVehicles: 3,
        maxFootOfficers: 4,
        armedResponse: true,
        tacticalUnits: false,
        helicopterSupport: false,
        pursuitSpeedBonus: 4,
      };
    case 4:
      return {
        stars: 4,
        label: 'Tactical Police Units',
        maxPursuitVehicles: 4,
        maxFootOfficers: 5,
        armedResponse: true,
        tacticalUnits: true,
        helicopterSupport: false,
        pursuitSpeedBonus: 6,
      };
    case 5:
      return {
        stars: 5,
        label: 'Heavy Police Pursuit',
        maxPursuitVehicles: 5,
        maxFootOfficers: 6,
        armedResponse: true,
        tacticalUnits: true,
        helicopterSupport: true,
        pursuitSpeedBonus: 8,
      };
    default:
      return {
        stars: 6,
        label: 'Maximum Law Enforcement',
        maxPursuitVehicles: 6,
        maxFootOfficers: 8,
        armedResponse: true,
        tacticalUnits: true,
        helicopterSupport: true,
        pursuitSpeedBonus: 11,
      };
  }
}

export function stepWantedHeat(
  currentHeat: number,
  inPoliceSight: boolean,
  dt: number,
  weather: WeatherState,
): number {
  if (currentHeat <= 0) return 0;
  if (inPoliceSight) {
    return currentHeat;
  }
  const vis = computeVisibilityMultiplier(weather);
  // Fog & storms let players lose police line-of-sight faster
  const decayBoost = vis < 0.7 ? 1.55 : 1.0;
  const next = currentHeat - dt * 5.2 * decayBoost;
  return Math.max(0, next);
}

// --- Building & Terrain Collision ---

export function isPointInsideBuilding(
  x: number,
  z: number,
  radius: number,
  building: CityBuilding,
): boolean {
  const halfW = building.width * 0.5 + radius;
  const halfD = building.depth * 0.5 + radius;
  return (
    Math.abs(x - building.x) < halfW && Math.abs(z - building.z) < halfD
  );
}

export function resolveBuildingCollision(
  x: number,
  z: number,
  radius: number,
  buildings: CityBuilding[] = CITY_BUILDINGS,
): { x: number; z: number; collided: boolean } {
  let rx = x;
  let rz = z;
  let collided = false;

  for (let i = 0; i < buildings.length; i++) {
    const b = buildings[i];
    const halfW = b.width * 0.5 + radius;
    const halfD = b.depth * 0.5 + radius;
    const dx = rx - b.x;
    const dz = rz - b.z;
    if (Math.abs(dx) < halfW && Math.abs(dz) < halfD) {
      collided = true;
      const overlapX = halfW - Math.abs(dx);
      const overlapZ = halfD - Math.abs(dz);
      if (overlapX < overlapZ) {
        rx = b.x + (dx >= 0 ? halfW : -halfW);
      } else {
        rz = b.z + (dz >= 0 ? halfD : -halfD);
      }
    }
  }

  return { x: rx, z: rz, collided };
}

export function isOnLand(x: number, z: number): boolean {
  return (
    Math.abs(x) <= WORLD_HALF_EXTENT &&
    z >= -WORLD_HALF_EXTENT &&
    z <= BEACH_Z_START + 20
  );
}

export function isPositionSpawnSafe(
  x = PLAYER_SPAWN.x,
  z = PLAYER_SPAWN.z,
): boolean {
  for (const b of CITY_BUILDINGS) {
    if (isPointInsideBuilding(x, z, 2.0, b)) return false;
  }
  return isOnLand(x, z);
}

// --- Vehicle Physics Kinematics ---

export interface VehicleKinematicsInput {
  x: number;
  y: number;
  z: number;
  yaw: number;
  vx: number;
  vz: number;
  vy: number;
  throttle: number; // -1..1
  steer: number; // -1..1
  handbrake: boolean;
  ascend: number; // -1..1 for heli/jet
  category: VehicleCategory;
  topSpeed: number;
  accel: number;
  handling: number;
  grip: number; // from computeVehicleGrip(weather)
  dt: number;
}

export interface VehicleKinematicsOutput {
  x: number;
  y: number;
  z: number;
  yaw: number;
  vx: number;
  vz: number;
  vy: number;
  speed: number;
  skidding: boolean;
}

export function stepVehicleKinematics(
  input: VehicleKinematicsInput,
): VehicleKinematicsOutput {
  const dt = Math.min(Math.max(input.dt, 0), 0.05);
  const {
    category,
    topSpeed,
    accel,
    handling,
    grip,
    throttle,
    steer,
    handbrake,
    ascend,
  } = input;

  const isAir = category === 'helicopter' || category === 'jet';
  const isBoat = category === 'boat';

  let vx = input.vx;
  let vz = input.vz;
  let vy = input.vy;
  let yaw = input.yaw;
  let y = input.y;

  const forwardX = -Math.sin(yaw);
  const forwardZ = -Math.cos(yaw);
  const rightX = Math.cos(yaw);
  const rightZ = -Math.sin(yaw);

  const forwardSpeed = vx * forwardX + vz * forwardZ;
  const lateralSpeed = vx * rightX + vz * rightZ;

  // Steering scales with forward speed (or free yaw for helicopter)
  const steerFactor =
    category === 'helicopter'
      ? 1.0
      : Math.min(1, Math.abs(forwardSpeed) / 4.5) * (forwardSpeed >= -0.5 ? 1 : -1);
  const turnRate = handling * (handbrake ? 1.35 : 1.0) * (isAir ? 0.85 : 0.7 + grip * 0.3);
  yaw -= steer * turnRate * steerFactor * dt;

  const newForwardX = -Math.sin(yaw);
  const newForwardZ = -Math.cos(yaw);
  const newRightX = Math.cos(yaw);
  const newRightZ = -Math.sin(yaw);

  // Acceleration / braking
  let nextForward = forwardSpeed + throttle * accel * (0.75 + grip * 0.25) * dt;
  if (handbrake && !isAir) {
    nextForward *= Math.exp(-3.4 * dt);
  } else if (Math.abs(throttle) < 0.05) {
    nextForward *= Math.exp(-(isBoat ? 1.1 : 1.8) * dt);
  }

  const maxReverse = -topSpeed * 0.38;
  nextForward = Math.max(maxReverse, Math.min(topSpeed, nextForward));

  // Lateral grip: rain & handbrake allow realistic drifting!
  const lateralGrip = isAir
    ? 2.2
    : isBoat
      ? 2.6
      : handbrake
        ? 1.8
        : 8.5 * grip;
  const nextLateral = lateralSpeed * Math.exp(-lateralGrip * dt);

  vx = newForwardX * nextForward + newRightX * nextLateral;
  vz = newForwardZ * nextForward + newRightZ * nextLateral;

  let x = input.x + vx * dt;
  let z = input.z + vz * dt;

  // Altitude handling
  if (isAir) {
    const liftTarget =
      category === 'jet'
        ? ascend * 18 + (Math.abs(nextForward) > 20 ? 2 : -1.5)
        : ascend * 16;
    vy += (liftTarget - vy) * Math.min(1, dt * 4.5);
    y = Math.max(0.2, Math.min(85, y + vy * dt));
    if (y <= 0.22 && vy < 0) vy = 0;
  } else if (isBoat) {
    y = -0.35;
    vy = 0;
    // Boats stay out in the water / harbor (z > BEACH_Z_START - 4 or far perimeter)
    if (isOnLand(x, z) && z < BEACH_Z_START + 10) {
      z = Math.max(z, BEACH_Z_START + 10);
      vz = Math.max(0, vz);
    }
  } else {
    y = 0;
    vy = 0;
  }

  // Keep inside ocean horizon bounds
  if (Math.abs(x) > OCEAN_LIMIT) {
    x = Math.sign(x) * OCEAN_LIMIT;
    vx *= -0.3;
  }
  if (Math.abs(z) > OCEAN_LIMIT) {
    z = Math.sign(z) * OCEAN_LIMIT;
    vz *= -0.3;
  }

  // Ground vehicles collide with buildings
  if (!isAir || y < 14) {
    const col = resolveBuildingCollision(x, z, category === 'motorcycle' ? 0.9 : 1.7);
    if (col.collided) {
      x = col.x;
      z = col.z;
      vx *= 0.35;
      vz *= 0.35;
    }
  }

  const speed = Math.hypot(vx, vz);
  const skidding = !isAir && !isBoat && (Math.abs(nextLateral) > 4.2 || (handbrake && speed > 6));

  return { x, y, z, yaw, vx, vz, vy, speed, skidding };
}

// --- NPC Routine & Social Interaction System ---

export interface NpcRoutineZone {
  label: string;
  x: number;
  z: number;
}

export function getNpcRoutineTarget(
  role: NpcRole,
  timeOfDay: number,
  seed: number,
): NpcRoutineZone {
  const isNight = timeOfDay >= 19 || timeOfDay < 6;
  const isMorning = timeOfDay >= 6 && timeOfDay < 12;

  const roadOffset = ROAD_COORDS[Math.abs(Math.floor(seed * 4)) % ROAD_COORDS.length];
  const jitter = ((seed * 17) % 1 - 0.5) * 28;

  if (role === 'clubber') {
    if (isNight) {
      return { label: 'Club Mirage Nightlife', x: 10 + jitter * 0.4, z: 62 };
    }
    return { label: 'Ocean Drive Boardwalk', x: -12 + jitter, z: 72 };
  }
  if (role === 'vendor') {
    if (isMorning) {
      return { label: 'Balogun Street Market', x: 76, z: 42 + jitter * 0.5 };
    }
    return { label: 'Victoria Plaza Stalls', x: 72, z: 8 + jitter * 0.5 };
  }
  if (role === 'beachgoer') {
    if (isNight) {
      return { label: 'Lagos Suya & Lounge', x: 74, z: 0 + jitter * 0.4 };
    }
    return { label: 'Vice Beachfront', x: jitter * 2.2, z: BEACH_Z_START + 6 };
  }
  if (role === 'vip') {
    return isNight
      ? { label: 'Skyline Lofts', x: 32, z: -42 }
      : { label: 'Downtown Financial Core', x: -18, z: -24 };
  }
  if (role === 'rival') {
    return { label: 'Eastside Turf', x: 72, z: 48 + jitter * 0.6 };
  }
  // commuter
  return isMorning
    ? { label: 'Downtown Core', x: roadOffset, z: -24 }
    : { label: 'Civic Avenue', x: roadOffset, z: 24 };
}

export interface PlayerContextForNpc {
  x: number;
  z: number;
  inVehicle: boolean;
  vehicleLuxury: number;
  weaponDrawn: boolean;
  recentlyFired: boolean;
  wantedStars: number;
  friendships: number;
  rivalries: number;
}

const CHAT_LINES = [
  'Did you see that yellow Diablo tearing down Ocean Drive?',
  'Traffic on Lekki bridge is crazy tonight!',
  'Club Mirage is packed—VIP tables are going fast.',
  'Watch out, Metro PD is running sweeps downtown.',
  'Suya spot on Victoria Island stays open till 3 AM.',
  'Weather looks wild—might pour any minute.',
];

const ADMIRE_LINES = [
  'Whoa! That ride costs more than my whole block!',
  'Clean whips! Let me get a photo!',
  'Big boss rolling through!',
  'Now that is ultimate life style!',
];

const FRIENDLY_LINES = [
  'Respect! Good seeing you in the neighborhood.',
  'Hey! Word is you run the best spots in town.',
  'Stay sharp out there, friend.',
];

const FEAR_LINES = [
  'Whoa—put that away! Get back!',
  'Shots fired! Run!',
  'Police are coming, move!',
];

const RIVAL_LINES = [
  'You are on our turf—step off!',
  'Think you own this city? Watch yourself!',
  'Wrong block, outsider!',
];

export function evaluateNpcSocialReaction(
  npcRole: NpcRole,
  distToPlayer: number,
  player: PlayerContextForNpc,
  seed: number,
): { state: NpcSocialState; line: string; tone: 'friendly' | 'admire' | 'fear' | 'hostile' | 'chat' } | null {
  const pick = <T,>(arr: T[]): T =>
    arr[Math.abs(Math.floor(seed * 97)) % arr.length];

  if (distToPlayer < 22 && (player.recentlyFired || player.wantedStars >= 2)) {
    if (npcRole === 'rival') {
      return { state: 'confronting', line: pick(RIVAL_LINES), tone: 'hostile' };
    }
    return { state: 'fleeing', line: pick(FEAR_LINES), tone: 'fear' };
  }

  if (distToPlayer < 11 && player.weaponDrawn) {
    if (npcRole === 'rival') {
      return { state: 'confronting', line: pick(RIVAL_LINES), tone: 'hostile' };
    }
    return { state: 'fleeing', line: pick(FEAR_LINES), tone: 'fear' };
  }

  if (npcRole === 'rival' && distToPlayer < 16) {
    return { state: 'confronting', line: pick(RIVAL_LINES), tone: 'hostile' };
  }

  if (distToPlayer < 10 && player.inVehicle && player.vehicleLuxury >= 8) {
    return { state: 'reacting_player', line: pick(ADMIRE_LINES), tone: 'admire' };
  }

  if (distToPlayer < 7 && player.friendships > player.rivalries) {
    return { state: 'reacting_player', line: pick(FRIENDLY_LINES), tone: 'friendly' };
  }

  return null;
}

export function pickNpcPairChatter(seed: number): string {
  return CHAT_LINES[Math.abs(Math.floor(seed * 53)) % CHAT_LINES.length];
}
