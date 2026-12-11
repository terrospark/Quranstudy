/**
 * Clean-room parser for the MAQAM Quranic Corpus (CAMeL Lab, NYU Abu Dhabi; ArabicNLP 2026).
 * Data license: CC BY 4.0; upstream code license: MIT.
 * https://github.com/CAMeL-Lab/MAQAM-Quranic-Corpus
 *
 * Parses CSV or TSV exports containing MAQAM's 22 uniform EMAD morphosyntactic features,
 * projects backward-compatible CorpusSegment[] for parseWordGrammar(), and builds the
 * deterministic Layer 1 (clitics/particles) and Layer 2 (root x wazn x lemma) knowledge graph.
 */
import { bwToArabic, type CorpusSegment } from './corpus.js';

export type MaqamCliticSlot = 'prc3' | 'prc2' | 'prc1' | 'prc0' | 'enc0' | 'enc1';

export interface MaqamClitic {
  slot: MaqamCliticSlot;
  tag: string;
  arabic: string;
}

export interface MaqamFeatures {
  pos: string;
  lex: string | null;
  diac: string | null;
  root: string | null;
  pattern: string | null;
  verb_form: string | null;
  asp: string | null;
  cas: string | null;
  gen: string | null;
  mod: string | null;
  num: string | null;
  per: string | null;
  stt: string | null;
  vox: string | null;
  form_gen: string | null;
  form_num: string | null;
  rat: string | null;
  prc3: string | null;
  prc2: string | null;
  prc1: string | null;
  prc0: string | null;
  enc0: string | null;
  enc1: string | null;
}

export interface MaqamWord {
  location: string;
  chapter: number;
  verse: number;
  position: number;
  uthmaniText: string | null;
  imlaeiText: string | null;
  rootArabic: string | null;
  rootBw: string | null;
  lemma: string | null;
  wazn: string | null;
  verbForm: string | null;
  /** Compact POS tag compatible with quran_words.pos (N, V, ADJ, PN, P, PREP, PRON, etc.). */
  pos: string;
  formLabel: string;
  clitics: MaqamClitic[];
  features: MaqamFeatures;
  /** Projected segments so existing parseWordGrammar() stays 100% backward compatible. */
  segments: CorpusSegment[];
}

export interface KnowledgeNodeSeed {
  id: string;
  layer: 1 | 2;
  nodeType: 'clitic' | 'particle' | 'root' | 'wazn' | 'lemma';
  arabicLabel: string;
  childLabelKey: string;
  classicalLabelKey: string;
  corpusOccurrences: number;
  metadata: Record<string, unknown>;
}

export interface KnowledgeEdgeSeed {
  parentId: string;
  childId: string;
  fireWeight: number;
}

export interface WordKnowledgeLinkSeed {
  location: string;
  nodeId: string;
  isCore: boolean;
}

export interface Layer1And2Graph {
  nodes: KnowledgeNodeSeed[];
  edges: KnowledgeEdgeSeed[];
  wordLinks: WordKnowledgeLinkSeed[];
}

const AR_TO_BW: Record<string, string> = {
  ء: "'",
  أ: '>',
  إ: '<',
  ؤ: '&',
  ئ: '}',
  آ: '|',
  ٱ: '{',
  ا: 'A',
  ب: 'b',
  ة: 'p',
  ت: 't',
  ث: 'v',
  ج: 'j',
  ح: 'H',
  خ: 'x',
  د: 'd',
  ذ: '*',
  ر: 'r',
  ز: 'z',
  س: 's',
  ش: '$',
  ص: 'S',
  ض: 'D',
  ط: 'T',
  ظ: 'Z',
  ع: 'E',
  غ: 'g',
  ف: 'f',
  ق: 'q',
  ك: 'k',
  ل: 'l',
  م: 'm',
  ن: 'n',
  ه: 'h',
  و: 'w',
  ى: 'Y',
  ي: 'y',
};

const ARABIC_DIACRITICS = /[\u064B-\u065F\u0670\u06D6-\u06ED]/g;
const EMPTY_VALS = new Set(['', 'na', 'n/a', 'none', 'null', '0', '-', 'ntws', 'no_analysis']);

