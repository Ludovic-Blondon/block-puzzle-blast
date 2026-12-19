import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { useGameStore, GamePiece } from '../gameStore';
import { usePlayerStore } from '../playerStore';
import { PIECES, getSeededRandomPieces } from '../../game/pieces';
import { getDailyChallenge } from '../../game/daily';
import { createEmptyGrid, canPlaceAnyPiece, Grid } from '../../game/engine';
import { GRID_SIZE } from '../../constants/config';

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
});
