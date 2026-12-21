import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  DAILY_REWARDS,
  PowerUpType,
  POWERUP_COSTS,
  getLevelForXP,
  XP_PER_POINT,
  XP_BLITZ_MULTIPLIER,
  XP_DAILY_BONUS,
  DAILY_CHALLENGE_COINS,
  GameMode,
} from '../constants/config';
import { ACHIEVEMENT_DEFINITIONS, AchievementDefinition } from '../constants/achievements';
import {
  getDailyMissions,
  getWeeklyMissions,
  WEEKLY_MISSIONS,
  MissionDefinition,
  MissionTrackingKey,
} from '../constants/missions';
import { THEMES } from '../constants/themes';
import { getTodayKey, getYesterdayKey, getWeekKey } from '../utils/date';
import { scheduleSave, SaveEntry } from './saveScheduler';

interface Achievement {
  id: string;
  name: string;
  description: string;
  unlocked: boolean;
  unlockedAt?: number;
  tier?: 'bronze' | 'silver' | 'gold';
  secret?: boolean;
}

export interface MissionProgress {
  id: string;
  progress: number;
  target: number;
  claimed: boolean;
}

export interface AchievementToastData {
  id: string;
  name: string;
  tier: 'bronze' | 'silver' | 'gold';
}

interface LeaderboardEntry {
  score: number;
  date: string;
  mode: GameMode;
}

// What a single piece placement earned, as computed by the game store
export interface PlacementStats {
  linesCleared: number;
  points: number;
  coinsEarned: number;
  streak: number;
}

// Each mode keeps its own top scores, so high classic scores never push blitz or daily ones out
export const LEADERBOARD_SIZE_PER_MODE = 10;

// Index into DAILY_REWARDS of the current streak day: the reward claimed today if there is one (so the
// popup keeps showing it while it closes), otherwise the next claim, which only goes on with the
// streak if the last claim was yesterday
export function getDailyRewardIndex(lastDailyReward: string | null, dailyStreak: number): number {
  if (lastDailyReward === getTodayKey()) return Math.max(dailyStreak - 1, 0) % DAILY_REWARDS.length;
  if (lastDailyReward === getYesterdayKey()) return dailyStreak % DAILY_REWARDS.length;
  return 0;
}

interface PlayerState {
  // Core stats
  coins: number;
  bestScore: number;
  bestScoreBlitz: number;
  gamesPlayed: number;
  totalLinesCleared: number;
  maxComboLines: number;
  maxStreak: number;
  totalPiecesPlaced: number;
  totalPowerUpsUsed: number;
  totalComboCount: number;
  totalScoreAccumulated: number;
  dailyChallengesCompleted: number;
  lastDailyChallengeReward: string | null;
  zenLinesCleared: number;

  // XP & Level
  xp: number;

  // Daily rewards (7-day streak)
  lastDailyReward: string | null;
  dailyRewardsClaimed: number;
  dailyStreak: number;

  // Missions
  dailyMissionsDate: string | null;
  dailyMissions: MissionProgress[];
  weeklyMissionsWeek: number; // getWeekKey() of the week the weekly missions were drawn for
  weeklyMissions: MissionProgress[];
  missionsCompleted: number;

  // Power-ups
  powerUps: Record<PowerUpType, number>;

  // Achievements
  achievements: Achievement[];
  // Unlocked achievements waiting to be shown, oldest first: the root layout shows them one by one
  achievementToasts: AchievementToastData[];

  // Themes
  ownedThemes: string[];
  activeTheme: string;

  // Tutorial
  hasCompletedTutorial: boolean;

  // Settings
  soundEnabled: boolean;

  // Leaderboard
  leaderboard: LeaderboardEntry[];

  // Meta
  loaded: boolean;

