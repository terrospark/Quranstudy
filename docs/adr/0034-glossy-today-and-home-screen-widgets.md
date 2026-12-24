---
status: proposed
---

# Glossy Today cards, home-screen widgets, and CarPlay

The founder asked for a glass and gloss feel on the Hisnul Muslim card and the other Today cards, for home-screen widgets on iPhone and Android, and for the app to be ready for Apple CarPlay.

## Decision

### The gloss

- The gloss is a still drawing: a gradient fill, a bright metal rim and, on light themes, a soft shadow. There is no live blur, because blur inside a scrolling page is worked out again on every frame.
- The Hisnul Muslim card also has rays engraved out from its portal and a curved highlight. On iOS 26 the portal button is real Liquid Glass.
- Only Today is glossy. The shared cards, and the heroes of other screens, stay as they were.
- Each wash is lowered until every text colour on the card keeps a contrast of 4.5, in every theme and accent. A test holds this.
- Reduce Glass, Minimal, Reduce Transparency, Reduce Motion and Increase Contrast turn it off.

### Home-screen widgets

- Three widgets: prayer times, Hisnul Muslim, and the Daily Portion.
- The app works out every coming face with its date and its words, and stores the list on the phone. The native side only draws the last face whose time has come. Each list ends in a plain "open Jariya" face, so a widget left alone for days says so instead of showing an old day as today.
- Prayer faces run seven days, adhkar three, and the Daily Portion until its midnight.
- While there is no location fix, the widgets use the prayer times of the last real one, for up to seven days, and only then a city guessed from the time zone. For this the phone keeps those times and the city's name, and no coordinates. A chosen city, a refused permission or a changed calculation setting ends it.
- The widgets never ask for the location themselves.
- The portion prints its weekday, because Android can be late to turn the face at midnight.
- A widget holds no Quran text and no words of a dhikr, only the name of the part and how much is done. It holds no name of a Learner and no coordinates.
- Signing out clears the Daily Portion widget. Adhkar counts belong to the phone, as they do in the app.
- They are written in SwiftUI and Android RemoteViews.

### CarPlay

- `mobile/src/features/carplay/browse.ts` holds what a car would list: the surah to go on with, and the 114 surahs. It is tested, and nothing uses it yet.
- No entitlement, scene or package is added. A CarPlay audio app needs the `com.apple.developer.carplay-audio` entitlement, which Apple grants on request.

## Considered Options

- **expo-widgets.** Rejected for now: 58.0.35 needs a newer `@expo/ui` than the app has, ignores dated entries on Android, and has no gradient there.
- **Live glass on every card.** Rejected: it costs a redraw on every frame of a scroll, and text over it has no fixed contrast.
- **A CarPlay library now.** Rejected: of those looked at, one is archived, one has the new React Native architecture as an open request, and the others are made for navigation.

## Consequences

- The widgets need a new native build. Neither an over-the-air update nor a graft can carry them.
- The iPhone widget is a new app extension, so it needs its own provisioning profile before the next build.
- Android may turn to the next face late, because its alarm is inexact. Faces print the weekday and time, never "next".
- The Arabic and Hausa widget lines need a native speaker.
