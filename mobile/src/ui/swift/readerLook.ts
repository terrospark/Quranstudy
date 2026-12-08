/**
 * The reader (its screen, header, dock and sheets) and the Read tab keep the shared redesign on every
 * platform, iPhone included; the other tabs use SwiftUI on iOS through `swiftUIScreens`. Owner's call,
 * 2026-12-08. The SwiftUI reader parts stay in the tree, unused, until they match this design.
 */
export function readerSwiftUI(): boolean {
  return false;
}
