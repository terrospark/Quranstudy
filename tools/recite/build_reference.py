"""Reference sounds: for every word of the Quran, how a correct Hafs recitation of it sounds (phoneme strings).

  python tools/recite/build_reference.py

Per word (all in the model's phonetic script):
  mid     the word inside a running ayah (its span in the phonetization of the whole ayah)
  stop    the word when the reciter pauses on it (waqf), phonetized with the two words before it
  start   the word when the reciter begins again from it (ibtida), phonetized with the two words after it
  joined  first word of an ayah when run on from the end of the previous ayah (null for every other word, and
          for ayah 1)
stop / start are null when equal to mid. The words follow the API's word list (MERGED lists the 4 ayat where it
shows two words as one). Output: one raw-DEFLATE JSON file per chapter in
mobile/modules/jariya-recite/ios/Resources/reference/, plus 000.json.deflate with the two openers:
  chapter  {"v":1,"chapter":N,"ayat":[[[mid, stop|null, start|null, joined|null], ...word], ...ayah]}
  openers  {"v":1,"openers":{"istiadha":[mid, stop],"basmalah":[mid, stop]}}
Raw DEFLATE (zlib wbits=-15) so iOS NSData.decompressed(using: .zlib) and Android Inflater(true) read it.

Then checks every ayah's word count and text (see verify()) against the app API (jariya-api.alameenfoundation.org, cached in
.scratch/recite-tools/pages/) and exits 1, listing every mismatching ayah, if the words differ.
"""
import json
import os
import sys
import time
import unicodedata
import zlib
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, 'vendor'))

import imam  # noqa: E402  (vendored, unchanged)
import pipeline  # noqa: E402
from quran_transcript import Aya  # noqa: E402

REFERENCE_VERSION = 1
REFERENCE_DIR = os.path.join(pipeline.RESOURCES, 'reference')
PAGES_DIR = os.path.join(pipeline.REPO, '.scratch', 'recite-tools', 'pages')
API = 'https://jariya-api.alameenfoundation.org/v1/content/pages/{page}/verses'
ISTIADHA = 'أَعُوذُ بِٱللَّهِ مِنَ ٱلشَّيْطَٰنِ ٱلرَّجِيمِ'
CHAPTERS = 114
PAGES = 604


def ayah_words(s, a):
    return Aya(s, a).get().uthmani.split(' ')


def ayat_in_chapter(s):
    return Aya(s, 1).get().num_ayat_in_sura


# Ayat where the app's word list (the API) shows two quran-transcript words as ONE word ("بَعْدَ مَا" is a single
# entry on the mushaf page). The reference follows the API so word indices line up: {(surah, ayah): [k, ...]}, k = 0-based
# index, among the quran-transcript words, of the first word of each merged pair. verify() fails if the API stops
# agreeing with this table, either way.
MERGED = {
    (2, 181): [2],    # بَعْدَ مَا
    (8, 6): [3],      # بَعْدَ مَا
    (13, 37): [7],    # بَعْدَ مَا
    (37, 130): [2],   # إِلْ يَاسِينَ
}


def span_of(words, k, n=1):
    """The phonetic script of words k .. k+n-1 when `words` are recited as one breath."""
    ref = imam.expected(words)
    return ref.phonemes[ref.spans[k][0]:ref.spans[k + n - 1][1]]


def units_of(count, merged=()):
    """[(first word index, number of words)] for one ayah: a merged pair is one unit."""
    out, k = [], 0
    while k < count:
        n = 2 if k in merged else 1
        out.append((k, n))
        k += n
    return out


def ayah_forms(words, prev_words=None, merged=()):
    """[[mid, stop|None, start|None, joined|None], ...] for the words of one ayah (merged pairs as one entry).

    prev_words: the previous ayah's words; the first word then also gets a `joined` form."""
    whole = imam.expected(words)
    out = []
    for k, n in units_of(len(words), merged):
        mid = whole.phonemes[whole.spans[k][0]:whole.spans[k + n - 1][1]]
        lo = max(0, k - 2)
        stop = span_of(words[lo:k + n], k - lo, n)
        start = span_of(words[k:k + 3], 0, n)
        joined = None
        if k == 0 and prev_words:
            tail = prev_words[-2:]
            joined = span_of(tail + words[:3], len(tail), n)
        out.append([mid, None if stop == mid else stop, None if start == mid else start, joined])
    return out


def chapter_forms(s):
    ayat, prev = [], None
    for a in range(1, ayat_in_chapter(s) + 1):
        words = ayah_words(s, a)
        ayat.append(ayah_forms(words, prev, MERGED.get((s, a), ())))
        prev = words
    return ayat


def openers():
    """Isti'adha and basmalah as said before a recitation: [mid, stop] each. mid = the words one after the other,
    stop = the same with the last word in its pause form."""
    out = {}
    for name, words in (('istiadha', ISTIADHA.split(' ')), ('basmalah', ayah_words(1, 1))):
        forms = ayah_forms(words)
        mid = ''.join(f[0] for f in forms)
        stop = ''.join(f[0] for f in forms[:-1]) + (forms[-1][1] or forms[-1][0])
        out[name] = [mid, stop]
    return out


