import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { usePlayerStore, getDailyRewardIndex, LEADERBOARD_SIZE_PER_MODE } from '../playerStore';
import { DAILY_REWARDS } from '../../constants/config';
import { getDailyMissions } from '../../constants/missions';

const initialState = usePlayerStore.getState();

describe('playerStore', () => {
  beforeEach(() => {
    // Only the clock is faked: the debounced save still runs on real timers
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 18, 10, 0));
    usePlayerStore.setState(initialState, true);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('daily reward', () => {
    it('continues the streak when the last claim was yesterday', () => {
      usePlayerStore.setState({ lastDailyReward: '2026-12-17', dailyStreak: 3 });
      expect(usePlayerStore.getState().getDailyRewardDay()).toBe(4);

      expect(usePlayerStore.getState().claimDailyReward()).toBe(true);
      const state = usePlayerStore.getState();
      expect(state.dailyStreak).toBe(4);
      expect(state.coins).toBe(DAILY_REWARDS[3].coins);
    });

    it('shows and grants day 1 once the streak is broken', () => {
      usePlayerStore.setState({ lastDailyReward: '2026-12-16', dailyStreak: 3 });
      expect(usePlayerStore.getState().getDailyRewardDay()).toBe(1);

      usePlayerStore.getState().claimDailyReward();
      const state = usePlayerStore.getState();
      expect(state.dailyStreak).toBe(1);
      expect(state.coins).toBe(DAILY_REWARDS[0].coins);
    });

    it('keeps showing the day just claimed while the popup closes', () => {
      usePlayerStore.setState({ lastDailyReward: '2026-12-17', dailyStreak: 3 });
      usePlayerStore.getState().claimDailyReward();

      const { lastDailyReward, dailyStreak } = usePlayerStore.getState();
      expect(getDailyRewardIndex(lastDailyReward, dailyStreak)).toBe(3);
    });

    it('starts a new cycle after day 7', () => {
      usePlayerStore.setState({ lastDailyReward: '2026-12-17', dailyStreak: 7 });
      expect(usePlayerStore.getState().getDailyRewardDay()).toBe(1);
    });
  });

  describe('leaderboard', () => {
    it('keeps each mode its own top scores', () => {
      // With a single top 30 across modes, 35 higher classic scores pushed the blitz score out
      const { addLeaderboardEntry } = usePlayerStore.getState();
      addLeaderboardEntry(10, 'blitz');
      for (let i = 1; i <= 35; i++) addLeaderboardEntry(i * 1000, 'classic');

      const { leaderboard } = usePlayerStore.getState();
      const classic = leaderboard.filter((e) => e.mode === 'classic');
      expect(leaderboard.filter((e) => e.mode === 'blitz')).toEqual([
        { score: 10, date: '2026-12-18', mode: 'blitz' },
      ]);
      expect(classic).toHaveLength(LEADERBOARD_SIZE_PER_MODE);
      expect(Math.min(...classic.map((e) => e.score))).toBe(26000);
    });
  });

  describe('missions', () => {
    it("moves progress to the new day's missions when the app stays open past midnight", () => {
      usePlayerStore.getState().refreshMissions();
      expect(usePlayerStore.getState().dailyMissionsDate).toBe('2026-12-18');

      vi.setSystemTime(new Date(2026, 11, 19, 9, 0));
      const tomorrow = getDailyMissions('2026-12-19');
      usePlayerStore.getState().updateMissionProgress(tomorrow[0].trackingKey, 1);

      const state = usePlayerStore.getState();
      expect(state.dailyMissionsDate).toBe('2026-12-19');
      expect(state.dailyMissions.map((m) => m.id)).toEqual(tomorrow.map((m) => m.id));
      expect(state.dailyMissions[0].progress).toBe(1);
    });
  });

  describe('weekly missions', () => {
    it('draws new weekly missions when the player comes back a year later', () => {
      // The week number alone came back the same a year later, keeping last year's claimed missions
      usePlayerStore.getState().refreshMissions();
      const lastYear = usePlayerStore.getState().weeklyMissions;
      usePlayerStore.setState({ weeklyMissions: lastYear.map((m) => ({ ...m, claimed: true })) });

      vi.setSystemTime(new Date(2027, 11, 17, 10, 0));
      usePlayerStore.getState().refreshMissions();
      expect(usePlayerStore.getState().weeklyMissions.every((m) => !m.claimed)).toBe(true);
    });
  });

  describe('achievement toasts', () => {
    it('queues every achievement unlocked at once and shows them in order', () => {
      // Used to keep only the last one: the first achievement was never shown
      usePlayerStore.setState({ gamesPlayed: 10 });
      usePlayerStore.getState().checkAchievements();
      expect(usePlayerStore.getState().achievementToasts.map((a) => a.id)).toEqual([
        'first_game',
        'games_10',
      ]);

      usePlayerStore.getState().dismissAchievementToast();
      expect(usePlayerStore.getState().achievementToasts.map((a) => a.id)).toEqual(['games_10']);
    });
  });

  describe('recordPlacement', () => {
    it('grants coins and stats in classic', () => {
      usePlayerStore
        .getState()
        .recordPlacement('classic', { linesCleared: 2, points: 300, coinsEarned: 4, streak: 1 });

      const state = usePlayerStore.getState();
      expect(state.coins).toBe(4);
      expect(state.totalLinesCleared).toBe(2);
      expect(state.maxComboLines).toBe(2);
      expect(state.totalComboCount).toBe(1);
      expect(state.maxStreak).toBe(1);
      expect(state.totalPiecesPlaced).toBe(1);
    });

    it('counts daily pieces, combos and streaks, without coins or points', () => {
      // Daily used to count lines only
      usePlayerStore
        .getState()
        .recordPlacement('daily', { linesCleared: 2, points: 300, coinsEarned: 4, streak: 1 });

      const state = usePlayerStore.getState();
      expect(state.totalLinesCleared).toBe(2);
      expect(state.maxComboLines).toBe(2);
      expect(state.totalComboCount).toBe(1);
      expect(state.maxStreak).toBe(1);
      expect(state.totalPiecesPlaced).toBe(1);
      expect(state.coins).toBe(0);
      expect(state.totalScoreAccumulated).toBe(0);
    });

    it('only counts zen lines in zen', () => {
      usePlayerStore
        .getState()
        .recordPlacement('zen', { linesCleared: 2, points: 300, coinsEarned: 4, streak: 1 });

      const state = usePlayerStore.getState();
      expect(state.zenLinesCleared).toBe(2);
      expect(state.coins).toBe(0);
      expect(state.totalLinesCleared).toBe(0);
    });
  });

  describe('recordGameResult', () => {
    it('reports a new best before raising the best score', () => {
      usePlayerStore.setState({ bestScore: 100 });

      expect(usePlayerStore.getState().recordGameResult('classic', 500)).toEqual({ isNewBest: true });
      expect(usePlayerStore.getState().bestScore).toBe(500);
      expect(usePlayerStore.getState().recordGameResult('classic', 300)).toEqual({ isNewBest: false });
    });

    it('ranks daily runs by lines cleared, without score or XP', () => {
      usePlayerStore.getState().recordGameResult('daily', 9);

      const state = usePlayerStore.getState();
      expect(state.leaderboard).toEqual([{ score: 9, date: '2026-12-18', mode: 'daily' }]);
      expect(state.bestScore).toBe(0);
      expect(state.xp).toBe(0);
    });
  });
});
