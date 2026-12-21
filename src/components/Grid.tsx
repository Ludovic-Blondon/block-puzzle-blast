import React, { useMemo, forwardRef, useCallback, useLayoutEffect, useRef } from 'react';
import { type HostInstance, View, StyleSheet, LayoutChangeEvent, Pressable, useWindowDimensions } from 'react-native';
import { useTranslation } from 'react-i18next';
import { GRID_SIZE, CELL_GAP } from '../constants/config';
import { useTheme } from '../utils/ThemeContext';
import { ClearedCell, Grid as GridType } from '../game/engine';
import { useReducedMotion } from '../hooks/useReducedMotion';
import Cell from './Cell';

interface GridProps {
  grid: GridType;
  ghostCells?: { row: number; col: number }[];
  ghostValid?: boolean;
  // Blocks removed by the last line clear, animated away on top of the (already cleared) grid
  clearedCells?: ClearedCell[];
  clearId?: number;
  onLayout?: (event: LayoutChangeEvent) => void;
  gridSize?: number;
  // Makes every cell a button: power-up targets, or where to place the selected piece
  onCellPress?: (row: number, col: number) => void;
  // What pressing a cell does, read by screen readers
  cellPressHint?: string;
}

const NO_CLEARED_CELLS: ClearedCell[] = [];

interface GridCellProps {
  row: number;
  col: number;
  colorIndex: number;
  size: number;
  isGhost: boolean;
  isGhostValid: boolean;
  clearingColor?: number;
  clearId?: number;
  reduceMotion?: boolean;
  pressable: boolean;
  // Never changes, so pressing works without rendering every cell again
  onPress: (row: number, col: number) => void;
  // Only for a cell that can be pressed
  accessibilityLabel?: string;
  accessibilityHint?: string;
}

// Pressable or not, every cell has the same wrapper: changing it would remount the cells, and those of
// the last line clear would play their animation again. Memoized: a drag over the grid renders only the
// cells under the piece's shadow.
const GridCell = React.memo(function GridCell({
  row,
  col,
  pressable,
  onPress,
  accessibilityLabel,
  accessibilityHint,
  ...cellProps
}: GridCellProps) {
  return (
    <Pressable
      disabled={!pressable}
      accessible={pressable}
      onPress={pressable ? () => onPress(row, col) : undefined}
      accessibilityRole={pressable ? 'button' : undefined}
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
    >
      <Cell {...cellProps} />
    </Pressable>
  );
});

const Grid = forwardRef<HostInstance, GridProps>(function Grid({
  grid,
  ghostCells = [],
  ghostValid = false,
  clearedCells = NO_CLEARED_CELLS,
  clearId,
  onLayout,
  gridSize: externalGridSize,
  onCellPress,
  cellPressHint,
}, ref) {
  const { t } = useTranslation();
  const theme = useTheme();
  const reduceMotion = useReducedMotion();
  const { width: screenWidth } = useWindowDimensions();
  const gridContainerSize = externalGridSize || screenWidth - 32;
  const cellSize = (gridContainerSize - CELL_GAP * (GRID_SIZE + 1)) / GRID_SIZE;

  const ghostSet = useMemo(() => {
    const set = new Set<string>();
    for (const { row, col } of ghostCells) {
      set.add(`${row}-${col}`);
    }
    return set;
  }, [ghostCells]);

  const onCellPressRef = useRef(onCellPress);
  useLayoutEffect(() => {
    onCellPressRef.current = onCellPress;
  });
  const pressCell = useCallback((row: number, col: number) => onCellPressRef.current?.(row, col), []);
  const pressable = !!onCellPress;

  const clearingColors = useMemo(() => {
    const colors = new Map<string, number>();
    for (const { row, col, colorIndex } of clearedCells) {
      colors.set(`${row}-${col}`, colorIndex);
    }
    return colors;
  }, [clearedCells]);

  return (
    <View
      ref={ref}
      style={[
        styles.grid,
        {
          width: gridContainerSize,
          height: gridContainerSize,
          backgroundColor: theme.grid,
        },
      ]}
      onLayout={onLayout}
      // A single element for screen readers, unless its cells can be pressed: each is then reachable
      accessible={!pressable}
      accessibilityLabel={t('a11y.grid')}
    >
      {grid.map((row, rowIndex) => (
        <View key={rowIndex} style={styles.row}>
          {row.map((cell, colIndex) => {
            const key = `${rowIndex}-${colIndex}`;
            const showGhost = ghostSet.has(key) && cell === 0;
            const clearingColor = clearingColors.get(key);
            return (
              <GridCell
                key={key}
                row={rowIndex}
                col={colIndex}
                colorIndex={showGhost ? 0 : cell}
                size={cellSize}
                isGhost={showGhost}
                // Only the shadow's cells show it: the others need not render again when it changes
                isGhostValid={showGhost && ghostValid}
                clearingColor={clearingColor}
                clearId={clearingColor ? clearId : undefined}
                reduceMotion={clearingColor ? reduceMotion : undefined}
                pressable={pressable}
                onPress={pressCell}
                accessibilityLabel={
                  pressable
                    ? t('a11y.cell', {
                        row: rowIndex + 1,
                        col: colIndex + 1,
                        state: t(cell === 0 ? 'a11y.cellEmpty' : 'a11y.cellFilled'),
                      })
                    : undefined
                }
                accessibilityHint={pressable ? cellPressHint : undefined}
              />
            );
          })}
        </View>
      ))}
    </View>
  );
});

export default Grid;

const styles = StyleSheet.create({
  grid: {
    borderRadius: 12,
    padding: CELL_GAP,
    alignSelf: 'center',
  },
  row: {
    flexDirection: 'row',
  },
});
