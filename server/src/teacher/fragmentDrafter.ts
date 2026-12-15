/**
 * Clean-room MAQAM-assisted candidate fragment drafter (Q6 & Q15 / ADR 0008).
 *
 * Uses ONLY MAQAM (CC BY 4.0) word-level features (POS, case, state, proclitics) to draft
 * candidate Layer 3 fragments for human scholar review in tools/scholar-review/.
 * Every drafted row carries scholarReviewed: false and provenance: 'clean_room_maqam'.
 */
import type { MaqamWord } from '../roots/maqam.js';

export type FragmentType =
  | 'idafah'
  | 'jar_majrur'
  | 'mawsuf_sifah'
  | 'harf_nasb'
  | 'isharah'
  | 'jumlah_ismiyyah'
  | 'jumlah_filiyyah'
  | 'fronted_object';

export type ConsensusStatus = 'unanimous' | 'majority_with_ikhtilaf';

export interface DraftedFragment {
  id: string;
  verseKey: string;
  chapter: number;
  verse: number;
  startPos: number;
  endPos: number;
  fragmentType: FragmentType;
  governorPos: number | null;
  governedPos: number | null;
  roleMap: Record<string, number>;
  consensusStatus: ConsensusStatus;
  ikhtilafNote: { en?: string; ar?: string; ha?: string } | null;
  provenance: 'clean_room_maqam';
  scholarReviewed: false;
  reviewerId: null;
  sampleArabic: string;
}

const PREPOSITION_PROCLITICS = new Set(['bi_prep', 'li_prep', 'ka_prep', 'ta_prep', 'wa_part']);
const NOMINAL_POS = new Set(['N', 'PN', 'ADJ']);

function isGenitive(w: MaqamWord): boolean {
  return w.features.cas?.toLowerCase() === 'g';
}
function isAccusative(w: MaqamWord): boolean {
  return w.features.cas?.toLowerCase() === 'a';
}
function isNominative(w: MaqamWord): boolean {
  return w.features.cas?.toLowerCase() === 'n';
}
function isConstruct(w: MaqamWord): boolean {
  return w.features.stt?.toLowerCase() === 'c';
}
function hasPrepositionClitic(w: MaqamWord): boolean {
  return w.clitics.some((c) => PREPOSITION_PROCLITICS.has(c.tag));
}

/**
 * Drafts candidate Layer 3 fragments for an array of MAQAM words (one or more verses).
 * Never marks any candidate scholarReviewed = true.
 */
