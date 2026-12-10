import type { Request, Route } from '@playwright/test';

/**
 * Test harness only (FE-INT-07-B): simulated /api/v1/documents endpoints, following DocumentEndpoints.cs,
 * DocumentDtosAndInterfaces.cs and the service rules (reason required on revokes, internal copies cannot
 * be shared, only Draft versions can be edited, PDFs returned with Content-Disposition). Served only when
 * a spec seeds `state.documents`.
 */
export interface DocsMock {
  types: Record<string, unknown>[];
  branding: Record<string, unknown>[];
  templates: Record<string, unknown>[];
  versions: Record<string, unknown>[];
  artifacts: Record<string, unknown>[];
  exports: Record<string, unknown>[];
  attachments: Record<string, unknown>[];
  jobs: Record<string, unknown>[];
  customers: Record<string, unknown>[];
  /** Query strings seen on GET /documents/artifacts. */
  artifactQueries: string[];
  /** Every request path + method seen (to assert nothing unexpected is called). */
  calls: string[];
  /** Serve template previews as HTML (with a script) to prove they are sandboxed. */
  previewHtml?: boolean;
}

export const PDF_BYTES = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');

const PERM: [RegExp, string, string][] = [
  [/^\/types$/, 'GET', 'documents.type.view'],
  [/^\/types$/, 'PUT', 'documents.type.manage'],
  [/^\/branding$/, 'GET', 'documents.branding.view'],
  [/^\/branding$/, 'PUT', 'documents.branding.manage'],
  [/^\/templates$/, 'GET', 'documents.template.view'],
  [/^\/templates$/, 'POST', 'documents.template.create'],
  [/^\/templates\/[^/]+$/, 'GET', 'documents.template.view'],
  [/^\/templates\/[^/]+\/versions\/\d+$/, 'PUT', 'documents.template.edit'],
  [/^\/templates\/[^/]+\/activate$/, 'POST', 'documents.template.activate'],
  [/^\/templates\/[^/]+\/preview$/, 'GET', 'documents.preview'],
  [/^\/preview$/, 'POST', 'documents.preview'],
  [/^\/generate$/, 'POST', 'documents.generate'],
  [/^\/generation-jobs$/, 'POST', 'documents.generation_jobs.create'],
  [/^\/artifacts$/, 'GET', 'documents.history.view'],
  [/^\/artifacts\/[^/]+$/, 'GET', 'documents.download'],
  [/^\/artifacts\/[^/]+\/download$/, 'GET', 'documents.download'],
  [/^\/artifacts\/[^/]+\/reprint$/, 'POST', 'documents.reprint'],
  [/^\/artifacts\/[^/]+\/share$/, 'POST', 'documents.share'],
  [/^\/artifacts\/[^/]+\/revoke-share$/, 'POST', 'documents.share.revoke'],
  [/^\/artifacts\/[^/]+\/deliver$/, 'POST', 'documents.delivery.request'],
  [/^\/attachments$/, 'POST', 'documents.attachment.upload'],
  [/^\/attachments\/[^/]+\/download$/, 'GET', 'documents.attachment.view'],
  [/^\/attachments\/[^/]+\/revoke$/, 'POST', 'documents.attachment.revoke'],
  [/^\/exports\/history$/, 'GET', 'documents.history.view'],
];

const problem = (status: number, title: string, detail: string) => ({ status, title, detail });

