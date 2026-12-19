import React from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { useTranslation } from 'react-i18next';
import { COLORS } from '../utils/colors';
import { useThemedStyles, ThemeColors } from '../utils/ThemeContext';
import { PowerUpType } from '../constants/config';
import { LineAxis } from '../game/powerups';

interface PowerUpBarProps {
  powerUps: Record<PowerUpType, number>;
  activePowerUp: PowerUpType | null;
  onSelect: (type: PowerUpType) => void;
  // Shown next to the Clear power-up while it is active, to switch between row and column
  clearLineAxis: LineAxis;
  onToggleClearLineAxis: () => void;
}

const POWERUP_INFO: Record<PowerUpType, { icon: string; labelKey: string }> = {
  bomb: { icon: '💣', labelKey: 'powerUps.bomb' },
  clearLine: { icon: '⚡', labelKey: 'powerUps.clearLine' },
  rotate: { icon: '🔄', labelKey: 'powerUps.rotate' },
};

function PowerUpBar({ powerUps, activePowerUp, onSelect, clearLineAxis, onToggleClearLineAxis }: PowerUpBarProps) {
  const styles = useThemedStyles(createStyles);
  const { t } = useTranslation();
  return (
    <View style={styles.container}>
      {(Object.keys(POWERUP_INFO) as PowerUpType[]).map((type) => {
        const info = POWERUP_INFO[type];
        const count = powerUps[type];
        const isActive = activePowerUp === type;

        const button = (
          <Pressable
            key={type}
            style={[styles.button, isActive && styles.activeButton, count === 0 && styles.disabledButton]}
            onPress={() => count > 0 && onSelect(type)}
            disabled={count === 0}
            accessibilityRole="button"
            accessibilityLabel={t('a11y.powerUp', { name: t(info.labelKey), count })}
            accessibilityState={{ selected: isActive, disabled: count === 0 }}
          >
            <Text style={styles.icon}>{info.icon}</Text>
            <Text style={[styles.label, count === 0 && styles.disabledLabel]}>
              {t(info.labelKey)}
            </Text>
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{count}</Text>
            </View>
          </Pressable>
        );
        if (type !== 'clearLine' || !isActive) return button;

        const axisName = t(clearLineAxis === 'row' ? 'powerUps.row' : 'powerUps.column');
        return (
          <React.Fragment key={type}>
            {button}
            <Pressable
              style={[styles.button, styles.axisButton]}
              onPress={onToggleClearLineAxis}
              accessibilityRole="button"
              accessibilityLabel={t('a11y.clearLineAxis', { axis: axisName })}
            >
              <Text style={styles.icon}>{clearLineAxis === 'row' ? '↔️' : '↕️'}</Text>
              <Text style={styles.label}>{axisName}</Text>
            </Pressable>
          </React.Fragment>
        );
      })}
    </View>
  );
}

export default React.memo(PowerUpBar);

const createStyles = (theme: ThemeColors) => StyleSheet.create({
  container: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 12,
    paddingVertical: 8,
  },
  button: {
    alignItems: 'center',
    backgroundColor: theme.surface,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 12,
    // Always there, so that selecting a power-up does not resize the bar (and the grid with it)
    borderWidth: 2,
    borderColor: 'transparent',
    minWidth: 70,
    position: 'relative',
  },
  activeButton: {
    backgroundColor: theme.accent,
    borderColor: COLORS.accentGold,
  },
  disabledButton: {
    opacity: 0.4,
  },
  axisButton: {
    minWidth: 0,
    paddingHorizontal: 10,
    borderColor: COLORS.accentGold,
  },
  icon: {
    fontSize: 24,
  },
  label: {
    color: COLORS.textSecondary,
    fontSize: 10,
    fontWeight: '700',
    marginTop: 2,
  },
  disabledLabel: {
    color: COLORS.textMuted,
  },
  badge: {
    position: 'absolute',
    top: -4,
    right: -4,
    backgroundColor: COLORS.accentGold,
    borderRadius: 10,
    minWidth: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  badgeText: {
    color: theme.background,
    fontSize: 11,
    fontWeight: '800',
  },
});
