/**
 * Layer 3 & Layer 4 Teacher Engine mechanics (ADR 0008):
 *   - Fragment Snap & 'Amil Beams (strictly scholar_reviewed = true; unanimous-only for under_13)
 *   - I'rab Switchboard Mode A (authentic unmodified Quranic role-mapping)
 *   - I'rab Switchboard Mode B ("Arabic Lab" clearly badged non-Quranic 3-word minimal pairs)
 *   - Balaghah Contrast Lens & Arabic-Hausa Cognate Bridge
 */
import type { ConsensusStatus, FragmentType } from './fragmentDrafter.js';
import type { AgeBand, TerminologyMode } from './knowledgeGraph.js';

export interface VerifiedFragmentRow {
  id: string;
  verseKey: string;
  startPos: number;
  endPos: number;
  fragmentType: FragmentType;
  governorPos: number | null;
  governedPos: number | null;
  roleMap: Record<string, number>;
  consensusStatus: ConsensusStatus;
  ikhtilafNote: { en?: string; ar?: string; ha?: string } | null;
  scholarReviewed: boolean;
}

export interface FragmentSnapItem {
  id: string;
  verseKey: string;
  fragmentType: FragmentType;
  label: string;
  startPos: number;
  endPos: number;
  amilBeam: { fromPos: number; toPos: number } | null;
  roleMap: Record<string, number>;
  showIkhtilafDisclosure: boolean;
  ikhtilafNote: { en?: string; ar?: string; ha?: string } | null;
}

export interface IrabSwitchboardTask {
  id: string;
  mode: 'quran_role_map';
  isNonQuranicLab: false;
  verseKey: string;
  verbPos: number;
  doerPos: number;
  receiverPos: number;
  promptKey: 'teacherIrabWhoActs';
}

export interface ArabicLabMinimalPair {
  id: string;
  mode: 'arabic_lab_sandbox';
  isNonQuranicLab: true;
  badgeKey: 'teacherArabicLabBadge';
  variantA: {
    arabic: string;
    doerWord: string;
    receiverWord: string;
    meaningEn: string;
    meaningAr: string;
    meaningHa: string;
  };
  variantB: {
    arabic: string;
    doerWord: string;
    receiverWord: string;
    meaningEn: string;
    meaningAr: string;
    meaningHa: string;
  };
}

/**
 * Tiny, clearly badged non-Quranic Classical Arabic minimal pairs for interactive vowel-flip
 * demonstrations ONLY (Q7 / ADR 0008). Quranic text is never mutated.
 */
export const ARABIC_LAB_MINIMAL_PAIRS: readonly ArabicLabMinimalPair[] = [
  {
    id: 'lab-heard-boy-teacher',
    mode: 'arabic_lab_sandbox',
    isNonQuranicLab: true,
    badgeKey: 'teacherArabicLabBadge',
    variantA: {
      arabic: 'سَمِعَ ٱلْوَلَدُ ٱلْمُعَلِّمَ',
      doerWord: 'ٱلْوَلَدُ',
      receiverWord: 'ٱلْمُعَلِّمَ',
      meaningEn: 'The boy heard the teacher.',
      meaningAr: 'الولدُ هو السامع، والمعلمُ هو المسموع.',
      meaningHa: 'Yaron ya ji malamin.',
    },
    variantB: {
      arabic: 'سَمِعَ ٱلْوَلَدَ ٱلْمُعَلِّمُ',
      doerWord: 'ٱلْمُعَلِّمُ',
      receiverWord: 'ٱلْوَلَدَ',
      meaningEn: 'The teacher heard the boy.',
      meaningAr: 'المعلمُ هو السامع، والولدُ هو المسموع.',
      meaningHa: 'Malamin ya ji yaron.',
    },
  },
  {
    id: 'lab-helped-friend-traveler',
    mode: 'arabic_lab_sandbox',
    isNonQuranicLab: true,
    badgeKey: 'teacherArabicLabBadge',
    variantA: {
      arabic: 'نَصَرَ ٱلصَّدِيقُ ٱلْمُسَافِرَ',
      doerWord: 'ٱلصَّدِيقُ',
      receiverWord: 'ٱلْمُسَافِرَ',
      meaningEn: 'The friend helped the traveler.',
      meaningAr: 'الصديقُ هو الناصر، والمسافرُ هو المنصور.',
      meaningHa: 'Abokin ya taimaki matafiyin.',
    },
    variantB: {
      arabic: 'نَصَرَ ٱلصَّدِيقَ ٱلْمُسَافِرُ',
      doerWord: 'ٱلْمُسَافِرُ',
      receiverWord: 'ٱلصَّدِيقَ',
      meaningEn: 'The traveler helped the friend.',
      meaningAr: 'المسافرُ هو الناصر، والصديقُ هو المنصور.',
      meaningHa: 'Matafiyin ya taimaki abokin.',
    },
  },
];

