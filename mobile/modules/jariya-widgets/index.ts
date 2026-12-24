// Local Expo module "JariyaWidgets": hands the home-screen widgets what to draw. The app talks to
// it through the safe wrapper in src/native/jariyaWidgets.ts; this entry exists for autolinking.
import { requireOptionalNativeModule } from 'expo-modules-core';

export default requireOptionalNativeModule('JariyaWidgets');
