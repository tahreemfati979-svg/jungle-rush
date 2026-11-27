export type GameStatus = 'menu' | 'playing' | 'paused' | 'gameover';

export type PowerUpType =
  | 'magnet'
  | 'shield'
  | 'boost'
  | 'multiplier'
  | 'coin_bonus';

export type BiomeType =
  | 'temple_courtyard'
  | 'canopy_bridge'
  | 'sunken_sanctuary'
  | 'torch_catacomb';

export interface ActivePowerUp {
  type: PowerUpType;
  remaining: number;
  duration: number;
}

export interface GameSettings {
  soundEnabled: boolean;
  musicEnabled: boolean;
  touchButtonsEnabled: boolean;
}

export interface SavedRecords {
  bestScore: number;
  bestDistance: number;
  totalCoins: number;
  totalGems: number;
  runsPlayed: number;
}

export interface MilestoneBanner {
  id: number;
  title: string;
  subtitle: string;
  accent: 'gold' | 'emerald' | 'amber' | 'cyan';
}

export interface HudSnapshot {
  status: GameStatus;
  score: number;
  distance: number;
  coins: number;
  gems: number;
  speed: number;
  biome: BiomeType;
  biomeLabel: string;
  activePowerUps: ActivePowerUp[];
  multiplier: number;
  coinMultiplier: number;
  hasShield: boolean;
  monsterDanger: number; // 0 (far) to 1 (right behind player)
  pendingTurn: 'left' | 'right' | null;
  isNewBest: boolean;
  deathReason: string;
  milestone: MilestoneBanner | null;
}

export const BIOME_LABELS: Record<BiomeType, string> = {
  temple_courtyard: 'Sunlit Temple Courtyard',
  canopy_bridge: 'Emerald Canopy Bridge',
  sunken_sanctuary: 'Sunken River Sanctuary',
  torch_catacomb: 'Ancient Torch Ruins',
};

export const POWERUP_INFO: Record<
  PowerUpType,
  { label: string; shortLabel: string; duration: number; color: string }
> = {
  magnet: {
    label: 'Coin Magnet',
    shortLabel: 'MAGNET',
    duration: 10,
    color: '#ef4444',
  },
  shield: {
    label: 'Guardian Shield',
    shortLabel: 'SHIELD',
    duration: 18,
    color: '#22d3ee',
  },
  boost: {
    label: 'Solar Rush Boost',
    shortLabel: 'BOOST',
    duration: 5.5,
    color: '#f59e0b',
  },
  multiplier: {
    label: '2x Score Relic',
    shortLabel: '2X SCORE',
    duration: 12,
    color: '#a855f7',
  },
  coin_bonus: {
    label: '2x Coin Idol',
    shortLabel: '2X COINS',
    duration: 12,
    color: '#facc15',
  },
};
