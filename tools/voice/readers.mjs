/**
 * Who reads which line (ADR 0031). Two people read the lessons, a man ('m') and a woman ('w'), and
 * every lesson has both: a line somebody says goes to that person, and the rest is shared so that
 * each reader has about half of every lesson.
 */
const plain = (t) => t.normalize('NFC').replace(/[.؟!،\s]+$/u, '');

// The story is told by Bilal, a boy, so the man reads it. In these two lines somebody else answers him.
const WOMAN_SAYS = new Set(['ذَهَبَ أَبُوكَ إِلَى الْمَدْرَسَةِ', 'نَعَمْ، هُوَ كِتَابُهُ. فِيهِ اسْمُهُ'].map(plain));

// "I" with a word that only fits a man.
const MAN_SAYS = new Set(
  [
    'لَسْتُ بِطَبِيبٍ',
    'لَسْتُ بِطَبِيبٍ، أَنَا مُهَنْدِسٌ',
    'أَأَنْتَ تَاجِرٌ؟ لَا، لَسْتُ بِتَاجِرٍ',
    'أَنَا جَوْعَانُ',
    'أَنَا جَوْعَانُ، وَزَيْدٌ عَطْشَانُ',
    'إِنَّمَا أَنَا طَالِبٌ',
    'مَا أَنَا بِطَبِيبٍ',
    'مَا أَنَا بِتَاجِرٍ',
    'أَنَا مَدْعُوٌّ إِلَى بَيْتِ الْمُدِيرِ',
  ].map(plain),
);

/** The person who has to read a line, or null when either may. */
export function speakerOf(line) {
  const text = plain(line.text);
  if (WOMAN_SAYS.has(text)) return 'w';
  if (MAN_SAYS.has(text) || line.where.some((w) => /\.story\d+$/.test(w))) return 'm';
  return null;
}

const lessonOf = (where) => where.slice(0, where.indexOf('.'));
/** Lines met together share a group: the choices of one question, the phrases of one paragraph. */
const groupOf = (where) => where.replace(/\.option\d+$/, '');
const size = (line) => line.text.replace(/[^\u0621-\u064a]/g, '').length;

/**
 * Gives every line its reader. `kept` maps a line's key to the reader it already had: that never
 * changes, so editing a lesson never moves a line somebody has already read to the other person.
 */
export function shareLines(lines, kept = {}) {
  const reader = new Map();
  for (const l of lines) {
    const who = kept[l.key] ?? speakerOf(l);
    if (who) reader.set(l.key, who);
  }

  const lessons = new Map(); // lesson -> group -> its lines
  for (const l of lines) {
    for (const w of l.where) {
      const groups = lessons.get(lessonOf(w)) ?? lessons.set(lessonOf(w), new Map()).get(lessonOf(w));
      const g = groups.get(groupOf(w)) ?? groups.set(groupOf(w), new Set()).get(groupOf(w));
      g.add(l);
    }
  }

  for (const groups of lessons.values()) {
    const load = { m: 0, w: 0 };
    const seen = new Set();
    const count = (l) => {
      if (seen.has(l.key)) return;
      seen.add(l.key);
      load[reader.get(l.key)] += size(l);
    };
    for (const g of groups.values()) for (const l of g) if (reader.has(l.key)) count(l);
    for (const g of groups.values()) {
      const open = [...g].filter((l) => !reader.has(l.key));
      if (!open.length) continue;
      const who = load.m <= load.w ? 'm' : 'w';
      for (const l of open) {
        reader.set(l.key, who);
        count(l);
      }
    }
  }
  return reader;
}
