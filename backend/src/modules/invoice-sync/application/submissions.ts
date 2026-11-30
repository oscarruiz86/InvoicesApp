import { createHash, randomUUID } from 'node:crypto';
import type { AuthenticatedActor } from '@/modules/identity/domain/actor';
import type { InvoiceAuthorizationPort, InvoiceImageInput } from '@/modules/invoices/application/invoice-ports';
import type { CreateInvoiceCommand, createInvoices } from '@/modules/invoices/application/invoices';
import { InvoiceSubmissionError, type InvoiceSubmission, type InvoiceSubmissionCause } from '../domain/submission';
import type { InvoiceSyncFactsPort, OfflineSubmissionRepository, SubmissionImagesPort } from './submission-ports';
import { parseInvoiceQr } from '@/modules/invoices/domain/invoice-qr';

type InvoiceService = ReturnType<typeof createInvoices>;
export interface OfflineSubmissionCommand {
  readonly thirdPartyId: string; readonly origin: 'MANUAL' | 'QR'; readonly assignmentId: string; readonly vehicleId: string;
  readonly payload: Record<string, string>; readonly image?: InvoiceImageInput; readonly idempotencyKey: string;
}
export type OfflineSubmissionStage = 'authorization' | 'identity_lookup' | 'image_stage' | 'submission_persist' | 'assignment_validation'
  | 'qr_validation' | 'image_read' | 'invoice_persist' | 'submission_confirmation';
export interface OfflineSubmissionDiagnostic {
  readonly reference: string; readonly stage: OfflineSubmissionStage; readonly origin: OfflineSubmissionCommand['origin'];
  readonly submissionId?: string; readonly errorName: string; readonly errorCode: string; readonly causeCode?: string;
}
export class OfflineSubmissionError extends Error {
  constructor(readonly code: 'INVALID_REQUEST' | 'FORBIDDEN' | 'IDEMPOTENCY_CONFLICT' | 'SUBMISSION_NOT_FOUND' | 'SUBMISSION_STORAGE_UNAVAILABLE'
    | 'SUBMISSION_PROCESSING_UNAVAILABLE' | 'SUBMISSION_VERSION_CONFLICT' | 'AUTHORIZATION_UNAVAILABLE', readonly reference?: string) { super(code); }
}
const validId = (value: unknown): value is string => typeof value === 'string' && /^[a-f0-9]{24}$/.test(value);
const codeOf = (value: unknown) => value && typeof value === 'object' && 'code' in value ? String(value.code) : value instanceof Error ? value.message : '';
function hash(value: unknown) { return createHash('sha256').update(JSON.stringify(value), 'utf8').digest('hex'); }
function temporaryFailureCode(stage: OfflineSubmissionStage, error: unknown) {
  const code = codeOf(error);
  return ['identity_lookup', 'image_stage', 'submission_persist', 'image_read', 'submission_confirmation'].includes(stage)
    || ['INVOICE_STORAGE_UNAVAILABLE', 'SUBMISSION_STORAGE_UNAVAILABLE'].includes(code)
    ? 'SUBMISSION_STORAGE_UNAVAILABLE' as const : 'SUBMISSION_PROCESSING_UNAVAILABLE' as const;
}

function manualCommand(record: InvoiceSubmission, image?: InvoiceImageInput): CreateInvoiceCommand & { readonly idempotencyKey: string } {
  const field = (name: keyof InvoiceSubmission['payload']): string => {
    const value = record.payload[name];
    if (typeof value !== 'string') throw new OfflineSubmissionError('INVALID_REQUEST');
    return value;
  };
  return { thirdPartyId: record.thirdPartyId, assignmentId: record.assignmentId, vehicleId: record.vehicleId,
    invoiceDate: field('invoiceDate'), invoiceTime: field('invoiceTime'), invoiceNumber: field('invoiceNumber'), issuerNit: field('issuerNit'),
    buyerDocument: field('buyerDocument'), amount: field('amount'), vatAmount: field('vatAmount'), otherTaxesAmount: field('otherTaxesAmount'),
    totalAmount: field('totalAmount'), ...(image ? { image } : {}), idempotencyKey: record.idempotencyKey };
}

function reviewFields(record: InvoiceSubmission): Record<string, string> {
  const values = record.origin === 'QR' ? parseInvoiceQr(record.payload.qrContent!) : record.payload;
  const fields = ['invoiceDate', 'invoiceTime', 'invoiceNumber', 'issuerNit', 'buyerDocument', 'amount', 'vatAmount', 'otherTaxesAmount', 'totalAmount'];
  return Object.fromEntries(fields.flatMap(key => typeof values[key as keyof typeof values] === 'string' ? [[key, values[key as keyof typeof values] as string]] : []));
}

