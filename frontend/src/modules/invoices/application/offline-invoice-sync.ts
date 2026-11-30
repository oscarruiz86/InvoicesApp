import type { PermissionScope } from '@/modules/authentication/domain/permissions';
import type { InvoiceApi, OfflineSubmissionState } from './invoice-api';
import { RequestError } from '@/shared/application/request-error';
import { ApplicationError } from '@/shared/application/application-error';
import type { OfflineInvoiceQueuePort, OfflineInvoiceRecord, OfflineInvoiceStatus } from './offline-invoice-ports';
import { normalizeInvoiceTime } from './invoice-time';

function imageFile(record: OfflineInvoiceRecord): File | undefined {
  if (!record.image) return undefined;
  return new File([record.image], `invoice-${record.id}.${record.image.type === 'image/png' ? 'png' : 'jpg'}`, { type: record.image.type });
}
function localStatus(status: OfflineSubmissionState): OfflineInvoiceStatus { return status === 'PENDING' ? 'RETRYABLE_FAILURE' : status; }
function minimized(record: OfflineInvoiceRecord, status: OfflineInvoiceStatus, message?: string, serverSubmissionId?: string, resultInvoiceId?: string | null): OfflineInvoiceRecord {
  // A correction must keep the original draft and image so the driver can edit it.
  const minimizedResult = ['SYNCHRONIZED', 'LINKED', 'REJECTED'].includes(status);
  return { ...record, status, ...(message ? { message } : {}), ...(serverSubmissionId ? { serverSubmissionId } : {}),
    ...(resultInvoiceId !== undefined ? { resultInvoiceId } : {}), ...(minimizedResult ? { image: undefined,
      payload: record.origin === 'MANUAL' ? { invoiceNumber: record.payload.invoiceNumber ?? '' } : {} } : {}) };
}

function correctionMessage(error: unknown, origin: OfflineInvoiceRecord['origin']): string {
  const code = error instanceof RequestError ? error.businessCode : error instanceof ApplicationError ? error.code : '';
  if (code === 'FORBIDDEN') return 'Se perdió la autorización para registrar facturas. El servidor rechazó este envío.';
  if (code === 'IDEMPOTENCY_CONFLICT') return 'La clave de sincronización está asociada a otros datos. El borrador se conserva para revisión y no se reintentará automáticamente.';
  if (code === 'QR_INVALID' || code === 'QR_INCOMPLETE' || code === 'QR_UNSUPPORTED')
    return 'No se pudo validar el código QR. Vuelve a escanearlo o presenta la factura con captura manual.';
  if (code === 'IMAGE_REQUIRED') return 'Adjunta una imagen de la factura y vuelve a presentarla.';
  if (code === 'IMAGE_TOO_LARGE') return 'La imagen supera 5 MiB. Adjunta una imagen más pequeña y vuelve a presentarla.';
  if (code === 'IMAGE_TYPE_UNSUPPORTED' || code === 'IMAGE_INVALID' || code === 'IMAGE_DIMENSIONS_INVALID')
    return 'La imagen no es válida. Adjunta una imagen JPEG o PNG legible y vuelve a presentarla.';
  if (error instanceof RequestError && error.fields.length) {
    const labels: Record<string, string> = { invoiceDate: 'la fecha de factura', invoiceTime: 'la hora de factura (HH:mm:ss)',
      invoiceNumber: 'el número de factura', issuerNit: 'el NIT del emisor', buyerDocument: 'el documento del adquiriente',
      amount: 'el valor antes de impuestos', vatAmount: 'el IVA', otherTaxesAmount: 'otros impuestos', totalAmount: 'el total',
      assignmentId: 'el vehículo y la asignación', vehicleId: 'el vehículo y la asignación', qrContent: 'el contenido del código QR' };
    const fields = [...new Set(error.fields.map(field => labels[field]).filter(Boolean))];
    if (fields.length) return `Corrige ${fields.join(', ')} y presenta una factura nueva.`;
  }
  return origin === 'QR'
    ? 'No fue posible validar el código QR. Escanéalo de nuevo o usa la captura manual para corregir los datos.'
    : 'Revisa fecha, hora, número, NIT, documento, valores e imagen de la factura; luego presenta un registro nuevo.';
}

function retryMessage(error: unknown, origin: OfflineInvoiceRecord['origin']): string {
  const code = error instanceof RequestError ? error.businessCode : error instanceof ApplicationError ? error.code : '';
  const details = error instanceof RequestError ? error.details : undefined;
  const message = details?.message ?? (code === 'SUBMISSION_STORAGE_UNAVAILABLE'
    ? 'El servidor no pudo guardar o confirmar esta factura.'
    : code === 'SUBMISSION_PROCESSING_UNAVAILABLE' ? 'Ocurrió un problema interno al procesar esta factura.'
    : code === 'AUTHORIZATION_UNAVAILABLE' ? 'No fue posible validar tu autorización temporalmente.'
      : code === 'NETWORK' || code === 'TIMEOUT' ? 'No se pudo contactar al servidor.'
        : origin === 'QR' ? 'El servidor no pudo procesar temporalmente esta factura QR.'
          : 'El servidor no pudo procesar temporalmente esta factura.');
  const reference = details?.reference ? ` Referencia de soporte: ${details.reference}.` : '';
  const retention = /se conserva/i.test(message) ? '' : ' El registro se conserva y se puede volver a sincronizar.';
  return `${message}${reference}${retention}`;
}

