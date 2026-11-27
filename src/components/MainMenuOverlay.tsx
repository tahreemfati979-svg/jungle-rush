import React from 'react';
import { BookOpen, Play, Settings, Volume2, VolumeX } from 'lucide-react';
import { SavedRecords } from '../game/types';
import { GoldCoinSvg, JungleRushLogo } from './JungleIcons';

interface MainMenuOverlayProps {
  records: SavedRecords;
  soundEnabled: boolean;
  onPlay: () => void;
  onOpenSettings: () => void;
  onOpenInstructions: () => void;
  onToggleSound: () => void;
}

export const MainMenuOverlay: React.FC<MainMenuOverlayProps> = React.memo(({
  records,
  soundEnabled,
  onPlay,
  onOpenSettings,
  onOpenInstructions,
  onToggleSound,
}) => {
  return (
    <div className="fixed inset-0 z-10 flex flex-col justify-between p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-6 pointer-events-none">
      {/* Top Utility Row */}
      <div className="flex items-center justify-between gap-4">
        <div className="bg-[#08120c]/85 border border-white/10 rounded-xl px-3.5 py-2 flex items-center gap-3 text-xs sm:text-sm pointer-events-auto">
          <span className="text-emerald-200/80">
            Best{' '}
            <strong className="text-amber-200 font-mono-num ml-1">
              {records.bestScore.toLocaleString()}
            </strong>
          </span>
          <span aria-hidden="true" className="text-white/25">
            ·
          </span>
          <span className="inline-flex items-center gap-1.5 text-amber-300 font-mono-num font-bold">
            <GoldCoinSvg className="w-4 h-4 shrink-0" />
            {records.totalCoins.toLocaleString()}
          </span>
        </div>

        <button
          type="button"
          onClick={onToggleSound}
          aria-label={soundEnabled ? 'Mute sound' : 'Unmute sound'}
          className="pointer-events-auto w-11 h-11 rounded-xl bg-[#08120c]/85 border border-white/15 hover:border-amber-400/50 text-amber-100 flex items-center justify-center transition-colors cursor-pointer"
        >
          {soundEnabled ? (
            <Volume2 className="w-5 h-5" />
          ) : (
            <VolumeX className="w-5 h-5 text-white/50" />
          )}
        </button>
      </div>

      {/* Center-Top Title & Action Stack (leaves adventurer visible in lower-center) */}
      <div className="flex flex-col items-center justify-center gap-6 my-auto pb-8">
        <JungleRushLogo />

        <div className="flex flex-col items-center gap-3 w-full max-w-xs pointer-events-auto">
          <button
            type="button"
            onClick={onPlay}
            className="w-full py-3.5 px-8 rounded-xl bg-gradient-to-b from-amber-400 to-amber-600 hover:from-amber-300 hover:to-amber-500 active:scale-[0.98] text-[#140e05] font-display font-black text-xl tracking-wider shadow-[0_8px_24px_rgba(245,158,11,0.35)] border border-amber-200/60 flex items-center justify-center gap-2.5 transition-all cursor-pointer whitespace-nowrap"
          >
            <Play className="w-5 h-5 fill-current" />
            PLAY RUN
          </button>

          <div className="grid grid-cols-2 gap-2.5 w-full">
            <button
              type="button"
              onClick={onOpenInstructions}
              className="py-2.5 px-4 rounded-xl bg-[#0b1810]/90 hover:bg-[#12261a] border border-white/15 hover:border-amber-400/40 text-amber-50 text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              <BookOpen className="w-4 h-4 text-emerald-300 shrink-0" />
              How to Play
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              className="py-2.5 px-4 rounded-xl bg-[#0b1810]/90 hover:bg-[#12261a] border border-white/15 hover:border-amber-400/40 text-amber-50 text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Settings className="w-4 h-4 text-amber-300 shrink-0" />
              Settings
            </button>
          </div>
        </div>
      </div>

      {/* Bottom Control Hint */}
      <div className="flex justify-center">
        <div className="bg-[#08120c]/80 border border-white/10 rounded-lg px-4 py-1.5 text-[11px] sm:text-xs text-emerald-100/80 text-center">
          <span className="hidden sm:inline">
            ← → / A D Move · ↑ / W / Space Jump · ↓ / S Slide · Esc Pause
          </span>
          <span className="sm:hidden">
            Swipe Left / Right to Steer · Swipe Up to Jump · Swipe Down to Slide
          </span>
        </div>
      </div>
    </div>
  );
});
