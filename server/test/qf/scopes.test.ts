import { describe, expect, it } from 'vitest';
import { scopeFor } from '../../src/qf/scopes.js';

describe('scopeFor', () => {
  it('uses the legacy content scope by default', () => {
    expect(scopeFor('legacy')).toBe('content');
  });
  it('requests only the granular read scopes Jariya needs', () => {
    expect(scopeFor('granular').split(' ').sort()).toEqual([
      'content.audio.read',
      'content.metadata.read',
      'content.quran.read',
      'content.tafsirs.read',
      'content.translations.read',
    ]);
  });
});
