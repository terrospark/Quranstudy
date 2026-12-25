import { beadsFit, marksFit } from '../controls/ReciteControls';

describe('marksFit', () => {
  it('numbered marks while they fit the dock, beads once they would not', () => {
    // 26pt marks with 8pt gaps: 7 ayat need 230pt, 10 need 332pt.
    expect(marksFit(7, 240)).toBe(true);
    expect(marksFit(10, 240)).toBe(false);
    expect(marksFit(10, 332)).toBe(true);
    expect(marksFit(1, 26)).toBe(true);
  });
});

describe('beadsFit', () => {
  it('beads while they fit, one bar once they would not', () => {
    // 10pt beads, one of them 14pt, with 6pt gaps: 12 ayat need 190pt, 14 need 222pt.
    expect(beadsFit(12, 200)).toBe(true);
    expect(beadsFit(14, 200)).toBe(false);
    expect(beadsFit(50, 500)).toBe(false);
  });
});