/** Returns true when the request was handled. */
export async function handleDocuments(
  route: Route,
  req: Request,
  docs: DocsMock,
  permissions: string[],
  json: (route: Route, status: number, body: unknown) => Promise<void>,
  cors: Record<string, string>,
  record: (url: string, body: unknown) => void,
): Promise<boolean> {
  const url = new URL(req.url());
  const path = url.pathname;
  const method = req.method();
  // Record pickers used by the documents screens.
  if (path === '/api/v1/operations/jobs' && method === 'GET') {
    docs.calls.push(`${method} ${path}${url.search}`);
    const s = (url.searchParams.get('search') ?? '').toLowerCase();
    const items = docs.jobs.filter((j) => !s || String(j.jobNumber).toLowerCase().includes(s));
    await json(route, 200, { items, totalCount: items.length, page: 1, pageSize: 20 });
    return true;
  }
  if (path === '/api/v1/master/customers' && method === 'GET') {
    docs.calls.push(`${method} ${path}${url.search}`);
    const s = (url.searchParams.get('search') ?? '').toLowerCase();
    const items = docs.customers.filter((c) => !s || String(c.name).toLowerCase().includes(s));
    await json(route, 200, { items, totalCount: items.length, page: 1, pageSize: 20 });
    return true;
  }
  if (!path.startsWith('/api/v1/documents/')) return false;
  const sub = path.slice('/api/v1/documents'.length);
  docs.calls.push(`${method} ${sub}`);
  if (sub === '/exports' && method === 'POST') {
    const b = req.postDataJSON() as Record<string, unknown>;
    record(path, b);
    const fmt = String(b.outputFormat ?? 'XLSX');
    const perm = fmt === 'CSV' ? 'documents.export.csv' : 'documents.export.xlsx';
    if (!permissions.includes(perm)) {
      await json(route, 403, problem(403, 'Forbidden', `Missing required permission '${perm}'.`));
      return true;
    }
    if (b.exportType === 'StockStatement' && !b.partyId) {
      await json(
        route,
        400,
        problem(400, 'Validation Failed', 'PartyId (CustomerId) is required for StockStatement export.'),
      );
      return true;
    }
    const name = `${String(b.exportType)}-20261210.${fmt === 'CSV' ? 'csv' : 'xlsx'}`;
    docs.exports.unshift({
      id: `exp-${docs.exports.length + 1}`,
      exportType: b.exportType,
      outputFormat: fmt,
      audience: 'Internal',
      partyType: null,
      partyId: b.partyId ?? null,
      rowCount: 3,
      totalAmount: null,
      status: 'Completed',
      artifactId: null,
      fileName: name,
      sha256Hash: 'h',
      failureReason: null,
      requestedAtUtc: '2026-12-10T08:30:00Z',
      durationMs: 12,
    });
    await route.fulfill({
      status: 200,
      contentType:
        fmt === 'CSV' ? 'text/csv' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      headers: {
        ...cors,
        'Content-Disposition': `attachment; filename="${name}"`,
        'Access-Control-Expose-Headers': 'Content-Disposition',
      },
      body: fmt === 'CSV' ? 'a,b\n1,2\n' : Buffer.from('PK\u0003\u0004'),
    });
    return true;
  }
  const rule = PERM.find(([re, m]) => m === method && re.test(sub));
  if (!rule) {
    await json(route, 404, { title: 'NotFound', status: 404 });
    return true;
  }
  const can = (p: string) => permissions.includes(p);
  if (!can(rule[2])) {
    await json(route, 403, problem(403, 'Forbidden', `Missing required permission '${rule[2]}'.`));
    return true;
  }
  const body = method === 'GET' ? null : (req.postDataJSON() as Record<string, unknown>);
  if (method !== 'GET') record(path, body);
  const pdf = (name: string) =>
    route.fulfill({
      status: 200,
      contentType: 'application/pdf',
      headers: {
        ...cors,
        'Content-Disposition': `attachment; filename="${name}"`,
        'Access-Control-Expose-Headers': 'Content-Disposition, X-Correlation-Id',
      },
      body: PDF_BYTES,
    });
  const paged = (items: unknown[]) => ({ items, totalCount: items.length, page: 1, pageSize: 50 });
  const now = '2026-12-10T08:00:00Z';
  const seg = sub.split('/').filter(Boolean);

  if (sub === '/types') {
    if (method === 'GET') return json(route, 200, docs.types).then(() => true);
    const code = String(body!.code).toUpperCase();
    const prev = docs.types.find((t) => t.code === code);
    const row = { id: prev?.id ?? `type-${docs.types.length + 1}`, ...body, code, concurrencyStamp: 'ts-2' };
    docs.types = prev ? docs.types.map((t) => (t.code === code ? row : t)) : [...docs.types, row];
    return json(route, 200, row).then(() => true);
  }
  if (sub === '/branding') {
    if (method === 'GET') return json(route, 200, docs.branding).then(() => true);
    const code = String(body!.code).toUpperCase();
    const prev = docs.branding.find((b) => b.code === code);
    const row = {
      ...(prev ?? {}),
      id: prev?.id ?? `brand-${docs.branding.length + 1}`,
      code,
      name: body!.name,
      logoFileName: body!.logoBase64 ? body!.logoFileName : (prev?.logoFileName ?? null),
      logoContentType: body!.logoBase64 ? body!.logoContentType : (prev?.logoContentType ?? null),
      logoWidthPx: body!.logoBase64 ? body!.logoWidthPx : (prev?.logoWidthPx ?? null),
      logoHeightPx: body!.logoBase64 ? body!.logoHeightPx : (prev?.logoHeightPx ?? null),
      headerText: body!.headerText,
      footerText: body!.footerText,
      arabicHeaderText: body!.arabicHeaderText,
      arabicFooterText: body!.arabicFooterText,
      paymentInstructions: body!.paymentInstructions,
      defaultTermsAndConditions: body!.defaultTermsAndConditions,
      isDefault: body!.isDefault,
      isActive: body!.isActive,
      concurrencyStamp: 'bs-2',
      updatedAtUtc: now,
    };
    docs.branding = prev ? docs.branding.map((b) => (b.code === code ? row : b)) : [...docs.branding, row];
    return json(route, 200, row).then(() => true);
  }
  if (sub === '/templates' && method === 'GET') {
    const f = (k: string) => url.searchParams.get(k);
    const items = docs.templates.filter(
      (t) =>
        (!f('documentTypeCode') || t.documentTypeCode === f('documentTypeCode')) &&
        (!f('audience') || t.audience === f('audience')) &&
        (!f('status') || t.status === f('status')),
    );
    return json(route, 200, paged(items)).then(() => true);
  }
  if (sub === '/templates' && method === 'POST') {
    if (docs.templates.some((t) => t.code === body!.code))
      return json(
        route,
        409,
        problem(
          409,
          'Conflict',
          `DuplicateTemplateCode: Template code '${String(body!.code)}' already exists.`,
        ),
      ).then(() => true);
    const id = `tpl-${docs.templates.length + 1}`;
    const tpl = {
      id,
      code: body!.code,
      name: body!.name,
      documentTypeCode: body!.documentTypeCode,
      audience: body!.audience,
      language: body!.language,
      pageSize: body!.pageSize,
      orientation: body!.orientation,
      activeVersionId: null,
      currentVersionNumber: 1,
      status: 'Draft',
      isDefault: body!.isDefault,
      concurrencyStamp: 'tpl-s1',
      createdAtUtc: now,
      updatedAtUtc: now,
    };
    const ver = {
      id: `${id}-v1`,
      templateId: id,
      versionNumber: 1,
      status: 'Draft',
      layoutConfigJson: body!.layoutConfigJson,
      headerConfigJson: null,
      footerConfigJson: null,
      permittedFields: body!.permittedFields ?? [],
      watermarkText: body!.watermarkText,
      brandingProfileId: body!.brandingProfileId,
      validationHash: 'h',
      publishedByUserId: null,
      publishedAtUtc: null,
      createdAtUtc: now,
    };
    docs.templates.push(tpl);
    docs.versions.push(ver);
    await route.fulfill({
      status: 201,
      contentType: 'application/json',
      headers: cors,
      body: JSON.stringify({ template: tpl, version: ver }),
    });
    return true;
  }
  if (seg[0] === 'templates' && seg[1]) {
    const tpl = docs.templates.find((t) => t.id === seg[1]);
    if (!tpl) return json(route, 404, problem(404, 'Not Found', 'Template not found.')).then(() => true);
    if (seg.length === 2)
      return json(route, 200, {
        template: tpl,
        versions: docs.versions.filter((v) => v.templateId === tpl.id),
      }).then(() => true);
    if (seg[2] === 'preview') {
      if (docs.previewHtml) {
        await route.fulfill({
          status: 200,
          contentType: 'text/html',
          headers: cors,
          body: '<html><body><h1>Layout preview</h1><script>parent.__pwned = true;</script></body></html>',
        });
        return true;
      }
      await pdf(`${String(tpl.code)}-preview.pdf`);
      return true;
    }
    if (body?.concurrencyStamp !== tpl.concurrencyStamp)
      return json(
        route,
        409,
        problem(409, 'Conflict', 'ConcurrencyConflict: Template was modified concurrently.'),
      ).then(() => true);
    if (seg[2] === 'versions') {
      const ver = docs.versions.find((v) => v.templateId === tpl.id && v.versionNumber === Number(seg[3]));
      if (!ver) return json(route, 404, problem(404, 'Not Found', 'Version not found.')).then(() => true);
      if (ver.status !== 'Draft')
        return json(
          route,
          409,
          problem(
            409,
            'Conflict',
            'ImmutableTemplateVersion: Published template versions cannot be modified.',
          ),
        ).then(() => true);
      Object.assign(ver, {
        permittedFields: body!.permittedFields ?? ver.permittedFields,
        watermarkText: body!.watermarkText,
        layoutConfigJson: body!.layoutConfigJson ?? ver.layoutConfigJson,
      });
      Object.assign(tpl, { name: body!.name ?? tpl.name, concurrencyStamp: 'tpl-s2' });
      return json(route, 200, ver).then(() => true);
    }
    if (seg[2] === 'activate') {
      const ver = docs.versions.find(
        (v) => v.templateId === tpl.id && v.versionNumber === body!.versionNumber,
      );
      if (!ver) return json(route, 404, problem(404, 'Not Found', 'Version not found.')).then(() => true);
      Object.assign(ver, { status: 'Published', publishedAtUtc: now });
      Object.assign(tpl, {
        status: 'Active',
        activeVersionId: ver.id,
        isDefault: body!.setAsDefault || tpl.isDefault,
        concurrencyStamp: 'tpl-s3',
      });
      return json(route, 200, tpl).then(() => true);
    }
  }
  if (sub === '/preview') {
    await pdf('preview.pdf');
    return true;
  }
  if (sub === '/generate') {
    const job = docs.jobs.find((j) => j.id === body!.sourceResourceId);
    const art = {
      id: `art-${docs.artifacts.length + 1}`,
      documentTypeCode: body!.documentTypeCode,
      sourceResourceType: 'Job',
      sourceResourceId: body!.sourceResourceId,
      sourceDocumentNumber: job?.jobNumber ?? null,
      sourceVersion: 1,
      audience: body!.audience,
      templateId: body!.templateId,
      templateVersionId: null,
      templateVersionNumber: 0,
      outputFormat: 'PDF',
      language: body!.language,
      isDraft: false,
      isReprint: false,
      reprintOfArtifactId: null,
      status: 'Generated',
      fileName: `${String(job?.jobNumber ?? 'DOC')}.pdf`,
      contentType: 'application/pdf',
      sizeBytes: PDF_BYTES.length,
      sha256Hash: 'abcdef0123456789abcdef',
      storageProvider: 'Database',
      generatedByUserId: 'u',
      generatedAtUtc: now,
      createdAtUtc: now,
    };
    docs.artifacts.unshift(art);
    await route.fulfill({
      status: 201,
      contentType: 'application/json',
      headers: cors,
      body: JSON.stringify(art),
    });
    return true;
  }
  if (sub === '/generation-jobs') {
    await route.fulfill({
      status: 202,
      contentType: 'application/json',
      headers: cors,
      body: JSON.stringify({ id: 'work-1', status: 'Pending', handlerKey: 'documents.generate' }),
    });
    return true;
  }
  if (sub === '/artifacts') {
    docs.artifactQueries.push(url.search);
    const f = (k: string) => url.searchParams.get(k);
    const items = docs.artifacts.filter(
      (a) =>
        (!f('documentTypeCode') || a.documentTypeCode === f('documentTypeCode')) &&
        (!f('sourceResourceType') || a.sourceResourceType === f('sourceResourceType')) &&
        (!f('sourceResourceId') || a.sourceResourceId === f('sourceResourceId')),
    );
    return json(route, 200, paged(items)).then(() => true);
  }
  if (seg[0] === 'artifacts' && seg[1]) {
    const art = docs.artifacts.find((a) => a.id === seg[1]);
    if (!art) return json(route, 404, problem(404, 'Not Found', 'Artifact not found.')).then(() => true);
    if (seg.length === 2) return json(route, 200, art).then(() => true);
    if (seg[2] === 'download') {
      await pdf(String(art.fileName));
      return true;
    }
    if (seg[2] === 'reprint') {
      const copy = {
        ...art,
        id: `art-${docs.artifacts.length + 1}`,
        isReprint: true,
        reprintOfArtifactId: art.id,
        generatedAtUtc: '2026-12-10T09:00:00Z',
      };
      docs.artifacts.unshift(copy);
      return json(route, 200, copy).then(() => true);
    }
    if (seg[2] === 'share') {
      if (art.audience === 'Internal')
        return json(
          route,
          403,
          problem(
            403,
            'Forbidden',
            'InternalAudienceForbidden: Internal-only document artifacts cannot be shared externally.',
          ),
        ).then(() => true);
      return json(route, 200, { shareId: 'share-1', artifactId: art.id }).then(() => true);
    }
    if (seg[2] === 'revoke-share') {
      if (!String(body?.reason ?? '').trim())
        return json(route, 400, problem(400, 'Validation Failed', 'Reason is required.')).then(() => true);
      return json(route, 200, { message: 'Artifact sharing revoked.' }).then(() => true);
    }
    if (seg[2] === 'deliver') {
      return json(route, 200, {
        id: 'del-1',
        artifactId: art.id,
        sourceResourceType: art.sourceResourceType,
        sourceResourceId: art.sourceResourceId,
        intendedRecipientEmail: body!.intendedRecipientEmail,
        deliveryChannel: 'Email',
        deliveryStatus: 'Pending',
        attemptCount: 0,
        outboxMessageId: null,
        requestedAtUtc: now,
      }).then(() => true);
    }
  }
  if (sub === '/attachments') {
    const name = String(body!.fileName);
    if (!/\.(pdf|png|jpe?g|csv|xlsx|txt)$/i.test(name))
      return json(
        route,
        400,
        problem(400, 'Validation Failed', `UnsupportedFileType: Extension is not permitted.`),
      ).then(() => true);
    const att = {
      id: `att-${docs.attachments.length + 1}`,
      sourceResourceType: body!.sourceResourceType,
      sourceResourceId: body!.sourceResourceId,
      attachmentVersion: docs.attachments.length + 1,
      documentCategory: body!.documentCategory,
      safeDisplayFileName: name,
      contentType: body!.contentType,
      sizeBytes: Buffer.from(String(body!.base64Content), 'base64').length,
      sha256Hash: 'h',
      allowedAudience: body!.allowedAudience,
      verificationStatus: 'Pending',
      status: 'Active',
      uploadedByUserId: 'u',
      uploadedAtUtc: now,
    };
    docs.attachments.push({ ...att, base64Content: body!.base64Content });
    await route.fulfill({
      status: 201,
      contentType: 'application/json',
      headers: cors,
      body: JSON.stringify(att),
    });
    return true;
  }
  if (seg[0] === 'attachments' && seg[1]) {
    const att = docs.attachments.find((a) => a.id === seg[1]);
    if (!att) return json(route, 404, problem(404, 'Not Found', 'Attachment not found.')).then(() => true);
    if (seg[2] === 'download') {
      if (att.status !== 'Active')
        return json(route, 403, problem(403, 'Forbidden', 'Attachment has been revoked or superseded.')).then(
          () => true,
        );
      await route.fulfill({
        status: 200,
        contentType: String(att.contentType),
        headers: {
          ...cors,
          'Content-Disposition': `attachment; filename="${String(att.safeDisplayFileName)}"`,
        },
        body: Buffer.from(String(att.base64Content), 'base64'),
      });
      return true;
    }
    if (!String(body?.reason ?? '').trim())
      return json(route, 400, problem(400, 'Validation Failed', 'Reason is required.')).then(() => true);
    att.status = 'Revoked';
    return json(route, 200, { message: 'Attachment revoked.' }).then(() => true);
  }
  if (sub === '/exports/history') {
    const t = url.searchParams.get('exportType');
    return json(route, 200, paged(docs.exports.filter((x) => !t || x.exportType === t))).then(() => true);
  }
  await json(route, 404, { title: 'NotFound', status: 404 });
  return true;
}
