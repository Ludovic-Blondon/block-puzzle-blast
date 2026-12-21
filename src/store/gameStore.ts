import { create } from 'zustand';
import {
  Grid,
  createEmptyGrid,
  canPlacePiece,
  placePiece,
  clearLines,
  isGameOver,
  drawPlayablePieces,
  ClearResult,
} from '../game/engine';
import { PieceShape, getSeededRandomPieces } from '../game/pieces';
import { calculateScore, ScoreResult } from '../game/scoring';
import { BLOCK_COLORS } from '../utils/colors';
import { applyBomb, applyClearLine, rotatePiece, LineAxis } from '../game/powerups';
import { GameMode, GRID_SIZE, BLITZ_DURATION, BLITZ_COMBO_TIME_BONUS, LEVEL_THRESHOLD } from '../constants/config';
import { usePlayerStore } from './playerStore';
import { getTodayKey } from '../utils/date';
import { getDailyChallenge } from '../game/daily';
import { SavedGame, SavedGames, readSavedGames, writeSavedGames, flushSavedGames } from './savedGames';
import { flushSaves } from './saveScheduler';

export interface GamePiece {
  piece: PieceShape;
  colorIndex: number;
}

interface GameState {
  // Set once a game is started or resumed. Until then the store holds the game it was created with,
  // never played: it must not be saved over the saved game of its mode.
  started: boolean;
  grid: Grid;
  currentPieces: (GamePiece | null)[];
  score: number;
  streak: number;
  isGameOver: boolean;
  // Classic & Blitz: no remaining piece fits, but a power-up may still save the game
  isStuck: boolean;
  lastClearResult: ClearResult | null;
  lastScoreResult: ScoreResult | null;
  // Increments on every line clear, so the board replays its clear animation each time
  clearId: number;
  movesPlayed: number;
  // Coins earned during this game (classic & blitz), shown on the game over screen
  sessionCoins: number;
  // Set when the game ends: the best score is already updated by then
  isNewBest: boolean;
  // Guards against granting the end-of-game rewards twice (game over, then quit)
  resultRecorded: boolean;

  // Game mode
  mode: GameMode;

  // Classic mode: levels
  level: number;

  // Blitz mode
  timeRemaining: number;
  timerRunning: boolean;
  // Blitz: stopped by the player, or because the app went to the background, until they resume
  isPaused: boolean;

  // Zen mode
  zenLinesCleared: number;

  // Daily challenge
  dailySeed: string;
  dailySetIndex: number; // Index of the current seeded piece set, same sequence for every player
  dailyMovesLeft: number;
  dailyObjective: number;
  dailyLinesCleared: number;
  dailyCompleted: boolean;
  // Whether this run earned the daily reward (only the first success of the day does)
  dailyRewarded: boolean;

  // Unfinished games, saved after every move, to resume after the app was closed
  savedGames: SavedGames;
  savedGamesLoaded: boolean;

  // Actions
  loadSavedGames: () => Promise<void>;
  // Starting over abandons the saved game of this mode: its result counts, as when quitting it
  startNewGame: (mode?: GameMode) => void;
  // Continues the saved game of this mode, false if there is none
  resumeGame: (mode: GameMode) => boolean;
  // Writes the saved games now: the app is going to the background and may be closed there
  saveGameNow: () => Promise<void>;
  pauseGame: () => void;
  unpauseGame: () => void;
  tryPlacePiece: (pieceIndex: number, row: number, col: number) => boolean;
  checkGameOver: () => void;
  endGame: () => void;
  // Leaving mid-game: records the result like a game over, without showing the game over screen
  quitGame: () => void;
  setTimerPaused: (paused: boolean) => void;
  applyBombToGrid: (row: number, col: number) => void;
  applyClearLineToGrid: (axis: LineAxis, index: number) => void;
  rotatePieceInTray: (pieceIndex: number) => void;
  tickTimer: () => void;
  zenPartialClear: () => void;
}

