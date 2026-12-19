import { GRID_SIZE } from '../constants/config';
import { PIECES, PieceShape, getPieceHeight, getPieceWidth, getPieceCellCount, getRandomPieces } from './pieces';

// Grid cell: 0 = empty, positive number = color index (1-8)
export type Grid = number[][];

export interface ClearedCell {
  row: number;
  col: number;
  colorIndex: number;
}

export interface ClearResult {
  grid: Grid;
  linesCleared: number;
  cellsCleared: number;
  clearedRows: number[];
  clearedCols: number[];
  // Cells removed by the clear, with their color, so the board can animate them away
  clearedCells: ClearedCell[];
}

export function createEmptyGrid(): Grid {
  return Array.from({ length: GRID_SIZE }, () =>
    Array.from({ length: GRID_SIZE }, () => 0)
  );
}

export function canPlacePiece(
  grid: Grid,
  piece: PieceShape,
  row: number,
  col: number
): boolean {
  const height = getPieceHeight(piece);
  const width = getPieceWidth(piece);

  for (let r = 0; r < height; r++) {
    for (let c = 0; c < width; c++) {
      if (piece.shape[r][c] === 0) continue;

      const gridRow = row + r;
      const gridCol = col + c;

      // Out of bounds
      if (gridRow < 0 || gridRow >= GRID_SIZE || gridCol < 0 || gridCol >= GRID_SIZE) {
        return false;
      }

      // Cell already occupied
      if (grid[gridRow][gridCol] !== 0) {
        return false;
      }
    }
  }

  return true;
}

export function placePiece(
  grid: Grid,
  piece: PieceShape,
  row: number,
  col: number,
  colorIndex: number
): Grid {
  const newGrid = grid.map((r) => [...r]);
  const height = getPieceHeight(piece);
  const width = getPieceWidth(piece);

  for (let r = 0; r < height; r++) {
    for (let c = 0; c < width; c++) {
      if (piece.shape[r][c] === 1) {
        newGrid[row + r][col + c] = colorIndex;
      }
    }
  }

  return newGrid;
}

export function findCompletedLines(grid: Grid): { rows: number[]; cols: number[] } {
  const rows: number[] = [];
  const cols: number[] = [];

  // Check rows
  for (let r = 0; r < GRID_SIZE; r++) {
    if (grid[r].every((cell) => cell !== 0)) {
      rows.push(r);
    }
  }

  // Check columns
  for (let c = 0; c < GRID_SIZE; c++) {
    let complete = true;
    for (let r = 0; r < GRID_SIZE; r++) {
      if (grid[r][c] === 0) {
        complete = false;
        break;
      }
    }
    if (complete) {
      cols.push(c);
    }
  }

  return { rows, cols };
}

export function clearLines(grid: Grid): ClearResult {
  const { rows, cols } = findCompletedLines(grid);
  const totalLines = rows.length + cols.length;

  if (totalLines === 0) {
    return {
      grid,
      linesCleared: 0,
      cellsCleared: 0,
      clearedRows: [],
      clearedCols: [],
      clearedCells: [],
    };
  }

  const newGrid = grid.map((r) => [...r]);
  const clearedCells: ClearedCell[] = [];

  const clearCell = (r: number, c: number) => {
    if (newGrid[r][c] !== 0) {
      clearedCells.push({ row: r, col: c, colorIndex: newGrid[r][c] });
      newGrid[r][c] = 0;
    }
  };

  // Clear completed rows, then columns (a cell at a crossing is only counted once)
  for (const r of rows) {
    for (let c = 0; c < GRID_SIZE; c++) clearCell(r, c);
  }
  for (const c of cols) {
    for (let r = 0; r < GRID_SIZE; r++) clearCell(r, c);
  }

  return {
    grid: newGrid,
    linesCleared: totalLines,
    cellsCleared: clearedCells.length,
    clearedRows: rows,
    clearedCols: cols,
    clearedCells,
  };
}

export function canPlaceAnyPiece(grid: Grid, pieces: PieceShape[]): boolean {
  for (const piece of pieces) {
    const height = getPieceHeight(piece);
    const width = getPieceWidth(piece);
    for (let r = 0; r <= GRID_SIZE - height; r++) {
      for (let c = 0; c <= GRID_SIZE - width; c++) {
        if (canPlacePiece(grid, piece, r, c)) {
          return true;
        }
      }
    }
  }
  return false;
}

export function isGameOver(grid: Grid, pieces: PieceShape[]): boolean {
  // Filter out already-placed pieces (null entries)
  const remainingPieces = pieces.filter(Boolean);
  if (remainingPieces.length === 0) return false;
  return !canPlaceAnyPiece(grid, remainingPieces);
}

const MAX_DRAWS = 10;
const PIECES_BY_SIZE = [...PIECES].sort((a, b) => getPieceCellCount(a) - getPieceCellCount(b));

// A new set where at least one piece fits the grid, so a set never ends the game as it is dealt.
// Draws again a few times, then swaps the first piece for the smallest one that fits.
export function drawPlayablePieces(grid: Grid, count: number, random: () => number = Math.random): PieceShape[] {
  let pieces = getRandomPieces(count, random);
  for (let draw = 1; draw < MAX_DRAWS && !canPlaceAnyPiece(grid, pieces); draw++) {
    pieces = getRandomPieces(count, random);
  }
  if (canPlaceAnyPiece(grid, pieces)) return pieces;

  const fitting = PIECES_BY_SIZE.find((piece) => canPlaceAnyPiece(grid, [piece]));
  return fitting ? [fitting, ...pieces.slice(1)] : pieces;
}