/** Converts bare Arabic consonantal letters to Buckwalter transliteration. */
export function arabicToBw(arabic: string): string {
  return Array.from(arabic, (c) => AR_TO_BW[c] ?? c).join('');
}

/** Strips Arabic diacritics and spaces for normalized search/lookup. */
export function normalizeArabic(text: string): string {
  return text
    .replace(ARABIC_DIACRITICS, '')
    .replace(/\u0671/g, 'ا')
    .trim();
}

function cleanField(raw: string | undefined): string | null {
  if (raw === undefined) return null;
  const trimmed = raw.trim();
  if (EMPTY_VALS.has(trimmed.toLowerCase())) return null;
  return trimmed;
}

function isAscii(s: string): boolean {
  return /^[\x20-\x7E]+$/.test(s);
}

function normalizeRoot(raw: string | null): { arabic: string | null; bw: string | null } {
  if (!raw) return { arabic: null, bw: null };
  // MAQAM / CAMeL roots may appear as 'ر.ح.م', 'ر ح م', 'رحم', or Buckwalter 'r.H.m' / 'rHm'.
  const compact = raw.replace(/[\s._-]+/g, '').replace(ARABIC_DIACRITICS, '');
  if (!compact || EMPTY_VALS.has(compact.toLowerCase())) return { arabic: null, bw: null };
  if (isAscii(compact)) {
    return { arabic: bwToArabic(compact), bw: compact };
  }
  return { arabic: compact, bw: arabicToBw(compact) };
}

function normalizeLemma(raw: string | null): string | null {
  if (!raw) return null;
  // Strip CAMeL homonym index suffixes such as '_1', '-2', or trailing digits.
  const stripped = raw.replace(/[_-]?\d+$/, '').trim();
  if (!stripped || EMPTY_VALS.has(stripped.toLowerCase())) return null;
  return isAscii(stripped) ? bwToArabic(stripped) : stripped;
}

const POS_MAP: Record<string, string> = {
  noun: 'N',
  n: 'N',
  noun_prop: 'PN',
  pn: 'PN',
  noun_num: 'N',
  noun_quant: 'N',
  adj: 'ADJ',
  adj_comp: 'ADJ',
  adj_num: 'ADJ',
  verb: 'V',
  v: 'V',
  verb_pseudo: 'ACC',
  prep: 'PREP',
  p: 'P',
  part: 'P',
  part_neg: 'NEG',
  part_interrog: 'INTG',
  part_fut: 'FUT',
  part_verb: 'CERT',
  part_voc: 'P',
  part_restrict: 'RES',
  part_focus: 'P',
  conj: 'CONJ',
  conj_sub: 'SUB',
  pron: 'PRON',
  pron_dem: 'DEM',
  pron_rel: 'REL',
  pron_interrog: 'INTG',
  pron_exclam: 'EXL',
  adv: 'LOC',
  adv_rel: 'LOC',
  adv_interrog: 'INTG',
  interj: 'INT',
  abbrev: 'INL',
};

function mapPos(rawPos: string | null): string {
  if (!rawPos) return 'P';
  const key = rawPos.toLowerCase();
  return POS_MAP[key] ?? rawPos.toUpperCase();
}

const VERB_FORM_RE = /^(I|II|III|IV|V|VI|VII|VIII|IX|X|XI|XII)$/;

function normalizeVerbForm(raw: string | null): string | null {
  if (!raw) return null;
  const cleaned = raw
    .replace(/^form[_\s-]*/i, '')
    .replace(/[()]/g, '')
    .toUpperCase();
  if (VERB_FORM_RE.test(cleaned)) return cleaned;
  const numMap: Record<string, string> = {
    '1': 'I',
    '2': 'II',
    '3': 'III',
    '4': 'IV',
    '5': 'V',
    '6': 'VI',
    '7': 'VII',
    '8': 'VIII',
    '9': 'IX',
    '10': 'X',
    '11': 'XI',
    '12': 'XII',
  };
  return numMap[cleaned] ?? null;
}

