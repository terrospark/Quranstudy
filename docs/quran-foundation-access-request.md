# Request to Quran Foundation: additional Content API access for Jariya

*Draft for Alameen Foundation to send. Nothing here has been sent.*

**To:** Quran Foundation API team
**From:** Alameen Foundation, publisher of Jariya
**Client ID:** [our Content API client ID]

## Who we are

Jariya is a free Qur'an study app run by Alameen Foundation, a nonprofit in Nigeria. It is a waqf: no ads, no paywall, no analytics or tracking. It lets a family read, listen, memorise and study the Qur'an together, with a separate profile for each member. All Qur'an text, translations, recitation and word-by-word data in the app come from your Content API, shown exactly as provided and credited to Quran Foundation.

## What we are asking for

Our credentials can read verses, chapters, translations and the 12 recitations in `/resources/recitations`. Three further endpoints answer **HTTP 403** for us today. We would like access to them, under whichever scope grants them:

1. **`/audio/reciters`** (and the audio files under it). We want to offer more reciters, and in particular **Ibrahim Walk's English translation recitation**, which listeners ask for. It is not in the 12-reciter list we can see.
2. **`/resources/mushafs`**. We are adding a choice of script style in the reader (Uthmani or IndoPak) and want to read the list of mushaf and script options from you rather than hard-code it.
3. **Tafsir read access** (`content.tafsirs.read`, or its current name). We have designed a simple/moderate/detailed tafsir view for a later release.

## How we will use it

- Reciter audio is streamed from the URLs you return and attributed to the reciter and to Quran Foundation. We do not copy, host or re-encode it.
- Nothing about our users is sent to you; our server fetches content on the app's behalf and caches it.
- Tafsir would be shown unmodified with its source named.

## What we would like to know

- The scope name(s) that unlock the three endpoints above, and whether they need an approval step.
- Any attribution wording you require for Ibrahim Walk's recitation and for tafsir sources.
- Any rate limits that differ from the endpoints we already use.

Thank you for the API and for the Qur'an content that makes this possible.
