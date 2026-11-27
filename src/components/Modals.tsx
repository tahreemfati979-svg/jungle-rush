import React, { useState } from 'react';
import {
  Coins,
  Gem,
  Home,
  Magnet,
  Music,
  Play,
  RotateCcw,
  Shield,
  Sparkles,
  Trash2,
  Upload,
  UserCheck,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { GameSettings, HudSnapshot, SavedRecords } from '../game/types';
import { GoldCoinSvg } from './JungleIcons';

interface PauseModalProps {
  soundEnabled: boolean;
  musicEnabled: boolean;
  touchButtonsEnabled: boolean;
  onResume: () => void;
  onRestart: () => void;
  onMainMenu: () => void;
  onToggleSound: () => void;
  onToggleMusic: () => void;
  onToggleTouchButtons: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = React.memo(({
  soundEnabled,
  musicEnabled,
  touchButtonsEnabled,
  onResume,
  onRestart,
  onMainMenu,
  onToggleSound,
  onToggleMusic,
  onToggleTouchButtons,
}) => (
  <div className="fixed inset-0 z-20 bg-black/65 flex items-center justify-center p-4">
    <div className="w-full max-w-sm bg-[#0b1710] border border-amber-500/35 rounded-2xl p-6 shadow-2xl">
      <h2 className="font-display text-2xl font-black text-amber-200 text-center tracking-wide">
        Run Paused
      </h2>
      <p className="text-xs text-emerald-200/75 text-center mt-1">
        The Temple Guardian waits in the mist
      </p>

      <div className="mt-5 flex flex-col gap-2.5">
        <button
          type="button"
          onClick={onResume}
          className="w-full py-3 px-4 rounded-xl bg-gradient-to-b from-amber-400 to-amber-600 hover:from-amber-300 hover:to-amber-500 text-[#140e05] font-bold text-sm flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
        >
          <Play className="w-4 h-4 fill-current" />
          Resume Run
        </button>

        <button
          type="button"
          onClick={onRestart}
          className="w-full py-2.5 px-4 rounded-xl bg-[#13261b] hover:bg-[#193324] border border-white/15 text-amber-50 font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
        >
          <RotateCcw className="w-4 h-4 text-amber-300" />
          Restart
        </button>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onToggleSound}
            className="py-2.5 px-3 rounded-xl bg-[#13261b] hover:bg-[#193324] border border-white/15 text-amber-50 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            {soundEnabled ? (
              <Volume2 className="w-4 h-4 text-emerald-300" />
            ) : (
              <VolumeX className="w-4 h-4 text-white/50" />
            )}
            {soundEnabled ? 'SFX On' : 'SFX Off'}
          </button>

          <button
            type="button"
            onClick={onToggleMusic}
            className="py-2.5 px-3 rounded-xl bg-[#13261b] hover:bg-[#193324] border border-white/15 text-amber-50 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Music
              className={`w-4 h-4 ${musicEnabled ? 'text-amber-300' : 'text-white/50'}`}
            />
            {musicEnabled ? 'Music On' : 'Music Off'}
          </button>
        </div>

        <button
          type="button"
          onClick={onToggleTouchButtons}
          className="py-2.5 px-3 rounded-xl bg-[#13261b] hover:bg-[#193324] border border-white/15 text-amber-50 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
        >
          <span>On-Screen Touch Pad: {touchButtonsEnabled ? 'On' : 'Off'}</span>
        </button>

        <button
          type="button"
          onClick={onMainMenu}
          className="w-full py-2.5 px-4 rounded-xl bg-transparent hover:bg-white/5 border border-white/15 text-emerald-100/85 font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
        >
          <Home className="w-4 h-4" />
          Main Menu
        </button>
      </div>
    </div>
  </div>
));

interface GameOverModalProps {
  hud: HudSnapshot;
  records: SavedRecords;
  onRestart: () => void;
  onMainMenu: () => void;
}

