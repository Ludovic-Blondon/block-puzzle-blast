import React, { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { CELL_GAP, GRID_SIZE } from '../../constants/config';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { LineAxis } from '../../game/powerups';

// A beam sweeps the cleared row from left to right, or the cleared column from top to bottom
interface LineSweepProps {
  axis: LineAxis;
  index: number;
  cellSize: number;
  gridWidth: number;
  trigger: number;
  onComplete: () => void;
}

export default function LineSweep({
  axis,
  index,
  cellSize,
  gridWidth,
  trigger,
  onComplete,
}: LineSweepProps) {
  const reduceMotion = useReducedMotion();
  const [active, setActive] = useState(false);
  const beamPosition = useRef(new Animated.Value(0)).current;
  const beamOpacity = useRef(new Animated.Value(0)).current;
  const cellAnims = useRef<{ scale: Animated.Value; opacity: Animated.Value }[]>([]);

  useEffect(() => {
    if (trigger === 0) return;
    if (reduceMotion) { onComplete(); return; }

    // Create per-cell values
    cellAnims.current = Array.from({ length: GRID_SIZE }, () => ({
      scale: new Animated.Value(1),
      opacity: new Animated.Value(1),
    }));
    beamPosition.setValue(0);
    beamOpacity.setValue(1);
    setActive(true);

    const sweepDuration = 400;
    const staggerDelay = sweepDuration / GRID_SIZE; // 40ms per cell

    // Beam sweep along the line (the grid is square: same distance either way)
    const beamAnim = Animated.sequence([
      Animated.timing(beamPosition, { toValue: gridWidth, duration: sweepDuration, useNativeDriver: true }),
      Animated.timing(beamOpacity, { toValue: 0, duration: 100, useNativeDriver: true }),
    ]);

    // Cell animations: each cell flashes and shrinks as beam passes
    const cellAnimations = cellAnims.current.map((anim, cellIndex) =>
      Animated.sequence([
        Animated.delay(cellIndex * staggerDelay),
        Animated.parallel([
          Animated.sequence([
            Animated.timing(anim.scale, { toValue: 1.2, duration: 60, useNativeDriver: true }),
            Animated.timing(anim.scale, { toValue: 0, duration: 150, useNativeDriver: true }),
          ]),
          Animated.sequence([
            Animated.delay(60),
            Animated.timing(anim.opacity, { toValue: 0, duration: 150, useNativeDriver: true }),
          ]),
        ]),
      ])
    );

    const composite = Animated.parallel([beamAnim, ...cellAnimations]);

    composite.start(() => {
      setActive(false);
      onComplete();
    });

    return () => composite.stop();
  }, [trigger]);

  if (!active) return null;

  const lineOffset = CELL_GAP + index * (cellSize + CELL_GAP);
  const isRow = axis === 'row';

  return (
    <View style={styles.container} pointerEvents="none">
      {/* Per-cell flash + shrink */}
      {cellAnims.current.map((anim, cellIndex) => {
        const cellOffset = CELL_GAP + cellIndex * (cellSize + CELL_GAP);
        return (
          <Animated.View
            key={`cell-${cellIndex}`}
            style={[
              styles.cellOverlay,
              {
                left: isRow ? cellOffset : lineOffset,
                top: isRow ? lineOffset : cellOffset,
                width: cellSize,
                height: cellSize,
                borderRadius: 3,
                backgroundColor: '#0ea5e9',
                opacity: anim.opacity,
                transform: [{ scale: anim.scale }],
              },
            ]}
          />
        );
      })}

      {/* Sweep beam */}
      <Animated.View
        style={[
          styles.beam,
          isRow
            ? { left: 0, top: lineOffset - 2, width: 4, height: cellSize + 4 }
            : { top: 0, left: lineOffset - 2, height: 4, width: cellSize + 4 },
          {
            opacity: beamOpacity,
            transform: [isRow ? { translateX: beamPosition } : { translateY: beamPosition }],
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFill,
    zIndex: 285,
  },
  cellOverlay: {
    position: 'absolute',
  },
  beam: {
    position: 'absolute',
    backgroundColor: 'rgba(14, 165, 233, 0.8)',
    borderRadius: 2,
    shadowColor: '#0ea5e9',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 8,
    elevation: 4,
  },
});
