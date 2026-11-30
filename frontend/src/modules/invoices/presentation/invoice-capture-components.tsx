import type { ChangeEvent } from 'react';
import { Box, Button, MenuItem, Stack, Tab, Tabs, TextField } from '@mui/material';

export type InvoiceCaptureMode = 'MANUAL' | 'QR';
export function InvoiceCaptureModeTabs({ value, onChange, label = 'Modo de captura de factura' }: {
  readonly value: InvoiceCaptureMode; readonly onChange: (value: InvoiceCaptureMode) => void; readonly label?: string;
}) {
  return <Tabs value={value} onChange={(_, next: InvoiceCaptureMode) => onChange(next)} aria-label={label}>
    <Tab value="MANUAL" label="Manual" /><Tab value="QR" label="Código QR" />
  </Tabs>;
}

export interface InvoiceAssignmentOption {
  readonly id: string; readonly vehicleId: string; readonly vehiclePlate?: string | null;
  readonly driver: { readonly name: string };
}
export function InvoiceAssignmentSelect({ assignments, value, onChange, disabled = false, label = 'Vehículo y asignación' }: {
  readonly assignments: readonly InvoiceAssignmentOption[]; readonly value: string; readonly onChange: (assignment: InvoiceAssignmentOption | undefined) => void;
  readonly disabled?: boolean; readonly label?: string;
}) {
  return <TextField select required fullWidth label={label} value={value} disabled={disabled}
    onChange={event => onChange(assignments.find(item => item.id === event.target.value))}>
    {assignments.map(item => <MenuItem key={item.id} value={item.id}>{item.vehiclePlate || item.vehicleId} · {item.driver.name}</MenuItem>)}
  </TextField>;
}

export type InvoiceManualValues = Record<'invoiceDate' | 'invoiceTime' | 'invoiceNumber' | 'issuerNit' | 'buyerDocument' | 'amount' | 'vatAmount' | 'otherTaxesAmount' | 'totalAmount', string>;
type AmountKey = 'amount' | 'vatAmount' | 'otherTaxesAmount' | 'totalAmount';
export function InvoiceManualFields({ value, disabled = false, errors = {}, onChange, onAmountChange, inputRef, labels = {} }: {
  readonly value: InvoiceManualValues; readonly disabled?: boolean; readonly errors?: Partial<Record<keyof InvoiceManualValues, string>>;
  readonly onChange: (field: keyof InvoiceManualValues, value: string) => void;
  readonly onAmountChange?: (field: AmountKey, event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => void;
  readonly inputRef?: (field: keyof InvoiceManualValues, element: HTMLInputElement | null) => void;
  readonly labels?: Partial<Record<AmountKey, string>>;
}) {
  const field = (name: keyof InvoiceManualValues, label: string, type = 'text') => <TextField key={name} required fullWidth label={label} type={type}
    inputRef={(element: HTMLInputElement | null) => inputRef?.(name, element)} error={Boolean(errors[name])} helperText={errors[name]}
    slotProps={{ htmlInput: { 'aria-label': label, ...(type === 'time' ? { step: 1 } : {}) }, ...(type === 'date' || type === 'time' ? { inputLabel: { shrink: true } } : {}) }}
    value={value[name]} disabled={disabled} onChange={event => onChange(name, event.target.value)} />;
  const amount = (name: AmountKey, label: string) => <TextField key={name} required fullWidth label={labels[name] ?? label} type="text"
    slotProps={{ htmlInput: { inputMode: 'decimal', 'aria-label': labels[name] ?? label } }} inputRef={(element: HTMLInputElement | null) => inputRef?.(name, element)}
    error={Boolean(errors[name])} helperText={errors[name]} value={value[name]} disabled={disabled}
    onChange={event => onAmountChange ? onAmountChange(name, event) : onChange(name, event.target.value)} />;
  return <Stack spacing={1.5}>
    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>{field('invoiceDate', 'Fecha de factura', 'date')}{field('invoiceTime', 'Hora de factura', 'time')}</Stack>
    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>{field('invoiceNumber', 'Número de factura')}{field('issuerNit', 'NIT del emisor')}</Stack>
    {field('buyerDocument', 'Documento del adquiriente')}
    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>{amount('amount', 'Valor de factura')}{amount('vatAmount', 'IVA')}{amount('otherTaxesAmount', 'Otros impuestos')}</Stack>
    {amount('totalAmount', 'Valor total')}
  </Stack>;
}

export function InvoiceAttachmentField({ label, optional = false, file, onChange, accept = 'image/jpeg,image/png', onRequest, disabled = false }: {
  readonly label: string; readonly optional?: boolean; readonly file?: File; readonly onChange: (file?: File) => void; readonly accept?: string; readonly onRequest?: () => void; readonly disabled?: boolean;
}) {
  return <Box sx={{ width: '100%' }}>
    <Button component={onRequest ? 'button' : 'label'} variant="outlined" fullWidth aria-required={!optional} disabled={disabled} onClick={onRequest}>{label}
      {!onRequest && <input hidden disabled={disabled} type="file" accept={accept} onChange={event => { onChange(event.target.files?.[0]); event.currentTarget.value = ''; }} />}
    </Button>
    {file && <Box component="span" sx={{ display: 'block', mt: 0.5, typography: 'caption' }}>{file.name}</Box>}
  </Box>;
}

export function InvoiceQrSummary({ fields, formatAmount = value => value }: {
  readonly fields: Readonly<Partial<Record<'invoiceDate' | 'invoiceTime' | 'invoiceNumber' | 'issuerNit' | 'buyerDocument' | 'amount' | 'vatAmount' | 'otherTaxesAmount' | 'totalAmount' | 'cufe', string>>>;
  readonly formatAmount?: (value: string) => string;
}) {
  const entries: readonly [string, string | undefined][] = [
    ['Número de factura', fields.invoiceNumber], ['Fecha de factura', fields.invoiceDate], ['Hora', fields.invoiceTime], ['NIT del emisor', fields.issuerNit],
    ['Documento del adquiriente', fields.buyerDocument], ['Valor antes de impuestos', fields.amount], ['IVA', fields.vatAmount],
    ['Otros impuestos', fields.otherTaxesAmount], ['Total', fields.totalAmount],
  ];
  return <Box component="section" aria-label="Resumen de la factura QR" sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))' }, gap: 1 }}>
    {entries.filter(([, value]) => value).map(([label, value]) => <TextField key={label} fullWidth label={label} value={label.includes('Valor') || ['IVA', 'Otros impuestos', 'Total'].includes(label) ? formatAmount(value!) : value}
      slotProps={{ input: { readOnly: true } }} />)}
  </Box>;
}
