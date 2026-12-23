import { useState } from 'react';
import { Card } from '@/shared/ui/Card';
import { PageHeader } from '@/shared/ui/PageHeader';
import { SearchInput } from '@/shared/ui/SearchInput';
import { HELP_FLOW, HELP_GLOSSARY, HELP_MASTERS, HELP_MODULES, type HelpScreen } from './help-content';
import { HelpScreenBody } from './HelpPanel';

const START: [string, string][] = [
  [
    'Sign in',
    'Sign in with your user name or email and password. If two-step sign-in is on, enter the code from your authenticator app (manage it under Sign-in security in the account menu).',
  ],
  [
    'Find your way',
    'Use the side menu, or press Ctrl K to jump to any screen or record. The + button at the top creates enquiries, quotations, sales orders and more.',
  ],
  [
    'Lists and forms',
    'Lists have search, status tabs, filters and row icons to open, edit or print. Small forms open as a popup, larger ones in a side drawer. Fields marked * are required.',
  ],
  [
    'Set up in this order',
    'Company profile → users and roles → taxes and currencies → masters (customers, services, warehouses) → rate cards → pipelines and templates. Then start with enquiries.',
  ],
  [
    'Why is a button missing?',
    'Most screens have a view and a manage permission. With only view, the screen is read-only. An administrator grants permissions under Settings → Roles & permissions; high-risk ones need a second administrator under Privilege approvals.',
  ],
  [
    'Two people for approvals',
    'Whoever prepares a refund, credit note, journal or price override cannot approve it. Another person with approve rights must do it.',
  ],
];

const masterScreens: HelpScreen[] = Object.entries(HELP_MASTERS).map(([g, l]) => ({
  n: g,
  p: `Masters → ${g}`,
  w: `${l.join(', ')}.`,
  s: [
    'Open Masters, search the name, click New to add or the row icons to edit or deactivate.',
    'Deactivate instead of deleting when a record is already used on documents.',
  ],
  perm: 'each master has view and manage',
}));

const text = (s: HelpScreen) => `${s.n} ${s.p} ${s.w} ${s.s.join(' ')} ${s.perm}`.toLowerCase();

/** The full in-app help guide (HELP-001): every module and screen, searchable. */
export function HelpPage() {
  const [q, setQ] = useState('');
  const words = q.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const modules = HELP_MODULES.map((m) => ({
    ...m,
    screens: (m.id === 'masters' ? masterScreens : m.screens).filter((s) =>
      words.every((w) => text(s).includes(w)),
    ),
  })).filter((m) => m.screens.length > 0);
  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Help guide"
        description="Every screen in AENIX: where to find it, what it is for, how to use it and the permission it needs."
      />
      <div className="mb-6 max-w-xl">
        <SearchInput
          value={q}
          onChange={setQ}
          placeholder="Find a screen, e.g. quotation, pallets, VAT, pipeline"
        />
      </div>
      {words.length === 0 ? (
        <>
          <section aria-labelledby="help-start" className="mb-8">
            <h2 id="help-start" className="mb-3 text-title-s font-semibold">
              Getting started
            </h2>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {START.map(([t, d]) => (
                <Card key={t} className="p-4">
                  <h3 className="mb-1 font-semibold">{t}</h3>
                  <p className="text-body-s text-fg-secondary">{d}</p>
                </Card>
              ))}
            </div>
          </section>
          <section aria-labelledby="help-flow" className="mb-8">
            <h2 id="help-flow" className="mb-1 text-title-s font-semibold">
              The everyday flow
            </h2>
            <p className="mb-3 text-body-s text-fg-muted">
              Enquiry, quotation and contract are optional: you can start from a sales order or a job.
            </p>
            <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
              {HELP_FLOW.map(([t, d], i) => (
                <li key={t} className="rounded-lg bg-brand p-3 text-white">
                  <p className="font-semibold">
                    {i + 1}. {t}
                  </p>
                  <p className="text-caption opacity-90">{d}</p>
                </li>
              ))}
            </ol>
          </section>
        </>
      ) : null}
      {modules.length === 0 ? (
        <p className="text-body-s text-fg-muted">No screen matches. Try another word.</p>
      ) : null}
      {modules.map((m) => (
        <section key={m.id} aria-labelledby={`help-${m.id}`} className="mb-8">
          <h2 id={`help-${m.id}`} className="text-title-s font-semibold">
            {m.name}
          </h2>
          <p className="mb-3 text-body-s text-fg-muted">{m.intro}</p>
          <div className="grid gap-4 md:grid-cols-2">
            {m.screens.map((s) => (
              <Card key={s.n} className="p-4">
                <h3 className="mb-2 font-semibold">{s.n}</h3>
                <HelpScreenBody s={s} />
              </Card>
            ))}
          </div>
        </section>
      ))}
      {words.length === 0 ? (
        <section aria-labelledby="help-glossary" className="mb-8">
          <h2 id="help-glossary" className="mb-3 text-title-s font-semibold">
            Words used in the app
          </h2>
          <Card className="p-0">
            <dl className="divide-y divide-border-subtle">
              {HELP_GLOSSARY.map(([t, d]) => (
                <div key={t} className="grid gap-1 px-4 py-3 sm:grid-cols-[12rem_1fr]">
                  <dt className="font-semibold">{t}</dt>
                  <dd className="text-body-s text-fg-secondary">{d}</dd>
                </div>
              ))}
            </dl>
          </Card>
        </section>
      ) : null}
    </div>
  );
}
