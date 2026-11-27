import React from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Coins,
  Gem,
  Magnet,
  Pause,
  Shield,
  Sparkles,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { HudSnapshot, POWERUP_INFO, PowerUpType } from '../game/types';
import { GoldCoinSvg } from './JungleIcons';

interface GameplayHudProps {
  hud: HudSnapshot;
  soundEnabled: boolean;
  touchButtonsEnabled: boolean;
  onToggleSound: () => void;
  onPause: () => void;
  onMoveLeft: () => void;
  onMoveRight: () => void;
  onJump: () => void;
  onSlide: () => void;
}

function renderPowerUpIcon(type: PowerUpType) {
  switch (type) {
    case 'magnet':
      return <Magnet className="w-4 h-4 text-red-400 shrink-0" />;
    case 'shield':
      return <Shield className="w-4 h-4 text-cyan-300 shrink-0" />;
    case 'boost':
      return <Zap className="w-4 h-4 text-amber-300 shrink-0" />;
    case 'multiplier':
      return <Sparkles className="w-4 h-4 text-purple-300 shrink-0" />;
    case 'coin_bonus':
      return <Coins className="w-4 h-4 text-yellow-300 shrink-0" />;
  }
}

export const GameplayHud: React.FC<GameplayHudProps> = React.memo(({
  hud,
  soundEnabled,
  touchButtonsEnabled,
  onToggleSound,
  onPause,
  onMoveLeft,
  onMoveRight,
  onJump,
  onSlide,
}) => {
  const milestoneColor =
    hud.milestone?.accent === 'cyan'
      ? 'border-cyan-400/50 text-cyan-100'
      : hud.milestone?.accent === 'emerald'
        ? 'border-emerald-400/50 text-emerald-100'
        : 'border-amber-400/60 text-amber-100';

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-3 sm:p-5">
      {/* Top Bar */}
      <div className="flex items-start justify-between gap-3">
        {/* Top-Left Score / Distance / Coins / Gems Cluster */}
        <div className="bg-[#08120c]/88 border border-amber-500/25 rounded-xl px-3.5 py-2.5 shadow-lg min-w-[180px] sm:min-w-[225px]">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-[11px] uppercase tracking-wider text-emerald-300/80 font-semibold">
              Score
            </span>
            <div className="flex items-center gap-2 font-mono-num text-xs font-bold">
              {hud.multiplier > 1 && (
                <span className="text-purple-300">{hud.multiplier}X PTS</span>
              )}
              {hud.coinMultiplier > 1 && (
                <span className="text-yellow-300">{hud.coinMultiplier}X COIN</span>
              )}
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-bold text-amber-50 font-mono-num leading-tight">
            {hud.score.toLocaleString()}
          </div>

          <div className="mt-1.5 pt-1.5 border-t border-white/10 flex items-center gap-2.5 text-xs sm:text-sm text-emerald-100/90 font-mono-num">
            <span>{hud.distance.toLocaleString()}m</span>
            <span aria-hidden="true" className="text-white/30">
              ·
            </span>
            <span className="inline-flex items-center gap-1 text-amber-300 font-bold">
              <GoldCoinSvg className="w-4 h-4 shrink-0" />
              {hud.coins.toLocaleString()}
            </span>
            {hud.gems > 0 && (
              <>
                <span aria-hidden="true" className="text-white/30">
                  ·
                </span>
                <span className="inline-flex items-center gap-1 text-emerald-300 font-bold">
                  <Gem className="w-3.5 h-3.5 shrink-0" />
                  {hud.gems}
                </span>
              </>
            )}
          </div>
          <div className="mt-1 text-[11px] text-emerald-300/75 truncate max-w-[205px]">
            {hud.biomeLabel}
          </div>
        </div>

        {/* Top-Center Active Power-ups, Turn Cue & Milestones */}
        <div className="hidden md:flex flex-col items-center gap-2 max-w-sm">
          {hud.activePowerUps.length > 0 && (
            <div className="flex flex-wrap items-center justify-center gap-2">
              {hud.activePowerUps.map((p) => {
                const info = POWERUP_INFO[p.type];
                const pct = Math.max(
                  0,
                  Math.min(100, (p.remaining / p.duration) * 100)
                );
                return (
                  <div
                    key={p.type}
                    className="bg-[#08120c]/88 border border-white/15 rounded-lg px-2.5 py-1.5 min-w-[116px]"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs font-semibold text-white">
                      <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                        {renderPowerUpIcon(p.type)}
                        {info.shortLabel}
                      </span>
                      <span className="font-mono-num text-[11px] text-white/80">
                        {Math.ceil(p.remaining)}s
                      </span>
                    </div>
                    <div className="mt-1 h-1 w-full bg-white/15 rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full transition-[width] duration-75"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: info.color,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {hud.pendingTurn && (
            <div className="bg-[#1b1206]/92 border border-amber-400/70 rounded-xl px-4 py-2 flex items-center gap-2.5 text-amber-200 shadow-lg">
              {hud.pendingTurn === 'left' ? (
                <ArrowLeft className="w-5 h-5 text-amber-300" />
              ) : (
                <ArrowRight className="w-5 h-5 text-amber-300" />
              )}
              <span className="font-display text-sm font-black tracking-wider uppercase">
                Turn {hud.pendingTurn} Ahead
              </span>
            </div>
          )}

          {hud.monsterDanger > 0.55 && (
            <div className="bg-[#230b09]/92 border border-red-500/60 rounded-lg px-3.5 py-1.5 flex items-center gap-2 text-xs font-bold text-red-200">
              <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
              Temple Guardian Closing In!
            </div>
          )}

          {hud.milestone && (
            <div
              key={hud.milestone.id}
              className={`bg-[#09150e]/92 border ${milestoneColor} rounded-xl px-4 py-2 text-center shadow-lg`}
            >
              <div className="font-display text-sm font-bold tracking-wide">
                {hud.milestone.title}
              </div>
              <div className="text-xs text-white/75">
                {hud.milestone.subtitle}
              </div>
            </div>
          )}
        </div>

        {/* Top-Right Action Buttons */}
        <div
          className="flex items-center gap-2 pointer-events-auto"
          onTouchStart={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleSound();
            }}
            aria-label={soundEnabled ? 'Mute sound' : 'Unmute sound'}
            className="w-11 h-11 rounded-xl bg-[#08120c]/88 border border-white/15 hover:border-amber-400/50 text-amber-100 flex items-center justify-center transition-colors cursor-pointer"
          >
            {soundEnabled ? (
              <Volume2 className="w-5 h-5" />
            ) : (
              <VolumeX className="w-5 h-5 text-white/50" />
            )}
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            aria-label="Pause game"
            className="w-11 h-11 rounded-xl bg-[#08120c]/88 border border-amber-500/30 hover:border-amber-400 text-amber-200 flex items-center justify-center transition-colors cursor-pointer"
          >
            <Pause className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Mobile Compact Power-up, Turn & Milestone Strip */}
      <div className="md:hidden flex flex-col items-center gap-1.5 mt-2 mb-auto pointer-events-none">
        {hud.pendingTurn && (
          <div className="bg-[#1b1206]/92 border border-amber-400/70 rounded-lg px-3 py-1.5 flex items-center gap-2 text-amber-200">
            {hud.pendingTurn === 'left' ? (
              <ArrowLeft className="w-4 h-4 text-amber-300" />
            ) : (
              <ArrowRight className="w-4 h-4 text-amber-300" />
            )}
            <span className="font-display text-xs font-black uppercase">
              Turn {hud.pendingTurn}
            </span>
          </div>
        )}
        {hud.monsterDanger > 0.55 && (
          <div className="bg-[#230b09]/92 border border-red-500/60 rounded-lg px-2.5 py-1 flex items-center gap-1.5 text-[11px] font-bold text-red-200">
            <AlertTriangle className="w-3.5 h-3.5 text-red-400" />
            Guardian Close!
          </div>
        )}
        {hud.activePowerUps.length > 0 && (
          <div className="flex flex-wrap items-center justify-center gap-1.5">
            {hud.activePowerUps.map((p) => {
              const info = POWERUP_INFO[p.type];
              return (
                <div
                  key={p.type}
                  className="bg-[#08120c]/88 border border-white/15 rounded-lg px-2 py-1 flex items-center gap-1.5 text-[11px] font-semibold text-white"
                >
                  {renderPowerUpIcon(p.type)}
                  <span className="font-mono-num">{Math.ceil(p.remaining)}s</span>
                </div>
              );
            })}
          </div>
        )}
        {hud.milestone && (
          <div
            key={hud.milestone.id}
            className={`bg-[#09150e]/92 border ${milestoneColor} rounded-lg px-3 py-1.5 text-center`}
          >
            <div className="font-display text-xs font-bold">
              {hud.milestone.title}
            </div>
            <div className="text-[11px] text-white/75">
              {hud.milestone.subtitle}
            </div>
          </div>
        )}
      </div>

      {/* Optional On-Screen Touch Controls */}
      {touchButtonsEnabled && (
        <div className="flex items-end justify-between gap-4 pb-[max(0.5rem,env(safe-area-inset-bottom))] pointer-events-none">
          <div
            className="flex items-center gap-2.5 pointer-events-auto"
            onTouchStart={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onMoveLeft();
              }}
              aria-label="Move Left"
              className="w-14 h-14 rounded-2xl bg-[#08120c]/82 border border-amber-400/35 active:bg-amber-500/30 text-amber-100 flex items-center justify-center shadow-lg touch-none"
            >
              <ArrowLeft className="w-6 h-6" />
            </button>
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onMoveRight();
              }}
              aria-label="Move Right"
              className="w-14 h-14 rounded-2xl bg-[#08120c]/82 border border-amber-400/35 active:bg-amber-500/30 text-amber-100 flex items-center justify-center shadow-lg touch-none"
            >
              <ArrowRight className="w-6 h-6" />
            </button>
          </div>

          <div
            className="flex items-center gap-2.5 pointer-events-auto"
            onTouchStart={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onSlide();
              }}
              aria-label="Slide"
              className="w-14 h-14 rounded-2xl bg-[#08120c]/82 border border-emerald-400/35 active:bg-emerald-500/30 text-emerald-100 flex items-center justify-center shadow-lg touch-none"
            >
              <ArrowDown className="w-6 h-6" />
            </button>
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onJump();
              }}
              aria-label="Jump"
              className="w-14 h-14 rounded-2xl bg-[#08120c]/82 border border-amber-400/45 active:bg-amber-500/35 text-amber-200 flex items-center justify-center shadow-lg touch-none"
            >
              <ArrowUp className="w-6 h-6" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
});
