import { GameSettings, SavedRecords } from './types';

const RECORDS_KEY = 'jungle_rush_records_v1';
const SETTINGS_KEY = 'jungle_rush_settings_v1';

const DEFAULT_RECORDS: SavedRecords = {
  bestScore: 0,
  bestDistance: 0,
  totalCoins: 0,
  totalGems: 0,
  runsPlayed: 0,
};

function detectTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    'ontouchstart' in window ||
    (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0)
  );
}

const DEFAULT_SETTINGS: GameSettings = {
  soundEnabled: true,
  musicEnabled: true,
  touchButtonsEnabled: detectTouchDevice(),
};

function safeNonNegInt(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? Math.floor(value)
    : fallback;
}

export function loadRecords(): SavedRecords {
  try {
    const raw = localStorage.getItem(RECORDS_KEY);
    if (!raw) return { ...DEFAULT_RECORDS };
    const parsed = JSON.parse(raw) as Partial<SavedRecords>;
    return {
      bestScore: safeNonNegInt(parsed.bestScore, 0),
      bestDistance: safeNonNegInt(parsed.bestDistance, 0),
      totalCoins: safeNonNegInt(parsed.totalCoins, 0),
      totalGems: safeNonNegInt(parsed.totalGems, 0),
      runsPlayed: safeNonNegInt(parsed.runsPlayed, 0),
    };
  } catch {
    return { ...DEFAULT_RECORDS };
  }
}

export function saveRunResult(
  score: number,
  distance: number,
  coins: number,
  gems = 0
): { records: SavedRecords; isNewBest: boolean } {
  const prev = loadRecords();
  const cleanScore = safeNonNegInt(score, 0);
  const cleanDistance = safeNonNegInt(distance, 0);
  const cleanCoins = safeNonNegInt(coins, 0);
  const cleanGems = safeNonNegInt(gems, 0);
  const isNewBest = cleanScore > prev.bestScore && cleanScore > 0;
  const next: SavedRecords = {
    bestScore: Math.max(prev.bestScore, cleanScore),
    bestDistance: Math.max(prev.bestDistance, cleanDistance),
    totalCoins: prev.totalCoins + cleanCoins,
    totalGems: prev.totalGems + cleanGems,
    runsPlayed: prev.runsPlayed + 1,
  };
  try {
    localStorage.setItem(RECORDS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return { records: next, isNewBest };
}

export function clearRecords(): SavedRecords {
  const fresh = { ...DEFAULT_RECORDS };
  try {
    localStorage.setItem(RECORDS_KEY, JSON.stringify(fresh));
  } catch {
    // Ignore
  }
  return fresh;
}

export function loadSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    return {
      soundEnabled:
        typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : true,
      musicEnabled:
        typeof parsed.musicEnabled === 'boolean' ? parsed.musicEnabled : true,
      touchButtonsEnabled:
        typeof parsed.touchButtonsEnabled === 'boolean'
          ? parsed.touchButtonsEnabled
          : detectTouchDevice(),
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: GameSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore
  }
}
