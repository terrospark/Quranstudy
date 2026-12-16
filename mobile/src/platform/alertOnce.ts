import { Alert, type AlertButton } from 'react-native';
import { onlyOne } from '../ui/tapGuard';

/**
 * Alert.alert, but a second alert asked for while one is on screen is dropped, so a double tap
 * on Sign out or Delete never stacks two dialogs. The alert counts as closed once any of its
 * buttons is pressed; these alerts are not cancelable, so a button is the only way out.
 */
export function alertOnce(title: string, body: string | undefined, buttons: AlertButton[]): void {
  void onlyOne(
    'alert',
    () =>
      new Promise<void>((closed) => {
        Alert.alert(
          title,
          body,
          buttons.map((b) => ({
            ...b,
            onPress: (value?: string) => {
              closed();
              b.onPress?.(value);
            },
          })),
        );
      }),
  );
}
