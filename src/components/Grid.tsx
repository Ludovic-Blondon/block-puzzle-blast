import React, { useMemo, forwardRef } from 'react';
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
      accessible={!onCellPress}
      accessibilityLabel={t('a11y.grid')}
    >
      {grid.map((row, rowIndex) => (
        <View key={rowIndex} style={styles.row}>
          {row.map((cell, colIndex) => {
            const key = `${rowIndex}-${colIndex}`;
            const isGhost = ghostSet.has(key);
            const clearingColor = clearingColors.get(key);
            const cellElement = (
              <Cell
                key={key}
                colorIndex={isGhost && cell === 0 ? 0 : cell}
                size={cellSize}
                isGhost={isGhost && cell === 0}
                isGhostValid={ghostValid}
                clearingColor={clearingColor}
                clearId={clearingColor ? clearId : undefined}
                reduceMotion={clearingColor ? reduceMotion : undefined}
              />
            );

            if (onCellPress) {
              return (
                <Pressable
                  key={key}
                  onPress={() => onCellPress(rowIndex, colIndex)}
                  accessibilityRole="button"
                  accessibilityLabel={t('a11y.cell', {
                    row: rowIndex + 1,
                    col: colIndex + 1,
                    state: t(cell === 0 ? 'a11y.cellEmpty' : 'a11y.cellFilled'),
                  })}
                  accessibilityHint={cellPressHint}
                >
                  {cellElement}
                </Pressable>
              );
            }

            return cellElement;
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
