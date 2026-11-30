import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import {
  customerPortalNavigation,
  settingsNav,
  staffNavigation,
  vendorPortalNavigation,
  type NavGroup,
} from '../../src/app/navigation';
import { signIn } from './helpers';

/**
 * Every menu entry of every persona opens a real screen: a heading, no placeholder,
 * no runtime error and no WCAG 2.1 AA violation (V2 navigation contract).
 */
const personas: ['Staff' | 'Customer' | 'Vendor', NavGroup[]][] = [
  ['Staff', [...staffNavigation, { label: 'Footer', items: [settingsNav] }]],
  ['Customer', customerPortalNavigation],
  ['Vendor', vendorPortalNavigation],
];

for (const [persona, groups] of personas) {
  test.describe(`${persona} menu`, () => {
    // Items marked pending are not links yet (shown as "Soon"); they join this test when their package lands.
    for (const item of groups.flatMap((g) => g.items).filter((i) => !i.pending)) {
      test(`${item.label} (${item.to})`, async ({ page }) => {
        const errors: string[] = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await signIn(page, persona);
        await page.goto(item.to);
        await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
        await expect(page.getByText('Page not found')).toHaveCount(0);
        await expect(page.getByText('Coming in FLOW-003')).toHaveCount(0);
        await page.waitForTimeout(400);
        const { violations } = await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
          .analyze();
        expect(violations.map((v) => `${item.to}: ${v.id} → ${v.nodes[0]?.html}`)).toEqual([]);
        expect(errors, `runtime errors on ${item.to}`).toEqual([]);
      });
    }
  });
}
