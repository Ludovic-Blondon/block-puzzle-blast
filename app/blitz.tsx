import React from 'react';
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
import GameBoard from '../src/components/GameBoard';
import ScoreDisplay from '../src/components/ScoreDisplay';
import GameOverModal from '../src/components/GameOverModal';
import StuckBanner from '../src/components/StuckBanner';
import BlitzTimer from '../src/components/BlitzTimer';
import { useGameSession } from '../src/hooks/useGameSession';

export default function BlitzScreen() {
  const styles = useThemedStyles(createStyles);
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  useGameSession('blitz');

  const { score, isGameOver, isStuck, sessionCoins, isNewBest, startNewGame, endGame } = useGameStore(
    useShallow((s) => ({
      score: s.score,
      isGameOver: s.isGameOver,
      isStuck: s.isStuck,
      sessionCoins: s.sessionCoins,
      isNewBest: s.isNewBest,
      startNewGame: s.startNewGame,
      endGame: s.endGame,
    }))
  );
  const { coins, bestScoreBlitz, powerUps } = usePlayerStore(
    useShallow((s) => ({ coins: s.coins, bestScoreBlitz: s.bestScoreBlitz, powerUps: s.powerUps }))
  );

  const powerUpsLeft = powerUps.bomb + powerUps.clearLine + powerUps.rotate;

  return (
    <LinearGradient
      colors={[theme.background, theme.backgroundLight, theme.background]}
      style={[styles.container, { paddingTop: insets.top, paddingBottom: insets.bottom }]}
    >
      <View style={styles.topBar}>
        <Pressable style={styles.backButton} onPress={() => router.back()} accessibilityRole="button" accessibilityLabel={t('game.close')}>
          <Text style={styles.backText}>✕</Text>
        </Pressable>
        <Text style={styles.modeLabel}>{t('blitz.title')}</Text>
        <View style={{ width: 36 }} />
      </View>

      <BlitzTimer />
      <View>
        <ScoreDisplay score={score} bestScore={bestScoreBlitz} coins={coins} />
        <StuckBanner visible={isStuck && !isGameOver && powerUpsLeft > 0} onGiveUp={endGame} />
      </View>

      <GameBoard withPowerUps />

      <GameOverModal visible={isGameOver} score={score} bestScore={Math.max(bestScoreBlitz, score)}
        isNewBest={isNewBest} coinsEarned={sessionCoins} modeName={t('blitz.mode')}
        onPlayAgain={() => startNewGame('blitz')} onGoHome={() => router.back()} />
    </LinearGradient>
  );
}

const createStyles = (theme: ThemeColors) => StyleSheet.create({
  container: { flex: 1 },
  topBar: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 16, marginBottom: 4,
  },
  backButton: {
    width: 36, height: 36, borderRadius: 18, backgroundColor: theme.surface,
    alignItems: 'center', justifyContent: 'center',
  },
  backText: { color: COLORS.textSecondary, fontSize: 18, fontWeight: '700' },
  modeLabel: { color: COLORS.warning, fontSize: 18, fontWeight: '800', letterSpacing: 2 },
});
