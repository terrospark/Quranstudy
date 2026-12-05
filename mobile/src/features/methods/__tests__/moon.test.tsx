import { render, screen } from '@testing-library/react-native';
import { Moon, moonAge } from '../PlanVisuals';

const sky = { base: '#000', line: '#333', gold: '#fc0' } as never;

describe('moon', () => {
  it('knows new and full moons', () => {
    expect(moonAge('2000-01-07')).toBeLessThan(1); // the reference new moon
    expect(Math.abs(moonAge('2024-04-23') - 14.8)).toBeLessThan(1.5); // full moon
    expect(moonAge('2026-12-05')).toBeGreaterThanOrEqual(0);
    expect(moonAge('2026-12-05')).toBeLessThan(29.6);
  });

  it('never draws a path with NaN in it, even from a bad age', async () => {
    // On iOS the native SVG parser crashes the app on "NaN" in a path.
    for (const age of [Number.NaN, Infinity, -3, 0, 7.4, 14.8, 22, 29.5]) {
      await render(<Moon age={age} sky={sky} />);
      const tree = JSON.stringify(screen.toJSON());
      expect(tree).toContain('M13 2 A11 11');
      expect(tree).not.toMatch(/NaN|Infinity/);
    }
  });
});
