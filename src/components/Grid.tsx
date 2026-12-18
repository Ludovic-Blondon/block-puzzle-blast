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
  onCellPress?: (row: number, col: number) => void;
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
      accessible={true}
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
                <Pressable key={key} onPress={() => onCellPress(rowIndex, colIndex)}>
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