// Classic, blitz and zen sets always have a piece that fits. Daily sets cannot depend on the grid:
// every player gets the same ones.
function generateNewPieces(grid: Grid): GamePiece[] {
  const pieces = drawPlayablePieces(grid, 3);
  return pieces.map((piece) => ({
    piece,
    colorIndex: Math.floor(Math.random() * BLOCK_COLORS.length) + 1,
  }));
}

function generateSeededPieces(seed: string, index: number): GamePiece[] {
  const pieces = getSeededRandomPieces(seed, index, 3);
  return pieces.map((piece) => ({
    piece,
    colorIndex: Math.floor(Math.random() * BLOCK_COLORS.length) + 1,
  }));
}

// Lock to prevent concurrent tryPlacePiece calls
let placementLock = false;

function toSavedGame(state: GameState): SavedGame {
  return {
    mode: state.mode,
    grid: state.grid,
    currentPieces: state.currentPieces,
    score: state.score,
    streak: state.streak,
    movesPlayed: state.movesPlayed,
    sessionCoins: state.sessionCoins,
    level: state.level,
    timeRemaining: state.timeRemaining,
    zenLinesCleared: state.zenLinesCleared,
    dailySeed: state.dailySeed,
    dailySetIndex: state.dailySetIndex,
    dailyMovesLeft: state.dailyMovesLeft,
    dailyObjective: state.dailyObjective,
    dailyLinesCleared: state.dailyLinesCleared,
    dailyCompleted: state.dailyCompleted,
    dailyRewarded: state.dailyRewarded,
  };
}

function setSavedGames(savedGames: SavedGames) {
  useGameStore.setState({ savedGames });
  writeSavedGames(savedGames);
}

// The game ended or was left: there is nothing to resume. Written at once, with the result it
// recorded: a crash must not leave a game to resume whose result was already counted.
function forgetGame(mode: GameMode) {
  const { savedGames } = useGameStore.getState();
  if (!savedGames[mode]) return;
  const remaining = { ...savedGames };
  delete remaining[mode];
  useGameStore.setState({ savedGames: remaining });
  flushSavedGames(remaining);
}

// Grants the end-of-game rewards (best score, XP, leaderboard) once per game and returns the state to
// apply in the same update. Zen has no end, and a game left before any move has nothing to record.
function recordResult(): Partial<GameState> {
  const { resultRecorded, movesPlayed, mode, score, dailyLinesCleared } = useGameStore.getState();
  if (resultRecorded || mode === 'zen' || movesPlayed === 0) return {};
  const { isNewBest } = usePlayerStore
    .getState()
    .recordGameResult(mode, mode === 'daily' ? dailyLinesCleared : score);
  return { resultRecorded: true, isNewBest };
}

function finishGame(extra: Partial<GameState> = {}) {
  if (useGameStore.getState().isGameOver) return;
  useGameStore.setState({
    ...extra,
    ...recordResult(),
    isGameOver: true,
    isStuck: false,
    timerRunning: false,
    isPaused: false,
  });
  forgetGame(useGameStore.getState().mode);
}

