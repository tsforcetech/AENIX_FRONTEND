import { useQueryClient } from '@tanstack/react-query';
import { Lock } from 'lucide-react';
import { useMemo, useState } from 'react';
import { api } from '@/shared/api/http';
import { Button } from '@/shared/ui/Button';
import { Card, CardBody, CardHeader } from '@/shared/ui/Card';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { StickyActionBar } from '@/shared/ui/shortcuts';
import { useToast } from '@/shared/ui/Toast';
import { ErrorNote } from '@/features/master-data/master-ui';
import {
  NOTIF,
  NOTIF_KEY,
  PERM,
  prefKey,
  preferenceChannels,
  preferenceGrid,
  useCan,
  useNotifGet,
  type InternalNotification,
  type NotificationCatalogue,
  type NotificationPreference,
  type NotificationTemplate,
  type PrefKey,
  type UpsertPreference,
} from './notifications-api';

/**
 * My notification preferences (FE-INT-07-A): one switch per kind of notification and channel.
 * Saving sends one PUT /notifications/preferences per changed switch. Mandatory kinds stay on.
 */
export function PreferencesPage() {
  const can = useCan();
  const canSave = can(PERM.manage);
  const prefs = useNotifGet<NotificationPreference[]>(`${NOTIF}/preferences`, true, {
    page: 1,
    pageSize: 200,
  });
  // BE-087: the server's list of kinds and channels; the grid falls back to received kinds without it.
  const catalogue = useNotifGet<NotificationCatalogue>(`${NOTIF}/preferences/catalogue`);
  // Kinds the user has actually received, so they can switch them off before the next one arrives.
  const seen = useNotifGet<InternalNotification[]>(NOTIF, true, { page: 1, pageSize: 200 });
  const templates = useNotifGet<NotificationTemplate[]>(`${NOTIF}/templates`, can(PERM.templatesView));
  const [draft, setDraft] = useState<Map<PrefKey, boolean>>(new Map());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<unknown>();
  const toast = useToast();
  const qc = useQueryClient();

  const grid = useMemo(
    () =>
      preferenceGrid(
        prefs.data ?? [],
        [
          ...(seen.data ?? []).map((n) => n.category),
          ...(templates.data ?? []).filter((t) => t.audience === 'Internal').map((t) => t.category),
        ],
        catalogue.data,
      ),
    [prefs.data, seen.data, templates.data, catalogue.data],
  );
  const channels = preferenceChannels(prefs.data ?? [], catalogue.data);

  const value = (category: string, channel: string) => {
    const c = grid.cell(category, channel);
    return draft.get(prefKey(category, channel)) ?? c.enabled;
  };
  const toggle = (category: string, channel: string, on: boolean) =>
    setDraft((d) => {
      const next = new Map(d);
      const k = prefKey(category, channel);
      if (grid.cell(category, channel).enabled === on) next.delete(k);
      else next.set(k, on);
      return next;
    });

  const save = async () => {
    setSaving(true);
    setError(undefined);
    let done = 0;
    try {
      for (const [k, on] of draft) {
        const [category, channel] = k.split('|') as [string, string];
        const row = grid.cell(category, channel).row;
        const body: UpsertPreference = {
          category,
          channel,
          isEnabled: on,
          language: row?.language ?? 'en',
          quietHoursStart: row?.quietHoursStart ?? null,
          quietHoursEnd: row?.quietHoursEnd ?? null,
        };
        await api.put<NotificationPreference>(`${NOTIF}/preferences`, body);
        done += 1;
        setDraft((d) => {
          const next = new Map(d);
          next.delete(k);
          return next;
        });
      }
      toast({ title: 'Notification preferences saved' });
    } catch (e) {
      setError(e);
      if (done) toast({ title: `${done} change${done === 1 ? '' : 's'} saved before the error` });
    } finally {
      setSaving(false);
      void qc.invalidateQueries({ queryKey: NOTIF_KEY });
    }
  };

  const changes = draft.size;
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        title="Notification preferences"
        description="Choose how you hear about each kind of notification."
        crumbs={[{ label: 'Notifications', to: '/notifications' }, { label: 'Preferences' }]}
      />
      <Card>
        <CardHeader
          title="Where should we tell you?"
          description="Switch a channel off to stop receiving that kind of notification there. Security and legal notices are always sent."
        />
        <CardBody>
          {prefs.isError ? (
            <ErrorNote error={prefs.error} />
          ) : prefs.isPending || seen.isPending || catalogue.isPending ? (
            <StatusMessage kind="loading" title="Loading your preferences…" />
          ) : grid.categories.length === 0 ? (
            <StatusMessage
              kind="empty"
              title="Nothing to set up yet"
              description="Choices appear here for each kind of notification once you start receiving them."
            />
          ) : (
            <div className="overflow-x-auto" role="region" aria-label="Preference grid" tabIndex={0}>
              <table className="w-full text-body-s">
                <caption className="sr-only">Notification preferences by kind and channel</caption>
                <thead>
                  <tr className="border-b border-border-subtle text-left text-caption text-fg-muted">
                    <th scope="col" className="py-2 pr-4 font-medium">
                      Kind of notification
                    </th>
                    {channels.map((c) => (
                      <th key={c.code} scope="col" className="px-3 py-2 text-center font-medium">
                        {c.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {grid.categories.map((cat) => (
                    <tr key={cat} className="border-b border-border-subtle last:border-0">
                      <th scope="row" className="py-3 pr-4 text-left font-medium text-fg">
                        {grid.label(cat)}
                        {grid.cell(cat, 'Internal').locked ? (
                          <span className="ml-2 inline-flex items-center gap-1 text-caption font-normal text-fg-muted">
                            <Lock aria-hidden="true" className="size-3" /> Always on
                          </span>
                        ) : null}
                        {grid.description(cat) ? (
                          <span className="block text-caption font-normal text-fg-muted">
                            {grid.description(cat)}
                          </span>
                        ) : null}
                      </th>
                      {channels.map(({ code: ch, label: chLabel }) => {
                        const cell = grid.cell(cat, ch);
                        const on = value(cat, ch);
                        const changed = draft.has(prefKey(cat, ch));
                        return (
                          <td key={ch} className="px-3 py-3 text-center">
                            <label className="inline-flex cursor-pointer items-center justify-center">
                              <input
                                type="checkbox"
                                role="switch"
                                className="peer sr-only"
                                aria-label={`${grid.label(cat)} — ${chLabel}`}
                                checked={on}
                                disabled={cell.locked || !canSave || saving}
                                onChange={(e) => toggle(cat, ch, e.target.checked)}
                              />
                              <span
                                aria-hidden="true"
                                className={`relative h-5 w-9 rounded-full transition-colors peer-focus-visible:ring-4 peer-focus-visible:ring-fg/10 peer-disabled:opacity-50 ${on ? 'bg-brand' : 'bg-border-strong'} ${changed ? 'ring-2 ring-warning' : ''}`}
                              >
                                <span
                                  className={`absolute top-0.5 size-4 rounded-full bg-surface shadow transition-all ${on ? 'left-[18px]' : 'left-0.5'}`}
                                />
                              </span>
                            </label>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {!canSave && !prefs.isPending && !prefs.isError ? (
            <p className="mt-4 text-body-s text-fg-muted">
              Your account can see these settings but not change them. Ask an administrator if you need to.
            </p>
          ) : null}
          {error ? (
            <div className="mt-4">
              <ErrorNote error={error} />
            </div>
          ) : null}
        </CardBody>
      </Card>
      {canSave && grid.categories.length ? (
        <div className="mt-6">
          <StickyActionBar
            summary={
              <span className="text-body-s text-fg-muted">
                {changes ? `${changes} change${changes === 1 ? '' : 's'} not saved yet` : 'All changes saved'}
              </span>
            }
          >
            <Button
              variant="secondary"
              disabled={!changes || saving}
              onClick={() => {
                setDraft(new Map());
                setError(undefined);
              }}
            >
              Discard changes
            </Button>
            <Button disabled={!changes} busy={saving} onClick={() => void save()}>
              Save preferences
            </Button>
          </StickyActionBar>
        </div>
      ) : null}
    </div>
  );
}
