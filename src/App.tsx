import React, { useEffect, useRef, useState } from 'react';
import { GameEngine } from './game/GameEngine';
import { getBikeById } from './game/data';
import { loadProgress, saveProgress } from './game/storage';
import {
  AppScreen,
  BikeId,
  ControlInputs,
  EnvironmentId,
  GameModeId,
  GameSettings,
  PersistentProgress,
  RiderConfig,
  TelemetrySnapshot,
} from './game/types';
import { MainMenu } from './components/MainMenu';
import { PlayModeModal } from './components/PlayModeModal';
import { GarageUI } from './components/GarageUI';
import { RiderCustomizerUI } from './components/RiderCustomizerUI';
import { GameplayHUD } from './components/GameplayHUD';
import { SettingsModal } from './components/SettingsModal';
import { UpdatesModal } from './components/UpdatesModal';
import { HowToRideModal } from './components/HowToRideModal';

const INITIAL_TELEMETRY: TelemetrySnapshot = {
  speedKmh: 0,
  rpm: 1350,
  redlineRpm: 14500,
  gear: 1,
  throttleAmt: 0,
  brakeAmt: 0,
  leanAngleDeg: 0,
  pitchDeg: 0,
  headingDeg: 0,
  wrongWay: false,
  fuelPct: 92,
  engineTempC: 84,
  absActive: false,
  absEnabled: true,
  headlightOn: true,
  engineOn: true,
  killSwitchOn: false,
  standDown: false,
  standingOnBike: false,
  parked: false,
  dismounted: false,
  autoTransmission: true,
  ridingMode: 'SPORT',
  cameraMode: 'rider',
  freeLook: false,
  weather: 'overcast',
  timeOfDay: 'day',
  tucked: false,
  wheelieAssist: true,
  visorDark: false,
  nitroPct: 100,
  distanceM: 0,
  elapsedSec: 0,
  score: 0,
  nearMisses: 0,
  lap: 1,
  totalLaps: 3,
  bestLapSec: null,
  lastLapSec: null,
  position: 1,
  totalRacers: 6,
  raceStatus: 'active',
  warning: null,
  topSpeedRunKmh: 0,
  shiftFlash: null,
  clutchSlipping: false,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const [progress, setProgress] = useState<PersistentProgress>(() => loadProgress());
  const [screen, setScreen] = useState<AppScreen>('menu');
  const [previousScreen, setPreviousScreen] = useState<AppScreen>('menu');
  const [activeGameMode, setActiveGameMode] = useState<GameModeId>('free_ride');
  const [activeEnvId, setActiveEnvId] = useState<EnvironmentId>('highway');
  const [garagePreviewBikeId, setGaragePreviewBikeId] = useState<BikeId>(
    () => loadProgress().selectedBikeId,
  );
  const [telemetry, setTelemetry] = useState<TelemetrySnapshot>(INITIAL_TELEMETRY);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [customBikeName, setCustomBikeName] = useState<string | null>(null);
  const [importBikeStatus, setImportBikeStatus] = useState<string | null>(null);

  // Track keyboard steering keys cleanly
  const heldKeys = useRef<Set<string>>(new Set());

  // Persist changes to localStorage
  useEffect(() => {
    saveProgress(progress);
  }, [progress]);

  // Initialize persistent Three.js WebGL engine once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const initial = loadProgress();
    try {
      const engine = new GameEngine(
        container,
        initial.selectedBikeId,
        initial.rider,
        initial.settings,
        {
          onTelemetry: (t) => {
            setTelemetry(t);
          },
          onRunFinished: (result) => {
            setProgress((prev) => {
              const nextUnlocked = new Set<BikeId>(prev.unlockedBikes);
              const totalKm = prev.totalDistanceKm + result.distanceKm;
              const bestSpd = Math.max(prev.bestSpeedKmh, result.topSpeedKmh);
              if (totalKm >= 2) nextUnlocked.add('bmw_m1000rrx');
              if (bestSpd >= 250) nextUnlocked.add('aprilla_rsv4x');
              return {
                ...prev,
                unlockedBikes: Array.from(nextUnlocked),
                totalDistanceKm: totalKm,
                bestSpeedKmh: bestSpd,
                bestHighwayScore:
                  result.mode === 'highway_racing'
                    ? Math.max(prev.bestHighwayScore, result.score)
                    : prev.bestHighwayScore,
                bestTimeTrialSec:
                  result.mode === 'time_trial'
                    ? prev.bestTimeTrialSec === null
                      ? result.elapsedSec
                      : Math.min(prev.bestTimeTrialSec, result.elapsedSec)
                    : prev.bestTimeTrialSec,
                bestCircuitLapSec:
                  result.bestLapSec !== null
                    ? prev.bestCircuitLapSec === null
                      ? result.bestLapSec
                      : Math.min(prev.bestCircuitLapSec, result.bestLapSec)
                    : prev.bestCircuitLapSec,
              };
            });
          },
        },
      );
      engineRef.current = engine;
      engine
        .restoreCustomBike()
        .then((restored) => {
          if (!restored || engineRef.current !== engine) return;
          setCustomBikeName(restored.name);
          const parts: string[] = [];
          if (restored.textureCount > 0) parts.push(`${restored.textureCount} tex`);
          if (restored.riggedParts.length > 0) parts.push(restored.riggedParts.join(', '));
          setImportBikeStatus(
            parts.length > 0 ? `Loaded ${restored.name} (${parts.join(' · ')})` : `Loaded ${restored.name}`,
          );
        })
        .catch(() => {
          // Keep stock bike if restore fails
        });

      return () => {
        engine.dispose();
        engineRef.current = null;
      };
    } catch (err) {
      setWebglError(
        err instanceof Error ? err.message : 'Unable to initialize 3D WebGL renderer.',
      );
    }
  }, []);

  // Desktop keyboard riding controls
  useEffect(() => {
    const syncSteering = () => {
      const keys = heldKeys.current;
      let steer = 0;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) steer -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) steer += 1;
      engineRef.current?.setInputs({ steer });
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (screen !== 'playing') return;
      const code = e.code;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) {
        e.preventDefault();
      }
      if (e.repeat) return;
      heldKeys.current.add(code);

      const eng = engineRef.current;
      if (!eng) return;

      if (code === 'KeyW' || code === 'ArrowUp') eng.setInputs({ throttle: 1 });
      if (code === 'KeyS' || code === 'ArrowDown' || code === 'Space') {
        eng.setInputs({ frontBrake: 1, rearBrake: 1 });
      }
      if (code === 'KeyA' || code === 'ArrowLeft' || code === 'KeyD' || code === 'ArrowRight') {
        syncSteering();
      }
      if (code === 'KeyQ') eng.shiftGear('down');
      if (code === 'KeyE') eng.shiftGear('up');
      if (code === 'ShiftLeft' || code === 'ShiftRight') eng.setInputs({ nitro: true });
      if (code === 'KeyC') eng.cycleCamera();
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const code = e.code;
      heldKeys.current.delete(code);
      const eng = engineRef.current;
      if (!eng) return;

      if (code === 'KeyW' || code === 'ArrowUp') eng.setInputs({ throttle: 0 });
      if (code === 'KeyS' || code === 'ArrowDown' || code === 'Space') {
        eng.setInputs({ frontBrake: 0, rearBrake: 0 });
      }
      if (code === 'KeyA' || code === 'ArrowLeft' || code === 'KeyD' || code === 'ArrowRight') {
        syncSteering();
      }
      if (code === 'ShiftLeft' || code === 'ShiftRight') eng.setInputs({ nitro: false });
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [screen]);

  const playUiClick = (accent = false) => {
    engineRef.current?.audio.unlock(progress.settings, getBikeById(progress.selectedBikeId));
    engineRef.current?.audio.playClick(accent);
  };

  const navigateTo = (target: AppScreen) => {
    playUiClick(target === 'play_select');
    if (target === 'garage') {
      setGaragePreviewBikeId(progress.selectedBikeId);
      engineRef.current?.selectBike(progress.selectedBikeId);
      engineRef.current?.setSceneMode('garage');
    } else if (target === 'rider') {
      engineRef.current?.setSceneMode('rider');
    } else if (target === 'menu') {
      engineRef.current?.selectBike(progress.selectedBikeId);
      engineRef.current?.setSceneMode('menu');
    } else if (target === 'settings' && screen === 'playing') {
      setPreviousScreen('playing');
      setScreen('settings');
      return;
    }
    setPreviousScreen(screen);
    setScreen(target);
  };

  const handleStartSession = (mode: GameModeId, env: EnvironmentId) => {
    playUiClick(true);
    setActiveGameMode(mode);
    setActiveEnvId(env);
    heldKeys.current.clear();
    engineRef.current?.setInputs({
      steer: 0,
      throttle: 0,
      frontBrake: 0,
      rearBrake: 0,
      clutch: false,
      leanUp: false,
      leanDown: false,
      nitro: false,
    });
    engineRef.current?.startSession(mode, env);
    setScreen('playing');
  };

  const handleInputChange = (partial: Partial<ControlInputs>) => {
    engineRef.current?.setInputs(partial);
  };

  const handleUpdateSettings = (next: GameSettings) => {
    setProgress((prev) => ({ ...prev, settings: next }));
    engineRef.current?.updateSettings(next);
  };

  const handleUpdateRider = (next: RiderConfig) => {
    setProgress((prev) => ({ ...prev, rider: next }));
    engineRef.current?.updateRiderConfig(next);
  };

  const handlePreviewBike = (bikeId: BikeId) => {
    playUiClick();
    setGaragePreviewBikeId(bikeId);
    engineRef.current?.selectBike(bikeId);
  };

  const handleUnlockBike = (bikeId: BikeId) => {
    playUiClick(true);
    setProgress((prev) => ({
      ...prev,
      unlockedBikes: Array.from(new Set([...prev.unlockedBikes, bikeId])),
    }));
  };

  const handleConfirmBike = () => {
    playUiClick(true);
    if (garagePreviewBikeId !== progress.selectedBikeId) {
      setCustomBikeName(null);
      setImportBikeStatus(null);
    }
    setProgress((prev) => ({ ...prev, selectedBikeId: garagePreviewBikeId }));
    engineRef.current?.selectBike(garagePreviewBikeId);
    engineRef.current?.setSceneMode('menu');
    setScreen('menu');
  };

  const handleImportCustomBike = async (files: File[]) => {
    const engine = engineRef.current;
    if (!engine || files.length === 0) return;
    const first = files[0];
    setImportBikeStatus(
      files.length > 1 ? `Loading ${files.length} files...` : `Loading ${first.name}...`,
    );
    try {
      const { name, riggedParts, textureCount } = await engine.importCustomBike(files);
      setCustomBikeName(name);
      const parts: string[] = [];
      if (textureCount > 0) parts.push(`${textureCount} tex`);
      if (riggedParts.length > 0) parts.push(riggedParts.join(', '));
      setImportBikeStatus(
        parts.length > 0 ? `Loaded ${name} (${parts.join(' · ')})` : `Loaded ${name}`,
      );
    } catch (err) {
      setImportBikeStatus(
        err instanceof Error ? err.message : 'Failed to load 3D bike model.',
      );
    }
  };

  const handleApplyCustomTextures = async (files: File[]) => {
    const engine = engineRef.current;
    if (!engine || files.length === 0) return;
    setImportBikeStatus(`Applying ${files.length} texture(s)...`);
    try {
      const count = await engine.applyCustomTextures(files);
      setImportBikeStatus(
        count > 0
          ? `Applied ${count} texture(s) to ${customBikeName ?? 'bike'}`
          : 'No matching textures applied.',
      );
    } catch (err) {
      setImportBikeStatus(
        err instanceof Error ? err.message : 'Failed to apply textures.',
      );
    }
  };

  const handleFlipCustomBike = async () => {
    const engine = engineRef.current;
    if (!engine) return;
    try {
      await engine.flipCustomBike();
      setImportBikeStatus(`Flipped ${customBikeName ?? 'bike'} 180°`);
    } catch (err) {
      setImportBikeStatus(
        err instanceof Error ? err.message : 'Failed to flip bike.',
      );
    }
  };

  const handleClearCustomBike = () => {
    engineRef.current?.clearCustomBike();
    setCustomBikeName(null);
    setImportBikeStatus(null);
  };

  const handleExitToMenu = () => {
    playUiClick();
    heldKeys.current.clear();
    engineRef.current?.setSceneMode('menu');
    engineRef.current?.selectBike(progress.selectedBikeId);
    setScreen('menu');
  };

  const selectedBike = getBikeById(progress.selectedBikeId);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-black">
      {/* Persistent Dedicated WebGL Canvas Container */}
      <div ref={mountRef} className="fixed inset-0 z-0 h-full w-full" />

      {webglError && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black p-6 text-center">
          <div className="max-w-md border border-red-500/50 bg-[#101014] p-6">
            <h1 className="font-display text-xl font-bold text-white">WebGL Unavailable</h1>
            <p className="mt-2 text-xs text-neutral-300">{webglError}</p>
          </div>
        </div>
      )}

      {screen === 'menu' && (
        <MainMenu
          selectedBikeName={selectedBike.displayName}
          onPlay={() => navigateTo('play_select')}
          onCustomizeRider={() => navigateTo('rider')}
          onChangeBike={() => navigateTo('garage')}
          onSettings={() => navigateTo('settings')}
          onUpdates={() => navigateTo('updates')}
          onHowToRide={() => navigateTo('tutorial')}
        />
      )}

      {screen === 'play_select' && (
        <PlayModeModal
          onBack={() => navigateTo('menu')}
          onStart={handleStartSession}
        />
      )}

      {screen === 'garage' && (
        <GarageUI
          selectedBikeId={garagePreviewBikeId}
          unlockedBikes={progress.unlockedBikes}
          onPreviewBike={handlePreviewBike}
          onUnlockBike={handleUnlockBike}
          onConfirm={handleConfirmBike}
          onBack={() => navigateTo('menu')}
          onZoomIn={() => engineRef.current?.zoomGarage(-0.45)}
          onZoomOut={() => engineRef.current?.zoomGarage(0.45)}
        />
      )}

      {screen === 'rider' && (
        <RiderCustomizerUI
          rider={progress.rider}
          onChange={handleUpdateRider}
          onBack={() => navigateTo('menu')}
        />
      )}

      {screen === 'settings' && (
        <SettingsModal
          settings={progress.settings}
          onChange={handleUpdateSettings}
          onBack={() => setScreen(previousScreen === 'playing' ? 'playing' : 'menu')}
        />
      )}

      {screen === 'updates' && <UpdatesModal onBack={() => navigateTo('menu')} />}

      {screen === 'tutorial' && <HowToRideModal onBack={() => navigateTo('menu')} />}

      {screen === 'playing' && (
        <GameplayHUD
          telemetry={telemetry}
          gameMode={activeGameMode}
          steeringSensitivity={progress.settings.steeringSensitivity}
          onInputChange={handleInputChange}
          onShift={(dir) => engineRef.current?.shiftGear(dir)}
          onToggleAuto={() => engineRef.current?.toggleAutoTransmission()}
          onCycleMode={() => engineRef.current?.cycleRidingMode()}
          onToggleStand={() => engineRef.current?.toggleStand()}
          onToggleKickstand={() => engineRef.current?.toggleKickstand()}
          onTogglePark={() => engineRef.current?.togglePark()}
          onSetLookBehind={(active) => engineRef.current?.setLookBehind(active)}
          onCycleView={() => engineRef.current?.cycleCamera()}
          onToggleDismount={() => engineRef.current?.toggleDismount()}
          onToggleEngine={() => engineRef.current?.toggleEngine()}
          onToggleKillSwitch={() => engineRef.current?.toggleKillSwitch()}
          onResetHere={() => engineRef.current?.resetRiderPosition()}
          onToggleAbs={() => engineRef.current?.toggleAbs()}
          onToggleWheelieAssist={() => engineRef.current?.toggleWheelieAssist()}
          onToggleTuck={() => engineRef.current?.toggleTuck()}
          onCenterView={() => engineRef.current?.centerView()}
          onToggleVisor={() => engineRef.current?.toggleVisor()}
          onCycleTimeOfDay={() => engineRef.current?.cycleTimeOfDay()}
          onCycleWeather={() => engineRef.current?.cycleWeather()}
          onOpenSettings={() => {
            setPreviousScreen('playing');
            setScreen('settings');
          }}
          onExitToMenu={handleExitToMenu}
          onRestartRun={() => handleStartSession(activeGameMode, activeEnvId)}
          customBikeName={customBikeName}
          importBikeStatus={importBikeStatus}
          onImportCustomBike={handleImportCustomBike}
          onApplyCustomTextures={handleApplyCustomTextures}
          onFlipCustomBike={handleFlipCustomBike}
          onClearCustomBike={handleClearCustomBike}
        />
      )}
    </div>
  );
}