  // Actions
  loadData: () => Promise<void>;
  saveData: () => Promise<void>;
  addCoins: (amount: number) => void;
  spendCoins: (amount: number) => boolean;
  updateBestScore: (score: number, mode?: GameMode) => void;
  incrementGamesPlayed: () => void;
  addLinesCleared: (lines: number) => void;
  addZenLines: (lines: number) => void;
  claimDailyReward: () => boolean;
  canClaimDailyReward: () => boolean;
  getDailyRewardDay: () => number;
  buyPowerUp: (type: PowerUpType) => boolean;
  consumePowerUp: (type: PowerUpType) => boolean;
  updateMaxComboLines: (linesCleared: number) => void;
  updateMaxStreak: (streak: number) => void;
  addXP: (amount: number) => void;
  addScoreXP: (score: number, mode?: GameMode) => void;
  incrementPiecesPlaced: () => void;
  incrementPowerUpsUsed: () => void;
  incrementComboCount: () => void;
  addScoreAccumulated: (score: number) => void;
  hasDailyChallengeRewardToday: () => boolean;
  claimDailyChallengeReward: () => boolean;
  checkAchievements: () => void;
  dismissAchievementToast: () => void;
  refreshMissions: () => void;
  updateMissionProgress: (key: MissionTrackingKey, amount: number) => void;
  claimMission: (missionId: string, type: 'daily' | 'weekly') => boolean;
  buyTheme: (themeId: string) => boolean;
  setActiveTheme: (themeId: string) => void;
  completeTutorial: () => void;
  setSoundEnabled: (enabled: boolean) => void;
  addLeaderboardEntry: (score: number, mode: GameMode) => void;
  // Called by the game store, so rewards are granted once per event and never from a stale render
  recordPlacement: (mode: GameMode, stats: PlacementStats) => void;
  recordGameResult: (mode: GameMode, score: number) => { isNewBest: boolean };
}

const STORAGE_KEY = 'block_puzzle_blast_player';
// Where a save that could not be parsed is kept, so the next save never destroys it
const CORRUPT_SAVE_KEY = 'block_puzzle_blast_player_corrupt';
// Version of the saved format, written with every save. When the format changes, bump it and convert
// older saves in fromSave (saves from before versioning have none).
const SAVE_VERSION = 1;

// Set when the save on disk could not be read: saving now would replace it with defaults
let saveBlocked = false;

// Written with the unfinished games, so a resumed game always matches the coins and stats it earned
function debouncedSave() {
  scheduleSave('player', () => toSaveEntry(usePlayerStore.getState()));
}

// The week number saved before weekly missions were keyed by ISO week and year: weeks started on
// Saturday, and the year was left out
function getLegacyWeekNumber(date: Date = new Date()): number {
  const start = new Date(date.getFullYear(), 0, 1);
  return Math.ceil(((date.getTime() - start.getTime()) / 86400000 + start.getDay() + 1) / 7);
}

// Saves from before versioning hold a bare week number: the missions of the week still under way keep
// their progress (and unclaimed rewards) instead of being redrawn. Drawn for that number, not for
// getWeekKey(), their definitions are looked up by id among all WEEKLY_MISSIONS.
function migrateWeeklyMissionsWeek(save: Record<string, any>): number {
  const week = save.weeklyMissionsWeek ?? 0;
  if (save.version === undefined && week === getLegacyWeekNumber()) return getWeekKey();
  return week;
}

// The player's save, or null while saving is blocked
function toSaveEntry(s: PlayerState): SaveEntry | null {
  if (saveBlocked) return null;
  return [
    STORAGE_KEY,
    JSON.stringify({
      version: SAVE_VERSION,
      coins: s.coins,
      bestScore: s.bestScore,
      bestScoreBlitz: s.bestScoreBlitz,
      gamesPlayed: s.gamesPlayed,
      totalLinesCleared: s.totalLinesCleared,
      maxComboLines: s.maxComboLines,
      maxStreak: s.maxStreak,
      totalPiecesPlaced: s.totalPiecesPlaced,
      totalPowerUpsUsed: s.totalPowerUpsUsed,
      totalComboCount: s.totalComboCount,
      totalScoreAccumulated: s.totalScoreAccumulated,
      dailyChallengesCompleted: s.dailyChallengesCompleted,
      lastDailyChallengeReward: s.lastDailyChallengeReward,
      zenLinesCleared: s.zenLinesCleared,
      xp: s.xp,
      lastDailyReward: s.lastDailyReward,
      dailyRewardsClaimed: s.dailyRewardsClaimed,
      dailyStreak: s.dailyStreak,
      dailyMissionsDate: s.dailyMissionsDate,
      dailyMissions: s.dailyMissions,
      weeklyMissionsWeek: s.weeklyMissionsWeek,
      weeklyMissions: s.weeklyMissions,
      missionsCompleted: s.missionsCompleted,
      powerUps: s.powerUps,
      achievements: s.achievements,
      ownedThemes: s.ownedThemes,
      activeTheme: s.activeTheme,
      hasCompletedTutorial: s.hasCompletedTutorial,
      soundEnabled: s.soundEnabled,
      leaderboard: s.leaderboard,
    }),
  ];
}