export const useGameStore = create<GameState>((set, get) => ({
  started: false,
  grid: createEmptyGrid(),
  currentPieces: generateNewPieces(createEmptyGrid()),
  score: 0,
  streak: 0,
  isGameOver: false,
  isStuck: false,
  lastClearResult: null,
  lastScoreResult: null,
  clearId: 0,
  movesPlayed: 0,
  sessionCoins: 0,
  isNewBest: false,
  resultRecorded: false,

  mode: 'classic',
  level: 1,

  timeRemaining: BLITZ_DURATION,
  timerRunning: false,
  isPaused: false,

  zenLinesCleared: 0,

  dailySeed: getTodayKey(),
  dailySetIndex: 0,
  dailyMovesLeft: getDailyChallenge(getTodayKey()).moves,
  dailyObjective: getDailyChallenge(getTodayKey()).objective,
  dailyLinesCleared: 0,
  dailyCompleted: false,
  dailyRewarded: false,

  savedGames: {},
  savedGamesLoaded: false,

  loadSavedGames: async () => {
    const savedGames = await readSavedGames(getTodayKey());
    set({ savedGames, savedGamesLoaded: true });
  },

  startNewGame: (mode = 'classic') => {
    const seed = getTodayKey();
    const saved = get().savedGames[mode];
    if (saved) {
      // Zen has no result, and yesterday's daily challenge is not today's
      if (mode !== 'zen' && !(mode === 'daily' && saved.dailySeed !== seed)) {
        usePlayerStore
          .getState()
          .recordGameResult(mode, mode === 'daily' ? saved.dailyLinesCleared : saved.score);
      }
      forgetGame(mode);
    }

    const challenge = getDailyChallenge(seed);
    const pieces = mode === 'daily' ? generateSeededPieces(seed, 0) : generateNewPieces(createEmptyGrid());

    set({
      started: true,
      grid: createEmptyGrid(),
      currentPieces: pieces,
      score: 0,
      streak: 0,
      isGameOver: false,
      isStuck: false,
      lastClearResult: null,
      lastScoreResult: null,
      movesPlayed: 0,
      sessionCoins: 0,
      isNewBest: false,
      resultRecorded: false,
      mode,
      level: 1,
      timeRemaining: BLITZ_DURATION,
      timerRunning: mode === 'blitz',
      isPaused: false,
      zenLinesCleared: 0,
      dailySeed: seed,
      dailySetIndex: 0,
      dailyMovesLeft: challenge.moves,
      dailyObjective: challenge.objective,
      dailyLinesCleared: 0,
      dailyCompleted: false,
      dailyRewarded: false,
    });
    usePlayerStore.getState().incrementGamesPlayed();
  },

  resumeGame: (mode) => {
    const saved = get().savedGames[mode];
    if (!saved) return false;
    // The app can stay open past midnight: yesterday's daily challenge is over, and finishing it would
    // claim today's reward
    if (mode === 'daily' && saved.dailySeed !== getTodayKey()) {
      forgetGame(mode);
      return false;
    }
    set({
      ...saved,
      started: true,
      isGameOver: false,
      isStuck: false,
      lastClearResult: null,
      lastScoreResult: null,
      isNewBest: false,
      resultRecorded: false,
      // Blitz comes back paused: the clock starts again when the player is ready
      isPaused: mode === 'blitz',
      timerRunning: false,
    });
    get().checkGameOver();
    return true;
  },

  saveGameNow: () => {
    const state = get();
    // Before the saves are read, the games in memory are none: writing them would erase every save
    if (!state.savedGamesLoaded) return flushSaves();
    // The blitz clock does not save every second: save the time left now. Only a game under way gets
    // its save refreshed: not one ended or left, which must not get it back, nor the game the store
    // was created with, which would replace the saved game of its mode.
    const underWay = state.started && !state.isGameOver && !state.resultRecorded && state.movesPlayed > 0;
    if (underWay && state.savedGames[state.mode]) {
      setSavedGames({ ...state.savedGames, [state.mode]: toSavedGame(state) });
    }
    // The games' save, if it changed, and the player's pending one
    return flushSaves();
  },

  pauseGame: () => {
    const { mode, isGameOver, timeRemaining } = get();
    if (mode !== 'blitz' || isGameOver || timeRemaining <= 0) return;
    set({ isPaused: true, timerRunning: false });
  },

  unpauseGame: () => {
    if (!get().isPaused) return;
    set({ isPaused: false });
    get().setTimerPaused(false);
  },

  tryPlacePiece: (pieceIndex: number, row: number, col: number) => {
    if (placementLock) return false;
    placementLock = true;

    try {
      const {
        grid, currentPieces, score, streak, mode, movesPlayed, clearId, sessionCoins,
        dailyMovesLeft, dailyLinesCleared, dailyObjective, dailyCompleted, dailySeed, dailySetIndex,
        zenLinesCleared,
      } = get();
      const gamePiece = currentPieces[pieceIndex];
      if (!gamePiece) return false;

      // A drag can end after the game did (blitz time out): its result is already recorded
      if (get().isGameOver) return false;

      // Daily: check moves remaining
      if (mode === 'daily' && dailyMovesLeft <= 0) return false;

      if (!canPlacePiece(grid, gamePiece.piece, row, col)) return false;

      const newGrid = placePiece(grid, gamePiece.piece, row, col, gamePiece.colorIndex);
      const clearResult = clearLines(newGrid);

      const newStreak = clearResult.linesCleared > 0 ? streak + 1 : 0;
      const scoreResult = calculateScore(
        clearResult.linesCleared,
        clearResult.cellsCleared,
        newStreak
      );

      // Placed pieces leave an empty slot in the tray
      const newPieces = [...currentPieces];
      newPieces[pieceIndex] = null;

      // Check if all pieces placed -> generate new ones
      const allPlaced = newPieces.every((p) => p === null);
      let finalPieces: (GamePiece | null)[];
      let nextDailySetIndex = dailySetIndex;
      if (allPlaced) {
        if (mode === 'daily') {
          // Next seeded set: depends only on how many sets were drawn, not on the player's score
          nextDailySetIndex = dailySetIndex + 1;
          finalPieces = generateSeededPieces(dailySeed, nextDailySetIndex);
        } else {
          finalPieces = generateNewPieces(clearResult.grid);
        }
      } else {
        finalPieces = newPieces;
      }

      // Calculate level for classic mode
      const newScore = score + scoreResult.points;
      const newLevel = Math.floor(newScore / LEVEL_THRESHOLD) + 1;

      // Blitz: add time bonus for combos
      let timeBonus = 0;
      if (mode === 'blitz' && clearResult.linesCleared >= 2) {
        timeBonus = BLITZ_COMBO_TIME_BONUS;
      }

      const updates: Partial<GameState> = {
        grid: clearResult.grid,
        currentPieces: finalPieces,
        score: newScore,
        streak: newStreak,
        lastClearResult: clearResult,
        lastScoreResult: scoreResult,
        level: newLevel,
        movesPlayed: movesPlayed + 1,
      };

      if (clearResult.linesCleared > 0) {
        updates.clearId = clearId + 1;
      }

      if (mode === 'classic' || mode === 'blitz') {
        updates.sessionCoins = sessionCoins + scoreResult.coinsEarned;
      }

      if (mode === 'blitz' && timeBonus > 0) {
        updates.timeRemaining = get().timeRemaining + timeBonus;
      }

      if (mode === 'daily') {
        updates.dailyMovesLeft = dailyMovesLeft - 1;
        updates.dailyLinesCleared = dailyLinesCleared + clearResult.linesCleared;
        updates.dailySetIndex = nextDailySetIndex;
        // In the same update as the move, so the game saved after it knows the objective was reached
        // and whether it was rewarded: resumed after a crash, it must not reach it a second time
        if (!dailyCompleted && updates.dailyLinesCleared >= dailyObjective) {
          updates.dailyCompleted = true;
          updates.dailyRewarded = usePlayerStore.getState().claimDailyChallengeReward();
        }
      }

      if (mode === 'zen') {
        updates.zenLinesCleared = zenLinesCleared + clearResult.linesCleared;
      }

      set(updates);

      usePlayerStore.getState().recordPlacement(mode, {
        linesCleared: clearResult.linesCleared,
        points: scoreResult.points,
        coinsEarned: scoreResult.coinsEarned,
        streak: newStreak,
      });

      // Check game over after state update (synchronously, so no render sees a stale stuck state)
      get().checkGameOver();

      return true;
    } finally {
      placementLock = false;
    }
  },

  checkGameOver: () => {
    const { grid, currentPieces, mode, dailyMovesLeft, timeRemaining } = get();
    if (get().isGameOver) return;

    const remainingPieces = currentPieces
      .filter((p): p is GamePiece => p !== null)
      .map((p) => p.piece);
    const stuck = remainingPieces.length > 0 && isGameOver(grid, remainingPieces);

    // Zen mode: never game over from pieces, do partial clear instead
    if (mode === 'zen') {
      if (stuck) get().zenPartialClear();
      return;
    }

    // Daily mode: game over when no moves left, or when no piece fits (no power-ups in this mode)
    if (mode === 'daily') {
      if (dailyMovesLeft <= 0 || stuck) finishGame();
      return;
    }

    // Blitz mode: game over when time runs out (handled by tickTimer)
    if (mode === 'blitz' && timeRemaining <= 0) {
      finishGame();
      return;
    }

    // Classic & Blitz: the screen ends the game (endGame) once no power-up can get the player unstuck
    set({ isStuck: stuck });
  },

  endGame: () => {
    finishGame();
  },

  quitGame: () => {
    if (get().isGameOver) return;
    set({ ...recordResult(), timerRunning: false, isPaused: false });
    forgetGame(get().mode);
  },

  setTimerPaused: (paused) => {
    const { mode, isGameOver, timeRemaining, isPaused } = get();
    if (mode !== 'blitz' || isGameOver || timeRemaining <= 0) return;
    // The pause screen keeps the clock stopped until the player resumes
    if (!paused && isPaused) return;
    set({ timerRunning: !paused });
  },

  applyBombToGrid: (row, col) => {
    const { grid } = get();
    const newGrid = applyBomb(grid, row, col);
    set({ grid: newGrid });
    get().checkGameOver();
  },

  applyClearLineToGrid: (axis, index) => {
    const { grid } = get();
    const newGrid = applyClearLine(grid, axis, index);
    set({ grid: newGrid });
    get().checkGameOver();
  },

  rotatePieceInTray: (pieceIndex) => {
    const { currentPieces } = get();
    const gamePiece = currentPieces[pieceIndex];
    if (!gamePiece) return;
    const rotatedPiece = rotatePiece(gamePiece.piece);
    const newPieces = [...currentPieces];
    newPieces[pieceIndex] = { ...gamePiece, piece: rotatedPiece };
    set({ currentPieces: newPieces });
    // A rotated piece may fit (or no longer fit)
    get().checkGameOver();
  },

  tickTimer: () => {
    const { timeRemaining, timerRunning, mode } = get();
    if (!timerRunning || mode !== 'blitz') return;

    const newTime = timeRemaining - 1;
    if (newTime <= 0) {
      finishGame({ timeRemaining: 0 });
    } else {
      set({ timeRemaining: newTime });
    }
  },

  zenPartialClear: () => {
    const { grid, currentPieces } = get();
    const remainingPieces = currentPieces
      .filter((p): p is GamePiece => p !== null)
      .map((p) => p.piece);

    // Clear bottom rows to give player breathing room: 3 rows, more if a piece
    // still doesn't fit (a vertical 5-line needs 5 free rows in one column)
    let newGrid = grid;
    for (let rowsToClear = 3; rowsToClear <= GRID_SIZE; rowsToClear++) {
      newGrid = grid.map((row, rowIndex) => {
        if (rowIndex >= GRID_SIZE - rowsToClear) return row.map(() => 0);
        return [...row];
      });
      if (!isGameOver(newGrid, remainingPieces)) break;
    }
    set({ grid: newGrid });
  },
}));

// Every change to the board (a move, a power-up) saves the unfinished game. A game ended or left is not
// saved, nor one where nothing was played yet, nor the game the store was created with, nor any before
// the saves were read (it would overwrite the other modes' games).
useGameStore.subscribe((state, prev) => {
  if (state.grid === prev.grid && state.currentPieces === prev.currentPieces) return;
  if (!state.savedGamesLoaded || !state.started) return;
  if (state.isGameOver || state.resultRecorded || state.movesPlayed === 0) return;
  setSavedGames({ ...state.savedGames, [state.mode]: toSavedGame(state) });
});
