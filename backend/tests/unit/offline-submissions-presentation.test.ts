import { describe, expect, it, vi } from 'vitest';
import { ownSubmissionImageResponse, submissionResponse } from '@/modules/invoice-sync/presentation/submissions';
import { OfflineSubmissionError } from '@/modules/invoice-sync/application/submissions';

const actor = { subject: 'driver-1', roles: ['DRIVER'] } as never;
const query = `scope=organization&thirdPartyId=${'b'.repeat(24)}`;
const image = { contentType: 'image/jpeg', data: new Uint8Array([1]), size: 1, width: 1, height: 1, sha256: 'a'.repeat(64) };

function post(payload: unknown, withImage = false) {
  const form = new FormData();
  form.set('payload', JSON.stringify(payload));
  if (withImage) form.set('image', new Blob(['image'], { type: 'image/jpeg' }), 'invoice.jpg');
  return new Request(`http://localhost/api/invoice-sync/submissions?${query}`, { method: 'POST', body: form, headers: { 'Idempotency-Key': 'offline-test' } });
}

describe('offline submission presentation validation', () => {
  it('returns allowlisted owner review fields with no-store caching', async () => {
    const record = { id: 'a'.repeat(24), thirdPartyId: 'b'.repeat(24), origin: 'QR', assignmentId: 'c'.repeat(24), vehicleId: 'd'.repeat(24),
      causes: ['BUSINESS_DUPLICATE'], candidateInvoiceIds: ['e'.repeat(24)], status: 'CONFLICT', version: 2, createdAt: new Date(), expiresAt: null,
      resultInvoiceId: null, resolutionReason: null };
    const service = { ownDetails: vi.fn(async () => ({ record, reviewFields: { invoiceNumber: 'FAC-1' }, imageAvailable: true })) } as never;
    const response = await submissionResponse(service, {} as never, actor, new Request(`http://localhost/api/invoice-sync/submissions/${record.id}?${query}`), record.id);
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    const body = await response.json();
    expect(body).toMatchObject({ reviewFields: { invoiceNumber: 'FAC-1' }, imageAvailable: true, status: 'CONFLICT', candidateInvoiceIds: [] });
    expect(JSON.stringify(body)).not.toContain('qrContent');
  });

  it('serves authorized pending images privately without caching', async () => {
    const submissions = { ownImage: vi.fn(async () => image) } as never;
    const response = await ownSubmissionImageResponse(submissions, actor, new Request(`http://localhost/image?${query}`), 'a'.repeat(24));
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store, private');
    expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect([...new Uint8Array(await response.arrayBuffer())]).toEqual([1]);
  });

  it('returns the precise safe field error for an invalid manual invoice time', async () => {
    const submissions = { submit: vi.fn() } as never;
    const invoices = { normalizeImage: vi.fn(async () => image) } as never;
    const response = await submissionResponse(submissions, invoices, actor, post({ origin: 'MANUAL', assignmentId: 'c'.repeat(24), vehicleId: 'd'.repeat(24),
      invoiceDate: '2026-11-20', invoiceTime: '15:51', invoiceNumber: 'FAC-1', issuerNit: '900111222', buyerDocument: '123456789',
      amount: '100', vatAmount: '19', otherTaxesAmount: '0', totalAmount: '119' }, true));

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: { code: 'INVALID_REQUEST', message: 'La hora de factura debe tener el formato HH:mm:ss.', fields: ['invoiceTime'] } });
    expect((submissions as { submit: ReturnType<typeof vi.fn> }).submit).not.toHaveBeenCalled();
  });

  it('identifies malformed QR input as QR content rather than a manual invoice error', async () => {
    const submissions = { submit: vi.fn() } as never, invoices = {} as never;
    const response = await submissionResponse(submissions, invoices, actor,
      post({ origin: 'QR', assignmentId: 'c'.repeat(24), vehicleId: 'd'.repeat(24), qrContent: '' }));

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: { code: 'INVALID_REQUEST', message: 'Revisa el contenido del código QR.', fields: ['qrContent'] } });
    expect((submissions as { submit: ReturnType<typeof vi.fn> }).submit).not.toHaveBeenCalled();
  });

  it('returns a safe retryable message and diagnostic reference for temporary storage failures', async () => {
    const reference = 'b6b11029-b1a4-4d28-8457-727f9b430707';
    const submissions = { submit: vi.fn(async () => { throw new OfflineSubmissionError('SUBMISSION_STORAGE_UNAVAILABLE', reference); }) } as never;
    const response = await submissionResponse(submissions, {} as never, actor,
      post({ origin: 'QR', assignmentId: 'c'.repeat(24), vehicleId: 'd'.repeat(24), qrContent: 'valid raw QR payload' }));

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: { code: 'SUBMISSION_STORAGE_UNAVAILABLE', message: 'No se pudo guardar o confirmar la factura. Se conserva para reintento.',
      retryable: true, reference } });
  });

  it('distinguishes unexpected processing errors from storage errors', async () => {
    const reference = '8a7b4c4b-1bf6-45e8-a857-822dbcf63241';
    const submissions = { submit: vi.fn(async () => { throw new OfflineSubmissionError('SUBMISSION_PROCESSING_UNAVAILABLE', reference); }) } as never;
    const response = await submissionResponse(submissions, {} as never, actor,
      post({ origin: 'QR', assignmentId: 'c'.repeat(24), vehicleId: 'd'.repeat(24), qrContent: 'valid raw QR payload' }));

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: { code: 'SUBMISSION_PROCESSING_UNAVAILABLE',
      message: 'Ocurrió un problema interno al procesar la factura. Se conserva para reintento.', retryable: true, reference } });
  });

  it('returns an idempotency conflict as explicitly nonretryable with a support reference', async () => {
    const reference = '8a7b4c4b-1bf6-45e8-a857-822dbcf63241';
    const submissions = { submit: vi.fn(async () => { throw new OfflineSubmissionError('IDEMPOTENCY_CONFLICT', reference); }) } as never;
    const response = await submissionResponse(submissions, {} as never, actor,
      post({ origin: 'QR', assignmentId: 'c'.repeat(24), vehicleId: 'd'.repeat(24), qrContent: 'valid raw QR payload' }));

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: { code: 'IDEMPOTENCY_CONFLICT',
      message: 'La clave de sincronización ya está asociada a otros datos. El envío no se reintentará automáticamente; revisa el borrador antes de volver a presentarlo.',
      retryable: false, reference } });
  });
});
