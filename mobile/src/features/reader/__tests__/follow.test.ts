import { ayahLead, wordScrollDelta } from '../follow';

const band = { top: 100, bottom: 700 }; // 600 pt of text between the header and the bottom controls

describe('wordScrollDelta', () => {
  it('leaves the text alone while the recited row is in the upper part of the band', () => {
    expect(wordScrollDelta({ y: 120, height: 90 }, band)).toBeNull();
    expect(wordScrollDelta({ y: 300, height: 90 }, band)).toBeNull();
  });

  it('once the row passes 60% down, brings it back up to 15% from the top', () => {
    // Comfort line at 100 + 360 = 460; the row's bottom is at 480.
    expect(wordScrollDelta({ y: 390, height: 90 }, band)).toBeCloseTo(390 - 190);
  });

  it('brings a row under the bottom controls, or below the screen, back into view', () => {
    expect(wordScrollDelta({ y: 720, height: 90 }, band)).toBeCloseTo(720 - 190);
    expect(wordScrollDelta({ y: 1500, height: 90 }, band)).toBeCloseTo(1500 - 190);
  });

  it('brings a row hidden above the header back down', () => {
    expect(wordScrollDelta({ y: 40, height: 90 }, band)).toBeCloseTo(40 - 190);
  });

  it('does nothing in a band with no room', () => {
    expect(wordScrollDelta({ y: 40, height: 90 }, { top: 300, bottom: 300 })).toBeNull();
  });
});

describe('ayahLead', () => {
  it('starts an ayah where its first row lands on the same line a followed word does', () => {
    // 15% of 600 = 90 below the band top; the tile's 12 pt padding is taken off.
    expect(ayahLead(band)).toBeCloseTo(78);
  });

  it('never tucks the ayah closer than 16 pt under the header', () => {
    expect(ayahLead({ top: 100, bottom: 160 })).toBe(16);
  });
});
