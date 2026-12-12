import { useCallback, useEffect, useRef, useState } from 'react';
import { GameEngine } from './game/GameEngine';
import { createDefaultSaveData, loadGameFromStorage } from './game/economy';
import { GameMode, HudSnapshot } from './game/types';
import { PLAYER_SPAWN } from './game/worldData';
import { TitleScreen } from './components/TitleScreen';
import { GameHud } from './components/GameHud';
import { EmpirePhoneModal } from './components/EmpirePhoneModal';
import { StatusModal } from './components/StatusModal';

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  mode: 'story',
  cash: 12500,
  netWorth: 34500,
  respect: 100,
  health: 100,
  maxHealth: 100,
  armor: 50,
  maxArmor: 100,
  stamina: 100,
  wantedStars: 0,
  wantedCooldown: 0,
  weaponId: 'pistol',
  ammo: { fists: 999, pistol: 84, smg: 150, rifle: 120 },
  inVehicle: false,
  vehicleName: '',
  vehicleCategory: null,
  vehicleSpeedKmh: 0,
  vehicleHp: 0,
  vehicleMaxHp: 100,
  vehicleColor: '#facc15',
  cameraMode: 'third_person',
  timeOfDay: 16.5,
  weather: 'clear',
  weatherWetness: 0,
  districtName: 'Civic Plaza',
  activeCharacterId: 'kofi',
  activeMissionId: null,
  activeMissionTitle: null,
  activeMissionStepText: null,
  activeMissionProgress: null,
  dialogue: null,
  interactionPrompt: null,
  ownedProperties: [],
  ownedVehicles: ['ranger'],
  completedMissions: [],
  friendships: 1,
  rivalries: 0,
  cityRank: 5,
  muted: false,
  gameOverReason: null,
  socialBubbles: [],
  radarBlips: [],
  playerYaw: PLAYER_SPAWN.yaw,
  playerX: PLAYER_SPAWN.x,
  playerZ: PLAYER_SPAWN.z,
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [phoneOpen, setPhoneOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [selectedMode, setSelectedMode] = useState<GameMode>('story');

  const existingSave = loadGameFromStorage();
  const [hasSave] = useState<boolean>(Boolean(existingSave));
  const [savedCash] = useState<number>(existingSave?.cash ?? createDefaultSaveData().cash);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Mount WebGL GameEngine once outside React HUD re-renders
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const engine = new GameEngine(
      mount,
      (nextHud) => setHud(nextHud),
      showToast,
    );
    engineRef.current = engine;

    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      engine.startGame('story', true);
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [showToast]);

  // Tab shortcut toggles Empire Phone during active gameplay
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Tab' && hud.phase === 'playing') {
        e.preventDefault();
        setPhoneOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [hud.phase]);

  const handleStart = useCallback(
    (useSaved: boolean) => {
      const activeElem = document.activeElement as HTMLElement | null;
      activeElem?.blur?.();
      engineRef.current?.startGame(selectedMode, useSaved);
    },
    [selectedMode],
  );

  const handleSelectMode = useCallback((m: GameMode) => {
    setSelectedMode(m);
    engineRef.current?.setMode(m);
  }, []);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#090d16]">
      {/* Isolated WebGL Canvas Container */}
      <div
        ref={canvasMountRef}
        data-testid="game-canvas-container"
        className="absolute inset-0 w-full h-full"
      />

      {/* Title Screen */}
      {hud.phase === 'title' && (
        <TitleScreen
          selectedMode={selectedMode}
          selectedCharId={hud.activeCharacterId}
          hasSave={hasSave}
          savedCash={savedCash}
          onSelectMode={handleSelectMode}
          onSelectChar={(id) => engineRef.current?.switchCharacter(id)}
          onStart={handleStart}
        />
      )}

      {/* Playing HUD */}
      {hud.phase === 'playing' && (
        <GameHud
          hud={hud}
          toast={toast}
          onOpenPhone={() => setPhoneOpen(true)}
          onCycleCamera={() => engineRef.current?.cycleCameraMode()}
          onToggleMute={() => engineRef.current?.setMuted(!hud.muted)}
          onPause={() => {
            setPhoneOpen(false);
            engineRef.current?.pauseGame();
          }}
          onSelectWeapon={(id) => engineRef.current?.selectWeapon(id)}
          onTouchChange={(patch) => engineRef.current?.setTouchInput(patch)}
          onTriggerAction={(act) => engineRef.current?.triggerAction(act)}
        />
      )}

      {/* In-Game Empire Phone Modal */}
      {phoneOpen && hud.phase === 'playing' && engineRef.current && (
        <EmpirePhoneModal
          hud={hud}
          saveData={engineRef.current.getSaveData()}
          onClose={() => setPhoneOpen(false)}
          onStartMission={(id) => engineRef.current?.startMission(id)}
          onAbandonMission={() => engineRef.current?.abandonMission()}
          onBuyProperty={(id) => engineRef.current?.buyPropertyAction(id)}
          onBuyVehicle={(id) => engineRef.current?.buyVehicleAction(id)}
          onSpawnVehicle={(id) => engineRef.current?.spawnOwnedVehicle(id)}
          onPaintVehicle={(col) => engineRef.current?.paintCurrentVehicle(col)}
          onBuyWeapon={(id) => engineRef.current?.buyWeaponAction(id)}
          onSwitchChar={(id) => engineRef.current?.switchCharacter(id)}
          onUpdateCust={(patch) => engineRef.current?.updateCustomization(patch)}
          onSetWeather={(w) => engineRef.current?.setWeather(w, false)}
          onSetTime={(hr) => engineRef.current?.setTimeOfDay(hr)}
          onSaveNow={() => engineRef.current?.saveNow()}
          onResetSave={() => engineRef.current?.resetSave()}
        />
      )}

      {/* Pause / Game Over Modal */}
      <StatusModal
        hud={hud}
        onResume={() => engineRef.current?.resumeGame()}
        onOpenPhone={() => setPhoneOpen(true)}
        onSaveNow={() => engineRef.current?.saveNow()}
        onRespawn={() => engineRef.current?.respawnAfterDefeat()}
        onTitle={() => {
          setPhoneOpen(false);
          engineRef.current?.returnToTitle();
        }}
      />
    </main>
  );
}
