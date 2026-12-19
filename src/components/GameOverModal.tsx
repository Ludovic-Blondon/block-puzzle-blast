import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Pressable, Modal, Animated, Share } from 'react-native';
import Constants from 'expo-constants';
import { useTranslation } from 'react-i18next';
import { COLORS } from '../utils/colors';
import { useThemedStyles, ThemeColors } from '../utils/ThemeContext';

interface GameOverModalProps {
  visible: boolean;
  score: number;
  bestScore: number;
  isNewBest: boolean;
  coinsEarned: number;
  modeName?: string;
  // Daily challenge: score is the lines cleared, bestScore the objective and isNewBest its success
  isDaily?: boolean;
  onPlayAgain: () => void;
  onGoHome: () => void;
}

export default function GameOverModal({
  visible,
  score,
  bestScore,
  isNewBest,
  coinsEarned,
  modeName,
  isDaily = false,
  onPlayAgain,
  onGoHome,
}: GameOverModalProps) {
  const styles = useThemedStyles(createStyles);
  const { t } = useTranslation();
  const classicName = t('game.classic');
  const mode = modeName ?? classicName;
  const slideAnim = useRef(new Animated.Value(300)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      slideAnim.setValue(300);
      fadeAnim.setValue(0);
      const animation = Animated.parallel([
        Animated.spring(slideAnim, { toValue: 0, useNativeDriver: true, damping: 15 }),
        Animated.timing(fadeAnim, { toValue: 1, duration: 200, useNativeDriver: true }),
      ]);
      animation.start();
      return () => animation.stop();
    }
  }, [visible]);

  const handleShare = async () => {
    try {
      const app = Constants.expoConfig?.name ?? 'Block Puzzle Blast';
      await Share.share({
        message: isDaily
          ? t('gameOver.shareDaily', { lines: score, objective: bestScore, app })
          : t('gameOver.shareMessage', { score: score.toLocaleString(), mode, app }),
      });
    } catch {
      // Sharing not available
    }
  };

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onGoHome}>
      <Animated.View style={[styles.overlay, { opacity: fadeAnim }]}>
        <Animated.View style={[styles.modal, { transform: [{ translateY: slideAnim }] }]}>
          <Text style={styles.title}>{t('gameOver.title')}</Text>
          {mode !== classicName && <Text style={styles.modeLabel}>{mode}</Text>}

          {isNewBest && (
            <Text style={styles.newBest}>{isDaily ? t('daily.challengeComplete') : t('gameOver.newBest')}</Text>
          )}

          <View style={styles.scoreContainer}>
            <View style={styles.scoreRow}>
              <Text style={styles.scoreLabel}>{isDaily ? t('gameOver.lines') : t('gameOver.score')}</Text>
              <Text style={styles.scoreValue}>{score.toLocaleString()}</Text>
            </View>
            <View style={styles.scoreRow}>
              <Text style={styles.scoreLabel}>{isDaily ? t('gameOver.objective') : t('gameOver.best')}</Text>
              <Text style={styles.bestValue}>{bestScore.toLocaleString()}</Text>
            </View>
            <View style={styles.divider} />
            <View style={styles.scoreRow}>
              <Text style={styles.scoreLabel}>{t('gameOver.coinsEarned')}</Text>
              <Text style={styles.coinsValue}>+{coinsEarned}</Text>
            </View>
          </View>

          <Pressable style={styles.playButton} onPress={onPlayAgain} accessibilityRole="button" accessibilityLabel={t('a11y.playAgain')}>
            <Text style={styles.playButtonText}>{t('gameOver.playAgain')}</Text>
          </Pressable>

          <View style={styles.bottomButtons}>
            <Pressable style={styles.secondaryButton} onPress={handleShare} accessibilityRole="button" accessibilityLabel={t('a11y.shareScore')}>
              <Text style={styles.secondaryButtonText}>{t('gameOver.share')}</Text>
            </Pressable>
            <Pressable style={styles.secondaryButton} onPress={onGoHome} accessibilityRole="button" accessibilityLabel={t('backToHome')}>
              <Text style={styles.secondaryButtonText}>{t('gameOver.home')}</Text>
            </Pressable>
          </View>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}

const createStyles = (theme: ThemeColors) => StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: COLORS.overlay,
    justifyContent: 'center',
    alignItems: 'center',
  },
  modal: {
    backgroundColor: theme.backgroundLight,
    borderRadius: 24,
    padding: 32,
    width: '85%',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: theme.surfaceLight,
  },
  title: {
    fontSize: 32,
    fontWeight: '800',
    color: COLORS.text,
    letterSpacing: 2,
  },
  modeLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textSecondary,
    marginTop: 4,
    letterSpacing: 1,
  },
  newBest: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.accentGold,
    marginTop: 8,
    letterSpacing: 1,
  },
  scoreContainer: {
    width: '100%',
    marginTop: 24,
    marginBottom: 24,
  },
  scoreRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
  },
  scoreLabel: {
    color: COLORS.textSecondary,
    fontSize: 16,
    fontWeight: '600',
  },
  scoreValue: {
    color: COLORS.text,
    fontSize: 20,
    fontWeight: '800',
  },
  bestValue: {
    color: COLORS.accentGold,
    fontSize: 20,
    fontWeight: '800',
  },
  coinsValue: {
    color: COLORS.accentGold,
    fontSize: 20,
    fontWeight: '800',
  },
  divider: {
    height: 1,
    backgroundColor: theme.surfaceLight,
    marginVertical: 8,
  },
  playButton: {
    backgroundColor: theme.accent,
    paddingHorizontal: 48,
    paddingVertical: 16,
    borderRadius: 16,
    width: '100%',
    alignItems: 'center',
  },
  playButtonText: {
    color: COLORS.text,
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: 1,
  },
  bottomButtons: {
    flexDirection: 'row',
    gap: 16,
    marginTop: 12,
  },
  secondaryButton: {
    paddingVertical: 12,
    paddingHorizontal: 20,
  },
  secondaryButtonText: {
    color: COLORS.textSecondary,
    fontSize: 14,
    fontWeight: '700',
  },
});
