"""Reference sounds: per-word phoneme strings the phone compares the learner's recitation with."""
import json
import os
import zlib

import pytest

import build_reference as br


def inflate(path):
    with open(path, 'rb') as f:
        return json.loads(zlib.decompress(f.read(), -15).decode('utf-8'))


def chapter_file(n):
    return os.path.join(br.REFERENCE_DIR, f'{n:03d}.json.deflate')


def test_fatiha_allah_forms():
    # 1:1 is «بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ»; ٱللَّهِ is its second word (index 1)
    words = br.ayah_words(1, 1)
    assert br.same_word(words[1], 'ٱللَّهِ')
    mid, stop, start, joined = br.ayah_forms(words)[1]
    assert mid == 'للَااهِ'
    assert stop == 'للَااااه'
    assert start == 'ءَللَااهِ'
    assert joined is None


def test_joined_only_on_first_words():
    ayat = br.chapter_forms(112)
    assert len(ayat) == 4
    for i, ayah in enumerate(ayat):
        for k, word in enumerate(ayah):
            assert len(word) == 4
            if i >= 1 and k == 0:
                assert isinstance(word[3], str) and word[3], (i + 1, k)
            else:
                assert word[3] is None, (i + 1, k)


def test_deflate_roundtrip():
    data = inflate(chapter_file(112))
    assert data['v'] == 1
    assert data['chapter'] == 112
    assert len(data['ayat']) == 4
    # raw DEFLATE (no zlib header): iOS NSData.decompressed(.zlib) and Android Inflater(true) read it
    with open(chapter_file(112), 'rb') as f:
        raw = f.read()
    with pytest.raises(zlib.error):
        zlib.decompress(raw)  # a zlib-wrapped stream would succeed here


def test_openers_present():
    data = inflate(chapter_file(0))
    assert data['v'] == 1
    for name in ('istiadha', 'basmalah'):
        mid, stop = data['openers'][name]
        assert mid and stop, name
    fatiha = inflate(chapter_file(1))
    assert data['openers']['basmalah'][0] == ''.join(w[0] for w in fatiha['ayat'][0])


def test_merged_words():
    # the API shows "إِلْ يَاسِينَ" (37:130) as one word, so the reference has 3 entries for the ayah
    words = br.ayah_words(37, 130)
    assert len(words) == 4
    entries = br.ayah_forms(words, None, br.MERGED[(37, 130)])
    assert len(entries) == 3
    whole = br.imam.expected(words)
    (a2, b2), (a3, b3) = whole.spans[2], whole.spans[3]
    assert entries[2][0] == whole.phonemes[a2:b2] + whole.phonemes[a3:b3]
    assert entries[0][0] == whole.phonemes[slice(*whole.spans[0])]


def test_merged_table_in_files():
    for (s, a), ks in br.MERGED.items():
        assert len(inflate(chapter_file(s))['ayat'][a - 1]) == len(br.ayah_words(s, a)) - len(ks)


@pytest.mark.slow
def test_word_counts_match_api():
    api = br.load_api_words()
    assert len(api) == 6236
    for s in range(1, 115):
        data = inflate(chapter_file(s))
        for a, words in enumerate(data['ayat'], 1):
            assert len(words) == len(api[(s, a)]), (s, a)
