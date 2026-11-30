import { describe, expect, it } from 'vitest';
import { offlineInvoiceLabel } from '@/modules/invoices/application/offline-invoice-label';
import type { OfflineInvoiceRecord } from '@/modules/invoices/application/offline-invoice-ports';

const record: OfflineInvoiceRecord = { id: 'local', subject: 'driver', thirdPartyId: 'third-party', origin: 'QR', assignmentId: 'assignment', vehicleId: 'vehicle',
  payload: { qrContent: 'private QR text' }, status: 'CONFLICT', createdAt: '2026-11-29T12:00:00.000Z', idempotencyKey: 'key' };

describe('offline invoice labels', () => {
  it('uses the interpreted invoice number when available', () => {
    expect(offlineInvoiceLabel(record, { invoiceNumber: 'QR-42' })).toBe('Factura QR-42');
  });

  it('uses recovered invoice fields for a previously minimized QR', () => {
    expect(offlineInvoiceLabel({ ...record, payload: { invoiceNumber: 'RECOVERED-9' } })).toBe('Factura RECOVERED-9');
  });

  it('falls back to a safe origin label without displaying raw QR text', () => {
    expect(offlineInvoiceLabel(record)).toBe('Factura QR');
    expect(offlineInvoiceLabel({ ...record, origin: 'MANUAL', payload: {} })).toBe('Factura manual');
  });
});
