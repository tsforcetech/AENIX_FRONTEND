import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { ChevronRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import { SETTINGS_SECTIONS, type SettingsSection } from '@/app/settings-catalog';
import { api } from '@/shared/api/http';
import { useSession } from '@/shared/auth/session';
import { getRuntimeConfig } from '@/shared/config/runtime';
import { hasPermission } from '@/shared/permissions/permissions';
import { Card } from '@/shared/ui/Card';
import { PageHeader } from '@/shared/ui/PageHeader';
import { SearchInput } from '@/shared/ui/SearchInput';
import { StatusMessage } from '@/shared/ui/StatusMessage';

/** GET /api/v1/meta/version (TechnicalEndpoints). Anonymous build metadata. */
interface VersionInfo {
  application: string;
  version: string;
  environment: string;
  timestampUtc: string;
}

/** Words of the query that every link must contain (in its label, keywords or section title). */
export function filterSections(
  sections: SettingsSection[],
  query: string,
  can: (code: string) => boolean,
): SettingsSection[] {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return sections
    .map((s) => ({
      ...s,
      links: s.links
        .filter((l) => !l.permission || can(l.permission))
        .filter((l) =>
          words.every((w) => `${l.label} ${l.keywords ?? ''} ${s.title}`.toLowerCase().includes(w)),
        ),
    }))
    .filter((s) => s.links.length > 0);
}

/**
 * Settings hub (UX-002-A): every configuration screen in one place, grouped and searchable. Each link is
 * shown only with its view permission (UX only — every screen re-checks and the server authorises).
 */
export function SettingsHubPage() {
  const { principal } = useSession();
  const [q, setQ] = useState('');
  const sections = useMemo(
    () => filterSections(SETTINGS_SECTIONS, q, (code) => hasPermission(principal, code)),
    [q, principal],
  );
  const total = useMemo(
    () => filterSections(SETTINGS_SECTIONS, '', (code) => hasPermission(principal, code)).length,
    [principal],
  );
  return (
    <div>
      <PageHeader
        title="Settings"
        description="Set up your organisation, users, taxes, numbering, documents and the lists used across AENIX."
      />
      <div className="mb-6 max-w-md">
        <SearchInput value={q} onChange={setQ} label="Search settings" placeholder="Search settings…" />
      </div>
      {total === 0 ? (
        <StatusMessage
          kind="empty"
          title="No settings are open to your account"
          description="Ask your administrator for a role that includes the set-up screens you need."
        />
      ) : sections.length === 0 ? (
        <StatusMessage
          kind="empty"
          title="No settings match your search"
          description="Try another word, such as “VAT”, “users” or “numbering”."
        />
      ) : (
        <div className="gap-4 md:columns-2 xl:columns-3">
          {sections.map((s) => (
            <Card key={s.key} className="mb-4 break-inside-avoid p-5">
              <section aria-labelledby={`settings-${s.key}`}>
                <div className="mb-3 flex items-start gap-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-brand-subtle text-brand">
                    <s.icon aria-hidden="true" className="size-[18px]" strokeWidth={1.8} />
                  </span>
                  <div className="min-w-0">
                    <h2 id={`settings-${s.key}`} className="text-[15px] font-semibold leading-6">
                      {s.title}
                    </h2>
                    <p className="text-caption leading-[18px] text-fg-muted">{s.description}</p>
                  </div>
                </div>
                <ul className="-mx-2">
                  {s.links.map((l) => (
                    <li key={l.to}>
                      <Link
                        to={l.to}
                        className="group flex items-center justify-between gap-2 rounded-md px-2 py-1.5 text-body-s text-fg-secondary hover:bg-surface-muted hover:text-brand"
                      >
                        <span className="min-w-0 truncate">{l.label}</span>
                        <ChevronRight
                          aria-hidden="true"
                          className="size-3.5 shrink-0 text-fg-muted opacity-0 transition-opacity group-hover:opacity-100"
                        />
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            </Card>
          ))}
        </div>
      )}
      <AboutSystem />
    </div>
  );
}

/** Which server this screen talks to (moved here from the home page). */
function AboutSystem() {
  const version = useQuery({
    queryKey: ['meta', 'version'],
    queryFn: ({ signal }) => api.get<VersionInfo>('/api/v1/meta/version', { signal }),
    staleTime: 5 * 60_000,
  });
  const config = getRuntimeConfig();
  return (
    <section aria-labelledby="about-system" className="mt-8 border-t border-border-subtle pt-5">
      <h2 id="about-system" className="text-body-s font-semibold text-fg-secondary">
        About this system
      </h2>
      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-caption text-fg-muted">
        <dt>Server address</dt>
        <dd className="break-all">{config.apiBaseUrl}</dd>
        <dt>Environment</dt>
        <dd>{config.environment}</dd>
        <dt>Server build</dt>
        <dd>
          {version.data
            ? `${version.data.application} ${version.data.version} (${version.data.environment})`
            : version.isError
              ? 'Unavailable'
              : 'Loading…'}
        </dd>
      </dl>
    </section>
  );
}
