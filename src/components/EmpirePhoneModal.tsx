import React, { useState } from 'react';
import { X } from 'lucide-react';
import {
  CHARACTER_PRESETS,
  PROPERTY_LISTINGS,
  RIVAL_BILLIONAIRES,
  STORY_MISSIONS,
  VEHICLE_CATALOG,
  WEAPON_CATALOG,
} from '../game/worldData';
import {
  CharacterCustomization,
  HudSnapshot,
  SaveData,
  WeaponId,
  WeatherType,
} from '../game/types';

interface EmpirePhoneModalProps {
  hud: HudSnapshot;
  saveData: SaveData;
  onClose: () => void;
  onStartMission: (id: string) => void;
  onAbandonMission: () => void;
  onBuyProperty: (id: string) => void;
  onBuyVehicle: (id: string) => void;
  onSpawnVehicle: (id: string) => void;
  onPaintVehicle: (color: string) => void;
  onBuyWeapon: (id: WeaponId) => void;
  onSwitchChar: (id: string) => void;
  onUpdateCust: (patch: Partial<CharacterCustomization>) => void;
  onSetWeather: (w: WeatherType) => void;
  onSetTime: (hour: number) => void;
  onSaveNow: () => void;
  onResetSave: () => void;
}

type PhoneTab = 'missions' | 'empire' | 'garage' | 'style' | 'world';

const PAINT_SWATCHES = [
  '#facc15',
  '#dc2626',
  '#06b6d4',
  '#ec4899',
  '#f8fafc',
  '#0f172a',
  '#10b981',
  '#8b5cf6',
];

const SKIN_SWATCHES = ['#5c3824', '#6f4228', '#a66b47', '#d49a73', '#f1c27d'];
const HAIR_STYLES: Array<CharacterCustomization['hairStyle']> = [
  'fade',
  'locs',
  'bob',
  'slick',
  'afro',
];

