import { describe, expect, it } from 'vitest';
import { parseWordGrammar } from '../../src/roots/grammar.js';
import {
  arabicToBw,
  buildLayer1And2Graph,
  normalizeArabic,
  parseMaqam,
} from '../../src/roots/maqam.js';

const MINI_MAQAM_CSV = [
  'location,uthmani,imlaei,pos,lex,root,pattern,verb_form,asp,cas,gen,mod,num,per,stt,vox,form_gen,form_num,rat,prc3,prc2,prc1,prc0,enc0,enc1',
  '1:1:1,بِسْمِ,بِسْمِ,noun,ٱسْم_1,س.م.و,فِعْل,na,na,g,m,na,s,na,c,na,m,s,i,0,0,bi_prep,0,0,0',
  '1:1:2,ٱللَّهِ,اللَّهِ,noun_prop,ٱللَّه_1,أ.ل.ه,فَعَال,na,na,g,m,na,s,na,d,na,m,s,r,0,0,0,0,0,0',
  '1:1:3,ٱلرَّحْمَـٰنِ,الرَّحْمَنِ,adj,رَحْمَٰن_1,ر.ح.م,فَعْلَان,na,na,g,m,na,s,na,d,na,m,s,r,0,0,0,al_det,0,0',
  '1:1:4,ٱلرَّحِيمِ,الرَّحِيمِ,adj,رَحِيم_1,ر.ح.م,فَعِيل,na,na,g,m,na,s,na,d,na,m,s,r,0,0,0,al_det,0,0',
  '1:5:1,إِيَّاكَ,إِيَّاكَ,pron,إِيَّا,na,na,na,na,a,m,na,s,2,na,na,m,s,r,0,0,0,0,2ms_dobj,0',
  '1:5:2,نَعْبُدُ,نَعْبُدُ,verb,عَبَدَ_1,ع.ب.د,فَعَلَ,I,i,na,m,i,p,1,na,a,m,p,na,0,0,0,0,0,0',
  '2:2:1,وَيَسْتَغْفِرُونَهُۥ,وَيَسْتَغْفِرُونَهُ,verb,ٱسْتَغْفَرَ_1,غ.ف.ر,ٱسْتَفْعَلَ,X,i,na,m,i,p,3,na,a,m,p,na,0,wa_conj,0,0,3ms_dobj,0',
].join('\n');

describe('parseMaqam (CC BY 4.0 parser)', () => {
  it('parses CSV with all 22 EMAD features, clitics, roots, patterns, and verb forms', () => {
    const words = parseMaqam(MINI_MAQAM_CSV);
    expect(words).toHaveLength(7);

    expect(words[0]).toMatchObject({
      location: '1:1:1',
      chapter: 1,
      verse: 1,
      position: 1,
      rootArabic: 'سمو',
      rootBw: 'smw',
      lemma: 'ٱسْم',
      wazn: 'فِعْل',
      verbForm: null,
      pos: 'N',
      formLabel: 'noun',
      clitics: [{ slot: 'prc1', tag: 'bi_prep', arabic: 'بِـ' }],
    });

    expect(words[6]).toMatchObject({
      location: '2:2:1',
      rootArabic: 'غفر',
      rootBw: 'gfr',
      lemma: 'ٱسْتَغْفَرَ',
      wazn: 'ٱسْتَفْعَلَ',
      verbForm: 'X',
      pos: 'V',
      formLabel: 'verb (form X)',
      clitics: [
        { slot: 'prc2', tag: 'wa_conj', arabic: 'وَـ' },
        { slot: 'enc0', tag: '3ms_dobj', arabic: 'ـهُ' },
      ],
    });
  });

  it('auto-detects TSV and separate surah/ayah/word columns', () => {
    const tsv = [
      'surah\tayah\tword\tpos\tlex\troot\tpattern\tcas\tstt\tprc1',
      '1\t2\t1\tnoun\tحَمْد\tHmd\tفَعْل\tn\td\t0',
    ].join('\n');
    const words = parseMaqam(tsv);
    expect(words).toHaveLength(1);
    expect(words[0]).toMatchObject({
      location: '1:2:1',
      rootArabic: 'حمد',
      rootBw: 'Hmd',
      lemma: 'حَمْد',
      wazn: 'فَعْل',
      pos: 'N',
    });
  });

  it('projects backward-compatible CorpusSegment[] accepted by parseWordGrammar()', () => {
    const words = parseMaqam(MINI_MAQAM_CSV);

    const bism = parseWordGrammar(words[0]!.segments);
    expect(bism).toMatchObject({
      pos: 'noun',
      case: 'genitive',
      state: 'construct',
      gender: 'masculine',
      number: 'singular',
      prefixes: ['bi- (with)'],
    });

    const verbX = parseWordGrammar(words[6]!.segments);
    expect(verbX).toMatchObject({
      pos: 'verb',
      verbForm: 'X',
      aspect: 'imperfect',
      mood: 'indicative',
      voice: 'active',
      person: '3rd person',
      gender: 'masculine',
      number: 'plural',
      prefixes: ['wa- (and)'],
      suffixes: ['-hu (him)'],
    });
  });

  it('normalizes Arabic and converts roots to Buckwalter cleanly', () => {
    expect(arabicToBw('رحم')).toBe('rHm');
    expect(normalizeArabic('ٱلرَّحِيمِ')).toBe('الرحيم');
  });
});

