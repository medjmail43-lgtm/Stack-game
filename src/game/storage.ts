import { BLOCK_SKINS, SkinId } from './themes';

export type QualityMode = 'auto' | 'high' | 'performance';

export interface GameSettings {
  sfxEnabled: boolean;
  musicEnabled: boolean;
  hapticsEnabled: boolean;
  quality: QualityMode;
}

export interface LeaderboardEntry {
  score: number;
  maxCombo: number;
  perfects: number;
  height: number;
  date: string;
}

export interface SaveData {
  bestScore: number;
  totalStacks: number;
  totalPerfects: number;
  gamesPlayed: number;
  selectedSkin: SkinId;
  unlockedSkins: SkinId[];
  settings: GameSettings;
  leaderboard: LeaderboardEntry[];
  dailyStreak: number;
  dailyClaims: number;
  lastClaimDate: string | null;
  stars: number;
}

const STORAGE_KEY = 'perfect_stack_sky_neon_v1';

export const DEFAULT_SAVE: SaveData = {
  bestScore: 0,
  totalStacks: 0,
  totalPerfects: 0,
  gamesPlayed: 0,
  selectedSkin: 'neon_core',
  unlockedSkins: ['neon_core'],
  settings: {
    sfxEnabled: true,
    musicEnabled: true,
    hapticsEnabled: true,
    quality: 'auto',
  },
  leaderboard: [],
  dailyStreak: 0,
  dailyClaims: 0,
  lastClaimDate: null,
  stars: 0,
};

function getTodayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate(),
  ).padStart(2, '0')}`;
}

function getYesterdayKey(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate(),
  ).padStart(2, '0')}`;
}

export function loadSaveData(): SaveData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_SAVE);
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const merged: SaveData = {
      ...DEFAULT_SAVE,
      ...parsed,
      settings: {
        ...DEFAULT_SAVE.settings,
        ...(parsed.settings ?? {}),
      },
      unlockedSkins: Array.isArray(parsed.unlockedSkins)
        ? Array.from(new Set<SkinId>(['neon_core', ...parsed.unlockedSkins]))
        : ['neon_core'],
      leaderboard: Array.isArray(parsed.leaderboard)
        ? parsed.leaderboard.slice(0, 10)
        : [],
    };
    return syncUnlockedSkins(merged);
  } catch {
    return structuredClone(DEFAULT_SAVE);
  }
}

export function saveSaveData(data: SaveData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore quota errors in restricted WebViews
  }
}

export function syncUnlockedSkins(data: SaveData): SaveData {
  const unlocked = new Set<SkinId>(data.unlockedSkins);
  unlocked.add('neon_core');

  for (const skin of BLOCK_SKINS) {
    if (skin.unlockType === 'default') unlocked.add(skin.id);
    if (skin.unlockType === 'best_score' && data.bestScore >= skin.unlockValue) {
      unlocked.add(skin.id);
    }
    if (skin.unlockType === 'total_perfects' && data.totalPerfects >= skin.unlockValue) {
      unlocked.add(skin.id);
    }
    if (skin.unlockType === 'daily_claims' && data.dailyClaims >= skin.unlockValue) {
      unlocked.add(skin.id);
    }
    if (skin.unlockType === 'total_stacks' && data.totalStacks >= skin.unlockValue) {
      unlocked.add(skin.id);
    }
  }

  return {
    ...data,
    unlockedSkins: Array.from(unlocked),
  };
}

export function recordRun(
  data: SaveData,
  run: { score: number; maxCombo: number; perfects: number; height: number },
): { updated: SaveData; isNewBest: boolean; newlyUnlocked: SkinId[] } {
  const prevUnlocked = new Set(data.unlockedSkins);
  const isNewBest = run.score > data.bestScore;
  const entry: LeaderboardEntry = {
    score: run.score,
    maxCombo: run.maxCombo,
    perfects: run.perfects,
    height: run.height,
    date: new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
  };

  const leaderboard = [...data.leaderboard, entry]
    .filter((e) => e.score > 0)
    .sort((a, b) => b.score - a.score || b.perfects - a.perfects)
    .slice(0, 10);

  const rawUpdated: SaveData = {
    ...data,
    bestScore: Math.max(data.bestScore, run.score),
    totalStacks: data.totalStacks + run.height,
    totalPerfects: data.totalPerfects + run.perfects,
    gamesPlayed: data.gamesPlayed + 1,
    stars: data.stars + Math.max(1, Math.floor(run.score / 5)),
    leaderboard,
  };

  const updated = syncUnlockedSkins(rawUpdated);
  const newlyUnlocked = updated.unlockedSkins.filter((id) => !prevUnlocked.has(id));
  saveSaveData(updated);
  return { updated, isNewBest, newlyUnlocked };
}

export const DAILY_REWARDS = [
  { day: 1, stars: 15, label: '15 Stars' },
  { day: 2, stars: 25, label: '25 Stars' },
  { day: 3, stars: 40, label: '40 Stars' },
  { day: 4, stars: 55, label: '55 Stars' },
  { day: 5, stars: 75, label: '75 Stars' },
  { day: 6, stars: 100, label: '100 Stars' },
  { day: 7, stars: 150, label: '150 Stars' },
];

export function canClaimDaily(data: SaveData): boolean {
  return data.lastClaimDate !== getTodayKey();
}

export function getNextDailyDay(data: SaveData): number {
  const today = getTodayKey();
  const yesterday = getYesterdayKey();
  if (data.lastClaimDate === today) {
    return ((Math.max(1, data.dailyStreak) - 1) % 7) + 1;
  }
  if (data.lastClaimDate === yesterday) {
    return (data.dailyStreak % 7) + 1;
  }
  return 1;
}

export function claimDailyReward(data: SaveData): {
  updated: SaveData;
  rewardStars: number;
  streakDay: number;
  newlyUnlocked: SkinId[];
} | null {
  if (!canClaimDaily(data)) return null;
  const prevUnlocked = new Set(data.unlockedSkins);
  const today = getTodayKey();
  const yesterday = getYesterdayKey();
  const nextStreak = data.lastClaimDate === yesterday ? data.dailyStreak + 1 : 1;
  const streakDay = ((nextStreak - 1) % 7) + 1;
  const reward = DAILY_REWARDS[streakDay - 1];

  const updated = syncUnlockedSkins({
    ...data,
    dailyStreak: nextStreak,
    dailyClaims: data.dailyClaims + 1,
    lastClaimDate: today,
    stars: data.stars + reward.stars,
  });

  const newlyUnlocked = updated.unlockedSkins.filter((id) => !prevUnlocked.has(id));
  saveSaveData(updated);
  return { updated, rewardStars: reward.stars, streakDay, newlyUnlocked };
}

export function resetSaveData(): SaveData {
  const fresh = structuredClone(DEFAULT_SAVE);
  saveSaveData(fresh);
  return fresh;
}
