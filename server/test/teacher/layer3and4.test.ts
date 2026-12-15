import { describe, expect, it } from 'vitest';
import { parseMaqam } from '../../src/roots/maqam.js';
import { draftCandidateFragments } from '../../src/teacher/fragmentDrafter.js';
import {
  ARABIC_LAB_MINIMAL_PAIRS,
  buildFragmentSnapItems,
  buildIrabSwitchboardTasks,
  type VerifiedFragmentRow,
} from '../../src/teacher/layer3and4.js';

const SAMPLE_MAQAM = [
  'location,uthmani,imlaei,pos,lex,root,pattern,verb_form,asp,cas,gen,mod,num,per,stt,vox,prc3,prc2,prc1,prc0,enc0,enc1',
  '1:1:1,بِسْمِ,بِسْمِ,noun,ٱسْم,س.م.و,فِعْل,na,na,g,m,na,s,na,c,na,0,0,bi_prep,0,0,0',
  '1:1:2,ٱللَّهِ,اللَّهِ,noun_prop,ٱللَّه,أ.ل.ه,فَعَال,na,na,g,m,na,s,na,d,na,0,0,0,0,0,0',
  '1:1:3,ٱلرَّحْمَـٰنِ,الرَّحْمَنِ,adj,رَحْمَٰن,ر.ح.م,فَعْلَان,na,na,g,m,na,s,na,d,na,0,0,0,al_det,0,0',
  '35:28:2,يَخْشَى,يَخْشَى,verb,خَشِيَ,خ.ش.ي,فَعِلَ,I,i,na,m,i,s,3,na,a,0,0,0,0,0,0',
  '35:28:3,ٱللَّهَ,اللَّهَ,noun_prop,ٱللَّه,أ.ل.ه,فَعَال,na,na,a,m,na,s,na,d,na,0,0,0,0,0,0',
  '35:28:4,مِنْ,مِنْ,prep,مِنْ,na,na,na,na,na,na,na,na,na,na,na,0,0,0,0,0,0',
  '35:28:5,عِبَادِهِ,عِبَادِهِ,noun,عَبْد,ع.ب.د,فِعَال,na,na,g,m,na,p,na,c,na,0,0,0,0,3ms_poss,0',
  '35:28:6,ٱلْعُلَمَـٰٓؤُا۟,الْعُلَمَاءُ,noun,عَالِم,ع.ل.م,فُعَلَاء,na,na,n,m,na,p,na,d,na,0,0,0,al_det,0,0',
].join('\n');

describe('fragmentDrafter & Layer 3-4 mechanics', () => {
  it('drafts clean-room candidate fragments from MAQAM and never marks them scholarReviewed', () => {
    const words = parseMaqam(SAMPLE_MAQAM);
    const drafted = draftCandidateFragments(words);

    expect(
      drafted.every((d) => d.scholarReviewed === false && d.provenance === 'clean_room_maqam'),
    ).toBe(true);
    expect(drafted.some((d) => d.verseKey === '1:1' && d.fragmentType === 'jar_majrur')).toBe(true);
    expect(drafted.some((d) => d.verseKey === '1:1' && d.fragmentType === 'idafah')).toBe(true);
    expect(drafted.some((d) => d.verseKey === '1:1' && d.fragmentType === 'mawsuf_sifah')).toBe(
      true,
    );
    expect(drafted.some((d) => d.verseKey === '35:28' && d.fragmentType === 'fronted_object')).toBe(
      true,
    );
  });

  it('enforces scholar_reviewed gate and hides ikhtilaf rows from under_13 learners', () => {
    const rows: VerifiedFragmentRow[] = [
      {
        id: 'f1',
        verseKey: '112:2',
        startPos: 1,
        endPos: 2,
        fragmentType: 'jumlah_ismiyyah',
        governorPos: 1,
        governedPos: 2,
        roleMap: {},
        consensusStatus: 'majority_with_ikhtilaf',
        ikhtilafNote: { en: 'Grammarians note khabar vs. naʿt readings.' },
        scholarReviewed: true,
      },
      {
        id: 'f2',
        verseKey: '1:1',
        startPos: 1,
        endPos: 2,
        fragmentType: 'idafah',
        governorPos: 1,
        governedPos: 2,
        roleMap: { mudaf: 1, mudaf_ilayhi: 2 },
        consensusStatus: 'unanimous',
        ikhtilafNote: null,
        scholarReviewed: true,
      },
      {
        id: 'f3-unreviewed',
        verseKey: '1:2',
        startPos: 1,
        endPos: 2,
        fragmentType: 'idafah',
        governorPos: 1,
        governedPos: 2,
        roleMap: {},
        consensusStatus: 'unanimous',
        ikhtilafNote: null,
        scholarReviewed: false,
      },
    ];

    const childItems = buildFragmentSnapItems({
      rows,
      ageBand: 'under_13',
      terminologyMode: 'intuitive',
    });
    expect(childItems.map((i) => i.id)).toEqual(['f2']);
    expect(childItems[0]?.label).toBe('Connected Pair (of)');

    const adultItems = buildFragmentSnapItems({
      rows,
      ageBand: '18_plus',
      terminologyMode: 'classical',
    });
    expect(adultItems.map((i) => i.id)).toEqual(['f1', 'f2']);
    expect(adultItems[0]?.showIkhtilafDisclosure).toBe(true);
  });

  it('builds Quranic Irab Switchboard role-mapping tasks and keeps Arabic Lab explicitly badged non-Quranic', () => {
    const tasks = buildIrabSwitchboardTasks([
      {
        id: 'f-35-28',
        verseKey: '35:28',
        startPos: 2,
        endPos: 6,
        fragmentType: 'fronted_object',
        governorPos: 2,
        governedPos: 3,
        roleMap: { verb: 2, maful_bihi: 3, fail: 6 },
        consensusStatus: 'unanimous',
        ikhtilafNote: null,
        scholarReviewed: true,
      },
    ]);
    expect(tasks).toEqual([
      {
        id: 'switchboard:f-35-28',
        mode: 'quran_role_map',
        isNonQuranicLab: false,
        verseKey: '35:28',
        verbPos: 2,
        doerPos: 6,
        receiverPos: 3,
        promptKey: 'teacherIrabWhoActs',
      },
    ]);
    expect(ARABIC_LAB_MINIMAL_PAIRS.every((p) => p.isNonQuranicLab === true)).toBe(true);
  });
});