const FRAGMENT_LABELS: Record<FragmentType, { intuitive: string; classical: string }> = {
  idafah: { intuitive: 'Connected Pair (of)', classical: 'Iḍāfah (إضافة)' },
  jar_majrur: { intuitive: 'Pointer + Noun', classical: 'Jār wa Majrūr (جار ومجرور)' },
  mawsuf_sifah: { intuitive: 'Describing Pair', classical: 'Mawṣūf–Ṣifah (موصوف وصفة)' },
  harf_nasb: { intuitive: 'Emphasis Pair', classical: 'Ḥarf Naṣb (حرف نصب)' },
  isharah: { intuitive: 'Pointing Pair', classical: 'Ism Ishārah (اسم إشارة)' },
  jumlah_ismiyyah: { intuitive: 'Naming Sentence', classical: 'Jumlah Ismiyyah (جملة اسمية)' },
  jumlah_filiyyah: { intuitive: 'Action Sentence', classical: 'Jumlah Fiʿliyyah (جملة فعلية)' },
  fronted_object: {
    intuitive: 'Flipped Order (Check Endings!)',
    classical: 'Taqdīm al-Mafʿūl (تقديم المفعول)',
  },
};

/**
 * Filters fragments through the hard scholar_reviewed gate and age_band consensus gate,
 * returning mobile-ready Fragment Snap & 'Amil Beam descriptors.
 */
export function buildFragmentSnapItems(opts: {
  rows: readonly VerifiedFragmentRow[];
  ageBand: AgeBand | string;
  terminologyMode: TerminologyMode;
}): FragmentSnapItem[] {
  const beginnerOnly = opts.ageBand === 'under_13';
  return opts.rows
    .filter((r) => r.scholarReviewed)
    .filter((r) => !beginnerOnly || r.consensusStatus === 'unanimous')
    .map((r) => {
      const labels = FRAGMENT_LABELS[r.fragmentType];
      const label =
        opts.terminologyMode === 'intuitive'
          ? labels.intuitive
          : opts.terminologyMode === 'classical'
            ? labels.classical
            : `${labels.intuitive} · ${labels.classical}`;
      return {
        id: r.id,
        verseKey: r.verseKey,
        fragmentType: r.fragmentType,
        label,
        startPos: r.startPos,
        endPos: r.endPos,
        amilBeam:
          r.governorPos !== null && r.governedPos !== null
            ? { fromPos: r.governorPos, toPos: r.governedPos }
            : null,
        roleMap: r.roleMap,
        showIkhtilafDisclosure:
          !beginnerOnly &&
          r.consensusStatus === 'majority_with_ikhtilaf' &&
          Boolean(r.ikhtilafNote),
        ikhtilafNote: !beginnerOnly ? r.ikhtilafNote : null,
      };
    });
}

/**
 * Generates VanPatten Structured Input role-mapping tasks from scholar-reviewed
 * fronted_object or jumlah_filiyyah rows on 100% unmodified Quranic ayahs.
 */
export function buildIrabSwitchboardTasks(
  rows: readonly VerifiedFragmentRow[],
): IrabSwitchboardTask[] {
  const tasks: IrabSwitchboardTask[] = [];
  for (const r of rows) {
    if (!r.scholarReviewed) continue;
    if (r.fragmentType !== 'fronted_object' && r.fragmentType !== 'jumlah_filiyyah') continue;
    const verbPos = r.roleMap.verb;
    const doerPos = r.roleMap.fail;
    const receiverPos = r.roleMap.maful_bihi;
    if (
      typeof verbPos === 'number' &&
      typeof doerPos === 'number' &&
      typeof receiverPos === 'number'
    ) {
      tasks.push({
        id: `switchboard:${r.id}`,
        mode: 'quran_role_map',
        isNonQuranicLab: false,
        verseKey: r.verseKey,
        verbPos,
        doerPos,
        receiverPos,
        promptKey: 'teacherIrabWhoActs',
      });
    }
  }
  return tasks;
}