function correctionReason(origin: OfflineSubmissionCommand['origin'], code: string): string {
  if (code === 'IMAGE_REQUIRED') return 'Adjunta una imagen de la factura en formato JPEG o PNG y presenta un registro nuevo.';
  if (code === 'IMAGE_TOO_LARGE') return 'La imagen supera 5 MiB. Adjunta una imagen más pequeña y presenta un registro nuevo.';
  if (['IMAGE_TYPE_UNSUPPORTED', 'IMAGE_INVALID', 'IMAGE_DIMENSIONS_INVALID'].includes(code))
    return 'La imagen no es válida o no se puede leer. Adjunta una imagen JPEG o PNG legible y presenta un registro nuevo.';
  if (origin === 'QR') return 'No se pudo validar el código QR. Vuelve a escanearlo o captura la factura manualmente.';
  return 'Revisa la fecha, hora (HH:mm:ss), número, NIT, documento, valores e imagen de la factura. Corrige los datos indicados y presenta un registro nuevo.';
}

export function createOfflineInvoiceSubmissions(deps: { readonly repository: OfflineSubmissionRepository; readonly invoices: InvoiceService;
  readonly authorization: InvoiceAuthorizationPort; readonly images: SubmissionImagesPort; readonly facts: InvoiceSyncFactsPort;
  readonly clock: { now(): Date }; readonly ids: { next(): string }; readonly diagnostics?: { error(event: OfflineSubmissionDiagnostic): void } }) {
  function diagnostic(input: { readonly reference: string; readonly stage: OfflineSubmissionStage; readonly origin: OfflineSubmissionCommand['origin'];
    readonly submissionId?: string; readonly error: unknown }) {
    const error = input.error;
    const errorName = error instanceof Error ? error.name.slice(0, 80) : typeof error;
    const rawCode = codeOf(error);
    const errorCode = /^[A-Z0-9_]{1,64}$/.test(rawCode) || /^\d{1,8}$/.test(rawCode) ? rawCode : 'UNEXPECTED_ERROR';
    let cause = error && typeof error === 'object' && 'cause' in error ? error.cause : undefined;
    let causeCode: string | undefined;
    for (let depth = 0; cause !== undefined && depth < 5; depth++) {
      const rawCauseCode = codeOf(cause);
      if (/^[A-Z0-9_]{1,64}$/.test(rawCauseCode) || /^\d{1,8}$/.test(rawCauseCode)) causeCode = rawCauseCode;
      cause = cause && typeof cause === 'object' && 'cause' in cause ? cause.cause : undefined;
    }
    const event: OfflineSubmissionDiagnostic = { reference: input.reference, stage: input.stage, origin: input.origin,
      ...(input.submissionId ? { submissionId: input.submissionId } : {}), errorName, errorCode, ...(causeCode ? { causeCode } : {}) };
    if (deps.diagnostics) deps.diagnostics.error(event);
    else console.error(JSON.stringify({ event: 'offline_invoice_submission_failure', ...event }));
  }
  async function transition(current: InvoiceSubmission, input: Parameters<OfflineSubmissionRepository['transition']>[0]) {
    try { return await deps.repository.transition(input); }
    catch (error) {
      if (error instanceof InvoiceSubmissionError && error.code === 'SUBMISSION_VERSION_CONFLICT') {
        throw new OfflineSubmissionError('SUBMISSION_VERSION_CONFLICT');
      }
      throw error;
    }
  }
  async function finishCorrection(record: InvoiceSubmission, reason: string) {
    return transition(record, { current: record, expectedVersion: record.version, status: 'REQUIRES_CORRECTION', now: deps.clock.now(), resolutionReason: reason });
  }
  async function finishRejected(record: InvoiceSubmission, reason: string) {
    return transition(record, { current: record, expectedVersion: record.version, status: 'REJECTED', now: deps.clock.now(), resolutionReason: reason });
  }
  async function discardStage(input: { readonly id: string; readonly thirdPartyId: string; readonly ownerSubject: string;
    readonly reference: NonNullable<InvoiceSubmission['imageReference']> }): Promise<void> {
    try { await deps.images.remove(input.reference); }
    catch {
      await deps.repository.scheduleImageCleanup({ submissionId: input.id, thirdPartyId: input.thirdPartyId,
        ownerSubject: input.ownerSubject, reference: input.reference, now: deps.clock.now() }).catch(() => undefined);
    }
  }
  async function authorizeAdmin(actor: AuthenticatedActor, thirdPartyId: string, permission: 'invoices:read' | 'invoices:update') {
    if (!validId(thirdPartyId)) throw new OfflineSubmissionError('INVALID_REQUEST');
    try {
      const receipt = await deps.authorization.authorize({ actor, thirdPartyId, permission });
      if (!receipt.roles.includes('THIRD_PARTY_ADMIN')) throw new OfflineSubmissionError('FORBIDDEN');
    } catch (error) { if (error instanceof OfflineSubmissionError) throw error; throw new OfflineSubmissionError('FORBIDDEN'); }
  }
  async function process(actor: AuthenticatedActor, record: InvoiceSubmission, reference: string,
    setStage: (stage: OfflineSubmissionStage) => void): Promise<InvoiceSubmission> {
    if (record.status !== 'PENDING') return record;
    let stage: OfflineSubmissionStage = 'assignment_validation';
    const moveToStage = (value: OfflineSubmissionStage) => { stage = value; setStage(value); };
    moveToStage(stage);
    const assignment = await deps.facts.assignment({ subject: record.ownerSubject, thirdPartyId: record.thirdPartyId, assignmentId: record.assignmentId, vehicleId: record.vehicleId });
    if (assignment.status === 'MISSING' || !assignment.facts) return finishRejected(record, 'La asignación no pertenece al conductor o ya no existe.');
    let parsed: Awaited<ReturnType<InvoiceService['previewQr']>> | null = null;
    if (record.origin === 'QR') {
      moveToStage('qr_validation');
      try { parsed = await deps.invoices.previewQr(actor, { thirdPartyId: record.thirdPartyId, qrContent: record.payload.qrContent! }); }
      catch (error) {
        const code = codeOf(error);
        if (['QR_INVALID', 'QR_INCOMPLETE', 'QR_UNSUPPORTED'].includes(code)) return finishCorrection(record, 'El código QR no se pudo leer o le faltan datos. Vuelve a escanearlo o captura la factura manualmente.');
        if (code === 'FORBIDDEN') return finishRejected(record, 'La autorización para registrar facturas no está vigente.');
        diagnostic({ reference, stage: 'qr_validation', origin: record.origin, submissionId: record.id, error });
        throw new OfflineSubmissionError('AUTHORIZATION_UNAVAILABLE', reference);
      }
    }
    let image: InvoiceImageInput | undefined;
    moveToStage('image_read');
    if (record.imageReference) {
      try { image = await deps.images.read(record.imageReference); }
      catch (error) {
        const code = codeOf(error);
        if (!['ENOENT', 'IMAGE_NOT_FOUND'].includes(code)) throw error;
        if (record.origin === 'MANUAL') {
          return transition(record, { current: record, expectedVersion: record.version, status: 'REQUIRES_CORRECTION', now: deps.clock.now(),
            resolutionReason: 'La imagen temporal ya no está disponible. Adjunta nuevamente la imagen de la factura para sincronizarla.', imageReference: null });
        }
        // A QR image is optional; invoice persistence will schedule cleanup of this stale reference.
        image = undefined;
      }
    }
    moveToStage('invoice_persist');
    try {
      const invoice = record.origin === 'MANUAL'
        ? await deps.invoices.createFromOfflineSubmission(actor, manualCommand(record, image), { id: record.id, expectedVersion: record.version })
        : await deps.invoices.createQrFromOfflineSubmission(actor, { thirdPartyId: record.thirdPartyId, assignmentId: record.assignmentId, vehicleId: record.vehicleId,
          qrContent: record.payload.qrContent!, ...(image ? { image } : {}), idempotencyKey: record.idempotencyKey }, { id: record.id, expectedVersion: record.version });
      moveToStage('submission_confirmation');
      const result = await deps.repository.find({ id: record.id, thirdPartyId: record.thirdPartyId, ownerSubject: record.ownerSubject });
      if (!result || result.status !== 'SYNCHRONIZED' || result.resultInvoiceId !== invoice.id) throw new Error('SUBMISSION_CONFIRMATION_MISMATCH');
      return result;
    } catch (error) {
      const code = codeOf(error);
      if (code === 'IDEMPOTENCY_CONFLICT') {
        return transition(record, { current: record, expectedVersion: record.version, status: 'REQUIRES_CORRECTION', now: deps.clock.now(),
          resolutionReason: `La clave de sincronización está asociada a otros datos. Referencia de soporte: ${reference}.` });
      }
      if (code === 'INVOICE_DUPLICATE') {
        const fresh = await deps.facts.duplicates({ thirdPartyId: record.thirdPartyId, issuerNit: parsed?.issuerNit ?? record.payload.issuerNit!,
          invoiceNumber: parsed?.invoiceNumber ?? record.payload.invoiceNumber!, ...(parsed?.metadata.cufe ? { cufe: parsed.metadata.cufe } : {}) });
        const latestAssignment = await deps.facts.assignment({ subject: record.ownerSubject, thirdPartyId: record.thirdPartyId, assignmentId: record.assignmentId, vehicleId: record.vehicleId });
        const nextCauses: InvoiceSubmissionCause[] = [...(fresh.causes.length ? fresh.causes : ['BUSINESS_DUPLICATE' as const]),
          ...(latestAssignment.status === 'CLOSED' ? ['ASSIGNMENT_CLOSED' as const] : [])];
        return transition(record, { current: record, expectedVersion: record.version, status: 'CONFLICT', now: deps.clock.now(), causes: nextCauses,
          candidateInvoiceIds: fresh.candidates.map(value => value.id) });
      }
      if (['QR_INVALID', 'QR_INCOMPLETE', 'QR_UNSUPPORTED', 'INVALID_REQUEST', 'IMAGE_REQUIRED', 'IMAGE_TOO_LARGE', 'IMAGE_TYPE_UNSUPPORTED', 'IMAGE_INVALID', 'IMAGE_DIMENSIONS_INVALID'].includes(code))
        return finishCorrection(record, correctionReason(record.origin, code));
      if (code === 'ASSIGNMENT_NOT_ELIGIBLE') {
        const current = await deps.facts.assignment({ subject: record.ownerSubject, thirdPartyId: record.thirdPartyId, assignmentId: record.assignmentId, vehicleId: record.vehicleId });
        if (current.status === 'CLOSED') {
          const fresh = await deps.facts.duplicates({ thirdPartyId: record.thirdPartyId, issuerNit: parsed?.issuerNit ?? record.payload.issuerNit!,
            invoiceNumber: parsed?.invoiceNumber ?? record.payload.invoiceNumber!, ...(parsed?.metadata.cufe ? { cufe: parsed.metadata.cufe } : {}) });
          return transition(record, { current: record, expectedVersion: record.version, status: 'CONFLICT', now: deps.clock.now(),
            causes: [...fresh.causes, 'ASSIGNMENT_CLOSED'], candidateInvoiceIds: fresh.candidates.map(value => value.id) });
        }
        return finishRejected(record, 'La asignación dejó de ser válida para el conductor.');
      }
      if (code === 'INVOICE_VERSION_CONFLICT') {
        const latest = await deps.repository.find({ id: record.id, thirdPartyId: record.thirdPartyId, ownerSubject: record.ownerSubject });
        if (latest && latest.status !== 'PENDING') return latest;
        throw new OfflineSubmissionError('SUBMISSION_VERSION_CONFLICT');
      }
      if (code === 'FORBIDDEN') return finishRejected(record, 'La autorización para registrar facturas no está vigente.');
      if (['AUTHORIZATION_UNAVAILABLE', 'CONFIGURATION_ERROR'].includes(code)) {
        diagnostic({ reference, stage, origin: record.origin, submissionId: record.id, error });
        throw new OfflineSubmissionError('AUTHORIZATION_UNAVAILABLE', reference);
      }
      throw error;
    }
  }

  return {
    async submit(actor: AuthenticatedActor, command: OfflineSubmissionCommand): Promise<InvoiceSubmission> {
      if (!validId(command.thirdPartyId) || !validId(command.assignmentId) || !validId(command.vehicleId) || !command.idempotencyKey || command.idempotencyKey.length > 128
        || !['MANUAL', 'QR'].includes(command.origin) || (command.origin === 'QR' ? typeof command.payload.qrContent !== 'string' : 'qrContent' in command.payload)
        || command.origin === 'MANUAL' && !command.image) throw new OfflineSubmissionError('INVALID_REQUEST');
      const reference = randomUUID();
      let stage: OfflineSubmissionStage = 'authorization';
      let submissionId: string | undefined;
      try {
        const receipt = await deps.authorization.authorize({ actor, thirdPartyId: command.thirdPartyId, permission: 'invoices:create' });
        if (!receipt.roles.includes('DRIVER')) throw new OfflineSubmissionError('FORBIDDEN');
      } catch (error) {
        if (error instanceof OfflineSubmissionError) throw error;
        diagnostic({ reference, stage, origin: command.origin, error });
        throw new OfflineSubmissionError('AUTHORIZATION_UNAVAILABLE', reference);
      }
      const requestHash = hash({ origin: command.origin, thirdPartyId: command.thirdPartyId, ownerSubject: actor.subject, assignmentId: command.assignmentId,
        vehicleId: command.vehicleId, payload: command.payload, image: command.image ? { sha256: command.image.sha256, contentType: command.image.contentType, size: command.image.size } : null });
      stage = 'identity_lookup';
      let existing: InvoiceSubmission | null;
      try { existing = await deps.repository.findByIdentity({ thirdPartyId: command.thirdPartyId, ownerSubject: actor.subject, idempotencyKey: command.idempotencyKey }); }
      catch (error) {
        diagnostic({ reference, stage, origin: command.origin, error });
        throw new OfflineSubmissionError('SUBMISSION_STORAGE_UNAVAILABLE', reference);
      }
      if (existing && existing.requestHash !== requestHash) {
        diagnostic({ reference, stage, origin: command.origin, submissionId: existing.id, error: new Error('IDEMPOTENCY_CONFLICT') });
        throw new OfflineSubmissionError('IDEMPOTENCY_CONFLICT', reference);
      }
      const setStage = (value: OfflineSubmissionStage) => { stage = value; };
      if (existing) {
        submissionId = existing.id;
        try { return await process(actor, existing, reference, setStage); }
        catch (error) {
          if (error instanceof OfflineSubmissionError) throw error;
          diagnostic({ reference, stage, origin: command.origin, submissionId, error });
          throw new OfflineSubmissionError(temporaryFailureCode(stage, error), reference);
        }
      }
      const id = deps.ids.next();
      submissionId = id;
      let imageReference: InvoiceSubmission['imageReference'] = null;
      let submissionPersisted = false;
      try {
        if (command.image) { stage = 'image_stage'; imageReference = await deps.images.stage({ submissionId: id, thirdPartyId: command.thirdPartyId, vehicleId: command.vehicleId, image: command.image }); }
      } catch (error) {
        diagnostic({ reference, stage, origin: command.origin, submissionId, error });
        throw new OfflineSubmissionError(temporaryFailureCode(stage, error), reference);
      }
      try {
        stage = 'submission_persist';
        const submission = await deps.repository.create({ id, ownerSubject: actor.subject, thirdPartyId: command.thirdPartyId, origin: command.origin,
          assignmentId: command.assignmentId, vehicleId: command.vehicleId, idempotencyKey: command.idempotencyKey, requestHash,
          payload: command.payload, imageReference, now: deps.clock.now() });
        submissionPersisted = true;
        if (submission.id !== id && imageReference) await discardStage({ id, thirdPartyId: command.thirdPartyId, ownerSubject: actor.subject, reference: imageReference });
        try { return await process(actor, submission, reference, setStage); }
        catch (error) {
          if (error instanceof OfflineSubmissionError) throw error;
          diagnostic({ reference, stage, origin: command.origin, submissionId, error });
          throw new OfflineSubmissionError(temporaryFailureCode(stage, error), reference);
        }
      } catch (error) {
        // Once the submission points at the staged image, processing failures must retain it for retry.
        if (imageReference && !submissionPersisted) await discardStage({ id, thirdPartyId: command.thirdPartyId, ownerSubject: actor.subject, reference: imageReference });
        if (codeOf(error) === 'IDEMPOTENCY_CONFLICT') {
          diagnostic({ reference, stage, origin: command.origin, submissionId, error });
          throw new OfflineSubmissionError('IDEMPOTENCY_CONFLICT', reference);
        }
        if (error instanceof OfflineSubmissionError) throw error;
        diagnostic({ reference, stage, origin: command.origin, submissionId, error });
        throw new OfflineSubmissionError(temporaryFailureCode(stage, error), reference);
      }
    },
    async own(actor: AuthenticatedActor, input: { readonly id: string; readonly thirdPartyId: string }) {
      if (!validId(input.id) || !validId(input.thirdPartyId)) throw new OfflineSubmissionError('INVALID_REQUEST');
      try {
        const receipt = await deps.authorization.authorize({ actor, thirdPartyId: input.thirdPartyId, permission: 'invoices:read' });
        if (!receipt.roles.includes('DRIVER')) throw new OfflineSubmissionError('FORBIDDEN');
      } catch (error) { if (error instanceof OfflineSubmissionError) throw error; throw new OfflineSubmissionError('FORBIDDEN'); }
      return deps.repository.find({ id: input.id, thirdPartyId: input.thirdPartyId, ownerSubject: actor.subject });
    },
    async ownDetails(actor: AuthenticatedActor, input: { readonly id: string; readonly thirdPartyId: string }) {
      const record = await this.own(actor, input);
      if (!record) throw new OfflineSubmissionError('SUBMISSION_NOT_FOUND');
      let fields: Record<string, string> = {};
      try { fields = reviewFields(record); } catch { /* Preserve a safe, partial summary for invalid legacy QR data. */ }
      return { record, reviewFields: fields, imageAvailable: record.status === 'CONFLICT' && Boolean(record.imageReference)
        && Boolean(record.expiresAt && record.expiresAt > deps.clock.now()) };
    },
    async ownHistory(actor: AuthenticatedActor, input: { readonly thirdPartyId: string; readonly page: number; readonly pageSize: number }) {
      if (!validId(input.thirdPartyId) || !Number.isSafeInteger(input.page) || input.page < 1
        || !Number.isSafeInteger(input.pageSize) || input.pageSize < 1 || input.pageSize > 100) throw new OfflineSubmissionError('INVALID_REQUEST');
      let historyQuery: ReturnType<typeof deps.repository.listOwned> extends Promise<infer T> ? T : never;
      let includeAssignmentLabels = false;
      try {
        const receipt = await deps.authorization.authorize({ actor, thirdPartyId: input.thirdPartyId, permission: 'invoices:read' });
        if (receipt.roles.includes('DRIVER')) historyQuery = await deps.repository.listOwned({ ownerSubject: actor.subject, ...input });
        else if (receipt.roles.includes('THIRD_PARTY_ADMIN')) {
          historyQuery = await deps.repository.listForThirdParty(input);
          includeAssignmentLabels = true;
        }
        else throw new OfflineSubmissionError('FORBIDDEN');
      } catch (error) { if (error instanceof OfflineSubmissionError) throw error; throw new OfflineSubmissionError('FORBIDDEN'); }
      const page = historyQuery!;
      const assignmentLabels = includeAssignmentLabels
        ? await deps.facts.historyAssignments({ thirdPartyId: input.thirdPartyId, assignments: page.items.map(({ record }) => ({ subject: record.ownerSubject,
          assignmentId: record.assignmentId, vehicleId: record.vehicleId })) }).catch(() => [])
        : [];
      const assignmentLabelsById = new Map(assignmentLabels.map(value => [value.assignmentId, value]));
      const items = await Promise.all(page.items.map(async ({ record, resolution }) => {
        let fields: Record<string, string> = {};
        try { fields = reviewFields(record); } catch { /* Invalid QR submissions remain visible with the fields that can be identified. */ }
        let linkedInvoice: { readonly invoiceNumber: string; readonly invoiceDate: string } | undefined;
        if (resolution?.action === 'LINK_DUPLICATE' && resolution.resultInvoiceId) {
          const [candidate] = await deps.facts.candidates({ thirdPartyId: record.thirdPartyId, ids: [resolution.resultInvoiceId] }).catch(() => []);
          if (candidate) linkedInvoice = { invoiceNumber: candidate.invoiceNumber, invoiceDate: candidate.invoiceDate };
        }
        return {
          id: record.id, thirdPartyId: record.thirdPartyId, origin: record.origin, status: record.status, createdAt: record.createdAt.toISOString(), updatedAt: record.updatedAt.toISOString(),
          causes: record.causes, invoiceNumber: fields.invoiceNumber ?? null, invoiceDate: fields.invoiceDate ?? null,
          issuerNit: fields.issuerNit ?? null, totalAmount: fields.totalAmount ?? null, resolutionReason: record.resolutionReason,
          resolution: resolution ? { action: resolution.action, at: resolution.at.toISOString(), reason: resolution.reason,
            resultInvoiceNumber: linkedInvoice?.invoiceNumber ?? (record.status === 'SYNCHRONIZED' ? fields.invoiceNumber ?? null : null),
            resultInvoiceDate: linkedInvoice?.invoiceDate ?? (record.status === 'SYNCHRONIZED' ? fields.invoiceDate ?? null : null) } : null,
          ...(includeAssignmentLabels ? { driverName: assignmentLabelsById.get(record.assignmentId)?.driverName ?? null,
            vehiclePlate: assignmentLabelsById.get(record.assignmentId)?.vehiclePlate ?? null } : {}),
        };
      }));
      return { ...page, items };
    },
    async adminConflicts(actor: AuthenticatedActor, input: { readonly thirdPartyId: string; readonly page: number; readonly pageSize: number }) {
      await authorizeAdmin(actor, input.thirdPartyId, 'invoices:read');
      if (!Number.isSafeInteger(input.page) || input.page < 1 || !Number.isSafeInteger(input.pageSize) || input.pageSize < 1 || input.pageSize > 100)
        throw new OfflineSubmissionError('INVALID_REQUEST');
      const page = await deps.repository.listConflicts(input);
      const items = await Promise.all(page.items.map(async record => ({ record, reviewFields: reviewFields(record),
        candidates: await deps.facts.candidates({ thirdPartyId: record.thirdPartyId, ids: record.candidateInvoiceIds }) })));
      return { ...page, items };
    },
    async adminImage(actor: AuthenticatedActor, input: { readonly id: string; readonly thirdPartyId: string }) {
      await authorizeAdmin(actor, input.thirdPartyId, 'invoices:read');
      if (!validId(input.id)) throw new OfflineSubmissionError('INVALID_REQUEST');
      const record = await deps.repository.find({ id: input.id, thirdPartyId: input.thirdPartyId });
      if (!record || record.status !== 'CONFLICT' || !record.imageReference || !record.expiresAt || record.expiresAt <= deps.clock.now()) throw new OfflineSubmissionError('SUBMISSION_NOT_FOUND');
      try { return await deps.images.read(record.imageReference); }
      catch { throw new OfflineSubmissionError('SUBMISSION_STORAGE_UNAVAILABLE'); }
    },
    async ownImage(actor: AuthenticatedActor, input: { readonly id: string; readonly thirdPartyId: string }) {
      let record: InvoiceSubmission | null;
      try {
        const receipt = await deps.authorization.authorize({ actor, thirdPartyId: input.thirdPartyId, permission: 'invoices:read' });
        if (receipt.roles.includes('THIRD_PARTY_ADMIN')) {
          await authorizeAdmin(actor, input.thirdPartyId, 'invoices:read');
          record = await deps.repository.find(input);
        } else if (receipt.roles.includes('DRIVER')) record = await deps.repository.find({ ...input, ownerSubject: actor.subject });
        else throw new OfflineSubmissionError('FORBIDDEN');
      } catch (error) { if (error instanceof OfflineSubmissionError) throw error; throw new OfflineSubmissionError('FORBIDDEN'); }
      if (!record || record.status !== 'CONFLICT' || !record.imageReference || !record.expiresAt || record.expiresAt <= deps.clock.now()) throw new OfflineSubmissionError('SUBMISSION_NOT_FOUND');
      try { return await deps.images.read(record.imageReference); }
      catch { throw new OfflineSubmissionError('SUBMISSION_STORAGE_UNAVAILABLE'); }
    },
    async resolveConflict(actor: AuthenticatedActor, input: { readonly id: string; readonly thirdPartyId: string; readonly expectedVersion: number;
      readonly action: 'LINK_DUPLICATE' | 'APPROVE_CLOSED_ASSIGNMENT' | 'REJECT'; readonly reason: string; readonly resultInvoiceId?: string }) {
      await authorizeAdmin(actor, input.thirdPartyId, 'invoices:update');
      if (!validId(input.id) || !validId(input.thirdPartyId) || !Number.isSafeInteger(input.expectedVersion) || input.expectedVersion < 1
        || !input.reason.trim() || input.reason.trim().length > 500) throw new OfflineSubmissionError('INVALID_REQUEST');
      const record = await deps.repository.find({ id: input.id, thirdPartyId: input.thirdPartyId });
      if (!record) throw new OfflineSubmissionError('SUBMISSION_NOT_FOUND');
      const reason = input.reason.trim();
      if (record.status !== 'CONFLICT' || record.version !== input.expectedVersion) {
        if (['SYNCHRONIZED', 'LINKED', 'REJECTED'].includes(record.status) && record.version === input.expectedVersion + 1) {
          const retryAction = input.action;
          const resultInvoiceId = retryAction === 'LINK_DUPLICATE' ? input.resultInvoiceId
            : retryAction === 'APPROVE_CLOSED_ASSIGNMENT' ? record.resultInvoiceId ?? undefined : undefined;
          if ((retryAction === 'LINK_DUPLICATE' || retryAction === 'APPROVE_CLOSED_ASSIGNMENT') && !resultInvoiceId)
            throw new OfflineSubmissionError('SUBMISSION_VERSION_CONFLICT');
          try { return await deps.repository.resolve({ current: record, expectedVersion: input.expectedVersion, action: retryAction,
            actorSubject: actor.subject, reason, now: deps.clock.now(), ...(resultInvoiceId ? { resultInvoiceId } : {}) }); }
          catch (error) { if (codeOf(error) === 'SUBMISSION_VERSION_CONFLICT') throw new OfflineSubmissionError('SUBMISSION_VERSION_CONFLICT'); throw error; }
        }
        throw new OfflineSubmissionError('SUBMISSION_VERSION_CONFLICT');
      }
      if (input.action === 'LINK_DUPLICATE') {
        if (!input.resultInvoiceId || !record.causes.some(cause => cause !== 'ASSIGNMENT_CLOSED')) throw new OfflineSubmissionError('INVALID_REQUEST');
        return deps.repository.resolve({ current: record, expectedVersion: input.expectedVersion, action: 'LINK_DUPLICATE', actorSubject: actor.subject,
          reason, now: deps.clock.now(), resultInvoiceId: input.resultInvoiceId });
      }
      if (input.action === 'REJECT') {
        if (input.resultInvoiceId !== undefined) throw new OfflineSubmissionError('INVALID_REQUEST');
        return deps.repository.resolve({ current: record, expectedVersion: input.expectedVersion, action: 'REJECT', actorSubject: actor.subject, reason, now: deps.clock.now() });
      }
      if (input.resultInvoiceId !== undefined || record.causes.length !== 1 || record.causes[0] !== 'ASSIGNMENT_CLOSED' || !record.imageReference)
        throw new OfflineSubmissionError('INVALID_REQUEST');
      const assignment = await deps.facts.assignment({ subject: record.ownerSubject, thirdPartyId: record.thirdPartyId, assignmentId: record.assignmentId, vehicleId: record.vehicleId });
      if (assignment.status !== 'CLOSED' || !assignment.facts) throw new OfflineSubmissionError('SUBMISSION_VERSION_CONFLICT');
      let image: InvoiceImageInput;
      try { image = await deps.images.read(record.imageReference); }
      catch { throw new OfflineSubmissionError('SUBMISSION_STORAGE_UNAVAILABLE'); }
      try {
        if (record.origin === 'MANUAL') await deps.invoices.createOfflineException(actor, manualCommand(record, image), {
          ownerSubject: record.ownerSubject, assignment: assignment.facts, submissionId: record.id, expectedVersion: record.version, reason });
        else await deps.invoices.createOfflineException(actor, { thirdPartyId: record.thirdPartyId, assignmentId: record.assignmentId, vehicleId: record.vehicleId,
          qrContent: record.payload.qrContent!, image, idempotencyKey: record.idempotencyKey }, {
          ownerSubject: record.ownerSubject, assignment: assignment.facts, submissionId: record.id, expectedVersion: record.version, reason });
        const result = await deps.repository.find({ id: record.id, thirdPartyId: record.thirdPartyId, ownerSubject: record.ownerSubject });
        if (!result || result.status !== 'SYNCHRONIZED') throw new OfflineSubmissionError('SUBMISSION_STORAGE_UNAVAILABLE');
        return result;
      } catch (error) {
        if (codeOf(error) === 'ASSIGNMENT_HISTORICAL_INTERVAL_INVALID') throw new OfflineSubmissionError('INVALID_REQUEST');
        if (codeOf(error) === 'INVOICE_DUPLICATE') {
          const fields = record.origin === 'QR' ? parseInvoiceQr(record.payload.qrContent!) : record.payload;
          const duplicates = await deps.facts.duplicates({ thirdPartyId: record.thirdPartyId, issuerNit: fields.issuerNit!, invoiceNumber: fields.invoiceNumber!,
            ...(record.origin === 'QR' && parseInvoiceQr(record.payload.qrContent!).metadata.cufe ? { cufe: parseInvoiceQr(record.payload.qrContent!).metadata.cufe } : {}) });
          if (duplicates.causes.length) return deps.repository.transition({ current: record, expectedVersion: record.version, status: 'CONFLICT', now: deps.clock.now(),
            causes: [...duplicates.causes, 'ASSIGNMENT_CLOSED'], candidateInvoiceIds: duplicates.candidates.map(candidate => candidate.id) });
        }
        throw error;
      }
    },
  };
}
