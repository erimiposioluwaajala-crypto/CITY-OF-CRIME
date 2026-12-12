import React from 'react';
import { HudSnapshot } from '../game/types';

interface StatusModalProps {
  hud: HudSnapshot;
  onResume: () => void;
  onOpenPhone: () => void;
  onSaveNow: () => void;
  onRespawn: () => void;
  onTitle: () => void;
}

export const StatusModal: React.FC<StatusModalProps> = ({
  hud,
  onResume,
  onOpenPhone,
  onSaveNow,
  onRespawn,
  onTitle,
}) => {
  if (hud.phase !== 'paused' && hud.phase !== 'gameover') return null;

  const isGameOver = hud.phase === 'gameover';
  const headline = isGameOver
    ? hud.gameOverReason === 'busted'
      ? 'BUSTED BY METRO PD'
      : 'WASTED'
    : 'GAME PAUSED';

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/75 p-4">
      <div
        role="dialog"
        aria-label={headline}
        className="w-full max-w-md bg-[#0b101d] border-2 border-amber-400/70 p-6 shadow-2xl text-center"
      >
        <h2
          className={`font-display text-5xl tracking-wider mb-2 ${
            isGameOver ? 'text-red-500' : 'text-amber-400'
          }`}
        >
          {headline}
        </h2>
        <p className="text-xs font-hud uppercase tracking-wider text-slate-300 mb-5">
          {isGameOver
            ? 'Emergency medical & bail processing ready at St. Jude Memorial'
            : `${hud.districtName} · ${hud.weather.toUpperCase()}`}
        </p>

        {/* 3 Tabular-nums Mastery Tiles */}
        <div className="grid grid-cols-3 gap-2 mb-6">
          <div className="bg-slate-900 border border-slate-700 p-2.5">
            <div className="text-[10px] uppercase text-slate-400 font-hud">Cash</div>
            <div className="text-sm font-hud font-bold text-emerald-400 tabular-nums">
              ${hud.cash.toLocaleString()}
            </div>
          </div>
          <div className="bg-slate-900 border border-slate-700 p-2.5">
            <div className="text-[10px] uppercase text-slate-400 font-hud">City Rank</div>
            <div className="text-sm font-hud font-bold text-amber-300 tabular-nums">
              #{hud.cityRank}
            </div>
          </div>
          <div className="bg-slate-900 border border-slate-700 p-2.5">
            <div className="text-[10px] uppercase text-slate-400 font-hud">Missions</div>
            <div className="text-sm font-hud font-bold text-cyan-300 tabular-nums">
              {hud.completedMissions.length}/8
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2.5">
          {isGameOver ? (
            <button
              type="button"
              data-start="true"
              onClick={onRespawn}
              className="w-full py-3 bg-amber-400 hover:bg-amber-300 text-slate-950 font-display text-2xl tracking-wider uppercase cursor-pointer"
            >
              Respawn at Hospital (-$500)
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onResume}
                className="w-full py-3 bg-amber-400 hover:bg-amber-300 text-slate-950 font-display text-2xl tracking-wider uppercase cursor-pointer"
              >
                Resume Game
              </button>
              <button
                type="button"
                onClick={() => {
                  onResume();
                  onOpenPhone();
                }}
                className="w-full py-2.5 bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-hud font-bold text-xs uppercase tracking-wider cursor-pointer"
              >
                Open Empire Phone
              </button>
              <button
                type="button"
                onClick={onSaveNow}
                className="w-full py-2.5 bg-slate-800 hover:bg-slate-700 border border-slate-600 text-emerald-300 font-hud font-bold text-xs uppercase tracking-wider cursor-pointer"
              >
                Save Progress
              </button>
            </>
          )}

          <button
            type="button"
            onClick={onTitle}
            className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 font-hud font-bold text-xs uppercase tracking-wider cursor-pointer"
          >
            Return to Title Screen
          </button>
        </div>
      </div>
    </div>
  );
};
