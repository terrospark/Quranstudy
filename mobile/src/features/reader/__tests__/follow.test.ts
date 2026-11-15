import { ayahInView, ayahLead, ayahOutOfBand, wordScrollDelta } from '../follow';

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

describe('ayahInView', () => {
  // The band is 100..700; the comfort line is 60% down it, at 460. A tile's first row is 12 pt in.
  it('leaves an ayah alone when it starts in the upper part of the band', () => {
    expect(ayahInView(100, band)).toBe(true);
    expect(ayahInView(300, band)).toBe(true);
    expect(ayahInView(447, band)).toBe(true);
  });

  it('moves an ayah that starts low on the screen, under the controls or below the screen', () => {
    expect(ayahInView(448, band)).toBe(false);
    expect(ayahInView(720, band)).toBe(false);
    expect(ayahInView(3000, band)).toBe(false);
  });

  it('moves an ayah whose start is tucked under the header or above the screen', () => {
    expect(ayahInView(99, band)).toBe(false);
    expect(ayahInView(-500, band)).toBe(false);
  });

  it('moves the ayah when the band has no room', () => {
    expect(ayahInView(300, { top: 300, bottom: 300 })).toBe(false);
  });
});

describe('ayahOutOfBand', () => {
  it('is false while any of the ayah shows in the band', () => {
    expect(ayahOutOfBand(300, 100, band)).toBe(false);
    expect(ayahOutOfBand(-1000, 1200, band)).toBe(false); // a tall ayah scrolled into
    expect(ayahOutOfBand(650, 400, band)).toBe(false); // its top just above the controls
  });

  it('is true once the ayah has left the band entirely', () => {
    expect(ayahOutOfBand(-300, 350, band)).toBe(true); // under the header
    expect(ayahOutOfBand(700, 200, band)).toBe(true); // under the controls
    expect(ayahOutOfBand(5000, 200, band)).toBe(true);
  });
});
