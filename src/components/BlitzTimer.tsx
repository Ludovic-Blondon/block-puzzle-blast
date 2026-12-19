import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Animated, Platform } from 'react-native';
import { COLORS } from '../utils/colors';
import { useTheme, useThemedStyles, ThemeColors } from '../utils/ThemeContext';
import { BLITZ_DURATION } from '../constants/config';
import { useGameStore } from '../store/gameStore';

// Reads the time itself: it changes every second, and only the timer needs to re-render for it
export default function BlitzTimer() {
  const styles = useThemedStyles(createStyles);
  const theme = useTheme();
  const timeRemaining = useGameStore((s) => s.timeRemaining);
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const isUrgent = timeRemaining <= 10;
  // Combo time bonuses can push the time past the starting duration: the bar stays full
  const progress = Math.min(Math.max(timeRemaining / BLITZ_DURATION, 0), 1);

  useEffect(() => {
    if (isUrgent && timeRemaining > 0) {
      const pulse = Animated.sequence([
        Animated.timing(scaleAnim, { toValue: 1.15, duration: 200, useNativeDriver: true }),
        Animated.timing(scaleAnim, { toValue: 1, duration: 200, useNativeDriver: true }),
      ]);
      pulse.start();
      return () => pulse.stop();
    }
  }, [timeRemaining, isUrgent]);

  const minutes = Math.floor(timeRemaining / 60);
  const seconds = timeRemaining % 60;
  const display = `${minutes}:${String(seconds).padStart(2, '0')}`;

  return (
    <View style={styles.container}>
      <View style={styles.barOuter}>
        <View
          style={[
            styles.barFill,
            {
              width: `${progress * 100}%`,
              backgroundColor: isUrgent ? COLORS.danger : theme.accent,
            },
          ]}
        />
      </View>
      <Animated.View style={[styles.timeBox, isUrgent && styles.urgentBox, { transform: [{ scale: scaleAnim }] }]}>
        <Text style={[styles.timeText, isUrgent && styles.urgentText]}>{display}</Text>
      </Animated.View>
    </View>
  );
}

const createStyles = (theme: ThemeColors) => StyleSheet.create({
  container: {
    alignItems: 'center',
    paddingHorizontal: 16,
    marginBottom: 4,
  },
  barOuter: {
    width: '100%',
    height: 4,
    backgroundColor: theme.grid,
    borderRadius: 2,
    overflow: 'hidden',
    marginBottom: 4,
  },
  barFill: {
    height: '100%',
    borderRadius: 2,
  },
  timeBox: {
    backgroundColor: theme.surface,
    paddingHorizontal: 16,
    paddingVertical: 4,
    borderRadius: 12,
  },
  urgentBox: {
    backgroundColor: COLORS.danger,
  },
  timeText: {
    color: COLORS.text,
    fontSize: 20,
    fontWeight: '800',
    ...(Platform.OS === 'ios' && { fontVariant: ['tabular-nums'] as const }),
  },
  urgentText: {
    color: COLORS.text,
  },
});
