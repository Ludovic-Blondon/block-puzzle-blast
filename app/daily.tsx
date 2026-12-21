import React, { useEffect, useRef } from 'react';
import { View, StyleSheet, Pressable, Text } from 'react-native';
import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useShallow } from 'zustand/react/shallow';
import { useGameStore } from '../src/store/gameStore';
import { usePlayerStore } from '../src/store/playerStore';
import { COLORS } from '../src/utils/colors';
import { useTheme, useThemedStyles, ThemeColors } from '../src/utils/ThemeContext';
import { DAILY_CHALLENGE_COINS, MODE_CONFIGS } from '../src/constants/config';
import { getTodayKey } from '../src/utils/date';
import GameBoard from '../src/components/GameBoard';
import GameOverModal from '../src/components/GameOverModal';
import { soundManager } from '../src/audio/SoundManager';
import { useGameSession } from '../src/hooks/useGameSession';

export default function DailyScreen() {
  const styles = useThemedStyles(createStyles);
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  useGameSession('daily');

  const {
    isGameOver, dailyMovesLeft, dailyObjective, dailyLinesCleared, dailyCompleted, dailyRewarded,
    lastScoreResult, startNewGame,
  } = useGameStore(
    useShallow((s) => ({
      isGameOver: s.isGameOver,
      lastScoreResult: s.lastScoreResult,
      dailyMovesLeft: s.dailyMovesLeft,
      dailyObjective: s.dailyObjective,
      dailyLinesCleared: s.dailyLinesCleared,
      dailyCompleted: s.dailyCompleted,
      dailyRewarded: s.dailyRewarded,
      startNewGame: s.startNewGame,
    }))
  );
  const lastDailyChallengeReward = usePlayerStore((s) => s.lastDailyChallengeReward);

  // The objective and its reward are recorded by the game store
  // Only when a move reaches the objective in front of the player, not when a completed run is resumed:
  // resuming clears the last move's result, even once the screen is open
  const wasCompleted = useRef(dailyCompleted);
  useEffect(() => {
    if (dailyCompleted && !wasCompleted.current && lastScoreResult) soundManager.play('achievement');
    wasCompleted.current = dailyCompleted;
  }, [dailyCompleted]);

  const success = dailyLinesCleared >= dailyObjective;
  const rewardAlreadyClaimed = !dailyRewarded && lastDailyChallengeReward === getTodayKey();

  return (
    <LinearGradient
      colors={[theme.background, theme.backgroundLight, theme.background]}
      style={[styles.container, { paddingTop: insets.top, paddingBottom: insets.bottom }]}
    >
      <View style={styles.topBar}>
        <Pressable style={styles.backButton} onPress={() => router.back()} accessibilityRole="button" accessibilityLabel={t('game.close')}>
          <Text style={styles.backText}>✕</Text>
        </Pressable>
        <Text style={styles.modeLabel}>{t('daily.title')}</Text>
        <View style={{ width: 36 }} />
      </View>

      {/* Objective and moves */}
      <View style={styles.objectiveBar}>
        <View style={styles.objectiveBox}>
          <Text style={styles.objectiveLabel}>{t('daily.lines')}</Text>
          <Text style={[styles.objectiveValue, success && styles.successText]}>
            {dailyLinesCleared}/{dailyObjective}
          </Text>
        </View>
        <View style={styles.objectiveBox}>
          <Text style={styles.objectiveLabel}>{t('daily.movesLeft')}</Text>
          <Text style={[styles.objectiveValue, dailyMovesLeft <= 3 && styles.urgentText]}>
            {dailyMovesLeft}
          </Text>
        </View>
      </View>

      {success && (
        <View style={styles.successBanner}>
          <Text style={styles.successBannerText}>{t('daily.challengeComplete')}</Text>
        </View>
      )}

      {rewardAlreadyClaimed && (
        <Text style={styles.rewardClaimedText}>{t('daily.rewardAlreadyClaimed')}</Text>
      )}

      <GameBoard />

      <GameOverModal
        visible={isGameOver}
        score={dailyLinesCleared}
        bestScore={dailyObjective}
        isNewBest={success}
        coinsEarned={dailyRewarded ? DAILY_CHALLENGE_COINS : 0}
        modeName={t('daily.mode')}
        isDaily
        onPlayAgain={() => startNewGame('daily')}
        onGoHome={() => router.back()}
      />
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
  modeLabel: { color: MODE_CONFIGS.daily.color, fontSize: 16, fontWeight: '800', letterSpacing: 2 },
  objectiveBar: {
    flexDirection: 'row', justifyContent: 'center', gap: 24, marginBottom: 8, paddingHorizontal: 16,
  },
  objectiveBox: { alignItems: 'center' },
  objectiveLabel: { color: COLORS.textMuted, fontSize: 10, fontWeight: '700', letterSpacing: 1 },
  objectiveValue: { color: COLORS.text, fontSize: 24, fontWeight: '800' },
  successText: { color: COLORS.success },
  urgentText: { color: COLORS.danger },
  successBanner: {
    backgroundColor: COLORS.success, paddingVertical: 8, marginHorizontal: 16, borderRadius: 12,
    alignItems: 'center', marginBottom: 8,
  },
  successBannerText: { color: COLORS.text, fontSize: 16, fontWeight: '800', letterSpacing: 2 },
  rewardClaimedText: {
    color: COLORS.textMuted, fontSize: 12, fontWeight: '600', textAlign: 'center', marginBottom: 8,
  },
});
