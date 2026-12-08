import { PRAYER_CITIES } from '../../prayer/cities';
import { cityGroups } from '../citySearch';

describe('city search', () => {
  it('groups every city by country, countries in order', () => {
    const groups = cityGroups('');
    expect(groups.flatMap((g) => g.cities)).toHaveLength(PRAYER_CITIES.length);
    const countries = groups.map((g) => g.country);
    expect(countries).toEqual([...countries].sort((a, b) => a.localeCompare(b)));
    for (const g of groups) expect(g.cities.every((c) => c.country === g.country)).toBe(true);
  });

  it('matches on city or country name, ignoring case and accents', () => {
    expect(cityGroups('LOND').flatMap((g) => g.cities.map((c) => c.id))).toContain('london');
    const saudi = cityGroups('saudi');
    expect(saudi.map((g) => g.country)).toEqual(['Saudi Arabia']);
    expect(cityGroups('zzzz')).toEqual([]);
  });
});