function buildAchievements(): Achievement[] {
  return ACHIEVEMENT_DEFINITIONS.map((def: AchievementDefinition) => ({
    id: def.id,
    name: def.name,
    description: def.description,
    unlocked: false,
    tier: def.tier,
    secret: def.secret,
  }));
}

// Reads a parsed save into the store's fields. Throws on a save that is not one, so the caller
// keeps it aside rather than saving defaults over it.
function fromSave(parsed: unknown): Partial<PlayerState> {
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error('Not a player save');
  }
  // Convert saves older than SAVE_VERSION here when the format changes
  const save = parsed as Record<string, any>;

  // Merge saved achievements with current definitions (to add new ones)
  const savedAchievements: Achievement[] = Array.isArray(save.achievements) ? save.achievements : [];
  const mergedAchievements = buildAchievements().map((def) => {
    const saved = savedAchievements.find((a: Achievement) => a.id === def.id);
    return saved ? { ...def, unlocked: saved.unlocked, unlockedAt: saved.unlockedAt } : def;
  });

  return {
    coins: save.coins ?? 0,
    bestScore: save.bestScore ?? 0,
    bestScoreBlitz: save.bestScoreBlitz ?? 0,
    gamesPlayed: save.gamesPlayed ?? 0,
    totalLinesCleared: save.totalLinesCleared ?? 0,
    maxComboLines: save.maxComboLines ?? 0,
    maxStreak: save.maxStreak ?? 0,
    totalPiecesPlaced: save.totalPiecesPlaced ?? 0,
    totalPowerUpsUsed: save.totalPowerUpsUsed ?? 0,
    totalComboCount: save.totalComboCount ?? 0,
    totalScoreAccumulated: save.totalScoreAccumulated ?? 0,
    dailyChallengesCompleted: save.dailyChallengesCompleted ?? 0,
    lastDailyChallengeReward: save.lastDailyChallengeReward ?? null,
    zenLinesCleared: save.zenLinesCleared ?? 0,
    xp: save.xp ?? 0,
    lastDailyReward: save.lastDailyReward ?? null,
    dailyRewardsClaimed: save.dailyRewardsClaimed ?? 0,
    dailyStreak: save.dailyStreak ?? 0,
    dailyMissionsDate: save.dailyMissionsDate ?? null,
    dailyMissions: save.dailyMissions ?? [],
    weeklyMissionsWeek: migrateWeeklyMissionsWeek(save),
    weeklyMissions: save.weeklyMissions ?? [],
    missionsCompleted: save.missionsCompleted ?? 0,
    powerUps: save.powerUps ?? { bomb: 0, clearLine: 0, rotate: 0 },
    achievements: mergedAchievements,
    ownedThemes: save.ownedThemes ?? ['default'],
    activeTheme: save.activeTheme ?? 'default',
    hasCompletedTutorial: save.hasCompletedTutorial ?? false,
    soundEnabled: save.soundEnabled ?? true,
    leaderboard: save.leaderboard ?? [],
  };
}

