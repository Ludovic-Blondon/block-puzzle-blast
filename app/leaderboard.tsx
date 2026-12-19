import React, { useState } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView } from 'react-native';
import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { usePlayerStore } from '../src/store/playerStore';
import { COLORS } from '../src/utils/colors';
import { useTheme, useThemedStyles, ThemeColors } from '../src/utils/ThemeContext';
import { GameMode, MODE_CONFIGS } from '../src/constants/config';

const MODES: GameMode[] = ['classic', 'blitz', 'daily'];

export default function LeaderboardScreen() {
  const styles = useThemedStyles(createStyles);
  const theme = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const leaderboard = usePlayerStore((s) => s.leaderboard);
  const [selectedMode, setSelectedMode] = useState<GameMode>('classic');

  const filteredScores = leaderboard
    .filter((e) => e.mode === selectedMode)
    .sort((a, b) => b.score - a.score)
    .slice(0, 10);

  return (
    <LinearGradient
      colors={[theme.background, theme.backgroundLight, theme.background]}
      style={[styles.container, { paddingTop: insets.top }]}
    >
      <View style={styles.header}>
        <Pressable style={styles.backButton} onPress={() => router.back()} accessibilityRole="button" accessibilityLabel={t('backToHome')}>
          <Text style={styles.backText}>←</Text>
        </Pressable>
        <Text style={styles.title}>{t('leaderboard.title')}</Text>
        <View style={{ width: 36 }} />
      </View>

      {/* Mode tabs */}
      <View style={styles.tabs}>
        {MODES.map((mode) => (
          <Pressable
            key={mode}
            style={[styles.tab, selectedMode === mode && styles.tabActive]}
            onPress={() => setSelectedMode(mode)}
            accessibilityRole="tab"
            accessibilityLabel={t('a11y.leaderboardTab', { mode: t('modes.' + mode) })}
            accessibilityState={{ selected: selectedMode === mode }}
          >
            <Text style={[styles.tabText, selectedMode === mode && styles.tabTextActive]}>
              {MODE_CONFIGS[mode].icon} {t('modes.' + mode)}
            </Text>
          </Pressable>
        ))}
      </View>

      <ScrollView style={styles.scrollView} contentContainerStyle={styles.content}>
        {filteredScores.length === 0 && (
          <View style={styles.emptyState}>
            <Text style={styles.emptyIcon}>🏆</Text>
            <Text style={styles.emptyText}>{t('leaderboard.noScores')}</Text>
            <Text style={styles.emptySubtext}>{t('leaderboard.playToRecord', { mode: t('modes.' + selectedMode) })}</Text>
          </View>
        )}

        {filteredScores.map((entry, index) => (
          <View key={`${entry.date}-${entry.score}-${index}`} style={styles.row}>
            <Text style={[styles.rank, index < 3 && styles.topRank]}>
              {index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : `#${index + 1}`}
            </Text>
            <View style={styles.scoreInfo}>
              <Text style={styles.scoreValue}>
                {/* Daily results are ranked by lines cleared, the challenge's objective */}
                {entry.mode === 'daily'
                  ? t('leaderboard.lines', { count: entry.score })
                  : entry.score.toLocaleString()}
              </Text>
              <Text style={styles.scoreDate}>{entry.date}</Text>
            </View>
          </View>
        ))}
      </ScrollView>
    </LinearGradient>
  );
}

const createStyles = (theme: ThemeColors) => StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, marginBottom: 16,
  },
  backButton: {
    width: 36, height: 36, borderRadius: 18, backgroundColor: theme.surface,
    alignItems: 'center', justifyContent: 'center',
  },
  backText: { color: COLORS.textSecondary, fontSize: 18, fontWeight: '700' },
  title: { fontSize: 20, fontWeight: '800', color: COLORS.text, letterSpacing: 2 },
  tabs: {
    flexDirection: 'row', paddingHorizontal: 16, gap: 8, marginBottom: 16,
  },
  tab: {
    flex: 1, paddingVertical: 10, borderRadius: 12, backgroundColor: theme.surface,
    alignItems: 'center',
  },
  tabActive: { backgroundColor: theme.accent },
  tabText: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '700' },
  tabTextActive: { color: COLORS.text },
  scrollView: { flex: 1 },
  content: { padding: 16, gap: 8 },
  emptyState: { alignItems: 'center', paddingVertical: 48 },
  emptyIcon: { fontSize: 48, marginBottom: 12 },
  emptyText: { color: COLORS.text, fontSize: 18, fontWeight: '800' },
  emptySubtext: { color: COLORS.textMuted, fontSize: 14, marginTop: 4 },
  row: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: theme.surface,
    borderRadius: 14, padding: 16,
  },
  rank: { fontSize: 18, fontWeight: '800', color: COLORS.textSecondary, minWidth: 44 },
  topRank: { fontSize: 24 },
  scoreInfo: { flex: 1, alignItems: 'flex-end' },
  scoreValue: { color: COLORS.text, fontSize: 20, fontWeight: '800' },
  scoreDate: { color: COLORS.textMuted, fontSize: 11, marginTop: 2 },
});
