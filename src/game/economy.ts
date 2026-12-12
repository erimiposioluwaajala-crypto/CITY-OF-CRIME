import {
  CHARACTER_PRESETS,
  PROPERTY_LISTINGS,
  RIVAL_BILLIONAIRES,
  VEHICLE_CATALOG,
  WEAPON_CATALOG,
} from './worldData';
import { CharacterCustomization, SaveData, WeaponId } from './types';

export const SAVE_STORAGE_KEY = 'city_of_crime_save_v1';

export function createDefaultSaveData(): SaveData {
  const customizations: Record<string, CharacterCustomization> = {};
  for (const preset of CHARACTER_PRESETS) {
    customizations[preset.id] = { ...preset.defaultCustomization };
  }
  return {
    version: 1,
    cash: 12500,
    respect: 100,
    activeCharacterId: CHARACTER_PRESETS[0].id,
    customizations,
    ownedProperties: [],
    ownedVehicles: ['ranger'],
    vehicleColors: {},
    completedMissions: [],
    unlockedWeapons: ['fists', 'pistol'],
    friendships: 1,
    rivalries: 0,
    timeOfDay: 16.5, // Warm golden-hour start
    weather: 'clear',
  };
}

export function computeNetWorth(save: SaveData): number {
  let total = save.cash;
  for (const propId of save.ownedProperties) {
    const prop = PROPERTY_LISTINGS.find((p) => p.id === propId);
    if (prop) total += prop.price;
  }
  for (const vehId of save.ownedVehicles) {
    const veh = VEHICLE_CATALOG.find((v) => v.id === vehId);
    if (veh) total += veh.price;
  }
  return Math.round(total);
}

export function computeCityRank(netWorth: number): number {
  let rank = 1;
  for (const rival of RIVAL_BILLIONAIRES) {
    if (rival.netWorth > netWorth) rank += 1;
  }
  return rank;
}

export function computePassiveIncomePerSecond(ownedProperties: string[]): number {
  let perMinute = 0;
  for (const id of ownedProperties) {
    const prop = PROPERTY_LISTINGS.find((p) => p.id === id);
    if (prop) perMinute += prop.incomePerMinute;
  }
  return perMinute / 60;
}

export function buyProperty(
  save: SaveData,
  propertyId: string,
): { ok: boolean; save: SaveData; message: string } {
  const prop = PROPERTY_LISTINGS.find((p) => p.id === propertyId);
  if (!prop) return { ok: false, save, message: 'Property not found.' };
  if (save.ownedProperties.includes(propertyId)) {
    return { ok: false, save, message: `You already own ${prop.name}.` };
  }
  if (save.cash < prop.price) {
    return {
      ok: false,
      save,
      message: `Need $${prop.price.toLocaleString()} to buy ${prop.name}.`,
    };
  }
  return {
    ok: true,
    save: {
      ...save,
      cash: save.cash - prop.price,
      respect: save.respect + 150,
      ownedProperties: [...save.ownedProperties, propertyId],
    },
    message: `Acquired ${prop.name}! Earning $${prop.incomePerMinute.toLocaleString()}/min.`,
  };
}

export function buyVehicle(
  save: SaveData,
  vehicleId: string,
): { ok: boolean; save: SaveData; message: string } {
  const veh = VEHICLE_CATALOG.find((v) => v.id === vehicleId);
  if (!veh) return { ok: false, save, message: 'Vehicle not found.' };
  if (save.ownedVehicles.includes(vehicleId)) {
    return { ok: false, save, message: `${veh.name} is already in your garage.` };
  }
  if (save.cash < veh.price) {
    return {
      ok: false,
      save,
      message: `Need $${veh.price.toLocaleString()} for ${veh.name}.`,
    };
  }
  return {
    ok: true,
    save: {
      ...save,
      cash: save.cash - veh.price,
      respect: save.respect + 75,
      ownedVehicles: [...save.ownedVehicles, vehicleId],
    },
    message: `Purchased ${veh.name}! Ready for delivery.`,
  };
}

export function buyWeapon(
  save: SaveData,
  weaponId: WeaponId,
): { ok: boolean; save: SaveData; message: string } {
  const spec = WEAPON_CATALOG[weaponId];
  if (!spec) return { ok: false, save, message: 'Weapon not found.' };
  if (save.unlockedWeapons.includes(weaponId)) {
    return { ok: false, save, message: `${spec.name} already unlocked.` };
  }
  if (save.cash < spec.price) {
    return {
      ok: false,
      save,
      message: `Need $${spec.price.toLocaleString()} for ${spec.name}.`,
    };
  }
  return {
    ok: true,
    save: {
      ...save,
      cash: save.cash - spec.price,
      unlockedWeapons: [...save.unlockedWeapons, weaponId],
    },
    message: `Unlocked ${spec.name}!`,
  };
}

export function saveGameToStorage(
  save: SaveData,
  storage: Pick<Storage, 'setItem'> | undefined =
    typeof localStorage !== 'undefined' ? localStorage : undefined,
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(SAVE_STORAGE_KEY, JSON.stringify(save));
    return true;
  } catch {
    return false;
  }
}

export function loadGameFromStorage(
  storage: Pick<Storage, 'getItem'> | undefined =
    typeof localStorage !== 'undefined' ? localStorage : undefined,
): SaveData | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(SAVE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    if (!parsed || typeof parsed.cash !== 'number') return null;
    const defaults = createDefaultSaveData();
    return {
      ...defaults,
      ...parsed,
      customizations: {
        ...defaults.customizations,
        ...(parsed.customizations ?? {}),
      },
      ownedProperties: Array.isArray(parsed.ownedProperties)
        ? parsed.ownedProperties
        : defaults.ownedProperties,
      ownedVehicles: Array.isArray(parsed.ownedVehicles)
        ? parsed.ownedVehicles
        : defaults.ownedVehicles,
      completedMissions: Array.isArray(parsed.completedMissions)
        ? parsed.completedMissions
        : defaults.completedMissions,
      unlockedWeapons: Array.isArray(parsed.unlockedWeapons)
        ? parsed.unlockedWeapons
        : defaults.unlockedWeapons,
    };
  } catch {
    return null;
  }
}
