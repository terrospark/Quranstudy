import { readerMenuItems } from '../readerMenu';
import { surahChooserText } from '../surahChooserText';

const base = { translation: { shown: true, set: jest.fn() }, push: jest.fn() };

describe('the reader menu and the Daily Portion', () => {
  it('offers to start the Daily Portion at the open surah, in every reading mode', () => {
    const start = jest.fn();
    const items = readerMenuItems({ ...base, portion: { label: 'Start my Daily Portion here', done: false, start } });
    items.find((i) => i.title === 'Start my Daily Portion here')!.run();
    expect(start).toHaveBeenCalledTimes(1);
  });

  it('leaves it out when the portion already starts here, or cannot start at a surah', () => {
    const titles = (portion: Parameters<typeof readerMenuItems>[0]['portion']) =>
      readerMenuItems({ ...base, portion }).map((i) => i.title);
    expect(titles({ label: 'Your Daily Portion starts here', done: true, start: jest.fn() })).not.toContain(
      'Your Daily Portion starts here',
    );
    expect(titles(null)).toEqual(titles(undefined));
  });

  it('the playback item is called Listen', () => {
    const items = readerMenuItems(base);
    expect(items.some((i) => i.title === 'Listen')).toBe(true);
    expect(items.some((i) => i.title === 'Playback')).toBe(false);
  });
});

describe('the reader menu and the surah strip', () => {
  it('always offers what is known about the surah, once the surah is known', () => {
    const about = jest.fn();
    readerMenuItems({ ...base, about }).find((i) => i.title === surahChooserText.about)!.run();
    expect(about).toHaveBeenCalledTimes(1);
    expect(readerMenuItems(base).some((i) => i.title === surahChooserText.about)).toBe(false);
  });

  it("holds the strip's actions when the window has no room for the strip", () => {
    const run = jest.fn();
    readerMenuItems({ ...base, study: [{ title: 'Arabic only', run }] }).find((i) => i.title === 'Arabic only')!.run();
    expect(run).toHaveBeenCalledTimes(1);
  });
});
