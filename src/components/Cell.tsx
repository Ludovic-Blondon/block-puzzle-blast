import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { COLORS } from '../utils/colors';
import { useTheme } from '../utils/ThemeContext';

interface CellProps {
  colorIndex: number;
  size: number;
  isGhost?: boolean;
  isGhostValid?: boolean;
  // Color of the block this cell held before a line clear: drawn on top and animated away
  clearingColor?: number;
  // Changes on every line clear, so a cell cleared twice in a row animates again
  clearId?: number;
  reduceMotion?: boolean;
}

function Cell({ colorIndex, size, isGhost, isGhostValid, clearingColor, clearId, reduceMotion }: CellProps) {
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const opacityAnim = useRef(new Animated.Value(1)).current;
  const theme = useTheme();
  const borderRadius = size * 0.15;

  const backgroundColor =
    isGhost
      ? isGhostValid
        ? COLORS.ghostValid
        : COLORS.ghostInvalid
      : colorIndex > 0
      ? theme.blockColors[(colorIndex - 1) % theme.blockColors.length]
      : theme.cellEmpty;

  useEffect(() => {
    if (!clearingColor) return;
    scaleAnim.setValue(1);
    opacityAnim.setValue(1);
    const fade = Animated.timing(opacityAnim, { toValue: 0, duration: 300, useNativeDriver: true });
    const animation = reduceMotion
      ? fade
      : Animated.parallel([
          Animated.sequence([
            Animated.spring(scaleAnim, { toValue: 1.2, useNativeDriver: true, speed: 50 }),
            Animated.timing(scaleAnim, { toValue: 0, duration: 200, useNativeDriver: true }),
          ]),
          fade,
        ]);
    animation.start();
    return () => animation.stop();
  }, [clearId, clearingColor, reduceMotion]);

  return (
    <View
      style={[
        styles.cell,
        { width: size, height: size, backgroundColor, borderRadius },
        colorIndex > 0 && !isGhost && styles.filledCell,
      ]}
    >
      {clearingColor ? (
        <Animated.View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            {
              backgroundColor: theme.blockColors[(clearingColor - 1) % theme.blockColors.length],
              borderRadius,
              opacity: opacityAnim,
              transform: [{ scale: scaleAnim }],
            },
          ]}
        />
      ) : null}
    </View>
  );
}

export default React.memo(Cell);

const styles = StyleSheet.create({
  cell: {
    margin: 1,
  },
  filledCell: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.3,
    shadowRadius: 2,
    elevation: 3,
  },
});
