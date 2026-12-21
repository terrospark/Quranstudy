import AsyncStorage from '@react-native-async-storage/async-storage';
import { useTips } from '../../../state/tips';
import { hintDid, resetAllHints, useHints } from '../store';

beforeEach(() => {
  useHints.getState().reset();
  useTips.getState().reset();
});

describe('hints store', () => {
  it('records a hint once however often it is done', () => {
    useHints.getState().did('reader.listen');
    useHints.getState().did('reader.listen');
    expect(useHints.getState().done).toEqual(['reader.listen']);
  });

  it('counts skips', () => {
    useHints.getState().skipped('reader.mode');
    expect(useHints.getState().skips['reader.mode']).toBe(1);
    useHints.getState().skipped('reader.mode');
    expect(useHints.getState().skips['reader.mode']).toBe(2);
  });

  it('stopAll sets stopped', () => {
    useHints.getState().stopAll();
    expect(useHints.getState().stopped).toBe(true);
  });

  it('reset empties done, skips and stopped', () => {
    const s = useHints.getState();
    s.did('reader.ayah');
    s.skipped('reader.mode');
    s.stopAll();
    useHints.getState().reset();
    expect(useHints.getState()).toMatchObject({ done: [], skips: {}, stopped: false });
  });

  it('resetAllHints also empties the old tips store', () => {
    useTips.getState().markSeen('reader');
    useHints.getState().did('reader.ayah');
    resetAllHints();
    expect(useTips.getState().seen).toEqual([]);
    expect(useHints.getState().done).toEqual([]);
  });

  it('hintDid on a done id leaves the array untouched', () => {
    hintDid('reader.page');
    const before = useHints.getState().done;
    hintDid('reader.page');
    expect(useHints.getState().done).toBe(before);
  });

  it('hintDid on a done id writes nothing and wakes no subscriber', () => {
    hintDid('reader.page');
    const write = jest.spyOn(AsyncStorage, 'setItem');
    write.mockClear();
    const heard = jest.fn();
    const off = useHints.subscribe(heard);
    hintDid('reader.page');
    off();
    expect(heard).not.toHaveBeenCalled();
    expect(write).not.toHaveBeenCalled();
    write.mockRestore();
  });
});
