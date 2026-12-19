import { describe, it, expect, beforeEach } from 'vitest';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SAVED_GAMES_KEY, SavedGame, readSavedGames, flushSavedGames } from '../savedGames';
import { PIECES } from '../../game/pieces';
import { GRID_SIZE } from '../../constants/config';

function savedGame(overrides: Partial<SavedGame> = {}): SavedGame {
  return {
    mode: 'classic',
    grid: Array.from({ length: GRID_SIZE }, () => Array(GRID_SIZE).fill(0)),
    currentPieces: [{ piece: PIECES[0], colorIndex: 1 }, null, null],
    score: 120,
    streak: 1,
    movesPlayed: 4,
    sessionCoins: 2,
    level: 1,
    timeRemaining: 60,
    zenLinesCleared: 0,
    dailySeed: '2026-12-19',
    dailySetIndex: 0,
    dailyMovesLeft: 15,
    dailyObjective: 8,
    dailyLinesCleared: 0,
    dailyCompleted: false,
    dailyRewarded: false,
    ...overrides,
  };
}

describe('saved games storage', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  it('reads back what was written', async () => {
    const game = savedGame();
    await flushSavedGames({ classic: game });

    expect(await readSavedGames('2026-12-19')).toEqual({ classic: game });
  });

  it('drops a damaged save instead of failing', async () => {
    await AsyncStorage.setItem(SAVED_GAMES_KEY, '{not json');
    expect(await readSavedGames('2026-12-19')).toEqual({});
  });

  it('drops a game that cannot be played, and keeps the others', async () => {
    const broken = { ...savedGame({ mode: 'blitz' }), grid: [[0]] };
    await flushSavedGames({ classic: savedGame(), blitz: broken as SavedGame });

    expect(await readSavedGames('2026-12-19')).toEqual({ classic: savedGame() });
  });

  it("drops another day's daily challenge", async () => {
    const daily = savedGame({ mode: 'daily', dailySeed: '2026-12-18' });
    await flushSavedGames({ daily });

    expect(await readSavedGames('2026-12-19')).toEqual({});
    expect(await readSavedGames('2026-12-18')).toEqual({ daily });
  });
});
