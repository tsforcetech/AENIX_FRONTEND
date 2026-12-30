import { Link } from '@tanstack/react-router';
import { ChevronRight, Search } from 'lucide-react';
import { useState } from 'react';
import { useSession } from '@/shared/auth/session';
import { hasPermission } from '@/shared/permissions/permissions';
import { Card } from '@/shared/ui/Card';
import { inputClasses } from '@/shared/ui/Field';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { MASTER_RESOURCES, masterViewCodes } from './registry';

/**
 * All masters (owner feedback 2026-12-16: "where is masters, all master not visible"). One page, reached from
 * the "Masters" item in the sidebar, listing every live master screen the user may open, grouped by area,
 * with a filter box. Links only — each master screen gates itself and the server authorises every call.
 */
export interface MasterLink {
  key: string;
  title: string;
  group: string;
  to: string;
  view: string;
  /** Contract anyOf for the list, when it has one (see MasterResource.viewAny). */
  viewAny?: readonly string[];
}

/** Display order of the areas; anything not listed follows in registry order. */
const AREA_ORDER = [
  'Organisation',
  'Parties & services',
  'Commercial',
  'Pricing',
  'Transport & fleet',
  'Tax',
  'Geography & currency',
  'Accounts',
  'Documents',
];

/** Every master link: the registry plus the one master with its own screen (customer categories). */
export const ALL_MASTER_LINKS: readonly MasterLink[] = [
  ...MASTER_RESOURCES.map((r) => ({
    key: r.key,
    title: r.title,
    group: r.group,
    to: `/data/${r.key}`,
    view: r.view,
    ...(r.viewAny ? { viewAny: r.viewAny } : {}),
  })),
  {
    key: 'customer-categories',
    title: 'Customer categories',
    group: 'Parties & services',
    to: '/masters/customer-categories',
    view: 'master.reference.view',
  },
];

/** Masters visible to a user, filtered by every typed word, grouped by area in a fixed order. */
export function groupMasters(
  links: readonly MasterLink[],
  can: (code: string) => boolean,
  query: string,
): [string, MasterLink[]][] {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const groups = new Map<string, MasterLink[]>();
  for (const l of links) {
    if (!masterViewCodes(l).some(can)) continue;
    const hay = `${l.title} ${l.group}`.toLowerCase();
    if (!words.every((w) => hay.includes(w))) continue;
    groups.set(l.group, [...(groups.get(l.group) ?? []), l]);
  }
  const rank = (g: string) => {
    const i = AREA_ORDER.indexOf(g);
    return i === -1 ? AREA_ORDER.length : i;
  };
  return [...groups]
    .sort(([a], [b]) => rank(a) - rank(b))
    .map(([g, ls]) => [g, [...ls].sort((x, y) => x.title.localeCompare(y.title))]);
}

export function AllMastersPage() {
  const { principal } = useSession();
  const [query, setQuery] = useState('');
  const can = (code: string) => hasPermission(principal, code);
  const visible = groupMasters(ALL_MASTER_LINKS, can, '');
  const groups = query.trim() ? groupMasters(ALL_MASTER_LINKS, can, query) : visible;
  const total = visible.reduce((n, [, ls]) => n + ls.length, 0);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Masters"
        description="Every master list in one place: organisation, parties, pricing, fleet, tax, currency, accounts and documents."
        meta={total ? `${total} masters` : undefined}
      />
      {total === 0 ? (
        <StatusMessage
          kind="denied"
          title="You do not have access to any master"
          description="Ask your administrator for view access to the masters you need."
        />
      ) : (
        <>
          <div className="relative max-w-md">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-fg-muted"
            />
            <input
              type="search"
              aria-label="Find a master"
              placeholder="Find a master, e.g. vehicles, VAT"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className={`${inputClasses} h-10 pl-9`}
            />
          </div>
          {groups.length === 0 ? (
            <StatusMessage kind="empty" title={`No master matches "${query.trim()}"`} />
          ) : (
            <div className="gap-4 md:columns-2 xl:columns-3">
              {groups.map(([group, links]) => (
                <Card key={group} className="mb-4 break-inside-avoid p-0">
                  <section aria-labelledby={`masters-${slug(group)}`}>
                    <h2
                      id={`masters-${slug(group)}`}
                      className="flex items-center justify-between border-b border-border px-4 py-3 text-body-s font-semibold"
                    >
                      {group}
                      <span className="text-caption font-normal text-fg-muted">{links.length}</span>
                    </h2>
                    <ul className="py-1">
                      {links.map((l) => (
                        <li key={l.key}>
                          <Link
                            to={l.to}
                            className="flex items-center justify-between px-4 py-2 text-body-s hover:bg-surface-muted focus-visible:bg-surface-muted"
                          >
                            {l.title}
                            <ChevronRight aria-hidden="true" className="size-4 text-fg-muted" />
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </section>
                </Card>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-');
