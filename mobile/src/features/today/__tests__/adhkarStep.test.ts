import { adhkarStepState } from '../adhkarStep';

const at = (h: number, m = 0) => new Date(2026, 11, 15, h, m);
const TIMES = { Fajr: at(5, 30), Dhuhr: at(12, 15), Asr: at(15, 0), Isha: at(19, 10) };
const none = { adhkarMorning: false, adhkarEvening: false };

describe('adhkarStepState', () => {
  it('before Fajr shows the morning adhkar as upcoming', () => {
    expect(adhkarStepState(at(4), TIMES, none)).toEqual({ slot: 'morning', due: false, done: false, tomorrow: false });
  });

  it('at 08:00 the morning adhkar are due', () => {
    expect(adhkarStepState(at(8), TIMES, none)).toEqual({ slot: 'morning', due: true, done: false, tomorrow: false });
  });

  it('with the morning adhkar done the step is ticked', () => {
    expect(adhkarStepState(at(8), TIMES, { adhkarMorning: true, adhkarEvening: false })).toEqual({
      slot: 'morning',
      due: true,
      done: true,
      tomorrow: false,
    });
  });

  it('at 13:00 the evening adhkar are upcoming', () => {
    expect(adhkarStepState(at(13), TIMES, none)).toEqual({ slot: 'evening', due: false, done: false, tomorrow: false });
  });

  it('from Asr the evening adhkar are due, and ticked once done', () => {
    expect(adhkarStepState(at(16), TIMES, none)).toEqual({ slot: 'evening', due: true, done: false, tomorrow: false });
    expect(adhkarStepState(at(16), TIMES, { adhkarMorning: true, adhkarEvening: true }).done).toBe(true);
  });

  it('the morning mark does not tick the evening step', () => {
    expect(adhkarStepState(at(16), TIMES, { adhkarMorning: true, adhkarEvening: false }).done).toBe(false);
  });

  it('after Isha with the evening adhkar done shows tomorrow\'s morning adhkar, never done', () => {
    expect(adhkarStepState(at(21), TIMES, { adhkarMorning: false, adhkarEvening: true })).toEqual({
      slot: 'morning',
      due: false,
      done: false,
      tomorrow: true,
    });
    expect(adhkarStepState(at(21), TIMES, { adhkarMorning: true, adhkarEvening: true })).toEqual({
      slot: 'morning',
      due: false,
      done: false,
      tomorrow: true,
    });
  });

  it('after Isha with the morning adhkar done shows tomorrow\'s morning adhkar', () => {
    expect(adhkarStepState(at(21), TIMES, { adhkarMorning: true, adhkarEvening: false }).tomorrow).toBe(true);
  });

  it('after Isha with nothing done today the evening adhkar are still due today', () => {
    expect(adhkarStepState(at(21), TIMES, none)).toEqual({ slot: 'evening', due: true, done: false, tomorrow: false });
    expect(adhkarStepState(at(23, 59), TIMES, none)).toEqual({ slot: 'evening', due: true, done: false, tomorrow: false });
  });

  it('without prayer times: morning before noon, evening from noon', () => {
    expect(adhkarStepState(at(9), null, none)).toEqual({ slot: 'morning', due: true, done: false, tomorrow: false });
    expect(adhkarStepState(at(11, 59), null, { adhkarMorning: true, adhkarEvening: false }).done).toBe(true);
    expect(adhkarStepState(at(12), null, none)).toEqual({ slot: 'evening', due: true, done: false, tomorrow: false });
    expect(adhkarStepState(at(23), null, { adhkarMorning: false, adhkarEvening: true })).toEqual({
      slot: 'evening',
      due: true,
      done: true,
      tomorrow: false,
    });
  });
});