export async function synchronizeOfflineInvoices(input: { readonly api: InvoiceApi; readonly scope: PermissionScope;
  readonly queue: OfflineInvoiceQueuePort; readonly subject: string; readonly thirdPartyId: string; readonly signal: AbortSignal }): Promise<OfflineInvoiceSyncSummary> {
  const key = `${input.subject}:${input.thirdPartyId}`;
  const active = running.get(key);
  if (active) return active;
  const task = synchronize(input).finally(() => { if (running.get(key) === task) running.delete(key); });
  running.set(key, task);
  return task;
}

export interface OfflineInvoiceSyncSummary { readonly attempted: number; readonly synchronized: number; readonly linked: number; readonly rejected: number;
  readonly requiresCorrection: number; readonly retryable: number; readonly conflict: number; }
const running = new Map<string, Promise<OfflineInvoiceSyncSummary>>();
function countLocalStatus(summary: { synchronized: number; linked: number; rejected: number; requiresCorrection: number; retryable: number; conflict: number }, status: OfflineInvoiceStatus) {
  if (status === 'SYNCHRONIZED') summary.synchronized++;
  else if (status === 'LINKED') summary.linked++;
  else if (status === 'REJECTED') summary.rejected++;
  else if (status === 'REQUIRES_CORRECTION') summary.requiresCorrection++;
  else if (status === 'CONFLICT') summary.conflict++;
  else if (status === 'PENDING' || status === 'RETRYABLE_FAILURE' || status === 'SENDING') summary.retryable++;
}
async function synchronize(input: { readonly api: InvoiceApi; readonly scope: PermissionScope;
  readonly queue: OfflineInvoiceQueuePort; readonly subject: string; readonly thirdPartyId: string; readonly signal: AbortSignal }): Promise<OfflineInvoiceSyncSummary> {
  const summary = { attempted: 0 };
  const counts = { synchronized: 0, linked: 0, rejected: 0, requiresCorrection: 0, retryable: 0, conflict: 0 };
  if (input.scope.kind !== 'organization' || input.scope.thirdPartyId !== input.thirdPartyId || !navigator.onLine) return { ...summary, ...counts };
  const records = await input.queue.recoverInterrupted(input.subject, input.thirdPartyId);
  for (const record of records) {
    if (input.signal.aborted || !navigator.onLine) break;
    if (record.subject !== input.subject || record.thirdPartyId !== input.thirdPartyId) continue;
    if (record.status === 'CONFLICT' && record.serverSubmissionId) {
      summary.attempted++;
      let result: Awaited<ReturnType<InvoiceApi['offlineSubmission']>>;
      try {
        result = await input.api.offlineSubmission(input.scope, record.serverSubmissionId, input.signal);
      } catch (error) {
        counts.conflict++;
        await input.queue.update({ ...record, message: `No se pudo consultar el estado de revisión. ${retryMessage(error, record.origin)}` });
        continue;
      }
      if (['SYNCHRONIZED', 'LINKED', 'REJECTED'].includes(result.status)) {
        await input.queue.remove(record.id);
        countLocalStatus(counts, result.status);
      } else {
        const status = localStatus(result.status);
        const payload = Object.keys(record.payload).length ? record.payload : { ...(result.reviewFields ?? {}) };
        await input.queue.update({ ...minimized(record, status, result.resolutionReason ?? undefined, result.id, result.resultInvoiceId), payload,
          remoteImageAvailable: result.imageAvailable ?? record.remoteImageAvailable });
        countLocalStatus(counts, status);
      }
      continue;
    }
    if (!['PENDING', 'RETRYABLE_FAILURE'].includes(record.status)) continue;
    summary.attempted++;
    await input.queue.update({ ...record, status: 'SENDING', message: undefined });
    let result: Awaited<ReturnType<InvoiceApi['submitOffline']>>;
    try {
      const payload = record.origin === 'MANUAL' && record.payload.invoiceTime
        ? { ...record.payload, invoiceTime: normalizeInvoiceTime(record.payload.invoiceTime) } : record.payload;
      result = await input.api.submitOffline(input.scope, { origin: record.origin, assignmentId: record.assignmentId, vehicleId: record.vehicleId,
        payload, ...(imageFile(record) ? { image: imageFile(record) } : {}) }, record.idempotencyKey, input.signal);
    } catch (error) {
      const code = error instanceof RequestError ? error.businessCode : error instanceof ApplicationError ? error.code : '';
      if (['FORBIDDEN', 'IMAGE_INVALID', 'IMAGE_TOO_LARGE', 'IMAGE_TYPE_UNSUPPORTED', 'IMAGE_DIMENSIONS_INVALID', 'IMAGE_REQUIRED', 'INVALID_REQUEST',
        'QR_INVALID', 'QR_INCOMPLETE', 'QR_UNSUPPORTED', 'IDEMPOTENCY_CONFLICT'].includes(code)) {
        const status: OfflineInvoiceStatus = code === 'FORBIDDEN' ? 'REJECTED' : 'REQUIRES_CORRECTION';
        await input.queue.update(minimized(record, status, correctionMessage(error, record.origin)));
        countLocalStatus(counts, status);
        continue;
      }
      await input.queue.update({ ...record, status: 'RETRYABLE_FAILURE', message: retryMessage(error, record.origin) });
      countLocalStatus(counts, 'RETRYABLE_FAILURE');
      continue;
    }
    if (['SYNCHRONIZED', 'LINKED', 'REJECTED'].includes(result.status)) {
      await input.queue.remove(record.id);
      countLocalStatus(counts, result.status);
    } else {
      const status = localStatus(result.status);
      await input.queue.update(minimized(record, status, result.resolutionReason ?? undefined, result.id, result.resultInvoiceId));
      countLocalStatus(counts, status);
    }
  }
  return { ...summary, ...counts };
}
