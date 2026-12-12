---
status: accepted
amends:
  - 0011-field-marks-grammar-on-the-mushaf.md
  - 0012-look-closer-grammar-as-visits-to-real-ayat.md
  - 0016-grammar-is-the-madinah-route.md
---

# The Fātiḥah lesson has no Look step

The owner asked: "go ahead remove the \"Look closer\" step from the Al-Fātiḥah lesson".

## Decision

1. The Ayah Lesson has four steps: Encounter, Check, Listen, Read it back, then Done. The Look step (a Visit to the ayah's Stop) is gone.
2. A lesson saved on the device part-way through the old Look step resumes at the Malam's reading (`resumeStep`), so nobody is stranded on a step that no longer exists. The persisted checkpoint type still accepts `'look'` for that reason.
3. Deleted: `Visit.tsx` and the Fātiḥah Stops (`stops.ts`) with their tests and position lock. Grammar is now taught only on the Madinah Route (ADR 0015, 0016, 0017).
4. Kept: grammar items already due in Review (`useGrammarDrill`, `CompareItems`, `visitStore`), and the server's grammar bank, which older app versions still call. The strings `teacherBeatLook` and `fieldMarkFinish` are left unused for now.
