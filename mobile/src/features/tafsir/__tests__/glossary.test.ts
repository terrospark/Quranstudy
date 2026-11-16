import { splitGlossaryTerms, TAFSIR_GLOSSARY } from '../glossary';

describe('tafsir glossary', () => {
  it('has the required terms, each with a one-sentence definition', () => {
    expect(TAFSIR_GLOSSARY.length).toBeGreaterThanOrEqual(40);
    for (const e of TAFSIR_GLOSSARY) {
      expect(e.spellings.length).toBeGreaterThan(0);
      expect(e.definition).toMatch(/\.$/);
    }
  });

  it('matches accepted spellings case-insensitively as whole words', () => {
    const parts = splitGlossaryTerms('Taqwa and taqwā, but not taqwaness; Du\'a too.');
    expect(parts.filter((p) => p.entry).map((p) => p.text)).toEqual(['Taqwa', 'taqwā', "Du'a"]);
    expect(parts.map((p) => p.text).join('')).toBe('Taqwa and taqwā, but not taqwaness; Du\'a too.');
  });

  it('leaves text without terms as one plain part', () => {
    expect(splitGlossaryTerms('Nothing here')).toEqual([{ text: 'Nothing here' }]);
  });
});
