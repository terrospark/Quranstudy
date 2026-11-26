---
status: accepted
---

# The Expo client ships first and the Flutter client catches up later

The Expo client (`mobile/`) already has prayer times, tajweed, search and the improved mushaf. The Flutter client (`app/`) has none of them. Jariya launches on the Expo client. The Flutter client keeps using the shared tokens and strings (ADR 0003) and gains features afterwards, but it does not hold up the launch.

## Considered Options

- **Both clients launch together with the same features.** Users get the same app whichever one they install, but launch waits for Flutter to rebuild everything Expo already has.
- **Flutter stays a lighter app on purpose (Noor reading and Hifz only).** Cheaper to maintain, but it fixes Flutter's scope before anyone knows whether that is what Learners want.

## Consequences

- New features are designed and built in Expo first.
- Whether Flutter eventually matches Expo feature for feature is still open.
