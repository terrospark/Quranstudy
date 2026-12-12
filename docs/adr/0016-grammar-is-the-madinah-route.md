---
status: accepted
amends:
  - 0011-field-marks-grammar-on-the-mushaf.md
  - 0012-look-closer-grammar-as-visits-to-real-ayat.md
  - 0015-madinah-route-as-book-chapters.md
---

# Grammar is the Madinah Route only

The owner asked to "remove the old grammar content. leave only the newly added madinah route".

## Decision

1. `/practice/grammar` opens the Madinah Route (ADR 0015): its chapter list with a "Next chapter" button. The Learn tab's Grammar door counts chapters.
2. Removed from the app: Grammar home (Look closer gallery, kept labels, topics, Mixed practice), topic screens, the grammar drill and its summary, and the Visit screen (`grammar-topic`, `grammar-drill`, `grammar-visit`, `grammar-route` routes).
3. Kept: the Look step inside the Fātiḥah lesson (ADR 0011/0012), which uses `Visit` and the Fātiḥah Stops; the grammar items still due in Review; the server's grammar bank (old app versions still call it).
