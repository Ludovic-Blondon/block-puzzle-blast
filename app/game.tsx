import React, { useEffect, useRef, useState } from 'react';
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
import LevelUpBanner from '../src/components/effects/LevelUpBanner';
import { soundManager } from '../src/audio/SoundManager';
import { useGameSession } from '../src/hooks/useGameSession';

export default function GameScreen() {
  const styles = useThemedStyles(createStyles);
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  useGameSession('classic');

  const { score, isGameOver, isStuck, sessionCoins, isNewBest, level, startNewGame, endGame } = useGameStore(
    useShallow((s) => ({
      score: s.score,
      isGameOver: s.isGameOver,
      isStuck: s.isStuck,
      sessionCoins: s.sessionCoins,
      isNewBest: s.isNewBest,
      level: s.level,
      startNewGame: s.startNewGame,
      endGame: s.endGame,
    }))
  );
  const { coins, bestScore, powerUps } = usePlayerStore(
    useShallow((s) => ({ coins: s.coins, bestScore: s.bestScore, powerUps: s.powerUps }))
  );

  const [showLevelUp, setShowLevelUp] = useState(false);
  const [levelUpLevel, setLevelUpLevel] = useState(1);

  // A level above the one shown is a level up. A resumed game opens at its level: no banner for it.
  const shownLevel = useRef(level);
  useEffect(() => {
    const isLevelUp = level > shownLevel.current;
    shownLevel.current = level;
    if (isLevelUp) {
      setLevelUpLevel(level);
      setShowLevelUp(true);
      soundManager.play('levelUp');
    }
  }, [level]);

  const powerUpsLeft = powerUps.bomb + powerUps.clearLine + powerUps.rotate;

  return (
    <LinearGradient
      colors={[theme.background, theme.backgroundLight, theme.background]}
      style={[styles.container, { paddingTop: insets.top, paddingBottom: insets.bottom }]}
    >
      {/* Level up banner */}
      <LevelUpBanner
        level={levelUpLevel}
        visible={showLevelUp}
        onDone={() => setShowLevelUp(false)}
      />

      {/* Top bar */}
      <View style={styles.topBar}>
        <Pressable style={styles.backButton} onPress={() => router.back()} accessibilityRole="button" accessibilityLabel={t('game.close')}>
          <Text style={styles.backText}>✕</Text>
        </Pressable>
        <View style={styles.levelBadge}>
          <Text style={styles.levelText}>{t('game.level', { level })}</Text>
        </View>
      </View>

      {/* Score, covered by the stuck banner when no piece fits but a power-up can still help */}
      <View>
        <ScoreDisplay score={score} bestScore={bestScore} coins={coins} />
        <StuckBanner visible={isStuck && !isGameOver && powerUpsLeft > 0} onGiveUp={endGame} />
      </View>

      <GameBoard withPowerUps />

      <GameOverModal
        visible={isGameOver}
        score={score}
        bestScore={Math.max(bestScore, score)}
        isNewBest={isNewBest}
        coinsEarned={sessionCoins}
        modeName={t('game.classic')}
        onPlayAgain={() => startNewGame('classic')}
        onGoHome={() => router.back()}
      />
    </LinearGradient>
  );
}

const createStyles = (theme: ThemeColors) => StyleSheet.create({
  container: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    marginBottom: 8,
  },
  backButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: theme.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backText: {
    color: COLORS.textSecondary,
    fontSize: 18,
    fontWeight: '700',
  },
  levelBadge: {
    backgroundColor: theme.surface,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 10,
  },
  levelText: {
    color: COLORS.accentGold,
    fontSize: 14,
    fontWeight: '800',
  },
});