export const GameOverModal: React.FC<GameOverModalProps> = React.memo(({
  hud,
  records,
  onRestart,
  onMainMenu,
}) => (
  <div className="fixed inset-0 z-20 bg-black/70 flex items-center justify-center p-4">
    <div className="w-full max-w-md bg-[#0b1710] border border-amber-500/40 rounded-2xl p-6 shadow-2xl">
      <div className="text-center">
        {hud.isNewBest && (
          <div className="text-xs font-bold uppercase tracking-widest text-amber-300 mb-1">
            New High Score Record
          </div>
        )}
        <h2 className="font-display text-3xl font-black text-amber-100 tracking-wide">
          Run Ended
        </h2>
        {hud.deathReason && (
          <p className="text-sm text-emerald-200/80 mt-1">{hud.deathReason}</p>
        )}
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3">
        <div className="bg-[#112218] border border-white/10 rounded-xl p-3.5">
          <div className="text-xs text-emerald-300/75">Final Score</div>
          <div className="text-2xl font-bold text-amber-100 font-mono-num mt-0.5">
            {hud.score.toLocaleString()}
          </div>
        </div>
        <div className="bg-[#112218] border border-white/10 rounded-xl p-3.5">
          <div className="text-xs text-emerald-300/75">Distance</div>
          <div className="text-2xl font-bold text-emerald-100 font-mono-num mt-0.5">
            {hud.distance.toLocaleString()}m
          </div>
        </div>
        <div className="bg-[#112218] border border-white/10 rounded-xl p-3.5">
          <div className="text-xs text-emerald-300/75">Coins & Gems</div>
          <div className="text-xl font-bold text-amber-300 font-mono-num mt-0.5 flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5">
              <GoldCoinSvg className="w-5 h-5 shrink-0" />
              {hud.coins.toLocaleString()}
            </span>
            {hud.gems > 0 && (
              <span className="inline-flex items-center gap-1 text-emerald-300">
                <Gem className="w-4 h-4 shrink-0" />
                {hud.gems}
              </span>
            )}
          </div>
        </div>
        <div className="bg-[#112218] border border-amber-400/25 rounded-xl p-3.5">
          <div className="text-xs text-amber-300/80">Best Record</div>
          <div className="text-2xl font-bold text-amber-200 font-mono-num mt-0.5">
            {records.bestScore.toLocaleString()}
          </div>
        </div>
      </div>

      <div className="mt-6 flex flex-col sm:flex-row gap-2.5">
        <button
          type="button"
          onClick={onRestart}
          className="flex-1 py-3 px-5 rounded-xl bg-gradient-to-b from-amber-400 to-amber-600 hover:from-amber-300 hover:to-amber-500 text-[#140e05] font-bold text-sm flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
        >
          <RotateCcw className="w-4 h-4" />
          Run Again
        </button>
        <button
          type="button"
          onClick={onMainMenu}
          className="py-3 px-5 rounded-xl bg-[#13261b] hover:bg-[#193324] border border-white/15 text-amber-50 font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
        >
          <Home className="w-4 h-4" />
          Home
        </button>
      </div>
    </div>
  </div>
));