export function draftCandidateFragments(words: readonly MaqamWord[]): DraftedFragment[] {
  const byVerse = new Map<string, MaqamWord[]>();
  for (const w of words) {
    const key = `${w.chapter}:${w.verse}`;
    const list = byVerse.get(key);
    if (list) list.push(w);
    else byVerse.set(key, [w]);
  }

  const out: DraftedFragment[] = [];

  for (const [verseKey, verseWords] of byVerse.entries()) {
    const sorted = [...verseWords].sort((a, b) => a.position - b.position);

    for (let i = 0; i < sorted.length; i++) {
      const cur = sorted[i]!;
      const next = sorted[i + 1] ?? null;

      // 1. Attached Jar wa Majrur (e.g. بِسْمِ, لِلَّهِ)
      if (hasPrepositionClitic(cur) && isGenitive(cur)) {
        out.push({
          id: `frag:${verseKey}:${cur.position}-${cur.position}:jar_majrur`,
          verseKey,
          chapter: cur.chapter,
          verse: cur.verse,
          startPos: cur.position,
          endPos: cur.position,
          fragmentType: 'jar_majrur',
          governorPos: cur.position,
          governedPos: cur.position,
          roleMap: { harf_jarr: cur.position, ism_majrur: cur.position },
          consensusStatus: 'unanimous',
          ikhtilafNote: null,
          provenance: 'clean_room_maqam',
          scholarReviewed: false,
          reviewerId: null,
          sampleArabic: cur.uthmaniText ?? cur.imlaeiText ?? cur.lemma ?? '',
        });
      }

      if (!next) continue;
      const spanArabic =
        `${cur.uthmaniText ?? cur.imlaeiText ?? ''} ${next.uthmaniText ?? next.imlaeiText ?? ''}`.trim();

      // 2. Standalone Jar wa Majrur (PREP + GEN)
      if (cur.pos === 'PREP' && isGenitive(next)) {
        out.push({
          id: `frag:${verseKey}:${cur.position}-${next.position}:jar_majrur`,
          verseKey,
          chapter: cur.chapter,
          verse: cur.verse,
          startPos: cur.position,
          endPos: next.position,
          fragmentType: 'jar_majrur',
          governorPos: cur.position,
          governedPos: next.position,
          roleMap: { harf_jarr: cur.position, ism_majrur: next.position },
          consensusStatus: 'unanimous',
          ikhtilafNote: null,
          provenance: 'clean_room_maqam',
          scholarReviewed: false,
          reviewerId: null,
          sampleArabic: spanArabic,
        });
      }

      // 3. Harf Nasb (ACC particle like إِنَّ + ACC noun)
      if (cur.pos === 'ACC' && isAccusative(next)) {
        out.push({
          id: `frag:${verseKey}:${cur.position}-${next.position}:harf_nasb`,
          verseKey,
          chapter: cur.chapter,
          verse: cur.verse,
          startPos: cur.position,
          endPos: next.position,
          fragmentType: 'harf_nasb',
          governorPos: cur.position,
          governedPos: next.position,
          roleMap: { harf_nasb: cur.position, ism_inna: next.position },
          consensusStatus: 'unanimous',
          ikhtilafNote: null,
          provenance: 'clean_room_maqam',
          scholarReviewed: false,
          reviewerId: null,
          sampleArabic: spanArabic,
        });
      }

      // 4. Idafah (construct noun + genitive nominal)
      if (
        NOMINAL_POS.has(cur.pos) &&
        isConstruct(cur) &&
        NOMINAL_POS.has(next.pos) &&
        isGenitive(next)
      ) {
        out.push({
          id: `frag:${verseKey}:${cur.position}-${next.position}:idafah`,
          verseKey,
          chapter: cur.chapter,
          verse: cur.verse,
          startPos: cur.position,
          endPos: next.position,
          fragmentType: 'idafah',
          governorPos: cur.position,
          governedPos: next.position,
          roleMap: { mudaf: cur.position, mudaf_ilayhi: next.position },
          consensusStatus: 'unanimous',
          ikhtilafNote: null,
          provenance: 'clean_room_maqam',
          scholarReviewed: false,
          reviewerId: null,
          sampleArabic: spanArabic,
        });
      }

      // 5. Mawsuf-Sifah (noun + adjective matching case & definiteness)
      if (
        (cur.pos === 'N' || cur.pos === 'PN') &&
        next.pos === 'ADJ' &&
        cur.features.cas &&
        cur.features.cas === next.features.cas &&
        cur.features.stt &&
        cur.features.stt === next.features.stt
      ) {
        out.push({
          id: `frag:${verseKey}:${cur.position}-${next.position}:mawsuf_sifah`,
          verseKey,
          chapter: cur.chapter,
          verse: cur.verse,
          startPos: cur.position,
          endPos: next.position,
          fragmentType: 'mawsuf_sifah',
          governorPos: cur.position,
          governedPos: next.position,
          roleMap: { mawsuf: cur.position, sifah: next.position },
          consensusStatus: 'unanimous',
          ikhtilafNote: null,
          provenance: 'clean_room_maqam',
          scholarReviewed: false,
          reviewerId: null,
          sampleArabic: spanArabic,
        });
      }

      // 6. Ism Isharah (demonstrative + definite noun)
      if (
        cur.pos === 'DEM' &&
        NOMINAL_POS.has(next.pos) &&
        next.features.stt?.toLowerCase() === 'd'
      ) {
        out.push({
          id: `frag:${verseKey}:${cur.position}-${next.position}:isharah`,
          verseKey,
          chapter: cur.chapter,
          verse: cur.verse,
          startPos: cur.position,
          endPos: next.position,
          fragmentType: 'isharah',
          governorPos: cur.position,
          governedPos: next.position,
          roleMap: { isharah: cur.position, mushar_ilayhi: next.position },
          consensusStatus: 'unanimous',
          ikhtilafNote: null,
          provenance: 'clean_room_maqam',
          scholarReviewed: false,
          reviewerId: null,
          sampleArabic: spanArabic,
        });
      }

      // 7. Fronted Object candidate (Verb + Accusative Object before a later Nominative Subject)
      if (cur.pos === 'V' && isAccusative(next)) {
        const laterSubject = sorted
          .slice(i + 2)
          .find((w) => NOMINAL_POS.has(w.pos) && isNominative(w));
        if (laterSubject) {
          out.push({
            id: `frag:${verseKey}:${cur.position}-${laterSubject.position}:fronted_object`,
            verseKey,
            chapter: cur.chapter,
            verse: cur.verse,
            startPos: cur.position,
            endPos: laterSubject.position,
            fragmentType: 'fronted_object',
            governorPos: cur.position,
            governedPos: next.position,
            roleMap: {
              verb: cur.position,
              maful_bihi: next.position,
              fail: laterSubject.position,
            },
            consensusStatus: 'unanimous',
            ikhtilafNote: null,
            provenance: 'clean_room_maqam',
            scholarReviewed: false,
            reviewerId: null,
            sampleArabic: sorted
              .slice(i, sorted.indexOf(laterSubject) + 1)
              .map((w) => w.uthmaniText ?? w.imlaeiText ?? '')
              .join(' '),
          });
        }
      }
    }
  }

  return out;
}
