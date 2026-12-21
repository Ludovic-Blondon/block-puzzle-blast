import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { useGameStore, GamePiece } from '../gameStore';
import { usePlayerStore } from '../playerStore';
import { PIECES, getSeededRandomPieces } from '../../game/pieces';
import { getDailyChallenge } from '../../game/daily';
import { createEmptyGrid, canPlaceAnyPiece, Grid } from '../../game/engine';
import { GRID_SIZE, BLITZ_DURATION } from '../../constants/config';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SAVED_GAMES_KEY } from '../savedGames';

function gamePiece(id: string): GamePiece {
  return { piece: PIECES.find((p) => p.id === id)!, colorIndex: 1 };
}

function fullGrid(): Grid {
  return Array.from({ length: GRID_SIZE }, () => Array(GRID_SIZE).fill(1));
}

// Row 0 full except its first cell: a dot at (0, 0) clears one line
function gridOneCellFromLine(): Grid {
  const grid = createEmptyGrid();
  for (let c = 1; c < GRID_SIZE; c++) grid[0][c] = 1;
  return grid;
}

const initialPlayerState = usePlayerStore.getState();

describe('gameStore', () => {
  beforeEach(() => {
    usePlayerStore.setState(initialPlayerState, true);
    // Saving starts once the saves are read: tests that save turn it on
    useGameStore.setState({ savedGames: {}, savedGamesLoaded: false });
    useGameStore.getState().startNewGame('classic');
  });

  describe('daily mode', () => {
    beforeEach(() => {
      useGameStore.getState().startNewGame('daily');
    });

    it("starts with the day's objective and moves", () => {
      const { dailySeed, dailyObjective, dailyMovesLeft } = useGameStore.getState();
      expect({ objective: dailyObjective, moves: dailyMovesLeft }).toEqual(getDailyChallenge(dailySeed));
    });

    it('ends the game when no piece fits, even with moves left', () => {
      useGameStore.setState({ grid: fullGrid(), currentPieces: [gamePiece('sq3'), null, null] });
      useGameStore.getState().checkGameOver();

      const state = useGameStore.getState();
      expect(state.dailyMovesLeft).toBeGreaterThan(0);
      expect(state.isGameOver).toBe(true);
    });

    it('draws the next seeded set from the set counter, not from the score', () => {
      useGameStore.setState({ score: 999, currentPieces: [gamePiece('dot'), null, null] });
      expect(useGameStore.getState().tryPlacePiece(0, 0, 0)).toBe(true);

      const state = useGameStore.getState();
      const expected = getSeededRandomPieces(state.dailySeed, 1, 3).map((p) => p.id);
      expect(state.dailySetIndex).toBe(1);
      expect(state.currentPieces.map((p) => p?.piece.id)).toEqual(expected);
    });
  });

  describe('zen mode', () => {
    it('clears enough rows for a vertical 5-line to fit', () => {
      useGameStore.getState().startNewGame('zen');
      useGameStore.setState({ grid: fullGrid(), currentPieces: [gamePiece('v5'), null, null] });
      useGameStore.getState().checkGameOver();

      const { grid, isGameOver } = useGameStore.getState();
      expect(isGameOver).toBe(false);
      expect(canPlaceAnyPiece(grid, [gamePiece('v5').piece])).toBe(true);
      // Rows are only cleared as far as needed
      expect(grid[GRID_SIZE - 6].every((cell) => cell !== 0)).toBe(true);
    });
  });

  describe('classic mode stuck state', () => {
    it('flags the player as stuck instead of ending the game', () => {
      useGameStore.setState({ grid: fullGrid(), currentPieces: [gamePiece('dot'), null, null] });
      useGameStore.getState().checkGameOver();

      const state = useGameStore.getState();
      expect(state.isStuck).toBe(true);
      expect(state.isGameOver).toBe(false);
    });

    it('clears the stuck flag once a power-up frees space', () => {
      useGameStore.setState({ grid: fullGrid(), currentPieces: [gamePiece('dot'), null, null] });
      useGameStore.getState().checkGameOver();
      useGameStore.getState().applyBombToGrid(5, 5);

      expect(useGameStore.getState().isStuck).toBe(false);
    });

    it('re-checks after a rotation', () => {
      // Only column 0, rows 0-4 are free: a horizontal 5-line doesn't fit, a vertical one does
      const grid = fullGrid();
      for (let r = 0; r < 5; r++) grid[r][0] = 0;
      useGameStore.setState({ grid, currentPieces: [gamePiece('h5'), null, null] });
      useGameStore.getState().checkGameOver();
      expect(useGameStore.getState().isStuck).toBe(true);

      useGameStore.getState().rotatePieceInTray(0);
      expect(useGameStore.getState().isStuck).toBe(false);
    });

    it('endGame ends a stuck game', () => {
      useGameStore.setState({ grid: fullGrid(), currentPieces: [gamePiece('dot'), null, null] });
      useGameStore.getState().checkGameOver();
      useGameStore.getState().endGame();

      const state = useGameStore.getState();
      expect(state.isGameOver).toBe(true);
      expect(state.isStuck).toBe(false);
    });

    it('starts a new game unstuck', () => {
      useGameStore.setState({ grid: fullGrid(), isStuck: true });
      useGameStore.getState().startNewGame('classic');

      const state = useGameStore.getState();
      expect(state.isStuck).toBe(false);
      expect(state.grid).toEqual(createEmptyGrid());
    });
  });

  describe('rewards', () => {
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date(2026, 11, 18, 10, 0));
      usePlayerStore.setState(initialPlayerState, true);
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    function playOneMove() {
      useGameStore.setState({ currentPieces: [gamePiece('dot'), gamePiece('dot'), null] });
      expect(useGameStore.getState().tryPlacePiece(0, 5, 5)).toBe(true);
    }

    it('grants a placement its coins and stats once', () => {
      const { clearId } = useGameStore.getState();
      useGameStore.setState({
        grid: gridOneCellFromLine(),
        currentPieces: [gamePiece('dot'), gamePiece('dot'), null],
      });
      useGameStore.getState().tryPlacePiece(0, 0, 0);

      const game = useGameStore.getState();
      const player = usePlayerStore.getState();
      expect(game.lastClearResult?.linesCleared).toBe(1);
      expect(game.clearId).toBe(clearId + 1);
      expect(game.sessionCoins).toBe(1);
      expect(player.coins).toBe(1);
      expect(player.totalLinesCleared).toBe(1);
      expect(player.totalPiecesPlaced).toBe(1);
    });

    it('records a finished game once, and nothing more when the next game starts', () => {
      playOneMove();
      useGameStore.setState({ score: 1200 });
      useGameStore.getState().endGame();
      useGameStore.getState().quitGame();

      const afterGame = usePlayerStore.getState();
      expect(afterGame.bestScore).toBe(1200);
      expect(afterGame.leaderboard).toHaveLength(1);
      expect(afterGame.xp).toBe(120);

      // The bug: a game started from a stale screen used to grant the previous game's rewards again
      useGameStore.getState().startNewGame('blitz');
      const afterNextStart = usePlayerStore.getState();
      expect(afterNextStart.leaderboard).toHaveLength(1);
      expect(afterNextStart.xp).toBe(120);
      expect(afterNextStart.bestScoreBlitz).toBe(0);
      expect(afterNextStart.gamesPlayed).toBe(afterGame.gamesPlayed + 1);
    });

    it('tells the game over screen about a new best after raising the best score', () => {
      usePlayerStore.setState({ bestScore: 500 });
      playOneMove();
      useGameStore.setState({ score: 800 });
      useGameStore.getState().endGame();

      expect(useGameStore.getState().isNewBest).toBe(true);
      expect(usePlayerStore.getState().bestScore).toBe(800);
    });

    it('records the score when the player quits mid-game, without a game over screen', () => {
      playOneMove();
      useGameStore.setState({ score: 800 });
      useGameStore.getState().quitGame();

      expect(useGameStore.getState().isGameOver).toBe(false);
      expect(usePlayerStore.getState().bestScore).toBe(800);
      expect(usePlayerStore.getState().leaderboard).toHaveLength(1);
    });

    it('records nothing when the player quits before any move', () => {
      useGameStore.getState().quitGame();
      expect(usePlayerStore.getState().leaderboard).toHaveLength(0);
    });

    it('records a blitz game when time runs out', () => {
      useGameStore.getState().startNewGame('blitz');
      playOneMove();
      useGameStore.setState({ score: 500, timeRemaining: 1 });
      useGameStore.getState().tickTimer();

      expect(useGameStore.getState().isGameOver).toBe(true);
      expect(usePlayerStore.getState().bestScoreBlitz).toBe(500);
      expect(usePlayerStore.getState().leaderboard[0].mode).toBe('blitz');
    });

    it('ignores a piece dropped after the blitz timer ran out', () => {
      useGameStore.getState().startNewGame('blitz');
      playOneMove();
      useGameStore.setState({ timeRemaining: 1 });
      useGameStore.getState().tickTimer();

      useGameStore.setState({ grid: gridOneCellFromLine() });
      expect(useGameStore.getState().tryPlacePiece(1, 0, 0)).toBe(false);
      expect(useGameStore.getState().score).toBe(0);
      expect(usePlayerStore.getState().leaderboard).toEqual([
        { score: 0, date: '2026-12-18', mode: 'blitz' },
      ]);
    });

    it('pauses and resumes the blitz timer', () => {
      useGameStore.getState().startNewGame('blitz');
      useGameStore.getState().setTimerPaused(true);
      useGameStore.getState().tickTimer();
      expect(useGameStore.getState().timeRemaining).toBe(60);

      useGameStore.getState().setTimerPaused(false);
      useGameStore.getState().tickTimer();
      expect(useGameStore.getState().timeRemaining).toBe(59);
    });

    it('grants the daily objective reward only to the first success of the day', () => {
      const reachObjective = () => {
        useGameStore.getState().startNewGame('daily');
        useGameStore.setState({
          grid: gridOneCellFromLine(),
          dailyLinesCleared: 7,
          currentPieces: [gamePiece('dot'), gamePiece('dot'), null],
        });
        useGameStore.getState().tryPlacePiece(0, 0, 0);
        return useGameStore.getState();
      };

      const first = reachObjective();
      expect(first.dailyCompleted).toBe(true);
      expect(first.dailyRewarded).toBe(true);
      expect(usePlayerStore.getState().dailyChallengesCompleted).toBe(1);

      const replay = reachObjective();
      expect(replay.dailyCompleted).toBe(true);
      expect(replay.dailyRewarded).toBe(false);
      expect(usePlayerStore.getState().dailyChallengesCompleted).toBe(1);
    });

    it('saves the daily objective as reached with the move that reaches it', () => {
      // Set by a later update that saved nothing: resumed after a crash, the run reached the objective a
      // second time, and showed it as not rewarded
      useGameStore.setState({ savedGamesLoaded: true });
      useGameStore.getState().startNewGame('daily');
      useGameStore.setState({
        grid: gridOneCellFromLine(),
        dailyLinesCleared: 7,
        currentPieces: [gamePiece('dot'), gamePiece('dot'), null],
      });
      useGameStore.getState().tryPlacePiece(0, 0, 0);

      const saved = useGameStore.getState().savedGames.daily!;
      expect(saved).toMatchObject({ dailyCompleted: true, dailyRewarded: true });

      useGameStore.getState().startNewGame('zen');
      useGameStore.getState().resumeGame('daily');
      useGameStore.getState().tryPlacePiece(1, 5, 5);
      expect(useGameStore.getState().dailyRewarded).toBe(true);
      expect(usePlayerStore.getState().dailyChallengesCompleted).toBe(1);
    });

    it('ranks a daily run by lines cleared when it ends', () => {
      useGameStore.getState().startNewGame('daily');
      useGameStore.setState({
        grid: gridOneCellFromLine(),
        dailyLinesCleared: 3,
        dailyMovesLeft: 1,
        currentPieces: [gamePiece('dot'), gamePiece('dot'), null],
      });
      useGameStore.getState().tryPlacePiece(0, 0, 0);

      expect(useGameStore.getState().isGameOver).toBe(true);
      expect(usePlayerStore.getState().leaderboard).toEqual([
        { score: 4, date: '2026-12-18', mode: 'daily' },
      ]);
    });
  });
  describe('saved games', () => {
    beforeEach(() => {
      useGameStore.setState({ savedGamesLoaded: true });
      useGameStore.setState({ currentPieces: [gamePiece('dot'), gamePiece('dot'), gamePiece('sq2')] });
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    // The app starts again: the store holds the game it is created with, and has not read the saves yet
    function relaunch() {
      useGameStore.setState({
        started: false,
        grid: createEmptyGrid(),
        score: 0,
        movesPlayed: 0,
        savedGames: {},
        savedGamesLoaded: false,
      });
    }

    async function readSavedGamesFromDisk() {
      useGameStore.setState({ savedGames: {}, savedGamesLoaded: false });
      await useGameStore.getState().loadSavedGames();
      return useGameStore.getState().savedGames;
    }

    it('keeps the saved game when the app goes to the background before a game is opened', async () => {
      // The game the store is created with was saved over it: resuming showed an empty board
      useGameStore.getState().tryPlacePiece(0, 4, 4);
      await useGameStore.getState().saveGameNow();
      relaunch();
      await useGameStore.getState().loadSavedGames();

      await useGameStore.getState().saveGameNow();

      expect(useGameStore.getState().savedGames.classic?.movesPlayed).toBe(1);
      expect((await readSavedGamesFromDisk()).classic?.grid[4][4]).toBe(1);
    });

    it('erases no saved game when the app goes to the background before they are read', async () => {
      // The games in memory were still none, and were written over every save
      useGameStore.getState().tryPlacePiece(0, 4, 4);
      await useGameStore.getState().saveGameNow();
      relaunch();

      await useGameStore.getState().saveGameNow();

      expect((await readSavedGamesFromDisk()).classic?.grid[4][4]).toBe(1);
    });

    it("does not resume yesterday's daily challenge after midnight", () => {
      // The home screen can stay open past midnight: finishing it claimed today's reward
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date(2026, 11, 18, 23, 58));
      useGameStore.getState().startNewGame('daily');
      useGameStore.setState({ currentPieces: [gamePiece('dot'), gamePiece('dot'), gamePiece('dot')] });
      useGameStore.getState().tryPlacePiece(0, 4, 4);
      useGameStore.getState().startNewGame('zen');

      vi.setSystemTime(new Date(2026, 11, 19, 0, 2));

      expect(useGameStore.getState().resumeGame('daily')).toBe(false);
      expect(useGameStore.getState().mode).toBe('zen');
      expect(useGameStore.getState().savedGames.daily).toBeUndefined();
    });

    it('writes the game and the coins it earned together', async () => {
      // Saved after different delays, a crash in between left the game a move behind its coins, or the
      // other way round
      useGameStore.setState({ grid: gridOneCellFromLine() });
      useGameStore.getState().tryPlacePiece(0, 0, 0);
      const { sessionCoins } = useGameStore.getState();
      expect(sessionCoins).toBeGreaterThan(0);

      await useGameStore.getState().saveGameNow();

      const player = JSON.parse((await AsyncStorage.getItem('block_puzzle_blast_player'))!);
      const games = JSON.parse((await AsyncStorage.getItem(SAVED_GAMES_KEY))!);
      expect(player.coins).toBe(sessionCoins);
      expect(games.games.classic.sessionCoins).toBe(sessionCoins);
    });

    it('saves an unfinished game after every move', () => {
      useGameStore.getState().tryPlacePiece(0, 4, 4);

      const saved = useGameStore.getState().savedGames.classic!;
      expect(saved.grid[4][4]).toBe(1);
      expect(saved.movesPlayed).toBe(1);
      expect(saved.currentPieces[0]).toBeNull();
    });

    it('resumes the saved game where it was left', () => {
      useGameStore.getState().tryPlacePiece(0, 4, 4);
      const saved = useGameStore.getState().savedGames.classic!;
      useGameStore.getState().startNewGame('zen');

      expect(useGameStore.getState().resumeGame('classic')).toBe(true);
      const state = useGameStore.getState();
      expect(state.mode).toBe('classic');
      expect(state.grid).toEqual(saved.grid);
      expect(state.currentPieces).toEqual(saved.currentPieces);
      expect(state.movesPlayed).toBe(1);
      expect(state.isGameOver).toBe(false);
    });

    it('forgets a game that was left', () => {
      useGameStore.getState().tryPlacePiece(0, 4, 4);
      useGameStore.getState().quitGame();

      expect(useGameStore.getState().savedGames.classic).toBeUndefined();
      expect(useGameStore.getState().resumeGame('classic')).toBe(false);
    });

    it('forgets a game that is over', () => {
      useGameStore.getState().tryPlacePiece(0, 4, 4);
      useGameStore.getState().endGame();

      expect(useGameStore.getState().savedGames.classic).toBeUndefined();
    });

    it('counts the result of a saved game given up for a new one', () => {
      useGameStore.setState({ grid: gridOneCellFromLine() });
      useGameStore.getState().tryPlacePiece(0, 0, 0);
      const { score } = useGameStore.getState();
      expect(score).toBeGreaterThan(0);

      useGameStore.getState().startNewGame('zen');
      useGameStore.getState().startNewGame('classic');

      expect(usePlayerStore.getState().bestScore).toBe(score);
      expect(useGameStore.getState().savedGames.classic).toBeUndefined();
    });

    it('writes the saved games and reads them back', async () => {
      useGameStore.getState().tryPlacePiece(0, 4, 4);
      await useGameStore.getState().saveGameNow();
      useGameStore.setState({ savedGames: {}, savedGamesLoaded: false });

      await useGameStore.getState().loadSavedGames();

      expect(useGameStore.getState().savedGames.classic?.grid[4][4]).toBe(1);
    });

    it('resumes blitz paused, with the time it had left', async () => {
      useGameStore.getState().startNewGame('blitz');
      useGameStore.setState({ currentPieces: [gamePiece('dot'), gamePiece('dot'), gamePiece('dot')] });
      useGameStore.getState().tryPlacePiece(0, 4, 4);
      useGameStore.getState().tickTimer();
      await useGameStore.getState().saveGameNow();
      useGameStore.getState().startNewGame('zen');

      useGameStore.getState().resumeGame('blitz');

      let state = useGameStore.getState();
      expect(state.timeRemaining).toBe(BLITZ_DURATION - 1);
      expect(state.isPaused).toBe(true);
      expect(state.timerRunning).toBe(false);
      useGameStore.getState().unpauseGame();
      state = useGameStore.getState();
      expect(state.isPaused).toBe(false);
      expect(state.timerRunning).toBe(true);
    });
  });

  describe('blitz pause', () => {
    beforeEach(() => {
      useGameStore.getState().startNewGame('blitz');
    });

    it('stops the clock until the player resumes', () => {
      useGameStore.getState().pauseGame();
      useGameStore.getState().tickTimer();

      expect(useGameStore.getState().timeRemaining).toBe(BLITZ_DURATION);
      expect(useGameStore.getState().timerRunning).toBe(false);
    });

    it('keeps the clock stopped when the quit dialog is closed over the pause screen', () => {
      useGameStore.getState().pauseGame();
      useGameStore.getState().setTimerPaused(true);
      useGameStore.getState().setTimerPaused(false);

      expect(useGameStore.getState().timerRunning).toBe(false);
    });

    it('only pauses blitz', () => {
      useGameStore.getState().startNewGame('classic');
      useGameStore.getState().pauseGame();

      expect(useGameStore.getState().isPaused).toBe(false);
    });
  });
});
