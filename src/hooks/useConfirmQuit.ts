import { useState } from 'react';
import { Alert, Platform } from 'react-native';
import { usePreventRemove } from 'expo-router';
import { useTranslation } from 'react-i18next';

interface ConfirmQuitOptions {
  // Called when the confirmation opens and when it is dismissed, e.g. to pause the blitz timer
  onOpen?: () => void;
  onCancel?: () => void;
  // Called once the player confirms, before the screen is removed
  onQuit: () => void;
}

// Asks for confirmation before leaving a game in progress, whatever the way out: the close button,
// the Android back button or a gesture
export function useConfirmQuit(inProgress: boolean, { onOpen, onCancel, onQuit }: ConfirmQuitOptions) {
  const { t } = useTranslation();
  const [confirmed, setConfirmed] = useState(false);

  usePreventRemove(inProgress && !confirmed, ({ repeat }) => {
    onOpen?.();
    const quit = () => {
      onQuit();
      setConfirmed(true);
      repeat();
    };

    // react-native-web has no Alert: without this the close button would do nothing on web
    if (Platform.OS === 'web') {
      if (window.confirm(`${t('quit.title')}\n\n${t('quit.message')}`)) quit();
      else onCancel?.();
      return;
    }

    Alert.alert(
      t('quit.title'),
      t('quit.message'),
      [
        { text: t('quit.cancel'), style: 'cancel', onPress: onCancel },
        { text: t('quit.confirm'), style: 'destructive', onPress: quit },
      ],
      // Android: tapping outside the dialog dismisses it
      { cancelable: true, onDismiss: onCancel }
    );
  });
}
