import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, Pressable, Animated, ScrollView, Linking, AppState } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { useShallow } from 'zustand/react/shallow';
import { usePlayerStore } from '../src/store/playerStore';
import { useGameStore } from '../src/store/gameStore';
import { COLORS, withAlpha } from '../src/utils/colors';
import { useTheme, useThemedStyles, ThemeColors } from '../src/utils/ThemeContext';
import { MODE_CONFIGS, GameMode, getLevelForXP, PRIVACY_POLICY_URL } from '../src/constants/config';
import DailyReward from '../src/components/DailyReward';
import MissionPanel from '../src/components/MissionPanel';
import { hapticMedium } from '../src/utils/haptics';
import { getTodayKey } from '../src/utils/date';
import { SavedGame } from '../src/store/savedGames';

const MODES: GameMode[] = ['classic', 'blitz', 'zen', 'daily'];

export default function HomeScreen() {
  const styles = useThemedStyles(createStyles);
  const theme = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const {
    bestScore,
    coins,
    xp,
    loaded,
    canClaimDailyReward,
    claimDailyReward,
    refreshMissions,
    hasCompletedTutorial,
    soundEnabled,
    setSoundEnabled,
  } = usePlayerStore(
    useShallow((s) => ({
      bestScore: s.bestScore,
      coins: s.coins,
      xp: s.xp,
      loaded: s.loaded,
      canClaimDailyReward: s.canClaimDailyReward,
      claimDailyReward: s.claimDailyReward,
      refreshMissions: s.refreshMissions,
      hasCompletedTutorial: s.hasCompletedTutorial,
      soundEnabled: s.soundEnabled,
      setSoundEnabled: s.setSoundEnabled,
    }))
  );
  const [showDailyReward, setShowDailyReward] = useState(false);
  const [selectedMode, setSelectedMode] = useState<GameMode>('classic');

  // An unfinished game of the selected mode (the app was closed, or zen was left) can be resumed.
  // Yesterday's daily challenge cannot: the app may stay open past midnight.
  const savedGame = useGameStore((s) => s.savedGames[selectedMode]);
  const resumableGame =
    savedGame && (selectedMode !== 'daily' || savedGame.dailySeed === getTodayKey()) ? savedGame : null;

  const headerAnim = useRef(new Animated.Value(0)).current;
  const contentAnim = useRef(new Animated.Value(0)).current;
  const playScaleAnim = useRef(new Animated.Value(0.85)).current;
  const playPressAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.stagger(200, [
      Animated.spring(headerAnim, { toValue: 1, useNativeDriver: true }),
      Animated.spring(contentAnim, { toValue: 1, useNativeDriver: true }),
    ]).start();

    Animated.spring(playScaleAnim, {
      toValue: 1,
      friction: 6,
      tension: 80,
      useNativeDriver: true,
    }).start();
  }, []);

  // The app can stay in memory for days: check for a new day (missions, daily reward) whenever this
  // screen is shown again and whenever the app comes back to the foreground. Leaving the screen
  // cancels the pending reward popup, so it never opens over the tutorial or a game.
  useFocusEffect(
    useCallback(() => {
      if (!loaded) return;
      let rewardTimer: ReturnType<typeof setTimeout> | undefined;
      const checkNewDay = () => {
        refreshMissions();
        if (canClaimDailyReward()) {
          clearTimeout(rewardTimer);
          rewardTimer = setTimeout(() => setShowDailyReward(true), 500);
        }
      };
      checkNewDay();
      const subscription = AppState.addEventListener('change', (state) => {
        if (state === 'active') checkNewDay();
      });
      return () => {
        subscription.remove();
        clearTimeout(rewardTimer);
      };
    }, [loaded])
  );

  // Auto-redirect to tutorial on first launch
  useEffect(() => {
    if (loaded && !hasCompletedTutorial) {
      router.push('/tutorial');
    }
  }, [loaded, hasCompletedTutorial]);

  const handlePlayMode = (mode: GameMode, resume: boolean) => {
    hapticMedium();
    // Start before navigating so the game screen's first render already shows the new game, never
    // the previous one (which would replay its rewards)
    const { startNewGame, resumeGame } = useGameStore.getState();
    if (!resume || !resumeGame(mode)) startNewGame(mode);
    if (mode === 'classic') router.push('/game');
    else if (mode === 'blitz') router.push('/blitz');
    else if (mode === 'zen') router.push('/zen');
    else if (mode === 'daily') router.push('/daily');
  };

  const handleShop = () => {
    hapticMedium();
    router.push('/shop');
  };

  const handleAchievements = () => {
    hapticMedium();
    router.push('/achievements');
  };

  const handleLeaderboard = () => {
    hapticMedium();
    router.push('/leaderboard');
  };

  const handleToggleSound = () => {
    hapticMedium();
    setSoundEnabled(!soundEnabled);
  };

  const handleOpenPrivacyPolicy = () => {
    Linking.openURL(PRIVACY_POLICY_URL).catch(() => {
      // No browser available
    });
  };

  const handleClaimDailyReward = () => {
    claimDailyReward();
    setShowDailyReward(false);
  };

  const fadeSlideDown = (anim: Animated.Value) => ({
    opacity: anim,
    transform: [
      {
        translateY: anim.interpolate({
          inputRange: [0, 1],
          outputRange: [-30, 0],
        }),
      },
    ],
  });

  const handlePlayPressIn = () => {
    Animated.spring(playPressAnim, {
      toValue: 0.95,
      useNativeDriver: true,
    }).start();
  };

  const handlePlayPressOut = () => {
    Animated.spring(playPressAnim, {
      toValue: 1,
      friction: 3,
      tension: 100,
      useNativeDriver: true,
    }).start();
  };

  const levelInfo = getLevelForXP(xp);
  const xpProgress = levelInfo.xpNext > 0 ? Math.min(levelInfo.xpCurrent / levelInfo.xpNext, 1) : 1;

  return (
    <LinearGradient
      colors={[theme.background, theme.backgroundLight, theme.background]}
      style={[styles.container, { paddingTop: insets.top }]}
    >
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: 60 + insets.bottom }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <Animated.View style={[styles.header, fadeSlideDown(headerAnim)]}>
          <Text style={styles.title}>{t('home.title')}</Text>
          <Text style={styles.titleAccent}>{t('home.subtitle')}</Text>
          <Pressable
            style={styles.soundButton}
            onPress={handleToggleSound}
            hitSlop={8}
            accessibilityRole="switch"
            accessibilityLabel={t('a11y.sound')}
            accessibilityState={{ checked: soundEnabled }}
          >
            <Text style={styles.soundIcon}>{soundEnabled ? '🔊' : '🔇'}</Text>
          </Pressable>
        </Animated.View>

        {/* Compact stat strip */}
        <View style={styles.statStrip}>
          <View style={styles.statStripSection}>
            <View style={styles.levelBadge}>
              <Text style={styles.levelBadgeText}>{levelInfo.level}</Text>
            </View>
            <View style={styles.levelInfo}>
              <Text style={styles.levelTitle}>{t('levels.' + levelInfo.titleKey)}</Text>
              <View style={styles.miniXPBar}>
                <View style={[styles.miniXPFill, { width: `${xpProgress * 100}%` }]} />
              </View>
            </View>
          </View>

          <View style={styles.statDivider} />

          <View style={styles.statStripItem}>
            <Text style={styles.statStripLabel}>{t('home.best')}</Text>
            <Text style={styles.statStripValue}>{bestScore.toLocaleString()}</Text>
          </View>

          <View style={styles.statDivider} />

          <View style={styles.statStripItem}>
            <Text style={styles.statStripLabel}>{t('home.coins')}</Text>
            <Text style={[styles.statStripValue, { color: COLORS.accentGold }]}>{coins}</Text>
          </View>
        </View>

        {/* Hero Play button */}
        <Animated.View style={[styles.playButtonWrapper, { transform: [{ scale: Animated.multiply(playScaleAnim, playPressAnim) }] }]}>
          <Pressable
            style={styles.playButton}
            onPress={() => handlePlayMode(selectedMode, resumableGame !== null)}
            onPressIn={handlePlayPressIn}
            onPressOut={handlePlayPressOut}
            accessibilityRole="button"
            accessibilityLabel={t(resumableGame ? 'a11y.resumeMode' : 'a11y.playMode', { mode: t('modes.' + selectedMode) })}
          >
            <Text style={styles.playButtonText}>{t(resumableGame ? 'home.resume' : 'home.play')}</Text>
            <Text style={styles.playButtonSubtext}>
              {resumableGame ? describeSavedGame(resumableGame, t) : t('modes.' + selectedMode)}
            </Text>
          </Pressable>
          {resumableGame && (
            <Pressable
              style={styles.newGameButton}
              onPress={() => handlePlayMode(selectedMode, false)}
              accessibilityRole="button"
              accessibilityLabel={t('a11y.newGameMode', { mode: t('modes.' + selectedMode) })}
            >
              <Text style={styles.newGameText}>{t('home.newGame')}</Text>
            </Pressable>
          )}
        </Animated.View>

        {/* Horizontal mode selector */}
        <Animated.View style={[styles.modeSection, fadeSlideDown(contentAnim)]}>
          <Text style={styles.modeSectionLabel}>{t('home.gameModes')}</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.modeScrollContent}
          >
            {MODES.map((mode) => {
              const config = MODE_CONFIGS[mode];
              const isSelected = mode === selectedMode;
              return (
                <Pressable
                  key={mode}
                  style={({ pressed }) => [
                    styles.modePill,
                    isSelected && [styles.modePillSelected, { borderColor: config.color, shadowColor: config.color }],
                    pressed && styles.modePillPressed,
                  ]}
                  onPress={() => setSelectedMode(mode)}
                  accessibilityRole="button"
                  accessibilityLabel={t('a11y.selectMode', { mode: t('modes.' + mode) })}
                  accessibilityState={{ selected: isSelected }}
                >
                  <Text style={styles.modePillIcon}>{config.icon}</Text>
                  <Text style={[styles.modePillName, isSelected && { color: config.color }]}>
                    {t('modes.' + mode)}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </Animated.View>

        {/* Missions */}
        <MissionPanel />

        <Pressable style={styles.privacyButton} onPress={handleOpenPrivacyPolicy} accessibilityRole="link">
          <Text style={styles.privacyText}>{t('home.privacyPolicy')}</Text>
        </Pressable>
      </ScrollView>

      {/* Fixed bottom navigation bar */}
      <View style={[styles.bottomNav, { paddingBottom: insets.bottom + 8 }]}>
        <Pressable
          style={({ pressed }) => [styles.navButton, pressed && styles.navButtonPressed]}
          onPress={handleShop}
          accessibilityRole="button"
          accessibilityLabel={t('a11y.openShop')}
        >
          <Text style={styles.navIcon}>🛒</Text>
          <Text style={styles.navText}>{t('home.shop')}</Text>
        </Pressable>

        <Pressable
          style={({ pressed }) => [styles.navButton, pressed && styles.navButtonPressed]}
          onPress={handleAchievements}
          accessibilityRole="button"
          accessibilityLabel={t('a11y.viewAchievements')}
        >
          <Text style={styles.navIcon}>🏆</Text>
          <Text style={styles.navText}>{t('home.achievements')}</Text>
        </Pressable>

        <Pressable
          style={({ pressed }) => [styles.navButton, pressed && styles.navButtonPressed]}
          onPress={handleLeaderboard}
          accessibilityRole="button"
          accessibilityLabel={t('a11y.viewLeaderboard')}
        >
          <Text style={styles.navIcon}>📊</Text>
          <Text style={styles.navText}>{t('home.scores')}</Text>
        </Pressable>
      </View>

      <DailyReward visible={showDailyReward} onClaim={handleClaimDailyReward} />
    </LinearGradient>
  );
}

// Where the saved game stands: its score, or its lines in zen and the daily challenge
function describeSavedGame(game: SavedGame, t: TFunction) {
  const mode = t('modes.' + game.mode);
  if (game.mode === 'zen') return t('home.resumeLines', { mode, count: game.zenLinesCleared });
  if (game.mode === 'daily') return t('home.resumeLines', { mode, count: game.dailyLinesCleared });
  return t('home.resumeScore', { mode, score: game.score.toLocaleString() });
}

const createStyles = (theme: ThemeColors) => StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingTop: 20,
  },
  header: {
    alignItems: 'center',
    marginBottom: 16,
  },
  title: {
    fontSize: 36,
    fontWeight: '800',
    color: COLORS.text,
    letterSpacing: 12,
  },
  titleAccent: {
    fontSize: 14,
    fontWeight: '800',
    color: theme.accent,
    letterSpacing: 6,
    marginTop: -2,
    opacity: 0.8,
  },
  soundButton: {
    position: 'absolute',
    top: 0,
    right: 20,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: theme.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  soundIcon: {
    fontSize: 16,
  },

  // Privacy policy link
  privacyButton: {
    alignSelf: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    marginTop: 8,
  },
  privacyText: {
    color: COLORS.textMuted,
    fontSize: 12,
    fontWeight: '600',
    textDecorationLine: 'underline',
  },

  // Compact stat strip
  statStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: withAlpha(theme.surface, 0.5),
    borderRadius: 20,
    marginHorizontal: 20,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 24,
  },
  statStripSection: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  levelBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: theme.accent,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  levelBadgeText: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: '800',
  },
  levelInfo: {
    flex: 1,
  },
  levelTitle: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '700',
    marginBottom: 3,
  },
  miniXPBar: {
    height: 4,
    backgroundColor: theme.grid,
    borderRadius: 2,
    overflow: 'hidden',
  },
  miniXPFill: {
    height: '100%',
    backgroundColor: theme.accent,
    borderRadius: 2,
  },
  statDivider: {
    width: 1,
    height: 24,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    marginHorizontal: 12,
  },
  statStripItem: {
    alignItems: 'center',
  },
  statStripLabel: {
    color: COLORS.textMuted,
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1,
    marginBottom: 2,
  },
  statStripValue: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: '800',
  },

  // Hero Play button
  playButtonWrapper: {
    marginHorizontal: 20,
    marginBottom: 24,
  },
  playButton: {
    backgroundColor: theme.accent,
    borderRadius: 20,
    paddingVertical: 18,
    alignItems: 'center',
    shadowColor: theme.accent,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 16,
    elevation: 8,
  },
  newGameButton: {
    alignSelf: 'center',
    marginTop: 8,
    paddingVertical: 6,
    paddingHorizontal: 16,
  },
  newGameText: {
    color: COLORS.textSecondary,
    fontSize: 14,
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
  playButtonText: {
    color: COLORS.text,
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: 4,
  },
  playButtonSubtext: {
    color: 'rgba(255, 255, 255, 0.6)',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 2,
    marginTop: 2,
  },

  // Mode selector
  modeSection: {
    marginBottom: 24,
  },
  modeSectionLabel: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 2,
    marginLeft: 24,
    marginBottom: 10,
  },
  modeScrollContent: {
    paddingHorizontal: 20,
    gap: 10,
  },
  modePill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.surface,
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 12,
    minWidth: 140,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  modePillSelected: {
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 4,
  },
  modePillPressed: {
    opacity: 0.7,
  },
  modePillIcon: {
    fontSize: 20,
    marginRight: 8,
  },
  modePillName: {
    color: COLORS.textSecondary,
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 1,
  },

  // Fixed bottom nav
  bottomNav: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    backgroundColor: withAlpha(theme.background, 0.92),
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255, 255, 255, 0.1)',
    paddingHorizontal: 16,
    paddingTop: 10,
    gap: 8,
  },
  navButton: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 6,
    gap: 3,
  },
  navButtonPressed: {
    opacity: 0.6,
  },
  navIcon: {
    fontSize: 22,
  },
  navText: {
    color: COLORS.textMuted,
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 1,
  },
});
