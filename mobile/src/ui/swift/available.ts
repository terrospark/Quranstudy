import { Platform } from 'react-native';

/** The tab screens are SwiftUI on iOS (spec §4.6); everywhere else the React Native screens stay. */
export function swiftUIScreens(): boolean {
  return Platform.OS === 'ios';
}
