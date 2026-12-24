import { MAX_PETALS, petals } from '../rosette';

it('gives a part one petal for each dhikr, or a few each when there are not many', () => {
  expect(petals(21, 9)).toEqual({ count: 21, gilt: 9 });
  expect(petals(4, 1)).toEqual({ count: 12, gilt: 3 });
});

it('draws plain petals, none gilt, when there is nothing to count', () => {
  expect(petals(0, 0)).toEqual({ count: 12, gilt: 0 });
});

it.each([1, 3, 12, 21, 33, 34, 100])('of %s: none gilt at the start, some once begun, all only at the end', (total) => {
  const { count } = petals(total, 0);
  expect(count).toBeLessThanOrEqual(MAX_PETALS);
  expect(petals(total, 0).gilt).toBe(0);
  expect(petals(total, total).gilt).toBe(count);
  let last = 0;
  for (let done = 1; done < total; done += 1) {
    const { gilt } = petals(total, done);
    expect(gilt).toBeGreaterThanOrEqual(Math.max(1, last));
    expect(gilt).toBeLessThan(count);
    last = gilt;
  }
});