function formLabelFor(pos: string, verbForm: string | null, rawPos: string | null): string {
  const lp = (rawPos ?? '').toLowerCase();
  if (lp.includes('act_pcpl') || lp === 'part_act') return 'active participle';
  if (lp.includes('pass_pcpl') || lp === 'part_pass') return 'passive participle';
  if (lp.includes('vn') || lp === 'masdar') return 'verbal noun';
  switch (pos) {
    case 'N':
      return 'noun';
    case 'ADJ':
      return 'adjective';
    case 'PN':
      return 'proper noun';
    case 'V':
      return verbForm && verbForm !== 'I' ? `verb (form ${verbForm})` : 'verb';
    default:
      return 'word';
  }
}

const CLITIC_META: Record<string, { arabic: string; qacFeature: string }> = {
  wa_conj: { arabic: 'وَـ', qacFeature: 'wa+' },
  wa_part: { arabic: 'وَـ', qacFeature: 'w:P+' },
  fa_conj: { arabic: 'فَـ', qacFeature: 'fa+' },
  fa_rc: { arabic: 'فَـ', qacFeature: 'f:RSLT+' },
  fa_sub: { arabic: 'فَـ', qacFeature: 'f:CAUS+' },
  bi_prep: { arabic: 'بِـ', qacFeature: 'bi+' },
  li_prep: { arabic: 'لِـ', qacFeature: 'li+' },
  la_prep: { arabic: 'لَـ', qacFeature: 'l:EMPH+' },
  la_emph: { arabic: 'لَـ', qacFeature: 'l:EMPH+' },
  li_jus: { arabic: 'لِـ', qacFeature: 'l:IMPV+' },
  ka_prep: { arabic: 'كَـ', qacFeature: 'ka+' },
  sa_fut: { arabic: 'سَـ', qacFeature: 'sa+' },
  al_det: { arabic: 'ٱلْـ', qacFeature: 'Al+' },
  aa_ques: { arabic: 'أَـ', qacFeature: 'A:INTG+' },
  ya_voc: { arabic: 'يَـٰ', qacFeature: 'ya+' },
  ta_prep: { arabic: 'تَـ', qacFeature: 'ta+' },
  '1s_dobj': { arabic: 'ـنِي', qacFeature: 'PRON:1S' },
  '1s_poss': { arabic: 'ـي', qacFeature: 'PRON:1S' },
  '1p_dobj': { arabic: 'ـنَا', qacFeature: 'PRON:1P' },
  '1p_poss': { arabic: 'ـنَا', qacFeature: 'PRON:1P' },
  '2ms_dobj': { arabic: 'ـكَ', qacFeature: 'PRON:2MS' },
  '2ms_poss': { arabic: 'ـكَ', qacFeature: 'PRON:2MS' },
  '2fs_dobj': { arabic: 'ـكِ', qacFeature: 'PRON:2FS' },
  '2fs_poss': { arabic: 'ـكِ', qacFeature: 'PRON:2FS' },
  '2mp_dobj': { arabic: 'ـكُمْ', qacFeature: 'PRON:2MP' },
  '2mp_poss': { arabic: 'ـكُمْ', qacFeature: 'PRON:2MP' },
  '3ms_dobj': { arabic: 'ـهُ', qacFeature: 'PRON:3MS' },
  '3ms_poss': { arabic: 'ـهُ', qacFeature: 'PRON:3MS' },
  '3fs_dobj': { arabic: 'ـهَا', qacFeature: 'PRON:3FS' },
  '3fs_poss': { arabic: 'ـهَا', qacFeature: 'PRON:3FS' },
  '3mp_dobj': { arabic: 'ـهُمْ', qacFeature: 'PRON:3MP' },
  '3mp_poss': { arabic: 'ـهُمْ', qacFeature: 'PRON:3MP' },
  '3fp_dobj': { arabic: 'ـهُنَّ', qacFeature: 'PRON:3FP' },
  '3fp_poss': { arabic: 'ـهُنَّ', qacFeature: 'PRON:3FP' },
  '3d_dobj': { arabic: 'ـهُمَا', qacFeature: 'PRON:3D' },
  '3d_poss': { arabic: 'ـهُمَا', qacFeature: 'PRON:3D' },
};

const CLITIC_SLOTS: readonly MaqamCliticSlot[] = ['prc3', 'prc2', 'prc1', 'prc0', 'enc0', 'enc1'];

