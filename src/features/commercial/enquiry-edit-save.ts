/**
 * ENQ-EDIT-1: the one-save sequence behind the enquiry Edit screen.
 *
 * 1. PUT /enquiries/{id} (UpdateEnquiryRequest) — only when the header changed. Its 200 body is an
 *    EnquiryDto, which carries the new concurrencyStamp.
 * 2. POST /enquiries/{id}/requirements (AddEnquiryRequirementRequest) for each new service row, one
 *    after another. Its 201 body is an EnquiryServiceRequirementDto, which has no stamp, so the latest
 *    stamp is read again (GET enquiry) before the next row.
 *
 * The first failure stops the run; what was saved before it stays saved. Saved services cannot be
 * changed or removed yet (no endpoint, API-ISS-027), so nothing is rolled back.
 */

export interface EnquiryEditPlan {
  /** The UpdateEnquiryRequest body without its stamp, or null when the header is unchanged. */
  header: Record<string, unknown> | null;
  /** New requirement lines (AddEnquiryRequirementRequest without its stamp), in grid order. */
  rows: Record<string, unknown>[];
  /** The enquiry's stamp when the form was loaded. */
  stamp: string;
}

export interface EnquiryEditApi {
  putHeader: (body: Record<string, unknown>) => Promise<{ concurrencyStamp?: unknown } | null | undefined>;
  addRequirement: (body: Record<string, unknown>, stamp: string) => Promise<unknown>;
  /** The enquiry's current stamp (GET enquiry). */
  latestStamp: () => Promise<string>;
}

export type EnquiryEditResult =
  | { ok: true; headerSaved: boolean; rowsSaved: number }
  | {
      ok: false;
      headerSaved: boolean;
      rowsSaved: number;
      /** Index in `plan.rows` of the row that failed; null when the header PUT failed. */
      failedRow: number | null;
      error: unknown;
    };

/** How many requests a plan sends (for "Saving 2 of 3…"). */
export const editSteps = (plan: Pick<EnquiryEditPlan, 'header' | 'rows'>) =>
  (plan.header ? 1 : 0) + plan.rows.length;

export async function saveEnquiryEdit(
  plan: EnquiryEditPlan,
  api: EnquiryEditApi,
  onStep?: (step: number, total: number) => void,
): Promise<EnquiryEditResult> {
  const total = editSteps(plan);
  let step = 0;
  let stamp = plan.stamp;
  let headerSaved = false;
  if (plan.header) {
    onStep?.(++step, total);
    try {
      const r = await api.putHeader({ ...plan.header, concurrencyStamp: stamp });
      headerSaved = true;
      const next = r?.concurrencyStamp;
      stamp = typeof next === 'string' && next ? next : await api.latestStamp();
    } catch (error) {
      return { ok: false, headerSaved, rowsSaved: 0, failedRow: null, error };
    }
  }
  for (let i = 0; i < plan.rows.length; i++) {
    onStep?.(++step, total);
    try {
      await api.addRequirement({ ...plan.rows[i], concurrencyStamp: stamp }, stamp);
    } catch (error) {
      return { ok: false, headerSaved, rowsSaved: i, failedRow: i, error };
    }
    // The next row needs the stamp this one produced.
    if (i < plan.rows.length - 1) {
      try {
        stamp = await api.latestStamp();
      } catch (error) {
        return { ok: false, headerSaved, rowsSaved: i + 1, failedRow: i + 1, error };
      }
    }
  }
  return { ok: true, headerSaved, rowsSaved: plan.rows.length };
}
