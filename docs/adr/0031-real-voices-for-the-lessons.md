# 31. Real voices for the lessons: a man and a woman

Date: 2026-12-23. Status: accepted. Changes ADR 0021.

## Context

The lessons spoke in one AI voice, made from a consenting reader's recording (ADR 0021). The owner
asked for a real man and a real woman. No open set of fully marked Arabic read by a woman was found,
and an AI copy of a second person would still not be a real voice.

## Decision

- Two people read the lesson lines themselves. They share the lines, so every lesson has both:
  the woman reads what a woman says, the man what a man says, and the rest is shared out evenly
  (`tools/voice/readers.mjs`). A line keeps its reader once it has one.
- They record in one web page (`tools/voice/recorder.html`). Recordings stay on their own device
  until they send the zip. The page asks for their permission, and the zip carries it.
- A person's recording always replaces the AI clip, and an AI clip never replaces a person's
  (`tools/voice/real.json` keeps the list).
- Until everything is read, the AI voice fills the gaps. Each lesson says whose voice it is: real
  people, some lines AI, or AI.
- A letter on its own stays silent until a person has read it: the AI voice cannot say one truly.

## Consequences

- No reader's name is kept in the repository or the app.
- When a lesson line changes, its recording is dropped and that line must be read again.
- Quran words are not part of this. They are still heard only from the reciters.
