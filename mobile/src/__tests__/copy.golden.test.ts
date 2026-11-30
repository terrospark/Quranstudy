// Freezes every English string copy.ts produces, so moving the text into shared/strings/en.json
// cannot change a word. Never update this snapshot with -u while migrating copy.ts.
import { copy } from '../copy';
import { args } from '../test-utils/copyFixtures';

type Fn = (...a: unknown[]) => unknown;
const entries = Object.entries(copy) as [keyof typeof copy, unknown][];

function render(): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of entries) {
    if (typeof value !== 'function') {
      out[key] = value;
      continue;
    }
    for (const a of args[key] ?? []) out[`${key}(${JSON.stringify(a)})`] = (value as Fn)(...a);
  }
  return out;
}

it('every function in copy has sample arguments', () => {
  const missing = entries.filter(([k, v]) => typeof v === 'function' && !args[k]?.length).map(([k]) => k);
  expect(missing).toEqual([]);
});

it('copy output is unchanged', () => {
  expect(render()).toMatchSnapshot();
});