function extractClitics(f: MaqamFeatures): MaqamClitic[] {
  const out: MaqamClitic[] = [];
  for (const slot of CLITIC_SLOTS) {
    const val = f[slot];
    if (!val) continue;
    const key = val.toLowerCase();
    const meta = CLITIC_META[key];
    out.push({
      slot,
      tag: key,
      arabic: meta?.arabic ?? val,
    });
  }
  return out;
}

/** Projects MAQAM's EMAD features into CorpusSegment[] so parseWordGrammar() works unchanged. */
function projectSegments(
  pos: string,
  lemma: string | null,
  rootBw: string | null,
  verbForm: string | null,
  f: MaqamFeatures,
  clitics: MaqamClitic[],
): CorpusSegment[] {
  const segments: CorpusSegment[] = [];
  for (const c of clitics) {
    if (!c.slot.startsWith('prc')) continue;
    const qacFeat = CLITIC_META[c.tag]?.qacFeature ?? `${c.tag}+`;
    segments.push({
      form: c.arabic,
      tag: c.tag === 'al_det' ? 'DET' : 'P',
      features: ['PREFIX', qacFeat],
    });
  }

  const stemFeatures: string[] = ['STEM', `POS:${pos}`];
  if (lemma) stemFeatures.push(`LEM:${lemma}`);
  if (rootBw) stemFeatures.push(`ROOT:${rootBw}`);
  if (verbForm && verbForm !== 'I') stemFeatures.push(`(${verbForm})`);

  const aspMap: Record<string, string> = { p: 'PERF', i: 'IMPF', c: 'IMPV' };
  const casMap: Record<string, string> = { n: 'NOM', a: 'ACC', g: 'GEN' };
  const sttMap: Record<string, string> = { d: 'DEF', i: 'INDEF', c: 'CON' };
  const modMap: Record<string, string> = { i: 'IND', s: 'SUBJ', j: 'JUS', e: 'ENER' };
  const voxMap: Record<string, string> = { a: 'ACT', p: 'PASS' };

  if (f.asp && aspMap[f.asp.toLowerCase()]) stemFeatures.push(aspMap[f.asp.toLowerCase()]!);
  if (f.cas && casMap[f.cas.toLowerCase()]) stemFeatures.push(casMap[f.cas.toLowerCase()]!);
  if (f.stt && sttMap[f.stt.toLowerCase()]) stemFeatures.push(sttMap[f.stt.toLowerCase()]!);
  if (f.mod && modMap[f.mod.toLowerCase()]) stemFeatures.push(modMap[f.mod.toLowerCase()]!);
  if (f.vox && voxMap[f.vox.toLowerCase()]) stemFeatures.push(voxMap[f.vox.toLowerCase()]!);

  const per = f.per && /^[123]$/.test(f.per) ? f.per : '';
  const gen = f.gen && /^[mf]$/i.test(f.gen) ? f.gen.toUpperCase() : '';
  const num = f.num && /^[sdp]$/i.test(f.num) ? f.num.toUpperCase() : '';
  const pgn = `${per}${gen}${num}`;
  if (pgn) stemFeatures.push(pgn);

  segments.push({ form: f.diac ?? lemma ?? '', tag: pos, features: stemFeatures });

  for (const c of clitics) {
    if (!c.slot.startsWith('enc')) continue;
    const qacFeat = CLITIC_META[c.tag]?.qacFeature ?? `PRON:${c.tag.toUpperCase()}`;
    segments.push({ form: c.arabic, tag: 'PRON', features: ['SUFFIX', qacFeat] });
  }

  return segments;
}

/** RFC-4180 CSV / TSV line parser handling quoted fields and escaped quotes. */
function splitDelimitedLine(line: string, delimiter: ',' | '\t'): string[] {
  if (delimiter === '\t') return line.split('\t');
  const fields: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      fields.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  fields.push(cur);
  return fields;
}

const LOC_RE = /^\(?(\d+):(\d+):(\d+)\)?$/;

/**
 * Parses a MAQAM CSV or TSV text stream into verified MaqamWord entries in Quran order.
 * Auto-detects comma vs tab delimiter from the header row.
 */
