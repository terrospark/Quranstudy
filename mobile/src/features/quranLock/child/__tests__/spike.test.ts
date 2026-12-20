import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  SPIKE_BG_KEY,
  SPIKE_LOG_KEY,
  appendLog,
  formatRunLog,
  readLog,
  recordBackgroundRun,
  shieldNowConfig,
  wakeInTwoMinutesConfig,
} from '../spike';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe('formatRunLog', () => {
  it('writes one line per run with the gap since the previous run, newest last', () => {
    const lines = formatRunLog([1000, 61000, 3661000]);
    expect(lines).toHaveLength(3);
    expect(lines[0]).toContain('0s');
    expect(lines[1]).toContain('1m');
    expect(lines[2]).toContain('1h 0m');
  });
  it('is empty when nothing ran', () => {
    expect(formatRunLog([])).toEqual([]);
  });
  it('sorts runs so the newest is last', () => {
    const lines = formatRunLog([61000, 1000]);
    expect(lines[0]).toContain('0s');
    expect(lines[1]).toContain('1m');
  });
});

describe('appendLog', () => {
  it('keeps lines in order', async () => {
    await appendLog('one');
    await appendLog('two');
    expect(await readLog()).toEqual(['one', 'two']);
  });
  it('caps at 200 lines, dropping the oldest', async () => {
    for (let i = 0; i < 205; i += 1) await appendLog(`line ${i}`);
    const lines = await readLog();
    expect(lines).toHaveLength(200);
    expect(lines[0]).toBe('line 5');
    expect(lines[199]).toBe('line 204');
    expect(JSON.parse((await AsyncStorage.getItem(SPIKE_LOG_KEY)) ?? '[]')).toHaveLength(200);
  });
  it('survives a damaged store', async () => {
    await AsyncStorage.setItem(SPIKE_LOG_KEY, 'not json');
    await appendLog('fresh');
    expect(await readLog()).toEqual(['fresh']);
  });
});

describe('recordBackgroundRun', () => {
  it('appends the time and caps at 200 runs', async () => {
    for (let i = 0; i < 203; i += 1) await recordBackgroundRun(1000 + i);
    const runs = JSON.parse((await AsyncStorage.getItem(SPIKE_BG_KEY)) ?? '[]') as number[];
    expect(runs).toHaveLength(200);
    expect(runs[0]).toBe(1003);
    expect(runs[199]).toBe(1202);
  });
});

describe('spike configs', () => {
  const at = (h: number, m: number) => new Date(2026, 11, 21, h, m, 30).getTime();
  it('blocks now: the start was a minute ago, synced just now, no override', () => {
    const c = shieldNowConfig(at(14, 5));
    expect(c).toMatchObject({ enabled: true, mode: 'child', startMinutes: 14 * 60 + 4, lastSyncMs: at(14, 5), openUntilMs: null });
  });
  it('blocks now just after midnight without going negative', () => {
    expect(shieldNowConfig(at(0, 0)).startMinutes).toBe(0);
  });
  it('wakes in two minutes: open until then, with the lock on', () => {
    const c = wakeInTwoMinutesConfig(at(14, 5));
    expect(c).toMatchObject({ enabled: true, mode: 'child', openUntilMs: at(14, 5) + 120_000, lastSyncMs: at(14, 5) });
  });
});
