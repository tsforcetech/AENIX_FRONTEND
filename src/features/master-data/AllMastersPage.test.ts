import { describe, expect, it } from 'vitest';
import { ALL_MASTER_LINKS, groupMasters } from './AllMastersPage';
import { MASTER_RESOURCES } from './registry';

describe('all masters page', () => {
  it('lists every registry master plus customer categories', () => {
    expect(ALL_MASTER_LINKS).toHaveLength(MASTER_RESOURCES.length + 1);
    expect(new Set(ALL_MASTER_LINKS.map((l) => l.to)).size).toBe(ALL_MASTER_LINKS.length);
  });

  it('shows only masters the user may view, areas in a fixed order, titles sorted', () => {
    const groups = groupMasters(
      ALL_MASTER_LINKS,
      (c) => c === 'master.org.view' || c === 'master.reference.view',
      '',
    );
    const names = groups.map(([g]) => g);
    expect(names.indexOf('Organisation')).toBeLessThan(names.indexOf('Parties & services'));
    for (const [, ls] of groups) {
      expect(ls.every((l) => ['master.org.view', 'master.reference.view'].includes(l.view))).toBe(true);
      expect(ls.map((l) => l.title)).toEqual([...ls.map((l) => l.title)].sort((a, b) => a.localeCompare(b)));
    }
  });

  it('filters by every typed word across title and area', () => {
    const all = groupMasters(ALL_MASTER_LINKS, () => true, 'vehicle types');
    expect(all.flatMap(([, ls]) => ls.map((l) => l.title))).toEqual(['Vehicle types']);
    expect(groupMasters(ALL_MASTER_LINKS, () => true, 'zzz-nothing')).toEqual([]);
  });

  it('returns nothing for a user with no master access', () => {
    expect(groupMasters(ALL_MASTER_LINKS, () => false, '')).toEqual([]);
  });
});
