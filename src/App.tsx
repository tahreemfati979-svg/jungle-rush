import React, { useCallback, useEffect, useRef, useState } from 'react';
import { GameplayHud } from './components/GameplayHud';
import { JungleRushLogo } from './components/JungleIcons';
import { MainMenuOverlay } from './components/MainMenuOverlay';
import {
  GameOverModal,
  InstructionsModal,
  PauseModal,
  SettingsModal,
} from './components/Modals';
import { audioEngine } from './game/audio';
import { JungleRushEngine } from './game/JungleRushEngine';
import {
  clearRecords,
  loadRecords,
  loadSettings,
  saveSettings,
} from './game/storage';
import {
  BIOME_LABELS,
  GameSettings,
  HudSnapshot,
  SavedRecords,
} from './game/types';

const INITIAL_HUD: HudSnapshot = {
  status: 'menu',
  score: 0,
  distance: 0,
  coins: 0,
  gems: 0,
  speed: 14.5,
  biome: 'temple_courtyard',
  biomeLabel: BIOME_LABELS.temple_courtyard,
  activePowerUps: [],
  multiplier: 1,
  coinMultiplier: 1,
  hasShield: false,
  monsterDanger: 0.25,
  pendingTurn: null,
  isNewBest: false,
  deathReason: '',
  milestone: null,
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<JungleRushEngine | null>(null);

  const [loadProgress, setLoadProgress] = useState(0);
  const [loaded, setLoaded] = useState(false);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [records, setRecords] = useState<SavedRecords>(() => loadRecords());
  const [settings, setSettings] = useState<GameSettings>(() => {
    const initial = loadSettings();
    audioEngine.setMuted(!initial.soundEnabled);
    audioEngine.setMusicEnabled(initial.musicEnabled);
    return initial;
  });

  const [showSettings, setShowSettings] = useState(false);
  const [showInstructions, setShowInstructions] = useState(false);
  const [initError, setInitError] = useState<string | null>(null);
  const [characterInfo, setCharacterInfo] = useState<{
    modelName: string;
    isExternalModel: boolean;
  }>({
    modelName: 'Nathan (Built-in)',
    isExternalModel: false,
  });

  const statusRef = useRef(hud.status);
  statusRef.current = hud.status;
  const loadedRef = useRef(loaded);
  loadedRef.current = loaded;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const modalOpenRef = useRef(false);
  modalOpenRef.current = showSettings || showInstructions;

  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    let engine: JungleRushEngine | null = null;
    try {
      engine = new JungleRushEngine(mountEl, {
        onHudUpdate: (snapshot) => setHud(snapshot),
        onGameOver: (snapshot) => setHud(snapshot),
        onRecordsChanged: () => setRecords(loadRecords()),
        onLoadProgress: (pct) => setLoadProgress(pct),
        onCharacterChanged: (info) => setCharacterInfo(info),
      });
      engineRef.current = engine;
    } catch (err) {
      setInitError(
        err instanceof Error
          ? err.message
          : 'WebGL 3D rendering is unavailable on this device or browser.'
      );
    }
    const readyTimer = window.setTimeout(() => setLoaded(true), 240);

    return () => {
      clearTimeout(readyTimer);
      engine?.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleStart = useCallback(() => {
    setShowSettings(false);
    setShowInstructions(false);
    engineRef.current?.startRun();
  }, []);

  const handlePause = useCallback(() => {
    engineRef.current?.pause();
  }, []);

  const handleResume = useCallback(() => {
    engineRef.current?.resume();
  }, []);

  const handleMainMenu = useCallback(() => {
    engineRef.current?.returnToMenu();
  }, []);

  const handleMoveLeft = useCallback(() => engineRef.current?.moveLeft(), []);
  const handleMoveRight = useCallback(() => engineRef.current?.moveRight(), []);
  const handleJump = useCallback(() => engineRef.current?.jump(), []);
  const handleSlide = useCallback(() => engineRef.current?.slide(), []);

  const handleOpenSettings = useCallback(() => {
    audioEngine.unlock();
    audioEngine.playButton();
    setShowSettings(true);
  }, []);

  const handleOpenInstructions = useCallback(() => {
    audioEngine.unlock();
    audioEngine.playButton();
    setShowInstructions(true);
  }, []);

  const handleCloseSettings = useCallback(() => {
    audioEngine.playButton();
    setShowSettings(false);
  }, []);

  const handleCloseInstructions = useCallback(() => {
    audioEngine.playButton();
    setShowInstructions(false);
  }, []);

  const handleToggleSound = useCallback(() => {
    audioEngine.unlock();
    const prev = settingsRef.current;
    const next: GameSettings = { ...prev, soundEnabled: !prev.soundEnabled };
    audioEngine.setMuted(!next.soundEnabled);
    if (next.soundEnabled) {
      audioEngine.playButton();
      if (statusRef.current === 'playing') {
        audioEngine.startAmbience();
      }
    }
    saveSettings(next);
    setSettings(next);
  }, []);

  const handleToggleMusic = useCallback(() => {
    audioEngine.unlock();
    const prev = settingsRef.current;
    const next: GameSettings = { ...prev, musicEnabled: !prev.musicEnabled };
    audioEngine.setMusicEnabled(next.musicEnabled);
    if (next.musicEnabled) {
      audioEngine.playButton();
      if (statusRef.current === 'playing') {
        audioEngine.startMusic();
      }
    }
    saveSettings(next);
    setSettings(next);
  }, []);

  const handleToggleTouchButtons = useCallback(() => {
    audioEngine.unlock();
    audioEngine.playButton();
    const prev = settingsRef.current;
    const next: GameSettings = {
      ...prev,
      touchButtonsEnabled: !prev.touchButtonsEnabled,
    };
    saveSettings(next);
    setSettings(next);
  }, []);

  const handleResetRecords = useCallback(() => {
    audioEngine.playButton();
    setRecords(clearRecords());
  }, []);

  const handleUploadCharacterFile = useCallback(async (file: File) => {
    if (!engineRef.current) return;
    await engineRef.current.loadCustomNathanFile(file);
    audioEngine.playButton();
  }, []);

  const handleResetCharacter = useCallback(async () => {
    if (!engineRef.current) return;
    await engineRef.current.resetToBuiltInNathan();
    audioEngine.playButton();
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!loadedRef.current || e.repeat) return;

      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      const key = e.key;
      const code = e.code;

      if (
        key === 'ArrowLeft' ||
        key === 'ArrowRight' ||
        key === 'ArrowUp' ||
        key === 'ArrowDown' ||
        code === 'Space'
      ) {
        e.preventDefault();
      }

      const status = statusRef.current;

      if (key === 'Escape') {
        if (modalOpenRef.current) {
          setShowSettings(false);
          setShowInstructions(false);
          return;
        }
        if (status === 'playing') {
          engineRef.current?.pause();
        } else if (status === 'paused') {
          engineRef.current?.resume();
        }
        return;
      }

      if (modalOpenRef.current) return;

      if (status === 'menu' || status === 'gameover') {
        if (key === 'Enter' || code === 'Space') {
          e.preventDefault();
          engineRef.current?.startRun();
        }
        return;
      }

      if (status === 'paused') {
        if (key === 'Enter' || code === 'Space') {
          e.preventDefault();
          engineRef.current?.resume();
        }
        return;
      }

      if (status === 'playing') {
        audioEngine.unlock();
        if (key === 'ArrowLeft' || code === 'KeyA' || key === 'a' || key === 'A') {
          engineRef.current?.moveLeft();
        } else if (
          key === 'ArrowRight' ||
          code === 'KeyD' ||
          key === 'd' ||
          key === 'D'
        ) {
          engineRef.current?.moveRight();
        } else if (
          key === 'ArrowUp' ||
          code === 'KeyW' ||
          key === 'w' ||
          key === 'W' ||
          code === 'Space'
        ) {
          engineRef.current?.jump();
        } else if (
          key === 'ArrowDown' ||
          code === 'KeyS' ||
          key === 's' ||
          key === 'S'
        ) {
          engineRef.current?.slide();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const pauseIfPlaying = () => {
      if (statusRef.current === 'playing') {
        engineRef.current?.pause();
      }
    };
    const onVisibility = () => {
      if (document.hidden) pauseIfPlaying();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('blur', pauseIfPlaying);
    window.addEventListener('pagehide', pauseIfPlaying);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('blur', pauseIfPlaying);
      window.removeEventListener('pagehide', pauseIfPlaying);
    };
  }, []);

  const swipeRef = useRef<{
    id: number;
    x: number;
    y: number;
    fired: boolean;
  } | null>(null);

  useEffect(() => {
    if (hud.status !== 'playing') {
      swipeRef.current = null;
    }
  }, [hud.status]);

  const handleTouchStart = useCallback((e: React.TouchEvent) => {
    if (
      !loadedRef.current ||
      modalOpenRef.current ||
      statusRef.current !== 'playing'
    ) {
      return;
    }
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, input, a, [data-no-swipe]')) return;
    if (swipeRef.current) return;
    const t = e.changedTouches[0] || e.touches[0];
    if (!t) return;
    swipeRef.current = {
      id: t.identifier,
      x: t.clientX,
      y: t.clientY,
      fired: false,
    };
    audioEngine.unlock();
  }, []);

  const handleTouchMove = useCallback((e: React.TouchEvent) => {
    if (statusRef.current !== 'playing' || !swipeRef.current || swipeRef.current.fired) {
      return;
    }

    let t: React.Touch | null = null;
    for (let i = 0; i < e.touches.length; i++) {
      if (e.touches[i].identifier === swipeRef.current.id) {
        t = e.touches[i];
        break;
      }
    }
    if (!t) return;

    const dx = t.clientX - swipeRef.current.x;
    const dy = t.clientY - swipeRef.current.y;
    const threshold = 24;

    if (Math.abs(dx) < threshold && Math.abs(dy) < threshold) return;

    swipeRef.current.fired = true;
    if (Math.abs(dx) > Math.abs(dy)) {
      if (dx < 0) engineRef.current?.moveLeft();
      else engineRef.current?.moveRight();
    } else {
      if (dy < 0) engineRef.current?.jump();
      else engineRef.current?.slide();
    }
  }, []);

  const handleTouchEnd = useCallback((e: React.TouchEvent) => {
    if (!swipeRef.current) return;
    if (e.touches.length === 0) {
      swipeRef.current = null;
      return;
    }
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === swipeRef.current.id) {
        swipeRef.current = null;
        break;
      }
    }
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    if (e.dataTransfer?.types?.includes('Files')) {
      e.preventDefault();
    }
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    const file = e.dataTransfer?.files?.[0];
    if (!file) return;
    const lower = file.name.toLowerCase();
    if (
      lower.endsWith('.glb') ||
      lower.endsWith('.gltf') ||
      lower.endsWith('.fbx')
    ) {
      e.preventDefault();
      void engineRef.current?.loadCustomNathanFile(file).catch(() => {
        // Invalid files dropped onto canvas are ignored cleanly
      });
    }
  }, []);

  return (
    <div
      className="relative w-full h-full overflow-hidden bg-[#09130d] touch-none select-none"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
      {/* Isolated 3D WebGL Viewport */}
      <div
        ref={canvasMountRef}
        className="absolute inset-0 w-full h-full"
        aria-label="Jungle Rush 3D Game Viewport"
      />

      {/* WebGL Unsupported Fallback */}
      {loaded && initError && (
        <div className="fixed inset-0 z-30 bg-[#09130d] flex items-center justify-center p-6">
          <div className="max-w-sm w-full bg-[#0b1710] border border-amber-500/35 rounded-2xl p-6 text-center shadow-2xl">
            <h2 className="font-display text-xl font-black text-amber-200">
              3D Graphics Unavailable
            </h2>
            <p className="mt-2 text-sm text-emerald-100/80">{initError}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 w-full py-2.5 px-4 rounded-xl bg-amber-400 text-[#140e05] font-bold text-sm cursor-pointer"
            >
              Reload Page
            </button>
          </div>
        </div>
      )}

      {/* Initial Loading Screen with Progress Indicator */}
      {!loaded && (
        <div className="fixed inset-0 z-30 bg-[#09130d] flex flex-col items-center justify-center p-6">
          <JungleRushLogo />
          <div className="mt-8 w-full max-w-xs">
            <div className="flex items-center justify-between text-xs text-emerald-200/80 mb-2 font-mono-num">
              <span>Preparing Ancient Temple</span>
              <span>{loadProgress}%</span>
            </div>
            <div className="h-2 w-full bg-[#13261b] rounded-full overflow-hidden border border-amber-500/20">
              <div
                className="h-full bg-gradient-to-r from-emerald-400 to-amber-400 transition-[width] duration-150"
                style={{ width: `${loadProgress}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Main Menu */}
      {loaded && !initError && hud.status === 'menu' && (
        <MainMenuOverlay
          records={records}
          soundEnabled={settings.soundEnabled}
          onPlay={handleStart}
          onOpenSettings={handleOpenSettings}
          onOpenInstructions={handleOpenInstructions}
          onToggleSound={handleToggleSound}
        />
      )}

      {/* Active Gameplay HUD */}
      {loaded && !initError && hud.status === 'playing' && (
        <GameplayHud
          hud={hud}
          soundEnabled={settings.soundEnabled}
          touchButtonsEnabled={settings.touchButtonsEnabled}
          onToggleSound={handleToggleSound}
          onPause={handlePause}
          onMoveLeft={handleMoveLeft}
          onMoveRight={handleMoveRight}
          onJump={handleJump}
          onSlide={handleSlide}
        />
      )}

      {/* Pause Modal */}
      {!initError && hud.status === 'paused' && (
        <PauseModal
          soundEnabled={settings.soundEnabled}
          musicEnabled={settings.musicEnabled}
          touchButtonsEnabled={settings.touchButtonsEnabled}
          onResume={handleResume}
          onRestart={handleStart}
          onMainMenu={handleMainMenu}
          onToggleSound={handleToggleSound}
          onToggleMusic={handleToggleMusic}
          onToggleTouchButtons={handleToggleTouchButtons}
        />
      )}

      {/* Game Over Modal */}
      {!initError && hud.status === 'gameover' && (
        <GameOverModal
          hud={hud}
          records={records}
          onRestart={handleStart}
          onMainMenu={handleMainMenu}
        />
      )}

      {/* Settings Modal */}
      {showSettings && (
        <SettingsModal
          settings={settings}
          records={records}
          characterName={characterInfo.modelName}
          isExternalCharacter={characterInfo.isExternalModel}
          onUploadCharacterFile={handleUploadCharacterFile}
          onResetCharacter={handleResetCharacter}
          onToggleSound={handleToggleSound}
          onToggleMusic={handleToggleMusic}
          onToggleTouchButtons={handleToggleTouchButtons}
          onResetRecords={handleResetRecords}
          onClose={handleCloseSettings}
        />
      )}

      {/* Instructions Modal */}
      {showInstructions && (
        <InstructionsModal onClose={handleCloseInstructions} />
      )}
    </div>
  );
}
