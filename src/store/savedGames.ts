import AsyncStorage from '@react-native-async-storage/async-storage';
import { GameMode, GRID_SIZE } from '../constants/config';
import type { PieceShape } from '../game/pieces';

export const SAVED_GAMES_KEY = 'block_puzzle_blast_games';
// Written in the save, to convert older saves when the format changes
const SAVED_GAMES_VERSION = 1;
const WRITE_DELAY_MS = 500;

const MODES: GameMode[] = ['classic', 'blitz', 'zen', 'daily'];

export interface SavedPiece {
  piece: PieceShape;
  colorIndex: number;
}

// What it takes to resume an unfinished game after the app was closed
export interface SavedGame {
  mode: GameMode;
  grid: number[][];
  currentPieces: (SavedPiece | null)[];
  score: number;
  streak: number;
  movesPlayed: number;
  sessionCoins: number;
  level: number;
  timeRemaining: number;
  zenLinesCleared: number;
  dailySeed: string;
  dailySetIndex: number;
  dailyMovesLeft: number;
  dailyObjective: number;
  dailyLinesCleared: number;
  dailyCompleted: boolean;
  dailyRewarded: boolean;
}

// One unfinished game per mode: starting a blitz game does not lose the zen one
export type SavedGames = Partial<Record<GameMode, SavedGame>>;

const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

function isValidPiece(value: unknown): value is SavedPiece | null {
  if (value === null) return true;
  const { piece, colorIndex } = (value ?? {}) as Partial<SavedPiece>;
  return (
    isNumber(colorIndex) &&
    typeof piece?.id === 'string' &&
    Array.isArray(piece.shape) &&
    piece.shape.length > 0 &&
    piece.shape.every((row) => Array.isArray(row) && row.length > 0 && row.every(isNumber))
  );
}

// A save that cannot be played (written by another version, or damaged) is dropped
export function isValidSavedGame(value: unknown, mode: GameMode): value is SavedGame {
  if (typeof value !== 'object' || value === null) return false;
  const game = value as Record<string, unknown>;
  const grid = game.grid as unknown[];
  const pieces = game.currentPieces as unknown[];
  return (
    game.mode === mode &&
    Array.isArray(grid) &&
    grid.length === GRID_SIZE &&
    grid.every((row) => Array.isArray(row) && row.length === GRID_SIZE && row.every(isNumber)) &&
    Array.isArray(pieces) &&
    pieces.length === 3 &&
    pieces.every(isValidPiece) &&
    pieces.some((piece) => piece !== null) &&
    ['score', 'streak', 'movesPlayed', 'sessionCoins', 'level', 'timeRemaining', 'zenLinesCleared',
      'dailySetIndex', 'dailyMovesLeft', 'dailyObjective', 'dailyLinesCleared'].every((key) => isNumber(game[key])) &&
    typeof game.dailySeed === 'string' &&
    typeof game.dailyCompleted === 'boolean' &&
    typeof game.dailyRewarded === 'boolean'
  );
}

// The daily challenge changes every day: yesterday's unfinished one cannot be resumed
export async function readSavedGames(today: string): Promise<SavedGames> {
  try {
    const data = await AsyncStorage.getItem(SAVED_GAMES_KEY);
    if (!data) return {};
    const parsed = JSON.parse(data) as { games?: Record<string, unknown> };
    const games: SavedGames = {};
    for (const mode of MODES) {
      const game = parsed?.games?.[mode];
      if (!isValidSavedGame(game, mode)) continue;
      if (mode === 'daily' && game.dailySeed !== today) continue;
      games[mode] = game;
    }
    return games;
  } catch (e) {
    // Losing an unfinished game is not worth blocking the app
    console.warn('Failed to load saved games:', e);
    return {};
  }
}

let writeTimeout: ReturnType<typeof setTimeout> | null = null;
let pendingGames: SavedGames | null = null;

async function write(games: SavedGames) {
  try {
    await AsyncStorage.setItem(SAVED_GAMES_KEY, JSON.stringify({ version: SAVED_GAMES_VERSION, games }));
  } catch (e) {
    console.warn('Failed to save games:', e);
  }
}

// Saves after every move are grouped: only the last state is written
export function writeSavedGames(games: SavedGames) {
  pendingGames = games;
  if (writeTimeout) clearTimeout(writeTimeout);
  writeTimeout = setTimeout(() => {
    writeTimeout = null;
    const games = pendingGames;
    pendingGames = null;
    if (games) write(games);
  }, WRITE_DELAY_MS);
}

// Writes now: the app is going to the background and may be closed there
export function flushSavedGames(games: SavedGames): Promise<void> {
  if (writeTimeout) clearTimeout(writeTimeout);
  writeTimeout = null;
  pendingGames = null;
  return write(games);
}