describe('buildLayer1And2Graph', () => {
  it('builds Layer 1 clitics/particles and Layer 2 roots/awzan/lemmas with FIRe edges', () => {
    const words = parseMaqam(MINI_MAQAM_CSV);
    const graph = buildLayer1And2Graph(words);

    const byId = new Map(graph.nodes.map((n) => [n.id, n]));
    expect(byId.get('l1:clitic:bi_prep')).toMatchObject({
      layer: 1,
      nodeType: 'clitic',
      corpusOccurrences: 1,
    });
    expect(byId.get('l1:clitic:al_det')).toMatchObject({
      layer: 1,
      nodeType: 'clitic',
      corpusOccurrences: 2,
    });
    expect(byId.get('l1:particle:إِيَّا')).toMatchObject({
      layer: 1,
      nodeType: 'particle',
      corpusOccurrences: 1,
    });
    expect(byId.get('l2:root:رحم')).toMatchObject({
      layer: 2,
      nodeType: 'root',
      corpusOccurrences: 2,
    });
    expect(byId.get('l2:wazn:ٱسْتَفْعَلَ')).toMatchObject({
      layer: 2,
      nodeType: 'wazn',
      corpusOccurrences: 1,
    });
    expect(byId.get('l2:lemma:ٱسْتَغْفَرَ')).toMatchObject({
      layer: 2,
      nodeType: 'lemma',
      corpusOccurrences: 1,
    });

    expect(graph.edges).toContainEqual({
      parentId: 'l2:lemma:ٱسْتَغْفَرَ',
      childId: 'l2:root:غفر',
      fireWeight: 0.4,
    });
    expect(graph.edges).toContainEqual({
      parentId: 'l2:lemma:ٱسْتَغْفَرَ',
      childId: 'l2:wazn:ٱسْتَفْعَلَ',
      fireWeight: 0.3,
    });

    // Core links for 1:1:1 include both its clitic and its lemma; root & wazn are non-core scaffolds.
    const bismLinks = graph.wordLinks.filter((l) => l.location === '1:1:1');
    expect(bismLinks).toContainEqual({
      location: '1:1:1',
      nodeId: 'l1:clitic:bi_prep',
      isCore: true,
    });
    expect(bismLinks).toContainEqual({ location: '1:1:1', nodeId: 'l2:lemma:ٱسْم', isCore: true });
    expect(bismLinks).toContainEqual({ location: '1:1:1', nodeId: 'l2:root:سمو', isCore: false });
    expect(bismLinks).toContainEqual({ location: '1:1:1', nodeId: 'l2:wazn:فِعْل', isCore: false });
  });
});
