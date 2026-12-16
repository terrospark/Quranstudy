import { isRepeatTap, onlyOne, REPEAT_TAP_MS, setTapGuardForTests } from '../tapGuard';

beforeEach(() => setTapGuardForTests(true));
afterAll(() => setTapGuardForTests(false));

describe('isRepeatTap', () => {
  it('drops the same tap inside the window and lets it through after', () => {
    expect(isRepeatTap('open /a', 1000)).toBe(false);
    expect(isRepeatTap('open /a', 1000 + 200)).toBe(true);
    expect(isRepeatTap('open /a', 1000 + REPEAT_TAP_MS - 1)).toBe(true);
    expect(isRepeatTap('open /a', 1000 + REPEAT_TAP_MS)).toBe(false);
  });

  it('counts the window from the last tap let through, not the dropped ones', () => {
    expect(isRepeatTap('k', 0)).toBe(false);
    expect(isRepeatTap('k', 600)).toBe(true);
    expect(isRepeatTap('k', REPEAT_TAP_MS)).toBe(false);
  });

  it('keeps different taps apart', () => {
    expect(isRepeatTap('open /a', 0)).toBe(false);
    expect(isRepeatTap('open /b', 10)).toBe(false);
    expect(isRepeatTap('open /a', 20)).toBe(true);
  });

  it('lets everything through when off', () => {
    setTapGuardForTests(false);
    expect(isRepeatTap('k', 0)).toBe(false);
    expect(isRepeatTap('k', 1)).toBe(false);
  });
});

describe('onlyOne', () => {
  it('runs one task per key until it settles', async () => {
    let finish!: () => void;
    const task = jest.fn(() => new Promise<string>((done) => (finish = () => done('shared'))));
    const first = onlyOne('share-sheet', task);
    expect(task).toHaveBeenCalledTimes(1);
    await expect(onlyOne('share-sheet', task)).resolves.toBeUndefined();
    expect(task).toHaveBeenCalledTimes(1);
    finish();
    await expect(first).resolves.toBe('shared');
    void onlyOne('share-sheet', task);
    expect(task).toHaveBeenCalledTimes(2);
  });

  it('starts the task in the same call, so a share sheet opens inside the tap', () => {
    const task = jest.fn(() => Promise.resolve());
    void onlyOne('k', task);
    expect(task).toHaveBeenCalled();
  });

  it('frees the key when the task fails', async () => {
    await expect(onlyOne('k', () => Promise.reject(new Error('dismissed')))).rejects.toThrow('dismissed');
    const again = jest.fn(() => 1);
    await expect(onlyOne('k', again)).resolves.toBe(1);
  });
});
