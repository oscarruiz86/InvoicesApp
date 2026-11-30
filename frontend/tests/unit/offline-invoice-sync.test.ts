import { afterEach, describe, expect, it, vi } from 'vitest';
import type { InvoiceApi } from '@/modules/invoices/application/invoice-api';
import type { OfflineInvoiceQueuePort, OfflineInvoiceRecord } from '@/modules/invoices/application/offline-invoice-ports';
import { synchronizeOfflineInvoices } from '@/modules/invoices/application/offline-invoice-sync';
import { RequestError } from '@/shared/application/request-error';

afterEach(() => vi.unstubAllGlobals());

describe('offline invoice synchronization', () => {
  it('keeps the original fields and image when the server asks for a correction', async () => {
    vi.stubGlobal('navigator', { onLine: true });
    const image = new Blob(['invoice image'], { type: 'image/jpeg' });
    const record: OfflineInvoiceRecord = {
      id: 'local-1', subject: 'driver-1', thirdPartyId: 'b'.repeat(24), origin: 'MANUAL', assignmentId: 'a'.repeat(24), vehicleId: 'c'.repeat(24),
      payload: { invoiceDate: '2026-11-20', invoiceTime: '11:30', invoiceNumber: 'F-1', issuerNit: '900111222', buyerDocument: '900333444',
        amount: '100', vatAmount: '19', otherTaxesAmount: '0', totalAmount: '119' },
      image, status: 'PENDING', createdAt: '2026-11-23T12:00:00Z', idempotencyKey: 'local-1',
    };
    const updates: OfflineInvoiceRecord[] = [];
    const queue = { recoverInterrupted: vi.fn(async () => [record]), update: vi.fn(async (value: OfflineInvoiceRecord) => { updates.push(value); }), remove: vi.fn(async () => {}) } as unknown as OfflineInvoiceQueuePort;
    const api = { submitOffline: vi.fn(async () => { throw new RequestError('INVALID_REQUEST', ['invoiceTime']); }) } as unknown as InvoiceApi;

    await synchronizeOfflineInvoices({ api, queue, scope: { kind: 'organization', companyId: null, thirdPartyId: record.thirdPartyId },
      subject: record.subject, thirdPartyId: record.thirdPartyId, signal: new AbortController().signal });

    expect(api.submitOffline).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ payload: expect.objectContaining({ invoiceTime: '11:30:00' }) }),
      record.idempotencyKey, expect.any(AbortSignal));
    expect(updates.map(value => value.status)).toEqual(['SENDING', 'REQUIRES_CORRECTION']);
    expect(updates[1]).toMatchObject({ payload: record.payload, image });
    expect(updates[1]?.message).toBe('Corrige la hora de factura (HH:mm:ss) y presenta una factura nueva.');
  });

  it('explains QR and image corrections in plain language without reflecting server details', async () => {
    vi.stubGlobal('navigator', { onLine: true });
    const record: OfflineInvoiceRecord = { id: 'local-qr', subject: 'driver-1', thirdPartyId: 'b'.repeat(24), origin: 'QR', assignmentId: 'a'.repeat(24),
      vehicleId: 'c'.repeat(24), payload: { qrContent: 'private raw QR value' }, status: 'PENDING', createdAt: '2026-11-23T12:00:00Z', idempotencyKey: 'local-qr' };
    const updates: OfflineInvoiceRecord[] = [];
    const queue = { recoverInterrupted: vi.fn(async () => [record]), update: vi.fn(async (value: OfflineInvoiceRecord) => { updates.push(value); }), remove: vi.fn(async () => {}) } as unknown as OfflineInvoiceQueuePort;
    const api = { submitOffline: vi.fn(async () => { throw new RequestError('QR_INVALID', ['qrContent']); }) } as unknown as InvoiceApi;
    await synchronizeOfflineInvoices({ api, queue, scope: { kind: 'organization', companyId: null, thirdPartyId: record.thirdPartyId },
      subject: record.subject, thirdPartyId: record.thirdPartyId, signal: new AbortController().signal });
    expect(updates[1]?.message).toBe('No se pudo validar el código QR. Vuelve a escanearlo o presenta la factura con captura manual.');
    expect(updates[1]?.message).not.toContain('private raw QR value');
  });

  it('keeps an idempotency conflict as a correction and continues with the next invoice', async () => {
    vi.stubGlobal('navigator', { onLine: true });
    const first: OfflineInvoiceRecord = { id: 'local-conflict', subject: 'driver-1', thirdPartyId: 'b'.repeat(24), origin: 'MANUAL',
      assignmentId: 'a'.repeat(24), vehicleId: 'c'.repeat(24), payload: { invoiceNumber: 'F-1' }, image: new Blob(['image'], { type: 'image/jpeg' }),
      status: 'PENDING', createdAt: '2026-11-23T12:00:00Z', idempotencyKey: 'stable-conflict-key' };
    const second: OfflineInvoiceRecord = { ...first, id: 'local-next', payload: { invoiceNumber: 'F-2' }, idempotencyKey: 'next-key' };
    const updates: OfflineInvoiceRecord[] = [];
    const queue = { recoverInterrupted: vi.fn(async () => [first, second]), update: vi.fn(async (value: OfflineInvoiceRecord) => { updates.push(value); }),
      remove: vi.fn(async () => {}) } as unknown as OfflineInvoiceQueuePort;
    const api = { submitOffline: vi.fn()
      .mockRejectedValueOnce(new RequestError('IDEMPOTENCY_CONFLICT', [], { message: 'internal detail', reference: 'support-ref', retryable: false }))
      .mockResolvedValueOnce({ id: 'server-next', status: 'SYNCHRONIZED' }) } as unknown as InvoiceApi;

    const summary = await synchronizeOfflineInvoices({ api, queue, scope: { kind: 'organization', companyId: null, thirdPartyId: first.thirdPartyId },
      subject: first.subject, thirdPartyId: first.thirdPartyId, signal: new AbortController().signal });

    expect(api.submitOffline).toHaveBeenCalledTimes(2);
    expect(updates.find(value => value.id === first.id && value.status === 'REQUIRES_CORRECTION')).toMatchObject({ payload: first.payload, image: first.image,
      message: expect.stringContaining('no se reintentará automáticamente') });
    expect(queue.remove).toHaveBeenCalledWith(second.id);
    expect(summary).toMatchObject({ attempted: 2, requiresCorrection: 1, synchronized: 1 });
  });

  it('never displays or synchronizes a record returned for another subject or third party', async () => {
    vi.stubGlobal('navigator', { onLine: true });
    const own: OfflineInvoiceRecord = { id: 'own', subject: 'driver-1', thirdPartyId: 'b'.repeat(24), origin: 'QR', assignmentId: 'a'.repeat(24),
      vehicleId: 'c'.repeat(24), payload: { qrContent: 'own invoice' }, status: 'PENDING', createdAt: '2026-11-23T12:00:00Z', idempotencyKey: 'own' };
    const foreign: OfflineInvoiceRecord = { ...own, id: 'foreign', subject: 'driver-2', thirdPartyId: 'd'.repeat(24), payload: { qrContent: 'foreign invoice' }, idempotencyKey: 'foreign' };
    const updates: OfflineInvoiceRecord[] = [];
    const queue = { recoverInterrupted: vi.fn(async () => [own, foreign]), update: vi.fn(async (value: OfflineInvoiceRecord) => { updates.push(value); }), remove: vi.fn(async () => {}) } as unknown as OfflineInvoiceQueuePort;
    const api = { submitOffline: vi.fn(async () => ({ id: 'server-1', status: 'SYNCHRONIZED', resultInvoiceId: 'invoice-1' })) } as unknown as InvoiceApi;

    await synchronizeOfflineInvoices({ api, queue, scope: { kind: 'organization', companyId: null, thirdPartyId: own.thirdPartyId },
      subject: own.subject, thirdPartyId: own.thirdPartyId, signal: new AbortController().signal });

    expect(api.submitOffline).toHaveBeenCalledOnce();
    expect(queue.update).not.toHaveBeenCalledWith(expect.objectContaining({ id: 'foreign' }));
    expect(updates.every(record => record.id !== 'foreign')).toBe(true);
  });

  it('removes rejected and administrator-resolved records from the synchronization queue', async () => {
    vi.stubGlobal('navigator', { onLine: true });
    const record: OfflineInvoiceRecord = { id: 'local-rejected', subject: 'driver-1', thirdPartyId: 'b'.repeat(24), origin: 'QR', assignmentId: 'a'.repeat(24),
      vehicleId: 'c'.repeat(24), payload: { qrContent: 'invoice' }, status: 'PENDING', createdAt: '2026-11-23T12:00:00Z', idempotencyKey: 'local-rejected' };
    const queue = { recoverInterrupted: vi.fn(async () => [record]), update: vi.fn(async () => {}), remove: vi.fn(async () => {}) } as unknown as OfflineInvoiceQueuePort;
    const api = { submitOffline: vi.fn(async () => ({ id: 'server-rejected', status: 'REJECTED' })),
      offlineSubmission: vi.fn(async () => ({ id: 'server-conflict', status: 'LINKED' })) } as unknown as InvoiceApi;
    const input = { api, queue, scope: { kind: 'organization' as const, companyId: null, thirdPartyId: record.thirdPartyId }, subject: record.subject,
      thirdPartyId: record.thirdPartyId, signal: new AbortController().signal };

    await synchronizeOfflineInvoices(input);
    expect(queue.remove).toHaveBeenCalledWith(record.id);
    expect(queue.update).toHaveBeenCalledOnce();

    const conflicted = { ...record, id: 'local-conflict', status: 'CONFLICT' as const, serverSubmissionId: 'server-conflict' };
    vi.mocked(queue.recoverInterrupted).mockResolvedValueOnce([conflicted]);
    await synchronizeOfflineInvoices(input);
    expect(queue.remove).toHaveBeenCalledWith(conflicted.id);
  });

  it('keeps new conflicts intact and hydrates minimized historical conflicts without resubmitting', async () => {
    vi.stubGlobal('navigator', { onLine: true });
    const manual: OfflineInvoiceRecord = { id: 'local-conflict', subject: 'driver-1', thirdPartyId: 'b'.repeat(24), origin: 'MANUAL', assignmentId: 'a'.repeat(24),
      vehicleId: 'c'.repeat(24), payload: { invoiceNumber: 'F-2026' }, image: new Blob(['image'], { type: 'image/jpeg' }), status: 'CONFLICT',
      createdAt: '2026-11-23T12:00:00Z', idempotencyKey: 'stable-key', serverSubmissionId: 'server-conflict' };
    const oldQr = { ...manual, id: 'historical', origin: 'QR' as const, payload: {}, image: undefined, serverSubmissionId: 'server-old' };
    const updates: OfflineInvoiceRecord[] = [];
    const queue = { recoverInterrupted: vi.fn(async () => [manual, oldQr]), update: vi.fn(async (record: OfflineInvoiceRecord) => { updates.push(record); }), remove: vi.fn(async () => {}) } as unknown as OfflineInvoiceQueuePort;
    const api = { submitOffline: vi.fn(), offlineSubmission: vi.fn(async (_scope: unknown, id: string) => ({ id, status: 'CONFLICT',
      reviewFields: { invoiceNumber: 'RECOVERED-QR' }, imageAvailable: true })) } as unknown as InvoiceApi;
    await synchronizeOfflineInvoices({ api, queue, scope: { kind: 'organization', companyId: null, thirdPartyId: manual.thirdPartyId }, subject: manual.subject,
      thirdPartyId: manual.thirdPartyId, signal: new AbortController().signal });
    expect(api.submitOffline).not.toHaveBeenCalled();
    expect(queue.remove).not.toHaveBeenCalled();
    expect(updates[0]).toMatchObject({ id: manual.id, payload: manual.payload, image: manual.image });
    expect(updates[1]).toMatchObject({ id: oldQr.id, payload: { invoiceNumber: 'RECOVERED-QR' }, remoteImageAvailable: true });
  });

  it('continues the batch after a temporary error and keeps the message on the exact invoice', async () => {
    vi.stubGlobal('navigator', { onLine: true });
    const manual: OfflineInvoiceRecord = { id: 'local-manual', subject: 'driver-1', thirdPartyId: 'b'.repeat(24), origin: 'MANUAL', assignmentId: 'a'.repeat(24),
      vehicleId: 'c'.repeat(24), payload: { invoiceDate: '2026-11-20', invoiceTime: '12:00:00', invoiceNumber: 'Ttttt', issuerNit: '900111222',
        buyerDocument: '900333444', amount: '100.00', vatAmount: '0.00', otherTaxesAmount: '0.00', totalAmount: '100.00' }, image: new Blob(['img'], { type: 'image/jpeg' }),
      status: 'PENDING', createdAt: '2026-11-23T12:00:00Z', idempotencyKey: 'manual-stable-key' };
    const qr: OfflineInvoiceRecord = { ...manual, id: 'local-qr', origin: 'QR', payload: { qrContent: 'private QR payload' }, image: undefined,
      idempotencyKey: 'qr-stable-key', createdAt: '2026-11-23T12:01:00Z' };
    const updates: OfflineInvoiceRecord[] = [];
    const queue = { recoverInterrupted: vi.fn(async () => [manual, qr]), update: vi.fn(async (value: OfflineInvoiceRecord) => { updates.push(value); }),
      remove: vi.fn(async () => {}) } as unknown as OfflineInvoiceQueuePort;
    const api = { submitOffline: vi.fn()
      .mockRejectedValueOnce(new RequestError('SUBMISSION_STORAGE_UNAVAILABLE', [], { message: 'No se pudo guardar.', reference: 'diagnostic-ref', retryable: true }))
      .mockResolvedValueOnce({ id: 'server-qr', status: 'SYNCHRONIZED' }) } as unknown as InvoiceApi;

    const summary = await synchronizeOfflineInvoices({ api, queue, scope: { kind: 'organization', companyId: null, thirdPartyId: manual.thirdPartyId },
      subject: manual.subject, thirdPartyId: manual.thirdPartyId, signal: new AbortController().signal });

    expect(api.submitOffline).toHaveBeenCalledTimes(2);
    expect(vi.mocked(api.submitOffline).mock.calls.map(call => call[1].origin)).toEqual(['MANUAL', 'QR']);
    expect(vi.mocked(api.submitOffline).mock.calls.map(call => call[2])).toEqual(['manual-stable-key', 'qr-stable-key']);
    expect(updates.find(value => value.id === manual.id && value.status === 'RETRYABLE_FAILURE')?.message).toContain('diagnostic-ref');
    expect(queue.remove).toHaveBeenCalledWith(qr.id);
    expect(summary).toMatchObject({ attempted: 2, synchronized: 1, retryable: 1 });
  });

  it('stops the batch when local queue persistence itself fails', async () => {
    vi.stubGlobal('navigator', { onLine: true });
    const record: OfflineInvoiceRecord = { id: 'local-queue-failure', subject: 'driver-1', thirdPartyId: 'b'.repeat(24), origin: 'QR', assignmentId: 'a'.repeat(24),
      vehicleId: 'c'.repeat(24), payload: { qrContent: 'payload' }, status: 'PENDING', createdAt: '2026-11-23T12:00:00Z', idempotencyKey: 'stable-key' };
    const queue = { recoverInterrupted: vi.fn(async () => [record]), update: vi.fn(async () => { throw new Error('OFFLINE_STORAGE_UNAVAILABLE'); }),
      remove: vi.fn(async () => {}) } as unknown as OfflineInvoiceQueuePort;
    const api = { submitOffline: vi.fn() } as unknown as InvoiceApi;

    await expect(synchronizeOfflineInvoices({ api, queue, scope: { kind: 'organization', companyId: null, thirdPartyId: record.thirdPartyId },
      subject: record.subject, thirdPartyId: record.thirdPartyId, signal: new AbortController().signal })).rejects.toThrow('OFFLINE_STORAGE_UNAVAILABLE');
    expect(api.submitOffline).not.toHaveBeenCalled();
  });

  it('shares one in-flight batch for concurrent requests in the same context', async () => {
    vi.stubGlobal('navigator', { onLine: true });
    const record: OfflineInvoiceRecord = { id: 'local-concurrent', subject: 'driver-1', thirdPartyId: 'b'.repeat(24), origin: 'QR', assignmentId: 'a'.repeat(24),
      vehicleId: 'c'.repeat(24), payload: { qrContent: 'payload' }, status: 'PENDING', createdAt: '2026-11-23T12:00:00Z', idempotencyKey: 'stable-key' };
    const queue = { recoverInterrupted: vi.fn(async () => [record]), update: vi.fn(async () => {}), remove: vi.fn(async () => {}) } as unknown as OfflineInvoiceQueuePort;
    let complete!: (value: { id: string; status: 'SYNCHRONIZED' }) => void;
    const api = { submitOffline: vi.fn(() => new Promise<{ id: string; status: 'SYNCHRONIZED' }>(resolve => { complete = resolve; })) } as unknown as InvoiceApi;
    const input = { api, queue, scope: { kind: 'organization' as const, companyId: null, thirdPartyId: record.thirdPartyId }, subject: record.subject,
      thirdPartyId: record.thirdPartyId, signal: new AbortController().signal };

    const first = synchronizeOfflineInvoices(input);
    const second = synchronizeOfflineInvoices(input);
    await vi.waitFor(() => expect(api.submitOffline).toHaveBeenCalledOnce());
    complete({ id: 'server-id', status: 'SYNCHRONIZED' });
    await expect(Promise.all([first, second])).resolves.toMatchObject([{ attempted: 1 }, { attempted: 1 }]);
    expect(api.submitOffline).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ origin: 'QR' }), 'stable-key', expect.any(AbortSignal));
  });
});
