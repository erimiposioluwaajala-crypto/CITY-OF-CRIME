import React, { useEffect } from 'react';
import { CHARACTER_PRESETS } from '../game/worldData';
import { GameMode } from '../game/types';

interface TitleScreenProps {
  selectedMode: GameMode;
  selectedCharId: string;
  hasSave: boolean;
  savedCash: number;
  onSelectMode: (mode: GameMode) => void;
  onSelectChar: (id: string) => void;
  onStart: (useSaved: boolean) => void;
}

const MODES: Array<{ id: GameMode; label: string }> = [
  { id: 'story', label: 'Story Mode' },
  { id: 'freeroam', label: 'Free Roam' },
  { id: 'empire', label: 'Criminal Empire' },
  { id: 'mission', label: 'Mission Mode' },
  { id: 'online_rivals', label: 'Online Rivals' },
];

export const TitleScreen: React.FC<TitleScreenProps> = ({
  selectedMode,
  selectedCharId,
  hasSave,
  savedCash,
  onSelectMode,
  onSelectChar,
  onStart,
}) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        onStart(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onStart]);

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-6 md:p-10">
      {/* Left/Upper Title Lockup & Controls over calm negative space */}
      <div className="max-w-lg pointer-events-auto bg-[#090d16]/85 border border-amber-400/35 p-6 shadow-2xl">
        {/* Bespoke inline SVG Title Lockup */}
        <svg
          viewBox="0 0 460 96"
          className="w-full max-w-[400px] h-auto mb-4"
          aria-label="City of Crime: The Ultimate Life"
        >
          <rect
            x="2"
            y="4"
            width="456"
            height="88"
            fill="#0d1322"
            stroke="#f59e0b"
            strokeWidth="2.5"
          />
          <path d="M12 14 H64 M12 82 H64" stroke="#ec4899" strokeWidth="3" />
          <text
            x="24"
            y="53"
            fill="#f8fafc"
            fontFamily="Bebas Neue, sans-serif"
            fontSize="44"
            letterSpacing="3"
          >
            CITY OF CRIME
          </text>
          <text
            x="26"
            y="77"
            fill="#facc15"
            fontFamily="Rajdhani, sans-serif"
            fontWeight="700"
            fontSize="16"
            letterSpacing="5"
          >
            THE ULTIMATE LIFE · MIAMI × LAGOS
          </text>
        </svg>

        {/* Game Mode Selector */}
        <div className="mb-4">
          <div className="text-[11px] uppercase tracking-widest text-slate-400 font-hud mb-1.5">
            Select Mode
          </div>
          <div className="flex flex-wrap gap-1.5">
            {MODES.map((m) => {
              const active = selectedMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onSelectMode(m.id)}
                  className={`px-3 py-1.5 text-xs font-hud font-bold uppercase tracking-wider border transition-colors ${
                    active
                      ? 'bg-amber-400 text-slate-950 border-amber-300'
                      : 'bg-slate-900/90 text-slate-200 border-slate-700 hover:border-amber-400/60'
                  }`}
                >
                  {m.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Protagonist Selector */}
        <div className="mb-5">
          <div className="text-[11px] uppercase tracking-widest text-slate-400 font-hud mb-1.5">
            Protagonist
          </div>
          <div className="grid grid-cols-3 gap-2">
            {CHARACTER_PRESETS.map((c) => {
              const active = selectedCharId === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onSelectChar(c.id)}
                  className={`p-2 text-left border transition-colors ${
                    active
                      ? 'bg-cyan-500/20 border-cyan-400 text-white'
                      : 'bg-slate-900/90 border-slate-700 text-slate-300 hover:border-slate-500'
                  }`}
                >
                  <div className="text-xs font-hud font-bold uppercase tracking-wider">
                    {c.codename}
                  </div>
                  <div className="text-[11px] text-slate-300 truncate">
                    {c.name.split(' ')[0]} · {c.gender === 'female' ? 'F' : 'M'}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Primary Start Actions */}
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            data-start="true"
            onClick={() => onStart(true)}
            className="px-6 py-3 bg-amber-400 hover:bg-amber-300 text-slate-950 font-display text-2xl tracking-wider uppercase border border-amber-200 cursor-pointer"
          >
            {hasSave ? `Enter City ($${savedCash.toLocaleString()})` : 'Enter City'}
          </button>
          {hasSave && (
            <button
              type="button"
              onClick={() => onStart(false)}
              className="px-4 py-3 bg-slate-900 hover:bg-slate-800 text-slate-200 font-hud font-bold text-xs uppercase tracking-wider border border-slate-600 cursor-pointer"
            >
              New Career
            </button>
          )}
        </div>
      </div>

      {/* Single flat control-hint line in bottom safe margin */}
      <div className="w-full text-center pointer-events-none">
        <span className="inline-block px-4 py-1.5 bg-[#090d16]/85 border border-slate-700/80 text-xs font-hud tracking-wider text-slate-200 uppercase">
          WASD Move · Space Jump/Drift · F Vehicle · Click Shoot · E Interact · V Camera · Tab Empire Phone · Esc Pause
        </span>
      </div>
    </div>
  );
};
