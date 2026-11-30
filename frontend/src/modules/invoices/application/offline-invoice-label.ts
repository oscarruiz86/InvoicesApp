import type { OfflineInvoiceRecord } from './offline-invoice-ports';

export function offlineInvoiceLabel(record: OfflineInvoiceRecord, summary?: Readonly<Record<string, string>> | null): string {
  const number = summary?.invoiceNumber?.trim() || record.payload.invoiceNumber?.trim();
  return number ? `Factura ${number}` : record.origin === 'QR' ? 'Factura QR' : 'Factura manual';
}