export const usePlayerStore = create<PlayerState>((set, get) => ({
  coins: 0,
  bestScore: 0,
  bestScoreBlitz: 0,
  gamesPlayed: 0,
  totalLinesCleared: 0,
  maxComboLines: 0,
  maxStreak: 0,
  totalPiecesPlaced: 0,
  totalPowerUpsUsed: 0,
  totalComboCount: 0,
  totalScoreAccumulated: 0,
  dailyChallengesCompleted: 0,
  lastDailyChallengeReward: null,
  zenLinesCleared: 0,
  xp: 0,
  lastDailyReward: null,
  dailyRewardsClaimed: 0,
  dailyStreak: 0,
  dailyMissionsDate: null,
  dailyMissions: [],
  weeklyMissionsWeek: 0,
  weeklyMissions: [],
  missionsCompleted: 0,
  powerUps: { bomb: 0, clearLine: 0, rotate: 0 },
  achievements: buildAchievements(),
  achievementToasts: [],
  ownedThemes: ['default'],
  activeTheme: 'default',
  hasCompletedTutorial: false,
  soundEnabled: true,
  leaderboard: [],
  loaded: false,

  loadData: async () => {
    let data: string | null = null;
    try {
      data = await AsyncStorage.getItem(STORAGE_KEY);
    } catch {
      // Storage could not be read this time: play on defaults, without saving them over the save
      saveBlocked = true;
    }

    if (data) {
      try {
        set(fromSave(JSON.parse(data)));
      } catch {
        // Corrupt save: keep a copy before the next save replaces it, or keep it in place if the
        // copy fails
        try {
          await AsyncStorage.setItem(CORRUPT_SAVE_KEY, data);
        } catch {
          saveBlocked = true;
        }
      }
    }

    set({ loaded: true });
    get().refreshMissions();
  },

  saveData: async () => {
    const entry = toSaveEntry(get());
    if (!entry) return;
    try {
      await AsyncStorage.setItem(...entry);
    } catch {
      // Silent fail
    }
  },

  addCoins: (amount) => {
    set((state) => ({ coins: state.coins + amount }));
    get().checkAchievements();
  },

  spendCoins: (amount) => {
    const { coins } = get();
    if (coins < amount) return false;
    set({ coins: coins - amount });
    debouncedSave();
    return true;
  },

  updateBestScore: (score, mode = 'classic') => {
    const state = get();
    if (mode === 'blitz') {
      if (score > state.bestScoreBlitz) {
        set({ bestScoreBlitz: score });
      }
    } else {
      if (score > state.bestScore) {
        set({ bestScore: score });
      }
    }
    get().checkAchievements();
  },

  incrementGamesPlayed: () => {
    set((state) => ({ gamesPlayed: state.gamesPlayed + 1 }));
    get().updateMissionProgress('gamesPlayed', 1);
    get().checkAchievements();
  },

  addLinesCleared: (lines) => {
    set((state) => ({ totalLinesCleared: state.totalLinesCleared + lines }));
    get().updateMissionProgress('linesCleared', lines);
    get().checkAchievements();
  },

  addZenLines: (lines) => {
    set((state) => ({ zenLinesCleared: state.zenLinesCleared + lines }));
    // Also saves: nothing else saves during a zen session
    get().checkAchievements();
  },

  canClaimDailyReward: () => {
    const { lastDailyReward } = get();
    if (!lastDailyReward) return true;
    return lastDailyReward !== getTodayKey();
  },

  getDailyRewardDay: () => {
    const { lastDailyReward, dailyStreak } = get();
    return getDailyRewardIndex(lastDailyReward, dailyStreak) + 1;
  },

  claimDailyReward: () => {
    if (!get().canClaimDailyReward()) return false;
    const state = get();
    const today = getTodayKey();

    // The streak goes on if the last claim was yesterday, otherwise it starts over at day 1
    const streakContinues = state.lastDailyReward === getYesterdayKey();
    const newStreak = streakContinues ? state.dailyStreak + 1 : 1;
    const reward = DAILY_REWARDS[getDailyRewardIndex(state.lastDailyReward, state.dailyStreak)];

    const updates: Partial<PlayerState> = {
      coins: state.coins + reward.coins,
      lastDailyReward: today,
      dailyRewardsClaimed: state.dailyRewardsClaimed + 1,
      dailyStreak: newStreak,
    };

    // Grant power-up if applicable
    if (reward.powerUp) {
      updates.powerUps = {
        ...state.powerUps,
        [reward.powerUp]: state.powerUps[reward.powerUp] + 1,
      };
    }

    set(updates as any);
    get().checkAchievements();
    debouncedSave();
    return true;
  },

  buyPowerUp: (type) => {
    const cost = POWERUP_COSTS[type];
    if (!get().spendCoins(cost)) return false;
    set((state) => ({
      powerUps: { ...state.powerUps, [type]: state.powerUps[type] + 1 },
    }));
    debouncedSave();
    return true;
  },

  consumePowerUp: (type) => {
    const { powerUps } = get();
    if (powerUps[type] <= 0) return false;
    set((state) => ({
      powerUps: { ...state.powerUps, [type]: state.powerUps[type] - 1 },
    }));
    get().incrementPowerUpsUsed();
    debouncedSave();
    return true;
  },

  updateMaxComboLines: (linesCleared) => {
    const { maxComboLines } = get();
    if (linesCleared > maxComboLines) {
      set({ maxComboLines: linesCleared });
      get().checkAchievements();
    }
  },

  updateMaxStreak: (streak) => {
    const { maxStreak } = get();
    if (streak > maxStreak) {
      set({ maxStreak: streak });
      get().checkAchievements();
    }
  },

  addXP: (amount) => {
    const oldXP = get().xp;
    const oldLevel = getLevelForXP(oldXP).level;
    const newXP = oldXP + amount;
    const newLevel = getLevelForXP(newXP).level;
    set({ xp: newXP });
    // Level-up check is handled by the game screen reading from the store
    if (newLevel > oldLevel) {
      get().checkAchievements();
    }
    debouncedSave();
  },

  addScoreXP: (score, mode = 'classic') => {
    const multiplier = mode === 'blitz' ? XP_BLITZ_MULTIPLIER : 1;
    const xpAmount = Math.floor(score * XP_PER_POINT * multiplier);
    if (xpAmount > 0) {
      get().addXP(xpAmount);
    }
  },

  incrementPiecesPlaced: () => {
    set((state) => ({ totalPiecesPlaced: state.totalPiecesPlaced + 1 }));
    get().updateMissionProgress('piecesPlaced', 1);
  },

  incrementPowerUpsUsed: () => {
    set((state) => ({ totalPowerUpsUsed: state.totalPowerUpsUsed + 1 }));
    get().updateMissionProgress('powerUpsUsed', 1);
    get().checkAchievements();
  },

  incrementComboCount: () => {
    set((state) => ({ totalComboCount: state.totalComboCount + 1 }));
    get().updateMissionProgress('comboCount', 1);
  },

  addScoreAccumulated: (score) => {
    set((state) => ({ totalScoreAccumulated: state.totalScoreAccumulated + score }));
    get().updateMissionProgress('scoreAccumulated', score);
  },

  hasDailyChallengeRewardToday: () => {
    return get().lastDailyChallengeReward === getTodayKey();
  },

  // The daily challenge can be replayed, but only the first success of the day is rewarded
  claimDailyChallengeReward: () => {
    if (get().hasDailyChallengeRewardToday()) return false;
    set((state) => ({
      dailyChallengesCompleted: state.dailyChallengesCompleted + 1,
      lastDailyChallengeReward: getTodayKey(),
      coins: state.coins + DAILY_CHALLENGE_COINS,
    }));
    get().addXP(XP_DAILY_BONUS);
    get().checkAchievements();
    return true;
  },

  checkAchievements: () => {
    const state = get();
    const achievements = [...state.achievements];
    const unlocked: AchievementToastData[] = [];

    const unlock = (id: string) => {
      const idx = achievements.findIndex((x) => x.id === id);
      if (idx !== -1 && !achievements[idx].unlocked) {
        achievements[idx] = { ...achievements[idx], unlocked: true, unlockedAt: Date.now() };
        unlocked.push({ id, name: achievements[idx].name, tier: achievements[idx].tier || 'bronze' });
      }
    };

    const lvl = getLevelForXP(state.xp).level;

    // Score
    if (state.gamesPlayed >= 1) unlock('first_game');
    if (state.bestScore >= 1000) unlock('score_1000');
    if (state.bestScore >= 5000) unlock('score_5000');
    if (state.bestScore >= 10000) unlock('score_10000');
    if (state.bestScore >= 25000) unlock('score_25000');

    // Combos
    if (state.maxComboLines >= 2) unlock('first_combo');
    if (state.maxComboLines >= 3) unlock('triple_combo');
    if (state.maxComboLines >= 4) unlock('quad_combo');
    if (state.maxComboLines >= 5) unlock('insane_combo');

    // Lines
    if (state.totalLinesCleared >= 50) unlock('lines_50');
    if (state.totalLinesCleared >= 200) unlock('lines_200');
    if (state.totalLinesCleared >= 500) unlock('lines_500');
    if (state.totalLinesCleared >= 1000) unlock('lines_1000');

    // Games
    if (state.gamesPlayed >= 10) unlock('games_10');
    if (state.gamesPlayed >= 50) unlock('games_50');
    if (state.gamesPlayed >= 100) unlock('games_100');
    if (state.gamesPlayed >= 500) unlock('games_500');

    // Coins
    if (state.coins >= 500) unlock('coins_500');
    if (state.coins >= 2000) unlock('coins_2000');
    if (state.coins >= 5000) unlock('coins_5000');

    // Daily
    if (state.dailyRewardsClaimed >= 3) unlock('daily_3');
    if (state.dailyStreak >= 7) unlock('daily_7');
    if (state.dailyRewardsClaimed >= 30) unlock('daily_30');

    // Streaks
    if (state.maxStreak >= 3) unlock('streak_3');
    if (state.maxStreak >= 5) unlock('streak_5');
    if (state.maxStreak >= 10) unlock('streak_10');

    // Levels
    if (lvl >= 5) unlock('level_5');
    if (lvl >= 10) unlock('level_10');
    if (lvl >= 25) unlock('level_25');
    if (lvl >= 50) unlock('level_50');

    // Blitz
    if (state.bestScoreBlitz >= 1000) unlock('blitz_1000');
    if (state.bestScoreBlitz >= 3000) unlock('blitz_3000');

    // Zen
    if (state.zenLinesCleared >= 100) unlock('zen_100_lines');

    // Daily challenges
    if (state.dailyChallengesCompleted >= 1) unlock('daily_complete');
    if (state.dailyChallengesCompleted >= 10) unlock('daily_10');

    // Power-ups
    if (state.totalPowerUpsUsed >= 1) unlock('powerup_first');
    if (state.totalPowerUpsUsed >= 10) unlock('powerup_10');

    // Themes
    if (state.ownedThemes.length >= 2) unlock('theme_first');
    if (state.ownedThemes.length >= THEMES.length) unlock('theme_all');

    // Missions
    if (state.missionsCompleted >= 1) unlock('mission_first');
    if (state.missionsCompleted >= 10) unlock('mission_10');

    if (unlocked.length > 0) {
      set({ achievements, achievementToasts: [...state.achievementToasts, ...unlocked] });
    }
    debouncedSave();
  },

  dismissAchievementToast: () => {
    set((state) => ({ achievementToasts: state.achievementToasts.slice(1) }));
  },

  refreshMissions: () => {
    const state = get();
    const today = getTodayKey();
    const week = getWeekKey();

    const updates: Partial<PlayerState> = {};

    // Refresh daily missions if new day
    if (state.dailyMissionsDate !== today) {
      const dailyDefs = getDailyMissions(today);
      updates.dailyMissionsDate = today;
      updates.dailyMissions = dailyDefs.map((d: MissionDefinition) => ({
        id: d.id,
        progress: 0,
        target: d.target,
        claimed: false,
      }));
    }

    // Refresh weekly missions if new week
    if (state.weeklyMissionsWeek !== week) {
      const weeklyDefs = getWeeklyMissions(week);
      updates.weeklyMissionsWeek = week;
      updates.weeklyMissions = weeklyDefs.map((d: MissionDefinition) => ({
        id: d.id,
        progress: 0,
        target: d.target,
        claimed: false,
      }));
    }

    if (Object.keys(updates).length > 0) {
      set(updates as any);
      debouncedSave();
    }
  },

  updateMissionProgress: (key, amount) => {
    // The app can stay in memory past midnight: progress must go to the current day's missions
    get().refreshMissions();
    const state = get();
    const allDaily = [...(getDailyMissions(state.dailyMissionsDate || getTodayKey()))];

    let dailyChanged = false;
    const newDaily = state.dailyMissions.map((m) => {
      const def = allDaily.find((d) => d.id === m.id);
      if (def && def.trackingKey === key && !m.claimed) {
        dailyChanged = true;
        return { ...m, progress: Math.min(m.progress + amount, m.target) };
      }
      return m;
    });

    let weeklyChanged = false;
    const newWeekly = state.weeklyMissions.map((m) => {
      const def = WEEKLY_MISSIONS.find((d) => d.id === m.id);
      if (def && def.trackingKey === key && !m.claimed) {
        weeklyChanged = true;
        return { ...m, progress: Math.min(m.progress + amount, m.target) };
      }
      return m;
    });

    if (dailyChanged || weeklyChanged) {
      set({
        dailyMissions: dailyChanged ? newDaily : state.dailyMissions,
        weeklyMissions: weeklyChanged ? newWeekly : state.weeklyMissions,
      });
      debouncedSave();
    }
  },

  claimMission: (missionId, type) => {
    const state = get();
    const allDaily = getDailyMissions(state.dailyMissionsDate || getTodayKey());

    if (type === 'daily') {
      const idx = state.dailyMissions.findIndex((m) => m.id === missionId);
      if (idx === -1) return false;
      const mission = state.dailyMissions[idx];
      if (mission.claimed || mission.progress < mission.target) return false;

      const def = allDaily.find((d) => d.id === missionId);
      if (!def) return false;

      const newMissions = [...state.dailyMissions];
      newMissions[idx] = { ...mission, claimed: true };

      set({
        dailyMissions: newMissions,
        coins: state.coins + def.rewardCoins,
        missionsCompleted: state.missionsCompleted + 1,
      });
      get().addXP(def.rewardXP);
      get().checkAchievements();
    } else {
      const idx = state.weeklyMissions.findIndex((m) => m.id === missionId);
      if (idx === -1) return false;
      const mission = state.weeklyMissions[idx];
      if (mission.claimed || mission.progress < mission.target) return false;

      const def = WEEKLY_MISSIONS.find((d) => d.id === missionId);
      if (!def) return false;

      const newMissions = [...state.weeklyMissions];
      newMissions[idx] = { ...mission, claimed: true };

      set({
        weeklyMissions: newMissions,
        coins: state.coins + def.rewardCoins,
        missionsCompleted: state.missionsCompleted + 1,
      });
      get().addXP(def.rewardXP);
      get().checkAchievements();
    }

    debouncedSave();
    return true;
  },

  buyTheme: (themeId) => {
    const state = get();
    if (state.ownedThemes.includes(themeId)) return false;
    const theme = THEMES.find((t) => t.id === themeId);
    if (!theme) return false;
    if (!state.spendCoins(theme.price)) return false;

    set({ ownedThemes: [...state.ownedThemes, themeId] });
    get().checkAchievements();
    debouncedSave();
    return true;
  },

  setActiveTheme: (themeId) => {
    const { ownedThemes } = get();
    if (!ownedThemes.includes(themeId)) return;
    set({ activeTheme: themeId });
    debouncedSave();
  },

  completeTutorial: () => {
    set({ hasCompletedTutorial: true });
    debouncedSave();
  },

  setSoundEnabled: (enabled) => {
    set({ soundEnabled: enabled });
    debouncedSave();
  },

  addLeaderboardEntry: (score, mode) => {
    const state = get();
    const entry: LeaderboardEntry = { score, date: getTodayKey(), mode };
    const modeEntries = [...state.leaderboard.filter((e) => e.mode === mode), entry]
      .sort((a, b) => b.score - a.score)
      .slice(0, LEADERBOARD_SIZE_PER_MODE);
    set({ leaderboard: [...state.leaderboard.filter((e) => e.mode !== mode), ...modeEntries] });
    debouncedSave();
  },

  recordPlacement: (mode, { linesCleared, points, coinsEarned, streak }) => {
    const player = get();

    // Zen, the endless relaxed mode, only feeds its own line counter: no missions or achievements
    // to farm there
    if (mode === 'zen') {
      if (linesCleared > 0) player.addZenLines(linesCleared);
      return;
    }

    // Daily shows no score and has its own reward: no coins or points, but its moves count like
    // any other game's
    if (mode !== 'daily') {
      if (coinsEarned > 0) player.addCoins(coinsEarned);
      if (points > 0) player.addScoreAccumulated(points);
    }
    if (linesCleared > 0) {
      player.addLinesCleared(linesCleared);
      player.updateMaxComboLines(linesCleared);
      if (linesCleared >= 2) player.incrementComboCount();
    }
    if (streak > 0) player.updateMaxStreak(streak);
    player.incrementPiecesPlaced();
  },

  recordGameResult: (mode, score) => {
    const player = get();
    let isNewBest = false;

    if (mode === 'classic' || mode === 'blitz') {
      // Read before updateBestScore, which raises the best score to this one
      isNewBest = score > (mode === 'blitz' ? player.bestScoreBlitz : player.bestScore);
      player.updateBestScore(score, mode);
      player.addScoreXP(score, mode);
      player.addLeaderboardEntry(score, mode);
    } else if (mode === 'daily') {
      // Daily results are ranked by lines cleared, the challenge's objective
      player.addLeaderboardEntry(score, mode);
    }

    get().saveData();
    return { isNewBest };
  },
}));
