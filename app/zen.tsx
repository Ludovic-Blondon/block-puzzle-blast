import React from 'react';
import { View, StyleSheet, Pressable, Text } from 'react-native';
import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useGameStore } from '../src/store/gameStore';
import GameBoard from '../src/components/GameBoard';
import { useGameSession } from '../src/hooks/useGameSession';
import { COLORS } from '../src/utils/colors';
import { useTheme, useThemedStyles, ThemeColors } from '../src/utils/ThemeContext';

export default function ZenScreen() {
  const styles = useThemedStyles(createStyles);
  const theme = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();

  // Zen lines are recorded by the game store
  useGameSession('zen', { silent: true });
  const zenLinesCleared = useGameStore((s) => s.zenLinesCleared);

  return (
    <LinearGradient
      colors={[theme.background, theme.backgroundLight, theme.background]}
      style={[styles.container, { paddingTop: insets.top, paddingBottom: insets.bottom }]}
    >
      <View style={styles.topBar}>
        <Pressable style={styles.backButton} onPress={() => router.back()} accessibilityRole="button" accessibilityLabel={t('game.close')}>
          <Text style={styles.backText}>✕</Text>
        </Pressable>
        <Text style={styles.modeLabel}>{t('zen.title')}</Text>
        <View style={{ width: 36 }} />
      </View>

      {/* Lines counter instead of score */}
      <View style={styles.linesContainer}>
        <Text style={styles.linesLabel}>{t('zen.lines')}</Text>
        <Text style={styles.linesValue}>{zenLinesCleared}</Text>
      </View>

      <GameBoard />
    </LinearGradient>
  );
}

const createStyles = (theme: ThemeColors) => StyleSheet.create({
  container: { flex: 1 },
  topBar: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 16, marginBottom: 8,
  },
  backButton: {
    width: 36, height: 36, borderRadius: 18, backgroundColor: theme.surface,
    alignItems: 'center', justifyContent: 'center',
  },
  backText: { color: COLORS.textSecondary, fontSize: 18, fontWeight: '700' },
  modeLabel: { color: COLORS.success, fontSize: 18, fontWeight: '800', letterSpacing: 3 },
  linesContainer: { alignItems: 'center', marginBottom: 8 },
  linesLabel: { color: COLORS.textMuted, fontSize: 11, fontWeight: '700', letterSpacing: 1 },
  linesValue: { color: COLORS.success, fontSize: 32, fontWeight: '800' },
});
