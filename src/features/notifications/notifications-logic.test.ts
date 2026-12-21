import { describe, expect, it } from 'vitest';
import {
  allowedVariables,
  looksLikeHtml,
  notificationHref,
  parseVariables,
  placeholdersIn,
  preferenceChannels,
  preferenceGrid,
  templateProblems,
  type NotificationPreference,
} from './notifications-api';

const pref = (p: Partial<NotificationPreference>): NotificationPreference => ({
  id: 'p',
  category: 'Reporting',
  channel: 'Internal',
  isEnabled: true,
  isMandatory: false,
  language: 'en',
  quietHoursStart: null,
  quietHoursEnd: null,
  updatedAtUtc: '2026-12-01T00:00:00Z',
  ...p,
});

describe('notificationHref', () => {
  it('follows only connected in-app screens', () => {
    expect(notificationHref({ actionTarget: '/ops/jobs/abc' })).toBe('/ops/jobs/abc');
    expect(notificationHref({ actionTarget: '/notifications' })).toBe('/notifications');
  });
  it('never follows API paths, external or unknown targets', () => {
    expect(notificationHref({ actionTarget: '/api/v1/documents/artifacts/x/download' })).toBeUndefined();
    expect(notificationHref({ actionTarget: 'https://evil.example/x' })).toBeUndefined();
    expect(notificationHref({ actionTarget: '//evil.example/x' })).toBeUndefined();
    expect(notificationHref({ actionTarget: 'javascript:alert(1)' })).toBeUndefined();
    expect(notificationHref({ actionTarget: '/not-a-screen' })).toBeUndefined();
    expect(notificationHref({ actionTarget: null })).toBeUndefined();
  });
});

describe('templates', () => {
  it('finds placeholders and parses variable lists', () => {
    expect(placeholdersIn('Hi {{ name }}, job {{job}} for {{name}}')).toEqual(['name', 'job']);
    expect(parseVariables('name, job;  job\nref')).toEqual(['name', 'job', 'ref']);
  });
  it('mirrors the server template checks', () => {
    expect(templateProblems('Hi {{name}}', 'Body', ['name'])).toBeUndefined();
    expect(templateProblems('Hi {{name}}', 'Body {{x}}', ['name'])).toMatch(/\{\{x\}\}/);
    expect(templateProblems('s', 'b', ['userPassword'])).toMatch(/secret/);
    expect(templateProblems('s', 'b', ['bad-name'])).toMatch(/not a valid/);
  });
  it('reads allowed variables safely and detects markup', () => {
    expect(allowedVariables({ allowedVariablesJson: '["a","b"]' })).toEqual(['a', 'b']);
    expect(allowedVariables({ allowedVariablesJson: 'oops' })).toEqual([]);
    expect(looksLikeHtml('<p>Hi</p>')).toBe(true);
    expect(looksLikeHtml('2 < 3 and 4 > 1')).toBe(false);
  });
});

describe('preferenceGrid', () => {
  it('defaults unsaved cells to on, keeps saved choices and locks mandatory kinds', () => {
    const g = preferenceGrid(
      [pref({ category: 'Reporting', channel: 'Email', isEnabled: false })],
      ['Workflow', 'Security', 'Reporting'],
    );
    expect(g.categories).toEqual(['Reporting', 'Workflow', 'Security']);
    expect(g.cell('Reporting', 'Email')).toMatchObject({ enabled: false, locked: false });
    expect(g.cell('Reporting', 'Internal')).toMatchObject({ enabled: true, row: undefined });
    expect(g.cell('Security', 'Email')).toMatchObject({ enabled: true, locked: true });
  });
});

describe('preference catalogue (BE-087)', () => {
  const catalogue = {
    categories: [
      {
        code: 'Security',
        displayName: 'Security alerts',
        isMandatory: true,
        description: 'Sign-in and access',
      },
      { code: 'Operations', displayName: 'Operations', isMandatory: false, description: '' },
    ],
    channels: [
      {
        code: 'Internal',
        displayName: 'In-App Notification',
        supportsQuietHours: true,
        isConfiguredInEnvironment: true,
      },
      { code: 'Email', displayName: 'Email', supportsQuietHours: true, isConfiguredInEnvironment: false },
      { code: 'Sms', displayName: 'SMS', supportsQuietHours: true, isConfiguredInEnvironment: false },
    ],
  };
  it('lists every catalogue kind, mandatory ones last and locked', () => {
    const g = preferenceGrid([], [], catalogue);
    expect(g.categories).toEqual(['Operations', 'Security']);
    expect(g.cell('Security', 'Email').locked).toBe(true);
    expect(g.label('Security')).toBe('Security alerts');
  });
  it('shows only configured channels plus ones the user already chose', () => {
    expect(preferenceChannels([], catalogue).map((c) => c.code)).toEqual(['Internal']);
    expect(preferenceChannels([pref({ channel: 'Email' })], catalogue).map((c) => c.code)).toEqual([
      'Internal',
      'Email',
    ]);
  });
});
