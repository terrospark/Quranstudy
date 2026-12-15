import { marksFit } from '../controls/ReciteControls';

describe('marksFit', () => {
  it('numbered marks while they fit the dock, beads once they would not', () => {
    // 26pt marks with 8pt gaps: 7 ayat need 230pt, 10 need 332pt.
    expect(marksFit(7, 240)).toBe(true);
    expect(marksFit(10, 240)).toBe(false);
    expect(marksFit(10, 332)).toBe(true);
    expect(marksFit(1, 26)).toBe(true);
  });
});
