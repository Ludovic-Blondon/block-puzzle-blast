import { useCallback, useRef, useState } from 'react';
import type { HostInstance } from 'react-native';
import { GRID_SIZE, CELL_GAP } from '../constants/config';
import { canPlacePiece } from '../game/engine';
import { PieceShape, getPieceHeight, getPieceWidth } from '../game/pieces';
import { useGameStore } from '../store/gameStore';
import { hapticError } from '../utils/haptics';

interface GridCell {
  row: number;
  col: number;
}

interface GridRect {
  x: number;
  y: number;
  width: number;
}

// Where the dragged piece would land, drawn on the grid: red when it does not fit
interface Ghost {
  cells: GridCell[];
  valid: boolean;
}

const NO_GHOST: Ghost = { cells: [], valid: false };

// Top-left cell of the piece when it is centered on the given cell
function centerPieceOn(piece: PieceShape, cell: GridCell): GridCell {
  return {
    row: cell.row - Math.floor(getPieceHeight(piece) / 2),
    col: cell.col - Math.floor(getPieceWidth(piece) / 2),
  };
}

// Top-left cell of the piece when the finger is at (x, y) in the window, the piece being centered
// on the cell under the finger. Null outside the grid.
function getPieceOrigin(rect: GridRect | null, piece: PieceShape, x: number, y: number): GridCell | null {
  if (!rect) return null;
  const cellSize = (rect.width - CELL_GAP * (GRID_SIZE + 1)) / GRID_SIZE;
  const col = Math.floor((x - rect.x - CELL_GAP) / (cellSize + CELL_GAP));
  const row = Math.floor((y - rect.y - CELL_GAP) / (cellSize + CELL_GAP));
  if (row < 0 || row >= GRID_SIZE || col < 0 || col >= GRID_SIZE) return null;
  return centerPieceOn(piece, { row, col });
}

function getPieceCells(piece: PieceShape, origin: GridCell): GridCell[] {
  const cells: GridCell[] = [];
  piece.shape.forEach((shapeRow, r) =>
    shapeRow.forEach((filled, c) => {
      if (filled) cells.push({ row: origin.row + r, col: origin.col + c });
    })
  );
  return cells;
}

// Drag and drop of tray pieces onto the grid: the ghost preview while dragging, the placement on
// release. Also places a piece on a tapped cell, the alternative to dragging. The callbacks read the
// game store when called, so they never change.
export function usePieceDrag() {
  const gridViewRef = useRef<HostInstance>(null);
  const gridRect = useRef<GridRect | null>(null);
  const [ghost, setGhost] = useState<Ghost>(NO_GHOST);
  // Piece and cell of the current ghost: move events fire many times per cell, the ghost only
  // changes (and the board re-renders) when the piece moves to another cell
  const ghostTarget = useRef<string | null>(null);

  const onGridLayout = useCallback(() => {
    gridViewRef.current?.measureInWindow((x, y, width) => {
      gridRect.current = { x, y, width };
    });
  }, []);

  const clearGhost = useCallback(() => {
    ghostTarget.current = null;
    setGhost(NO_GHOST);
  }, []);

  const onDragMove = useCallback((pieceIndex: number, x: number, y: number) => {
    const { currentPieces, grid } = useGameStore.getState();
    const gamePiece = currentPieces[pieceIndex];
    if (!gamePiece) return;

    const origin = getPieceOrigin(gridRect.current, gamePiece.piece, x, y);
    const target = origin ? `${pieceIndex}:${origin.row}:${origin.col}` : null;
    if (target === ghostTarget.current) return;
    ghostTarget.current = target;

    setGhost(
      origin
        ? {
            cells: getPieceCells(gamePiece.piece, origin),
            valid: canPlacePiece(grid, gamePiece.piece, origin.row, origin.col),
          }
        : NO_GHOST
    );
  }, []);

  const onDragEnd = useCallback(
    (pieceIndex: number, x: number, y: number) => {
      clearGhost();
      const { currentPieces, tryPlacePiece } = useGameStore.getState();
      const gamePiece = currentPieces[pieceIndex];
      const origin = gamePiece ? getPieceOrigin(gridRect.current, gamePiece.piece, x, y) : null;
      if (!origin) return;
      if (!tryPlacePiece(pieceIndex, origin.row, origin.col)) hapticError();
    },
    [clearGhost]
  );

  // Places the piece centered on the cell, as if it were dropped there. False when it does not fit.
  const placeOnCell = useCallback((pieceIndex: number, row: number, col: number) => {
    const { currentPieces, tryPlacePiece } = useGameStore.getState();
    const gamePiece = currentPieces[pieceIndex];
    if (!gamePiece) return false;
    const origin = centerPieceOn(gamePiece.piece, { row, col });
    const placed = tryPlacePiece(pieceIndex, origin.row, origin.col);
    if (!placed) hapticError();
    return placed;
  }, []);

  return {
    gridViewRef,
    onGridLayout,
    ghostCells: ghost.cells,
    ghostValid: ghost.valid,
    onDragMove,
    onDragEnd,
    onDragCancel: clearGhost,
    placeOnCell,
  };
}