def deflate(obj):
    raw = json.dumps(obj, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
    c = zlib.compressobj(9, zlib.DEFLATED, -15)
    return c.compress(raw) + c.flush()


def _build_chapter(s):
    return s, deflate({'v': REFERENCE_VERSION, 'chapter': s, 'ayat': chapter_forms(s)})


def write_reference():
    os.makedirs(REFERENCE_DIR, exist_ok=True)
    with open(os.path.join(REFERENCE_DIR, '000.json.deflate'), 'wb') as f:
        f.write(deflate({'v': REFERENCE_VERSION, 'openers': openers()}))
    total = 0
    with ThreadPoolExecutor(max_workers=os.cpu_count() or 2) as pool:
        for s, data in pool.map(_build_chapter, range(1, CHAPTERS + 1)):
            with open(os.path.join(REFERENCE_DIR, f'{s:03d}.json.deflate'), 'wb') as f:
                f.write(data)
            total += len(data)
    print(f'wrote 115 reference files, {total / 1e6:.2f} MB')


# ---- API verification -------------------------------------------------------------------------------------

def fetch_page(page, retries=8):
    import requests
    path = os.path.join(PAGES_DIR, f'{page}.json')
    if os.path.exists(path):
        with open(path, encoding='utf-8') as f:
            return json.load(f)
    delay = 2.0
    for _ in range(retries):
        r = requests.get(API.format(page=page), timeout=60)
        if r.status_code == 429:
            time.sleep(float(r.headers.get('Retry-After') or delay))
            delay = min(delay * 2, 60)
            continue
        r.raise_for_status()
        os.makedirs(PAGES_DIR, exist_ok=True)
        with open(path, 'w', encoding='utf-8') as f:
            json.dump(r.json(), f, ensure_ascii=False)
        return r.json()
    raise RuntimeError(f'page {page}: still rate limited after {retries} tries')


HIZB_MARK = '\u06de'    # ۞ opens the text of the first word of a hizb quarter ("۞ إِنَّ")
SAKTA_MARK = '\u06dc'   # a small high seen some API words carry after the last letter


def api_tokens(text):
    """An API word's `text` as tokens. The first word of a hizb quarter starts with the hizb mark and a waqf sign can
    follow a word after a space ("فَوْقَهَا ۚ"), so the word is the first token once the mark is dropped (two tokens
    for a MERGED pair)."""
    return text.replace(HIZB_MARK, '').split()


def same_word(a, b):
    """Equal as text. verify() normalises both sides: the API writes some marks in another (canonically equivalent)
    order or form (shadda/fatha order, alef + madda above vs آ) and one word has a trailing U+06DC."""
    norm = lambda w: unicodedata.normalize('NFC', w).replace(SAKTA_MARK, '')
    return norm(a) == norm(b)


def load_api_words():
    """{(surah, ayah): [tokens of each word's text]} from the API, all 604 pages (cached)."""
    with ThreadPoolExecutor(max_workers=4) as pool:
        pages = list(pool.map(fetch_page, range(1, PAGES + 1)))
    found = {}
    for page in pages:
        for v in page['verses']:
            s, a = map(int, v['verse_key'].split(':'))
            slot = found.setdefault((s, a), {})  # an ayah that runs onto the next page is listed on both
            for w in v['words']:
                if w.get('char_type_name') == 'word':
                    slot[w['position']] = api_tokens(w['text'])
    return {k: [v[p] for p in sorted(v)] for k, v in found.items()}


def verify():
    """Every ayah's words must be the API's words: same count (MERGED pairs count once), same text after the
    normalisation in same_word() and api_tokens() (that normalisation explains ~208 ayat that differ only in mark
    order / the hizb mark). Returns the mismatch descriptions."""
    api = load_api_words()
    bad = []
    for s in range(1, CHAPTERS + 1):
        for a in range(1, ayat_in_chapter(s) + 1):
            words, theirs = ayah_words(s, a), api.get((s, a))
            if theirs is None:
                bad.append(f'{s}:{a} missing from the API')
                continue
            units = units_of(len(words), MERGED.get((s, a), ()))
            if len(units) != len(theirs):
                bad.append(f'{s}:{a} word count {len(units)} here, {len(theirs)} in the API')
                continue
            diff = []
            for (k, n), tokens in zip(units, theirs):
                if len(tokens) < n or not all(same_word(x, y) for x, y in zip(words[k:k + n], tokens)) \
                        or (n > 1 and len(tokens) != n):
                    diff.append((k + 1, ' '.join(words[k:k + n]), ' '.join(tokens)))
            if diff:
                bad.append(f'{s}:{a} text differs at word {diff[0][0]}: {diff[0][1]!r} vs {diff[0][2]!r} ({len(diff)} words)')
    known = {(s, a) for s in range(1, CHAPTERS + 1) for a in range(1, ayat_in_chapter(s) + 1)}
    bad += [f'{s}:{a} in the API only' for s, a in sorted(set(api) - known)]
    return bad


def main():
    t = time.time()
    write_reference()
    print(f'built in {time.time() - t:.0f} s; verifying against the API')
    bad = verify()
    if bad:
        print(f'{len(bad)} ayat differ from the API:')
        print('\n'.join(bad))
        sys.exit(1)
    print('all 6236 ayat match the API word for word')


if __name__ == '__main__':
    main()