interface SettingsModalProps {
  settings: GameSettings;
  records: SavedRecords;
  characterName: string;
  isExternalCharacter: boolean;
  onUploadCharacterFile: (file: File) => Promise<void>;
  onResetCharacter: () => Promise<void>;
  onToggleSound: () => void;
  onToggleMusic: () => void;
  onToggleTouchButtons: () => void;
  onResetRecords: () => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = React.memo(({
  settings,
  records,
  characterName,
  isExternalCharacter,
  onUploadCharacterFile,
  onResetCharacter,
  onToggleSound,
  onToggleMusic,
  onToggleTouchButtons,
  onResetRecords,
  onClose,
}) => {
  const [confirmClear, setConfirmClear] = useState(false);
  const [uploadingModel, setUploadingModel] = useState(false);
  const [modelError, setModelError] = useState<string | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setModelError(null);
    setUploadingModel(true);
    try {
      await onUploadCharacterFile(file);
    } catch (err) {
      setModelError(
        err instanceof Error
          ? err.message
          : 'Could not load 3D character file.'
      );
    } finally {
      setUploadingModel(false);
    }
  };

  return (
    <div className="fixed inset-0 z-20 bg-black/70 flex items-center justify-center p-4">
      <div className="w-full max-w-md max-h-[90vh] overflow-y-auto touch-pan-y bg-[#0b1710] border border-amber-500/35 rounded-2xl p-6 shadow-2xl">
        <div className="flex items-center justify-between gap-4">
          <h2 className="font-display text-2xl font-black text-amber-100">
            Settings
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="w-10 h-10 rounded-xl bg-[#13261b] hover:bg-[#193324] text-amber-100 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mt-5 space-y-3">
          <div className="flex items-center justify-between gap-4 p-3.5 rounded-xl bg-[#112218] border border-white/10">
            <div>
              <div className="text-sm font-semibold text-amber-50">
                Sound Effects & Ambience
              </div>
              <div className="text-xs text-emerald-200/70">
                Footsteps, coins, traps, monster roars, and jungle wind
              </div>
            </div>
            <button
              type="button"
              onClick={onToggleSound}
              className={`px-4 py-2 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap ${
                settings.soundEnabled
                  ? 'bg-emerald-500 text-[#07150d]'
                  : 'bg-white/10 text-white/70'
              }`}
            >
              {settings.soundEnabled ? 'Enabled' : 'Muted'}
            </button>
          </div>

          <div className="flex items-center justify-between gap-4 p-3.5 rounded-xl bg-[#112218] border border-white/10">
            <div>
              <div className="text-sm font-semibold text-amber-50">
                Temple Percussion Music
              </div>
              <div className="text-xs text-emerald-200/70">
                Tribal drums & marimba soundtrack during runs
              </div>
            </div>
            <button
              type="button"
              onClick={onToggleMusic}
              className={`px-4 py-2 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap ${
                settings.musicEnabled
                  ? 'bg-amber-400 text-[#140e05]'
                  : 'bg-white/10 text-white/70'
              }`}
            >
              {settings.musicEnabled ? 'Enabled' : 'Muted'}
            </button>
          </div>

          <div className="flex items-center justify-between gap-4 p-3.5 rounded-xl bg-[#112218] border border-white/10">
            <div>
              <div className="text-sm font-semibold text-amber-50">
                On-Screen Touch Buttons
              </div>
              <div className="text-xs text-emerald-200/70">
                Show directional tap buttons alongside swipe gestures
              </div>
            </div>
            <button
              type="button"
              onClick={onToggleTouchButtons}
              className={`px-4 py-2 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap ${
                settings.touchButtonsEnabled
                  ? 'bg-amber-400 text-[#140e05]'
                  : 'bg-white/10 text-white/70'
              }`}
            >
              {settings.touchButtonsEnabled ? 'Shown' : 'Hidden'}
            </button>
          </div>

          <div className="p-3.5 rounded-xl bg-[#112218] border border-white/10">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-semibold text-amber-50 flex items-center gap-1.5">
                  <UserCheck className="w-4 h-4 text-emerald-300 shrink-0" />
                  <span>3D Character Model</span>
                </div>
                <div className="text-xs text-emerald-200/75 truncate mt-0.5">
                  {characterName}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".glb,.gltf,.fbx"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploadingModel}
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-[#140e05] text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5" />
                  {uploadingModel ? 'Loading...' : 'Load .GLB / .FBX'}
                </button>
                {isExternalCharacter && (
                  <button
                    type="button"
                    disabled={uploadingModel}
                    onClick={() => {
                      setModelError(null);
                      void onResetCharacter();
                    }}
                    title="Revert to built-in Nathan model"
                    className="px-2.5 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-amber-100 text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    Reset
                  </button>
                )}
              </div>
            </div>
            <div className="text-[11px] text-emerald-200/60 mt-2">
              Load your Nathan .glb, .gltf, or .fbx file here (or drop it onto the game window).
            </div>
            {modelError && (
              <div className="mt-2 text-xs text-red-300 bg-red-950/50 border border-red-500/30 rounded-lg px-2.5 py-1.5">
                {modelError}
              </div>
            )}
          </div>

          <div className="p-3.5 rounded-xl bg-[#112218] border border-white/10">
            <div className="flex items-center justify-between text-xs text-emerald-200/80 mb-3">
              <span>Runs Played: {records.runsPlayed}</span>
              <span>Best Distance: {records.bestDistance}m</span>
            </div>
            {!confirmClear ? (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="w-full py-2 px-3 rounded-lg bg-red-950/60 hover:bg-red-900/60 border border-red-500/30 text-red-200 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Reset Saved Records
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onResetRecords();
                    setConfirmClear(false);
                  }}
                  className="flex-1 py-2 px-3 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-bold cursor-pointer"
                >
                  Confirm Reset
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="py-2 px-3 rounded-lg bg-white/10 text-white text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
});

interface InstructionsModalProps {
  onClose: () => void;
}

export const InstructionsModal: React.FC<InstructionsModalProps> = React.memo(({
  onClose,
}) => (
  <div className="fixed inset-0 z-20 bg-black/70 flex items-center justify-center p-4">
    <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto touch-pan-y bg-[#0b1710] border border-amber-500/35 rounded-2xl p-6 shadow-2xl">
      <div className="flex items-center justify-between gap-4">
        <h2 className="font-display text-2xl font-black text-amber-100">
          How to Play
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close instructions"
          className="w-10 h-10 rounded-xl bg-[#13261b] hover:bg-[#193324] text-amber-100 flex items-center justify-center cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="mt-4 space-y-4 text-sm text-emerald-100/90">
        <div className="p-3.5 rounded-xl bg-[#112218] border border-white/10">
          <h3 className="font-bold text-amber-200 mb-2">Controls & Corners</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
            <div>
              <strong className="text-white">Desktop:</strong>
              <ul className="mt-1 space-y-1 text-emerald-100/80">
                <li>A / D or Left / Right: Steer & Turn Corners</li>
                <li>W / Up / Space: Jump traps & bridge gaps</li>
                <li>S / Down: Slide under branches & gates</li>
                <li>Esc: Pause run</li>
              </ul>
            </div>
            <div>
              <strong className="text-white">Mobile & Touch:</strong>
              <ul className="mt-1 space-y-1 text-emerald-100/80">
                <li>Swipe Left / Right: Steer & Turn Corners</li>
                <li>Swipe Up: Jump</li>
                <li>Swipe Down: Slide</li>
                <li>Optional touch pad in Settings</li>
              </ul>
            </div>
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-[#112218] border border-white/10">
          <h3 className="font-bold text-amber-200 mb-2">Temple Relics & Power-Ups</h3>
          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="flex items-start gap-2">
              <Magnet className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              <div>
                <strong className="text-white">Coin Magnet</strong>
                <p className="text-emerald-100/75">Pulls nearby gold coins automatically.</p>
              </div>
            </div>
            <div className="flex items-start gap-2">
              <Shield className="w-4 h-4 text-cyan-300 shrink-0 mt-0.5" />
              <div>
                <strong className="text-white">Guardian Shield</strong>
                <p className="text-emerald-100/75">Absorbs one collision or chasm fall.</p>
              </div>
            </div>
            <div className="flex items-start gap-2">
              <Zap className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
              <div>
                <strong className="text-white">Solar Boost</strong>
                <p className="text-emerald-100/75">High-speed surge that smashes traps.</p>
              </div>
            </div>
            <div className="flex items-start gap-2">
              <Sparkles className="w-4 h-4 text-purple-300 shrink-0 mt-0.5" />
              <div>
                <strong className="text-white">2x Multiplier</strong>
                <p className="text-emerald-100/75">Doubles distance and coin points.</p>
              </div>
            </div>
            <div className="flex items-start gap-2 col-span-2">
              <Coins className="w-4 h-4 text-yellow-300 shrink-0 mt-0.5" />
              <div>
                <strong className="text-white">2x Coin Idol & Rare Gems</strong>
                <p className="text-emerald-100/75">
                  Doubles coin pickups temporarily; glowing Emerald & Ruby gems grant +100 score.
                </p>
              </div>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full py-3 rounded-xl bg-gradient-to-b from-amber-400 to-amber-600 text-[#140e05] font-bold text-sm cursor-pointer"
        >
          Got It
        </button>
      </div>
    </div>
  </div>
));
