import { Grid } from './engine';
import { PieceShape } from './pieces';
import { GRID_SIZE } from '../constants/config';

export function applyBomb(grid: Grid, centerRow: number, centerCol: number): Grid {
  const newGrid = grid.map((r) => [...r]);
  for (let r = centerRow - 1; r <= centerRow + 1; r++) {
    for (let c = centerCol - 1; c <= centerCol + 1; c++) {
      if (r >= 0 && r < GRID_SIZE && c >= 0 && c < GRID_SIZE) {
        newGrid[r][c] = 0;
      }
    }
  }
  return newGrid;
}

export function applyClearRow(grid: Grid, row: number): Grid {
  if (row < 0 || row >= GRID_SIZE) return grid;
  const newGrid = grid.map((r) => [...r]);
  for (let c = 0; c < GRID_SIZE; c++) {
    newGrid[row][c] = 0;
  }
  return newGrid;
}

export function rotatePiece(piece: PieceShape): PieceShape {
  const rows = piece.shape.length;
  const cols = piece.shape[0].length;
  const rotated: number[][] = [];

  for (let c = 0; c < cols; c++) {
    const newRow: number[] = [];
    for (let r = rows - 1; r >= 0; r--) {
      newRow.push(piece.shape[r][c]);
    }
    rotated.push(newRow);
  }

  return {
    ...piece,
    shape: rotated,
  };
}
