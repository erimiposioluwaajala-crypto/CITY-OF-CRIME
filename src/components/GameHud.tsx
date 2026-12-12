import React from 'react';
import {
  Camera,
  CloudFog,
  CloudLightning,
  CloudRain,
  Pause,
  Smartphone,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { HudSnapshot, WeaponId } from '../game/types';
import { ROAD_COORDS, WEAPON_CATALOG } from '../game/worldData';
import { TouchControlState } from '../game/GameEngine';

interface GameHudProps {
  hud: HudSnapshot;
  toast: string | null;
  onOpenPhone: () => void;
  onCycleCamera: () => void;
  onToggleMute: () => void;
  onPause: () => void;
  onSelectWeapon: (id: WeaponId) => void;
  onTouchChange: (patch: Partial<TouchControlState>) => void;
  onTriggerAction: (action: 'vehicle' | 'interact' | 'fire' | 'camera') => void;
}

const WEAPON_KEYS: Array<{ id: WeaponId; keyLabel: string }> = [
  { id: 'fists', keyLabel: '1' },
  { id: 'pistol', keyLabel: '2' },
  { id: 'smg', keyLabel: '3' },
  { id: 'rifle', keyLabel: '4' },
];

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  toast,
  onOpenPhone,
  onCycleCamera,
  onToggleMute,
  onPause,
  onSelectWeapon,
  onTouchChange,
  onTriggerAction,
}) => {
  const formatClock = (hour: number) => {
    const h = Math.floor(hour) % 24;
    const m = Math.floor((hour - Math.floor(hour)) * 60);
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
  };

  const WeatherIcon =
    hud.weather === 'thunderstorm'
      ? CloudLightning
      : hud.weather === 'rain'
        ? CloudRain
        : hud.weather === 'fog'
          ? CloudFog
          : Sun;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none">
      {/* Projected NPC Social Bubbles */}
      {hud.socialBubbles.map((b) => {
        const toneBorder =
          b.tone === 'hostile' || b.tone === 'fear'
            ? 'border-red-500 text-red-100'
            : b.tone === 'admire'
              ? 'border-amber-400 text-amber-100'
              : b.tone === 'friendly'
                ? 'border-emerald-400 text-emerald-100'
                : 'border-cyan-400 text-slate-100';
        return (
          <div
            key={b.id}
            style={{
              left: `${b.screenX}px`,
              top: `${b.screenY}px`,
              transform: 'translate(-50%, -100%)',
            }}
            className={`fixed px-2.5 py-1 bg-[#090d16]/90 border ${toneBorder} text-[11px] font-hud font-semibold max-w-[200px] text-center shadow-lg`}
          >
            {b.text}
          </div>
        );
      })}

      {/* TOP-LEFT: Radar Minimap & District/Weather Cluster */}
      <div className="fixed top-2.5 left-2.5 flex items-start gap-2">
        <div className="relative w-20 h-20 md:w-32 md:h-32 rounded-full bg-[#090d16]/90 border-2 border-amber-400/70 overflow-hidden shadow-xl shrink-0">
          <svg viewBox="-100 -100 200 200" className="w-full h-full">
            {/* Road grid lines centered on player */}
            {ROAD_COORDS.map((rc) => (
              <React.Fragment key={rc}>
                <line
                  x1={(rc - hud.playerX) * 1.1}
                  y1={-120}
                  x2={(rc - hud.playerX) * 1.1}
                  y2={120}
                  stroke="#334155"
                  strokeWidth="7"
                />
                <line
                  x1={-120}
                  y1={(rc - hud.playerZ) * 1.1}
                  x2={120}
                  y2={(rc - hud.playerZ) * 1.1}
                  stroke="#334155"
                  strokeWidth="7"
                />
              </React.Fragment>
            ))}
            {/* Radar blips */}
            {hud.radarBlips.map((blip, idx) => {
              const bx = Math.max(-88, Math.min(88, blip.dx * 1.05));
              const bz = Math.max(-88, Math.min(88, blip.dz * 1.05));
              const fill =
                blip.kind === 'police'
                  ? '#ef4444'
                  : blip.kind === 'mission'
                    ? '#facc15'
                    : blip.kind === 'property'
                      ? '#10b981'
                      : '#38bdf8';
              const r = blip.kind === 'mission' ? 7 : 4.5;
              return <circle key={idx} cx={bx} cy={bz} r={r} fill={fill} />;
            })}
            {/* Player directional triangle */}
            <g transform={`rotate(${(-hud.playerYaw * 180) / Math.PI})`}>
              <polygon
                points="0,-9 6,7 0,4 -6,7"
                fill="#ffffff"
                stroke="#090d16"
                strokeWidth="1.5"
              />
            </g>
          </svg>
        </div>

        <div className="bg-[#090d16]/85 border border-slate-700 px-2.5 py-1.5 hidden sm:block">
          <div className="text-[11px] uppercase tracking-wider text-amber-400 font-hud font-bold">
            {hud.districtName}
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-200 font-hud tabular-nums mt-0.5">
            <WeatherIcon className="w-3.5 h-3.5 text-cyan-300" />
            <span className="uppercase">{hud.weather}</span>
            <span className="text-slate-400">·</span>
            <span>{formatClock(hud.timeOfDay)}</span>
          </div>
        </div>
      </div>

      {/* TOP-RIGHT: Cash, 6-Star Wanted, Vitals, Weapons & Utility Buttons */}
      <div className="fixed top-2.5 right-2.5 flex flex-col items-end gap-1.5">
        {/* Utility Action Buttons */}
        <div className="flex items-center gap-1.5 pointer-events-auto">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenPhone();
            }}
            aria-label="Open Empire Phone"
            title="Empire Phone [Tab]"
            className="h-8 px-2.5 bg-[#090d16]/90 hover:bg-slate-800 border border-amber-400/60 text-amber-300 flex items-center gap-1.5 text-xs font-hud font-bold uppercase cursor-pointer"
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Phone [Tab]</span>
          </button>
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onCycleCamera();
            }}
            aria-label="Switch Camera"
            title="Camera [V]"
            className="w-8 h-8 bg-[#090d16]/90 hover:bg-slate-800 border border-slate-600 text-slate-200 flex items-center justify-center cursor-pointer"
          >
            <Camera className="w-4 h-4" />
          </button>
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            aria-label={hud.muted ? 'Unmute Audio' : 'Mute Audio'}
            title="Mute [M]"
            className="w-8 h-8 bg-[#090d16]/90 hover:bg-slate-800 border border-slate-600 text-slate-200 flex items-center justify-center cursor-pointer"
          >
            {hud.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            aria-label="Pause Game"
            title="Pause [Esc]"
            className="w-8 h-8 bg-[#090d16]/90 hover:bg-slate-800 border border-slate-600 text-slate-200 flex items-center justify-center cursor-pointer"
          >
            <Pause className="w-4 h-4" />
          </button>
        </div>

        {/* Cash + Net Worth + 6-Star Wanted Sockets */}
        <div className="bg-[#090d16]/85 border border-slate-700/90 px-2.5 md:px-3 py-1.5 md:py-2 text-right">
          <div className="font-display text-2xl md:text-3xl leading-none text-emerald-400 tabular-nums hud-text-stroke">
            ${hud.cash.toLocaleString()}
          </div>
          <div className="text-[10px] md:text-[11px] font-hud text-slate-300 uppercase tracking-wider tabular-nums">
            Net ${hud.netWorth.toLocaleString()} · #{hud.cityRank}
          </div>

          {/* 6-Star Wanted Sockets */}
          <div className="flex items-center justify-end gap-1 mt-1.5" aria-label={`Wanted level ${hud.wantedStars} of 6`}>
            {[1, 2, 3, 4, 5, 6].map((star) => {
              const active = star <= hud.wantedStars;
              return (
                <svg key={star} viewBox="0 0 24 24" className="w-4 h-4">
                  <polygon
                    points="12,2 15.1,8.5 22,9.3 17,14.1 18.3,21 12,17.6 5.7,21 7,14.1 2,9.3 8.9,8.5"
                    fill={active ? (hud.wantedStars >= 4 ? '#ef4444' : '#facc15') : '#1e293b'}
                    stroke="#090d16"
                    strokeWidth="1.5"
                  />
                </svg>
              );
            })}
          </div>

          {/* Health & Armor Bars */}
          <div className="mt-2 space-y-1 w-40 ml-auto">
            <div className="h-2 bg-slate-800 border border-slate-950 overflow-hidden">
              <div
                className="h-full bg-emerald-500 transition-[width] duration-100"
                style={{ width: `${Math.max(0, (hud.health / hud.maxHealth) * 100)}%` }}
              />
            </div>
            <div className="h-1.5 bg-slate-800 border border-slate-950 overflow-hidden">
              <div
                className="h-full bg-cyan-400 transition-[width] duration-100"
                style={{ width: `${Math.max(0, (hud.armor / hud.maxArmor) * 100)}%` }}
              />
            </div>
          </div>

          {/* Compact Weapon Slots */}
          <div className="flex items-center justify-end gap-1 mt-2 pointer-events-auto">
            {WEAPON_KEYS.map(({ id, keyLabel }) => {
              const selected = hud.weaponId === id;
              const spec = WEAPON_CATALOG[id];
              return (
                <button
                  key={id}
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onSelectWeapon(id);
                  }}
                  className={`px-2 py-0.5 text-[10px] font-hud font-bold uppercase border cursor-pointer ${
                    selected
                      ? 'bg-amber-400 text-slate-950 border-amber-200'
                      : 'bg-slate-900/90 text-slate-300 border-slate-700'
                  }`}
                >
                  [{keyLabel}] {spec.id === 'fists' ? 'MELEE' : spec.id.toUpperCase()}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* TOP-CENTER: Active Mission Banner & Toast (pushed cleanly below top bar on narrow mobile) */}
      <div className="fixed top-[192px] md:top-3 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5 max-w-md w-[92vw] pointer-events-none">
        {hud.activeMissionTitle && (
          <div className="bg-[#090d16]/90 border border-amber-400/70 px-3 md:px-4 py-1.5 text-center shadow-lg">
            <div className="text-[10px] font-hud font-bold uppercase tracking-widest text-amber-400">
              Mission · {hud.activeMissionTitle}
            </div>
            <div className="text-xs font-medium text-white">
              {hud.activeMissionStepText}
              {hud.activeMissionProgress ? ` (${hud.activeMissionProgress})` : ''}
            </div>
          </div>
        )}
        {toast && (
          <div className="bg-[#090d16]/95 border border-cyan-400 px-3.5 py-1 text-xs font-hud font-bold uppercase tracking-wider text-cyan-200">
            {toast}
          </div>
        )}
      </div>

      {/* BOTTOM-CENTER: Contextual Interaction Prompt, Dialogue & Vehicle Speedometer */}
      <div className="fixed bottom-44 md:bottom-4 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2 max-w-xl w-[92vw]">
        {hud.dialogue && (
          <div className="w-full bg-[#090d16]/95 border-l-4 border-amber-400 px-4 py-2.5 shadow-xl">
            <div className="text-[11px] font-hud font-bold uppercase tracking-wider text-amber-400">
              {hud.dialogue.speaker}
            </div>
            <div className="text-sm text-slate-100">{hud.dialogue.line}</div>
          </div>
        )}

        {hud.interactionPrompt && (
          <button
            type="button"
            onClick={() =>
              onTriggerAction(
                hud.interactionPrompt?.startsWith('[F]') ? 'vehicle' : 'interact',
              )
            }
            className="pointer-events-auto px-4 py-1.5 bg-[#090d16]/95 border border-amber-400 text-amber-300 text-xs font-hud font-bold uppercase tracking-wider cursor-pointer"
          >
            {hud.interactionPrompt}
          </button>
        )}

        {hud.inVehicle && (
          <div className="bg-[#090d16]/90 border border-slate-700 px-4 py-2 flex items-center gap-4">
            <div>
              <div className="text-[10px] uppercase tracking-widest text-slate-400 font-hud">
                {hud.vehicleName}
              </div>
              <div className="font-display text-3xl leading-none text-amber-400 tabular-nums">
                {hud.vehicleSpeedKmh}{' '}
                <span className="text-sm font-hud text-slate-300">KM/H</span>
              </div>
            </div>
            <div className="text-[11px] font-hud text-slate-300 uppercase">
              {hud.vehicleCategory === 'helicopter' || hud.vehicleCategory === 'jet'
                ? 'Space Ascend · Shift Descend · F Exit'
                : 'Space Drift · F Exit'}
            </div>
          </div>
        )}
      </div>

      {/* MOBILE / TOUCH CONTROLS (shown cleanly on narrow screens) */}
      <div className="md:hidden fixed bottom-3 left-3 right-3 flex items-end justify-between pointer-events-none">
        {/* Virtual D-Pad */}
        <div className="grid grid-cols-3 gap-1 pointer-events-auto">
          <div />
          <button
            type="button"
            aria-label="Move Forward"
            onPointerDown={() => onTouchChange({ moveY: -1 })}
            onPointerUp={() => onTouchChange({ moveY: 0 })}
            onPointerLeave={() => onTouchChange({ moveY: 0 })}
            className="w-12 h-12 bg-slate-900/85 border border-slate-600 text-white font-bold"
          >
            ▲
          </button>
          <div />
          <button
            type="button"
            aria-label="Turn Left"
            onPointerDown={() => onTouchChange({ moveX: -1 })}
            onPointerUp={() => onTouchChange({ moveX: 0 })}
            onPointerLeave={() => onTouchChange({ moveX: 0 })}
            className="w-12 h-12 bg-slate-900/85 border border-slate-600 text-white font-bold"
          >
            ◀
          </button>
          <button
            type="button"
            aria-label="Move Back"
            onPointerDown={() => onTouchChange({ moveY: 1 })}
            onPointerUp={() => onTouchChange({ moveY: 0 })}
            onPointerLeave={() => onTouchChange({ moveY: 0 })}
            className="w-12 h-12 bg-slate-900/85 border border-slate-600 text-white font-bold"
          >
            ▼
          </button>
          <button
            type="button"
            aria-label="Turn Right"
            onPointerDown={() => onTouchChange({ moveX: 1 })}
            onPointerUp={() => onTouchChange({ moveX: 0 })}
            onPointerLeave={() => onTouchChange({ moveX: 0 })}
            className="w-12 h-12 bg-slate-900/85 border border-slate-600 text-white font-bold"
          >
            ▶
          </button>
        </div>

        {/* Action Buttons */}
        <div className="grid grid-cols-2 gap-1.5 pointer-events-auto">
          <button
            type="button"
            onClick={() => onTriggerAction('vehicle')}
            className="px-3 py-2.5 bg-amber-400/90 text-slate-950 font-hud font-bold text-xs uppercase"
          >
            Car [F]
          </button>
          <button
            type="button"
            onPointerDown={() => onTouchChange({ fire: true })}
            onPointerUp={() => onTouchChange({ fire: false })}
            onPointerLeave={() => onTouchChange({ fire: false })}
            className="px-3 py-2.5 bg-red-500/90 text-white font-hud font-bold text-xs uppercase"
          >
            Fire
          </button>
          <button
            type="button"
            onClick={() => onTriggerAction('interact')}
            className="px-3 py-2.5 bg-cyan-500/90 text-slate-950 font-hud font-bold text-xs uppercase"
          >
            Act [E]
          </button>
          <button
            type="button"
            onPointerDown={() => onTouchChange({ jump: true })}
            onPointerUp={() => onTouchChange({ jump: false })}
            onPointerLeave={() => onTouchChange({ jump: false })}
            className="px-3 py-2.5 bg-slate-800/90 border border-slate-500 text-white font-hud font-bold text-xs uppercase"
          >
            Jump
          </button>
        </div>
      </div>
    </div>
  );
};
