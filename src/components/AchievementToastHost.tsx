import React from 'react';
import { Platform } from 'react-native';
import { FullWindowOverlay } from 'react-native-screens';
import { useTranslation } from 'react-i18next';
import { usePlayerStore } from '../store/playerStore';
import AchievementToast from './effects/AchievementToast';

// Shows unlocked achievements one at a time, whatever the screen: mounted once in the root layout
export default function AchievementToastHost() {
  const { t } = useTranslation();
  const toast = usePlayerStore((s) => s.achievementToasts[0]);
  const dismiss = usePlayerStore((s) => s.dismissAchievementToast);

  if (!toast) return null;

  // Keyed by achievement, so each toast in the queue plays its own animation
  const content = (
    <AchievementToast
      key={toast.id}
      name={t('achievements_data.' + toast.id, { defaultValue: toast.name })}
      tier={toast.tier}
      visible
      onDone={dismiss}
    />
  );

  // On iOS the overlay window also covers native modals (game over, daily reward), where most
  // achievements unlock. It is mounted per toast so it goes on top of a modal opened meanwhile.
  if (Platform.OS === 'ios') return <FullWindowOverlay key={toast.id}>{content}</FullWindowOverlay>;
  return content;
}