export const EmpirePhoneModal: React.FC<EmpirePhoneModalProps> = ({
  hud,
  saveData,
  onClose,
  onStartMission,
  onAbandonMission,
  onBuyProperty,
  onBuyVehicle,
  onSpawnVehicle,
  onPaintVehicle,
  onBuyWeapon,
  onSwitchChar,
  onUpdateCust,
  onSetWeather,
  onSetTime,
  onSaveNow,
  onResetSave,
}) => {
  const [tab, setTab] = useState<PhoneTab>('missions');
  const activeCust =
    saveData.customizations[hud.activeCharacterId] ??
    CHARACTER_PRESETS[0].defaultCustomization;

  const leaderboard = [
    ...RIVAL_BILLIONAIRES.map((r) => ({ ...r, isPlayer: false })),
    { name: 'YOU (Syndicate Boss)', netWorth: hud.netWorth, isPlayer: true },
  ].sort((a, b) => b.netWorth - a.netWorth);

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/75 p-4">
      <div
        role="dialog"
        aria-label="City Empire Phone"
        className="w-full max-w-3xl max-h-[88vh] flex flex-col bg-[#0b101d] border-2 border-amber-400/70 shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3 bg-[#111827] border-b border-slate-700">
          <div>
            <div className="font-display text-2xl tracking-wider text-amber-400">
              ULTIMATE LIFE OS
            </div>
            <div className="text-xs font-hud text-slate-300 tabular-nums">
              Cash: <span className="text-emerald-400 font-bold">${hud.cash.toLocaleString()}</span> ·
              Net Worth: <span className="text-amber-300 font-bold">${hud.netWorth.toLocaleString()}</span> ·
              Rank #{hud.cityRank} · Friends {hud.friendships} / Rivals {hud.rivalries}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Empire Phone"
            className="p-2 bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex border-b border-slate-700 bg-[#0f172a]">
          {(
            [
              ['missions', 'Missions'],
              ['empire', 'Empire & Rank'],
              ['garage', 'Vehicles & Arms'],
              ['style', 'Characters'],
              ['world', 'Weather & Save'],
            ] as Array<[PhoneTab, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`flex-1 py-2.5 text-xs font-hud font-bold uppercase tracking-wider border-r border-slate-800 cursor-pointer ${
                tab === id
                  ? 'bg-amber-400 text-slate-950'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {tab === 'missions' && (
            <div className="grid sm:grid-cols-2 gap-3">
              {STORY_MISSIONS.map((m) => {
                const isActive = hud.activeMissionId === m.id;
                const isDone = hud.completedMissions.includes(m.id);
                return (
                  <div
                    key={m.id}
                    className={`p-3.5 border ${
                      isActive
                        ? 'bg-amber-400/10 border-amber-400'
                        : 'bg-slate-900 border-slate-700'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="font-hud font-bold text-sm uppercase text-white">
                        {m.title}
                      </div>
                      <span className="text-xs font-hud font-bold text-emerald-400 tabular-nums">
                        +${m.rewardCash.toLocaleString()}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 mb-1">
                      Contact: {m.giver} {isDone ? '· COMPLETED' : ''}
                    </div>
                    <p className="text-xs text-slate-300 mb-3">{m.summary}</p>
                    {isActive ? (
                      <button
                        type="button"
                        onClick={onAbandonMission}
                        className="w-full py-1.5 bg-red-600 hover:bg-red-500 text-white text-xs font-hud font-bold uppercase cursor-pointer"
                      >
                        Abandon Active Mission
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          onStartMission(m.id);
                          onClose();
                        }}
                        className="w-full py-1.5 bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-hud font-bold uppercase cursor-pointer"
                      >
                        {isDone ? 'Replay Mission' : 'Start Mission'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'empire' && (
            <div className="space-y-5">
              <div className="grid sm:grid-cols-2 gap-3">
                {PROPERTY_LISTINGS.map((p) => {
                  const owned = hud.ownedProperties.includes(p.id);
                  return (
                    <div
                      key={p.id}
                      className={`p-3.5 border ${
                        owned
                          ? 'bg-emerald-950/40 border-emerald-500'
                          : 'bg-slate-900 border-slate-700'
                      }`}
                    >
                      <div className="flex justify-between items-start">
                        <div className="font-hud font-bold text-sm uppercase text-white">
                          {p.name}
                        </div>
                        <span className="text-xs font-hud font-bold text-amber-300 tabular-nums">
                          ${p.incomePerMinute.toLocaleString()}/min
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 mb-1">
                        {p.district} · {p.kind.toUpperCase()}
                      </div>
                      <p className="text-xs text-slate-300 mb-3">{p.description}</p>
                      <button
                        type="button"
                        disabled={owned}
                        onClick={() => onBuyProperty(p.id)}
                        className={`w-full py-1.5 text-xs font-hud font-bold uppercase ${
                          owned
                            ? 'bg-emerald-700/40 text-emerald-300 border border-emerald-600 cursor-default'
                            : 'bg-cyan-400 hover:bg-cyan-300 text-slate-950 cursor-pointer'
                        }`}
                      >
                        {owned ? 'Owned · Generating Income' : `Buy Property ($${p.price.toLocaleString()})`}
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className="bg-slate-900 border border-slate-700 p-4">
                <div className="text-xs font-hud font-bold uppercase tracking-wider text-amber-400 mb-2">
                  Richest in the City Leaderboard
                </div>
                <div className="space-y-1.5">
                  {leaderboard.map((row, idx) => (
                    <div
                      key={row.name}
                      className={`flex justify-between px-3 py-1.5 text-xs font-hud ${
                        row.isPlayer
                          ? 'bg-amber-400/20 border border-amber-400 text-amber-200 font-bold'
                          : 'bg-slate-950/60 text-slate-300'
                      }`}
                    >
                      <span>
                        #{idx + 1} {row.name}
                      </span>
                      <span className="tabular-nums">${row.netWorth.toLocaleString()}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'garage' && (
            <div className="space-y-5">
              {/* Respray current vehicle */}
              <div className="bg-slate-900 border border-slate-700 p-3 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs font-hud font-bold uppercase text-slate-200">
                  {hud.inVehicle
                    ? `Custom Respray: ${hud.vehicleName}`
                    : 'Enter any vehicle to respray custom paint'}
                </div>
                <div className="flex items-center gap-1.5">
                  {PAINT_SWATCHES.map((col) => (
                    <button
                      key={col}
                      type="button"
                      onClick={() => onPaintVehicle(col)}
                      aria-label={`Paint ${col}`}
                      style={{ backgroundColor: col }}
                      className="w-6 h-6 border border-white/50 cursor-pointer"
                    />
                  ))}
                </div>
              </div>

              {/* Dealership */}
              <div className="grid sm:grid-cols-2 gap-3">
                {VEHICLE_CATALOG.filter((v) => v.price > 0).map((v) => {
                  const owned = hud.ownedVehicles.includes(v.id);
                  return (
                    <div
                      key={v.id}
                      className="p-3 bg-slate-900 border border-slate-700 flex flex-col justify-between"
                    >
                      <div>
                        <div className="flex justify-between">
                          <span className="font-hud font-bold text-sm uppercase text-white">
                            {v.name}
                          </span>
                          <span className="text-xs font-hud text-amber-300 uppercase">
                            {v.category}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400 mb-2">
                          {v.styleInspired} · Top {Math.round(v.topSpeed * 3.6)} km/h
                        </div>
                      </div>
                      {owned ? (
                        <button
                          type="button"
                          onClick={() => {
                            onSpawnVehicle(v.id);
                            onClose();
                          }}
                          className="w-full py-1.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-hud font-bold uppercase cursor-pointer"
                        >
                          Deliver Nearby
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onBuyVehicle(v.id)}
                          className="w-full py-1.5 bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-hud font-bold uppercase cursor-pointer"
                        >
                          Buy (${v.price.toLocaleString()})
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Weapons Armory */}
              <div className="grid sm:grid-cols-3 gap-2.5">
                {(['pistol', 'smg', 'rifle'] as WeaponId[]).map((wid) => {
                  const w = WEAPON_CATALOG[wid];
                  const unlocked = saveData.unlockedWeapons.includes(wid);
                  return (
                    <div key={wid} className="p-3 bg-slate-900 border border-slate-700">
                      <div className="font-hud font-bold text-xs uppercase text-white">
                        {w.name}
                      </div>
                      <div className="text-[11px] text-slate-400 mb-2">{w.role}</div>
                      <button
                        type="button"
                        disabled={unlocked}
                        onClick={() => onBuyWeapon(wid)}
                        className={`w-full py-1.5 text-xs font-hud font-bold uppercase ${
                          unlocked
                            ? 'bg-slate-800 text-emerald-400 border border-emerald-600'
                            : 'bg-red-500 hover:bg-red-400 text-white cursor-pointer'
                        }`}
                      >
                        {unlocked ? 'Owned' : `Buy ($${w.price.toLocaleString()})`}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'style' && (
            <div className="space-y-4">
              <div className="grid sm:grid-cols-3 gap-3">
                {CHARACTER_PRESETS.map((c) => {
                  const active = hud.activeCharacterId === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => onSwitchChar(c.id)}
                      className={`p-3 text-left border cursor-pointer ${
                        active
                          ? 'bg-cyan-500/20 border-cyan-400'
                          : 'bg-slate-900 border-slate-700 hover:border-slate-500'
                      }`}
                    >
                      <div className="font-hud font-bold text-sm uppercase text-white">
                        {c.name}
                      </div>
                      <div className="text-[11px] text-amber-400 uppercase mb-1">
                        {c.gender} · {c.startDistrict}
                      </div>
                      <div className="text-xs text-slate-300">{c.bio}</div>
                    </button>
                  );
                })}
              </div>

              <div className="bg-slate-900 border border-slate-700 p-4 space-y-3">
                <div className="text-xs font-hud font-bold uppercase tracking-wider text-amber-400">
                  Customize Active Character
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <span className="text-xs text-slate-300 w-24">Skin Tone</span>
                  {SKIN_SWATCHES.map((s) => (
                    <button
                      key={s}
                      type="button"
                      aria-label={`Skin ${s}`}
                      onClick={() => onUpdateCust({ skinTone: s })}
                      style={{ backgroundColor: s }}
                      className={`w-7 h-7 border-2 cursor-pointer ${
                        activeCust.skinTone === s ? 'border-amber-400' : 'border-slate-600'
                      }`}
                    />
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <span className="text-xs text-slate-300 w-24">Jacket Color</span>
                  {PAINT_SWATCHES.map((j) => (
                    <button
                      key={j}
                      type="button"
                      aria-label={`Jacket ${j}`}
                      onClick={() => onUpdateCust({ jacketColor: j })}
                      style={{ backgroundColor: j }}
                      className={`w-7 h-7 border-2 cursor-pointer ${
                        activeCust.jacketColor === j ? 'border-amber-400' : 'border-slate-600'
                      }`}
                    />
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-slate-300 w-24">Hairstyle</span>
                  {HAIR_STYLES.map((hs) => (
                    <button
                      key={hs}
                      type="button"
                      onClick={() => onUpdateCust({ hairStyle: hs })}
                      className={`px-3 py-1 text-xs font-hud font-bold uppercase border cursor-pointer ${
                        activeCust.hairStyle === hs
                          ? 'bg-amber-400 text-slate-950 border-amber-200'
                          : 'bg-slate-800 text-slate-200 border-slate-600'
                      }`}
                    >
                      {hs}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'world' && (
            <div className="space-y-4">
              <div className="bg-slate-900 border border-slate-700 p-4">
                <div className="text-xs font-hud font-bold uppercase tracking-wider text-cyan-300 mb-2">
                  Dynamic Weather Control
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(['clear', 'rain', 'thunderstorm', 'fog'] as WeatherType[]).map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => onSetWeather(w)}
                      className={`py-2 text-xs font-hud font-bold uppercase border cursor-pointer ${
                        hud.weather === w
                          ? 'bg-cyan-400 text-slate-950 border-cyan-200'
                          : 'bg-slate-800 text-slate-200 border-slate-600'
                      }`}
                    >
                      {w}
                    </button>
                  ))}
                </div>
              </div>

              <div className="bg-slate-900 border border-slate-700 p-4">
                <div className="text-xs font-hud font-bold uppercase tracking-wider text-amber-300 mb-2">
                  Time of Day Cycle
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[
                    ['Dawn (06:30)', 6.5],
                    ['Noon (13:00)', 13],
                    ['Golden Sunset (17:45)', 17.75],
                    ['Neon Night (22:30)', 22.5],
                  ].map(([label, hr]) => (
                    <button
                      key={String(label)}
                      type="button"
                      onClick={() => onSetTime(Number(hr))}
                      className="py-2 bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-hud font-bold uppercase text-slate-100 cursor-pointer"
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="bg-slate-900 border border-slate-700 p-4 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={onSaveNow}
                  className="px-5 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-hud font-bold text-xs uppercase cursor-pointer"
                >
                  Save Progress Now
                </button>
                <button
                  type="button"
                  onClick={onResetSave}
                  className="px-5 py-2.5 bg-red-600/80 hover:bg-red-500 text-white font-hud font-bold text-xs uppercase cursor-pointer"
                >
                  Reset Career Save
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
