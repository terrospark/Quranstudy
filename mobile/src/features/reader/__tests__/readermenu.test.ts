import { readerMenuItems } from '../readerMenu';

const base = { showTranslation: true, setShowTranslation: jest.fn(), push: jest.fn() };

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