export function parseMaqam(text: string): MaqamWord[] {
  const lines = text
    .split(/\r?\n/)
    .filter((l) => l.trim() !== '' && !l.trimStart().startsWith('#'));
  if (lines.length < 2) return [];

  const headerLine = lines[0]!.replace(/^\uFEFF/, '');
  const delimiter: ',' | '\t' = headerLine.includes('\t') ? '\t' : ',';
  const headers = splitDelimitedLine(headerLine, delimiter).map((h) => h.trim().toLowerCase());
  const colIndex = new Map<string, number>();
  headers.forEach((h, i) => colIndex.set(h, i));

  const get = (row: string[], ...names: string[]): string | null => {
    for (const n of names) {
      const idx = colIndex.get(n);
      if (idx !== undefined && idx < row.length) {
        const v = cleanField(row[idx]);
        if (v !== null) return v;
      }
    }
    return null;
  };

  const out: MaqamWord[] = [];
  for (let i = 1; i < lines.length; i++) {
    const row = splitDelimitedLine(lines[i]!, delimiter);
    let chapter: number;
    let verse: number;
    let position: number;

    const rawLoc = get(row, 'location', 'loc', 'word_id', 'id');
    const locMatch = rawLoc ? LOC_RE.exec(rawLoc) : null;
    if (locMatch) {
      chapter = Number(locMatch[1]);
      verse = Number(locMatch[2]);
      position = Number(locMatch[3]);
    } else {
      const c = Number(get(row, 'surah_index', 'chapter', 'surah', 'sura'));
      const v = Number(get(row, 'verse_index', 'verse', 'ayah', 'aya'));
      const p = Number(get(row, 'word_index', 'position', 'word', 'word_num', 'token_id'));
      if (
        !Number.isInteger(c) ||
        !Number.isInteger(v) ||
        !Number.isInteger(p) ||
        c <= 0 ||
        v <= 0 ||
        p <= 0
      ) {
        continue;
      }
      chapter = c;
      verse = v;
      position = p;
    }

    const rawPos = get(row, 'pos');
    const pos = mapPos(rawPos);
    const { arabic: rootArabic, bw: rootBw } = normalizeRoot(get(row, 'root'));
    const lemma = normalizeLemma(get(row, 'lex', 'lemma'));
    const waznRaw = get(row, 'pattern', 'wazn');
    const wazn = waznRaw ? (isAscii(waznRaw) ? bwToArabic(waznRaw) : waznRaw) : null;
    const verbForm = normalizeVerbForm(get(row, 'verb_form', 'form'));
    const uthmaniText = get(row, 'tanzil_diac_uthmani', 'uthmani', 'word_uthmani', 'uthmani_text');
    const imlaeiText = get(row, 'tanzil_diac_imlaay', 'imlaei', 'diac', 'word_imlaei', 'word');

    const features: MaqamFeatures = {
      pos,
      lex: lemma,
      diac: imlaeiText,
      root: rootArabic,
      pattern: wazn,
      verb_form: verbForm,
      asp: get(row, 'asp', 'aspect'),
      cas: get(row, 'cas', 'case'),
      gen: get(row, 'gen', 'gender'),
      mod: get(row, 'mod', 'mood'),
      num: get(row, 'num', 'number'),
      per: get(row, 'per', 'person'),
      stt: get(row, 'stt', 'state'),
      vox: get(row, 'vox', 'voice'),
      form_gen: get(row, 'form_gen'),
      form_num: get(row, 'form_num'),
      rat: get(row, 'rat', 'rationality'),
      prc3: get(row, 'prc3'),
      prc2: get(row, 'prc2'),
      prc1: get(row, 'prc1'),
      prc0: get(row, 'prc0'),
      enc0: get(row, 'enc0'),
      enc1: get(row, 'enc1'),
    };

    const clitics = extractClitics(features);
    const segments = projectSegments(pos, lemma, rootBw, verbForm, features, clitics);

    out.push({
      location: `${chapter}:${verse}:${position}`,
      chapter,
      verse,
      position,
      uthmaniText,
      imlaeiText,
      rootArabic,
      rootBw,
      lemma,
      wazn,
      verbForm,
      pos,
      formLabel: formLabelFor(pos, verbForm, rawPos),
      clitics,
      features,
      segments,
    });
  }
  return out;
}

const PARTICLE_POS = new Set([
  'P',
  'PREP',
  'CONJ',
  'SUB',
  'NEG',
  'INTG',
  'FUT',
  'CERT',
  'RES',
  'ACC',
  'PRON',
  'DEM',
  'REL',
]);

