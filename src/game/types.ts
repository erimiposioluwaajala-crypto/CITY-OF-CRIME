export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

export type GameMode =
  | 'story'
  | 'freeroam'
  | 'empire'
  | 'mission'
  | 'online_rivals';

export type WeatherType = 'clear' | 'rain' | 'thunderstorm' | 'fog';

export type CameraMode = 'third_person' | 'first_person' | 'cinematic';

export type VehicleCategory =
  | 'supercar'
  | 'sports'
  | 'luxury'
  | 'suv'
  | 'pickup'
  | 'motorcycle'
  | 'police'
  | 'helicopter'
  | 'boat'
  | 'jet';

export type WeaponId = 'fists' | 'pistol' | 'smg' | 'rifle';

export interface WeaponSpec {
  id: WeaponId;
  name: string;
  role: string;
  damage: number;
  fireRate: number; // shots per second
  range: number;
  spread: number;
  price: number;
  ammoMax: number;
}

export interface CharacterCustomization {
  presetId: string;
  skinTone: string;
  hairStyle: 'fade' | 'locs' | 'bob' | 'slick' | 'afro';
  hairColor: string;
  jacketColor: string;
  pantsColor: string;
}

export interface CharacterPreset {
  id: string;
  name: string;
  codename: string;
  gender: 'male' | 'female';
  bio: string;
  defaultCustomization: CharacterCustomization;
  startDistrict: string;
}

export interface VehicleSpec {
  id: string;
  name: string;
  styleInspired: string;
  category: VehicleCategory;
  price: number;
  topSpeed: number; // m/s
  accel: number;
  handling: number;
  maxHp: number;
  defaultColor: string;
  luxuryScore: number; // 1-10, affects NPC reactions!
}

export type BuildingKind =
  | 'skyscraper'
  | 'bank'
  | 'jewelry'
  | 'police'
  | 'hospital'
  | 'nightclub'
  | 'mall'
  | 'dealership'
  | 'restaurant'
  | 'mansion'
  | 'apartment'
  | 'tenement'
  | 'market'
  | 'airport_tower'
  | 'hangar';

export interface CityBuilding {
  id: string;
  name: string;
  kind: BuildingKind;
  district: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  color: string;
  accentColor: string;
  neonSign?: string;
  enterable?: boolean;
  robberyReward?: number;
  propertyId?: string;
}

export interface PropertyListing {
  id: string;
  name: string;
  kind: 'nightclub' | 'dealership' | 'restaurant' | 'mansion' | 'apartment';
  district: string;
  price: number;
  incomePerMinute: number;
  x: number;
  z: number;
  description: string;
}

export type MissionCategory =
  | 'bank_robbery'
  | 'car_theft'
  | 'gang_war'
  | 'trafficking'
  | 'business'
  | 'police_escape'
  | 'luxury'
  | 'major_heist';

export interface MissionStep {
  id: string;
  instruction: string;
  targetX: number;
  targetZ: number;
  radius: number;
  type: 'goto' | 'eliminate' | 'steal_vehicle' | 'escape_police' | 'interact';
  dialogueSpeaker?: string;
  dialogueLine?: string;
}

export interface MissionSpec {
  id: string;
  title: string;
  category: MissionCategory;
  giver: string;
  rewardCash: number;
  rewardRespect: number;
  summary: string;
  steps: MissionStep[];
}

export type NpcRole = 'commuter' | 'vendor' | 'clubber' | 'beachgoer' | 'rival' | 'vip';

export type NpcSocialState =
  | 'strolling'
  | 'working'
  | 'chatting'
  | 'reacting_player'
  | 'fleeing'
  | 'confronting'
  | 'knocked_out';

export interface SocialReaction {
  id: number;
  text: string;
  tone: 'friendly' | 'admire' | 'fear' | 'hostile' | 'chat';
  screenX: number;
  screenY: number;
  visible: boolean;
}

export interface WeatherState {
  current: WeatherType;
  next: WeatherType;
  transition: number; // 0..1
  timeUntilChange: number; // seconds
  autoCycle: boolean;
  wetness: number; // 0..1
  fogFactor: number; // 0..1
  rainIntensity: number; // 0..1
  lightningFlash: number; // 0..1
}

export interface HudSnapshot {
  phase: GamePhase;
  mode: GameMode;
  cash: number;
  netWorth: number;
  respect: number;
  health: number;
  maxHealth: number;
  armor: number;
  maxArmor: number;
  stamina: number;
  wantedStars: number; // 0..6
  wantedCooldown: number; // 0..1
  weaponId: WeaponId;
  ammo: Record<WeaponId, number>;
  inVehicle: boolean;
  vehicleName: string;
  vehicleCategory: VehicleCategory | null;
  vehicleSpeedKmh: number;
  vehicleHp: number;
  vehicleMaxHp: number;
  vehicleColor: string;
  cameraMode: CameraMode;
  timeOfDay: number; // 0..24
  weather: WeatherType;
  weatherWetness: number;
  districtName: string;
  activeCharacterId: string;
  activeMissionId: string | null;
  activeMissionTitle: string | null;
  activeMissionStepText: string | null;
  activeMissionProgress: string | null;
  dialogue: { speaker: string; line: string } | null;
  interactionPrompt: string | null;
  ownedProperties: string[];
  ownedVehicles: string[];
  completedMissions: string[];
  friendships: number;
  rivalries: number;
  cityRank: number;
  muted: boolean;
  gameOverReason: 'wasted' | 'busted' | 'victory' | null;
  socialBubbles: SocialReaction[];
  radarBlips: Array<{
    dx: number;
    dz: number;
    kind: 'police' | 'mission' | 'property' | 'vehicle' | 'rival' | 'friend';
  }>;
  playerYaw: number;
  playerX: number;
  playerZ: number;
}

export interface SaveData {
  version: number;
  cash: number;
  respect: number;
  activeCharacterId: string;
  customizations: Record<string, CharacterCustomization>;
  ownedProperties: string[];
  ownedVehicles: string[];
  vehicleColors: Record<string, string>;
  completedMissions: string[];
  unlockedWeapons: WeaponId[];
  friendships: number;
  rivalries: number;
  timeOfDay: number;
  weather: WeatherType;
}
