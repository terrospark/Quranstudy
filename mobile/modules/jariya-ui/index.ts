// Local Expo module "JariyaUI" (iOS only): custom SwiftUI views hosted inside @expo/ui's <Host>
// plus a check that Apple can recognise a language on the phone itself (src/native/jariyaUI.ts).
// The app reaches it through src/features/progress/KhatmahRing.tsx, which falls back to an
// SVG ring when the native view is not in the build (Expo Go, an older dev build, Android).
export { hasJariyaUI } from '../../src/native/jariyaUI';