/**
 * Deterministically derives Layer 1 (clitics & particles) and Layer 2 (roots, awzan, lemmas)
 * knowledge graph nodes, FIRe prerequisite edges, and word-to-node links from verified MAQAM words.
 */
export function buildLayer1And2Graph(words: readonly MaqamWord[]): Layer1And2Graph {
  const nodes = new Map<string, KnowledgeNodeSeed>();
  const edges = new Map<string, KnowledgeEdgeSeed>();
  const linkSeen = new Set<string>();
  const wordLinks: WordKnowledgeLinkSeed[] = [];

  const upsertNode = (seed: Omit<KnowledgeNodeSeed, 'corpusOccurrences'>) => {
    const cur = nodes.get(seed.id);
    if (cur) {
      cur.corpusOccurrences += 1;
    } else {
      nodes.set(seed.id, { ...seed, corpusOccurrences: 1 });
    }
  };

  const addLink = (location: string, nodeId: string, isCore: boolean) => {
    const key = `${location}|${nodeId}`;
    if (linkSeen.has(key)) return;
    linkSeen.add(key);
    wordLinks.push({ location, nodeId, isCore });
  };

  const addEdge = (parentId: string, childId: string, fireWeight: number) => {
    if (parentId === childId) return;
    const key = `${parentId}|${childId}`;
    if (!edges.has(key)) edges.set(key, { parentId, childId, fireWeight });
  };

  for (const w of words) {
    for (const c of w.clitics) {
      const id = `l1:clitic:${c.tag}`;
      upsertNode({
        id,
        layer: 1,
        nodeType: 'clitic',
        arabicLabel: c.arabic,
        childLabelKey: `teacherCliticChild_${c.tag}`,
        classicalLabelKey: `teacherCliticClassical_${c.tag}`,
        metadata: { slot: c.slot, tag: c.tag },
      });
      addLink(w.location, id, true);
    }

    const isParticle = w.rootArabic === null && PARTICLE_POS.has(w.pos);
    let primaryNodeId: string | null = null;

    if (w.lemma) {
      if (isParticle) {
        const id = `l1:particle:${w.lemma}`;
        upsertNode({
          id,
          layer: 1,
          nodeType: 'particle',
          arabicLabel: w.lemma,
          childLabelKey: 'teacherParticleChild',
          classicalLabelKey: 'teacherParticleClassical',
          metadata: { pos: w.pos },
        });
        addLink(w.location, id, true);
        primaryNodeId = id;
      } else {
        const id = `l2:lemma:${w.lemma}`;
        upsertNode({
          id,
          layer: 2,
          nodeType: 'lemma',
          arabicLabel: w.lemma,
          childLabelKey: 'teacherLemmaChild',
          classicalLabelKey: 'teacherLemmaClassical',
          metadata: { pos: w.pos, root: w.rootArabic, wazn: w.wazn, verbForm: w.verbForm },
        });
        addLink(w.location, id, true);
        primaryNodeId = id;
      }
    }

    if (w.rootArabic) {
      const rootId = `l2:root:${w.rootArabic}`;
      upsertNode({
        id: rootId,
        layer: 2,
        nodeType: 'root',
        arabicLabel: Array.from(w.rootArabic).join(' '),
        childLabelKey: 'teacherRootChild',
        classicalLabelKey: 'teacherRootClassical',
        metadata: { root: w.rootArabic, rootBw: w.rootBw },
      });
      addLink(w.location, rootId, false);
      if (primaryNodeId) addEdge(primaryNodeId, rootId, 0.4);
    }

    if (w.wazn) {
      const waznId = `l2:wazn:${w.wazn}`;
      upsertNode({
        id: waznId,
        layer: 2,
        nodeType: 'wazn',
        arabicLabel: w.wazn,
        childLabelKey: 'teacherWaznChild',
        classicalLabelKey: 'teacherWaznClassical',
        metadata: { wazn: w.wazn, verbForm: w.verbForm, pos: w.pos },
      });
      addLink(w.location, waznId, false);
      if (primaryNodeId) addEdge(primaryNodeId, waznId, 0.3);
    }
  }

  return {
    nodes: [...nodes.values()],
    edges: [...edges.values()],
    wordLinks,
  };
}
