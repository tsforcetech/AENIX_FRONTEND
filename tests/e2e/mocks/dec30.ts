import type { Page } from '@playwright/test';

/**
 * Test harness only (DEC30-CHK, backend 1121f58 consolidated handoff): one-off answers layered over the
 * shared mock API with `page.route` (the last route registered wins; `fallback()` hands the request back
 * to the shared mock). Every name and number is fake.
 */
type Rec = Record<string, unknown>;
const json = (status: number, body: unknown) => ({
  status,
  contentType: 'application/json',
  body: JSON.stringify(body),
});

/**
 * POST /billing/automation-runs/run answers 403 "Access denied for requested contract." whenever a contract
 * filter is sent (RecurringBillingAutomationService scope check); everything else goes to the shared mock.
 */
export async function denyBillingContractFilter(page: Page, seen: Rec[]) {
  await page.route('**/api/v1/billing/automation-runs/run', async (route) => {
    const body = (route.request().postDataJSON() ?? {}) as Rec;
    if (!body.contractId) return route.fallback();
    seen.push(body);
    return route.fulfill(
      json(403, { title: 'Forbidden', status: 403, detail: 'Access denied for requested contract.' }),
    );
  });
}

/** The first `count` calls to `path` never get an answer (network failure); later calls go to the shared mock. */
export async function dropFirst(page: Page, path: string, count = 1) {
  let left = count;
  await page.route(`**${path}`, async (route) => {
    if (route.request().method() !== 'POST' || left <= 0) return route.fallback();
    left -= 1;
    return route.abort('failed');
  });
}

/**
 * The first call to `path` answers the server's 400 for an idempotency key already used with different
 * details (JobService.CheckSalesOrderIdempotencyAsync); later calls go to the shared mock.
 */
export async function reusedKeyOnce(page: Page, path: string) {
  let done = false;
  await page.route(`**${path}`, async (route) => {
    if (route.request().method() !== 'POST' || done) return route.fallback();
    done = true;
    return route.fulfill(
      json(400, {
        title: 'BadRequest',
        status: 400,
        detail: 'IdempotencyKey was already used with different request parameters.',
      }),
    );
  });
}
