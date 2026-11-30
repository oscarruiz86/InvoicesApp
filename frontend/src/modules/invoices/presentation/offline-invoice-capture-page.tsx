import { useEffect, useRef, useState } from 'react';
import { Alert, Box, Button, Chip, Container, Dialog, DialogActions, DialogContent, DialogTitle, Paper,
  Snackbar, Stack, Tab, Table, TableBody, TableCell, TableHead, TableRow, Tabs, Typography, useMediaQuery, useTheme } from '@mui/material';
import { DataPagination } from '@/shared/components/data-pagination';
import { DataTable, DataTableSurface } from '@/shared/components/data-table';
import { ImageViewerDialog } from '@/shared/components/image-viewer-dialog';
import { InvoiceAssignmentSelect, InvoiceAttachmentField, InvoiceManualFields, InvoiceQrSummary } from './invoice-capture-components';
import { normalizeInvoiceTime } from '../application/invoice-time';
import { offlineInvoiceLabel } from '../application/offline-invoice-label';
import type { OfflineCredentialClaims, OfflineCredentialPublicJwk, OfflineCredentialRecord, OfflineCredentialVerifier, OfflineInvoiceQueuePort, OfflineInvoiceRecord } from '../application/offline-invoice-ports';
import type { QrCameraSession, QrDecoder } from '../application/qr-decoder';
import { parseInvoiceQr } from '@shared/invoice-qr';

type Assignment = OfflineCredentialRecord['assignments'][number];
const labels: Record<OfflineInvoiceRecord['status'], string> = {
  PENDING: 'Pendiente de envío', SENDING: 'Enviando', RETRYABLE_FAILURE: 'Error temporal; se reintentará', REQUIRES_CORRECTION: 'Requiere corrección',
  CONFLICT: 'En conflicto; lo revisa el administrador tercero', SYNCHRONIZED: 'Sincronizada', LINKED: 'Vinculada a una factura existente', REJECTED: 'Rechazada',
};
const tagLabels: Record<OfflineInvoiceRecord['status'], string> = {
  PENDING: 'Pendiente', SENDING: 'Enviando', RETRYABLE_FAILURE: 'Error temporal', REQUIRES_CORRECTION: 'Requiere corrección', CONFLICT: 'En conflicto',
  SYNCHRONIZED: 'Sincronizada', LINKED: 'Vinculada', REJECTED: 'Rechazada',
};
function tagColor(status: OfflineInvoiceRecord['status']) {
  if (status === 'CONFLICT' || status === 'REQUIRES_CORRECTION') return 'warning';
  if (status === 'RETRYABLE_FAILURE' || status === 'REJECTED') return 'error';
  if (status === 'SYNCHRONIZED' || status === 'LINKED') return 'success';
  if (status === 'SENDING') return 'info';
  return 'default';
}
const initial = { assignmentId: '', invoiceDate: '', invoiceTime: '', invoiceNumber: '', issuerNit: '', buyerDocument: '', amount: '', vatAmount: '0', otherTaxesAmount: '0', totalAmount: '' };
type InvoicePreview = Pick<ReturnType<typeof parseInvoiceQr>, 'invoiceDate' | 'invoiceTime' | 'invoiceNumber' | 'issuerNit' | 'buyerDocument' | 'amount' | 'vatAmount' | 'otherTaxesAmount' | 'totalAmount'>;

function recordPreview(record: OfflineInvoiceRecord): Partial<InvoicePreview> | null {
  if (record.origin === 'QR') {
    try { return parseInvoiceQr(record.payload.qrContent ?? ''); }
    catch { return Object.keys(record.payload).some(key => key !== 'qrContent') ? record.payload : null; }
  }
  return { invoiceDate: record.payload.invoiceDate, invoiceTime: record.payload.invoiceTime, invoiceNumber: record.payload.invoiceNumber,
    issuerNit: record.payload.issuerNit, buyerDocument: record.payload.buyerDocument, amount: record.payload.amount,
    vatAmount: record.payload.vatAmount, otherTaxesAmount: record.payload.otherTaxesAmount, totalAmount: record.payload.totalAmount };
}

function formatMoney(value?: string) {
  if (!value) return '—';
  const amount = Number(value);
  return Number.isFinite(amount) ? new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP' }).format(amount) : value;
}

function formatAmountInput(value: string): string {
  const cleaned = value.replace(/[^\d,]/g, ''), comma = cleaned.indexOf(',');
  const integer = (comma < 0 ? cleaned : cleaned.slice(0, comma)).slice(0, 14);
  const fraction = comma < 0 ? '' : cleaned.slice(comma + 1).replace(/,/g, '').slice(0, 2);
  return `${integer.replace(/\B(?=(\d{3})+(?!\d))/g, '.')}${comma < 0 ? '' : `,${fraction}`}`;
}

function canonicalAmount(value: string): string {
  if (value.includes(',')) return value.replace(/\./g, '').replace(',', '.');
  if (/^\d{1,14}\.\d{1,2}$/.test(value)) return value;
  return value.replace(/\./g, '');
}

export function OfflineInvoiceCapturePage({ ticket, claims, publicJwks, loadDecoder, offlineQueue, verifyCredential }: { readonly ticket: OfflineCredentialRecord; readonly claims: OfflineCredentialClaims;
  readonly publicJwks: readonly OfflineCredentialPublicJwk[]; readonly loadDecoder: () => Promise<QrDecoder>;
  readonly offlineQueue: OfflineInvoiceQueuePort; readonly verifyCredential: OfflineCredentialVerifier }) {
  const [section, setSection] = useState<'capture' | 'pending'>('capture');
  const [form, setForm] = useState(initial), [image, setImage] = useState<File | undefined>(), [qrImage, setQrImage] = useState<File | undefined>();
  const [qrContent, setQrContent] = useState(''), [qrPreview, setQrPreview] = useState<InvoicePreview | null>(null), [qrNotice, setQrNotice] = useState<string | null>(null);
  const [qrDialogOpen, setQrDialogOpen] = useState(false), [imageSourceOpen, setImageSourceOpen] = useState(false);
  const [imageTarget, setImageTarget] = useState<'manual' | 'qr'>('manual');
  const [camera, setCamera] = useState(false), [torchAvailable, setTorchAvailable] = useState(false), [torchEnabled, setTorchEnabled] = useState(false);
  const [saving, setSaving] = useState(false), [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null), [records, setRecords] = useState<OfflineInvoiceRecord[]>([]);
  const [recordsPage, setRecordsPage] = useState(1), [recordsPageSize, setRecordsPageSize] = useState(10);
  const [selectedRecord, setSelectedRecord] = useState<OfflineInvoiceRecord | null>(null);
  const [selectedImageUrl, setSelectedImageUrl] = useState<string | null>(null), [selectedImageOpen, setSelectedImageOpen] = useState(false);
  const [correctingRecordId, setCorrectingRecordId] = useState<string | null>(null);
  useEffect(() => () => { if (selectedImageUrl) URL.revokeObjectURL(selectedImageUrl); }, [selectedImageUrl]);
  const [videoElement, setVideoElement] = useState<HTMLVideoElement | null>(null);
  const qrFileInput = useRef<HTMLInputElement | null>(null), manualFileInput = useRef<HTMLInputElement | null>(null);
  const cameraImageInput = useRef<HTMLInputElement | null>(null);
  const cameraSession = useRef<QrCameraSession | null>(null);
  const theme = useTheme();
  const mobile = useMediaQuery(theme.breakpoints.down('sm'));
  const coarsePointer = useMediaQuery('(pointer: coarse)');
  const canSelectImageSource = mobile && coarsePointer;
  const assignment: Assignment | undefined = ticket.assignments.find(value => value.id === form.assignmentId);
  const pendingRecords = records.filter(record => !['SYNCHRONIZED', 'LINKED', 'REJECTED'].includes(record.status));
  const localRejectedRecords = records.filter(record => record.status === 'REJECTED' && !record.serverSubmissionId);
  const visibleRecords = pendingRecords.slice((recordsPage - 1) * recordsPageSize, recordsPage * recordsPageSize);

  useEffect(() => { const lastPage = Math.max(1, Math.ceil(pendingRecords.length / recordsPageSize)); if (recordsPage > lastPage) setRecordsPage(lastPage); }, [pendingRecords.length, recordsPage, recordsPageSize]);
  useEffect(() => { if (pendingRecords.length === 0) setSection('capture'); }, [pendingRecords.length]);

  useEffect(() => {
    let active = true;
    const refresh = () => { void offlineQueue.list(ticket.subject, ticket.thirdPartyId).then(value => { if (active) setRecords(value); }).catch(() => { if (active) setRecords([]); }); };
    const unsubscribe = offlineQueue.subscribe(refresh); refresh();
    return () => { active = false; unsubscribe(); cameraSession.current?.destroy(); cameraSession.current = null; };
  }, [offlineQueue, ticket.subject, ticket.thirdPartyId]);

  useEffect(() => {
    if (!camera || !videoElement) return;
    const element = videoElement, controller = new AbortController();
    void loadDecoder().then(adapter => adapter.openCamera(element, content => {
      if (controller.signal.aborted) return;
      setQrContent(content); inspectQr(content); setCamera(false); setQrDialogOpen(true); cameraSession.current?.stop(); setTorchAvailable(false); setTorchEnabled(false);
    }, () => { if (!controller.signal.aborted) { setError('No se pudo leer el QR con la cámara. Prueba con una imagen.'); setCamera(false); setQrDialogOpen(true); } }))
      .then(session => { if (controller.signal.aborted) session.destroy(); else { cameraSession.current = session; setTorchAvailable(session.supportsTorch?.() ?? false); setTorchEnabled(false); } })
      .catch(() => { if (!controller.signal.aborted) { setError('La cámara no está disponible sin conexión. Puedes seleccionar una imagen JPEG o PNG.'); setCamera(false); setQrDialogOpen(true); } });
    return () => { controller.abort(); cameraSession.current?.destroy(); cameraSession.current = null; };
  }, [camera, loadDecoder, videoElement]);

  function inspectQr(content: string) {
    try {
      const { canonicalContent: _canonicalContent, metadata: _metadata, invoiceAtUtc: _invoiceAtUtc, ...preview } = parseInvoiceQr(content);
      void _canonicalContent; void _metadata; void _invoiceAtUtc;
      setQrPreview(preview); setQrNotice('Datos extraídos como vista previa; la captura no confirma autenticidad fiscal. El servidor volverá a validar el QR al sincronizar.');
    } catch {
      setQrPreview(null); setQrNotice('El contenido se conservará sin validar localmente; la captura no confirma autenticidad fiscal y el servidor lo revisará al sincronizar.');
    }
  }
  async function decodeImage(file?: File) {
    if (!file) return;
    setError(null);
    try {
      if (!['image/jpeg', 'image/png'].includes(file.type) || file.size > 5 * 1024 * 1024) throw new Error();
      const content = await (await loadDecoder()).decodeImage(file, new AbortController().signal);
      setQrContent(content); inspectQr(content); setQrDialogOpen(true);
    } catch { setError('No se pudo leer el QR. Selecciona una imagen JPEG o PNG válida.'); }
  }
  async function save(origin: 'MANUAL' | 'QR' = 'MANUAL') {
    if (saving || !assignment || !claims.assignmentIds.includes(assignment.id)) return;
    setError(null); setNotice(null);
    if (origin === 'MANUAL') {
      if (!form.invoiceDate || !form.invoiceTime || !form.invoiceNumber.trim() || !/^\d{1,20}$/.test(form.issuerNit) || !form.buyerDocument.trim()
        || !form.amount || !form.totalAmount || !image || image.size > 5 * 1024 * 1024 || !['image/jpeg', 'image/png'].includes(image.type)) {
        setError('Completa los datos obligatorios y adjunta una imagen JPEG o PNG de hasta 5 MiB.'); return;
      }
    } else if (!qrContent.trim()) { setError('Escanea o selecciona una imagen con un código QR.'); return; }
    setSaving(true);
    try {
      const verified = await verifyCredential(ticket, publicJwks);
      if (!verified || !verified.assignmentIds.includes(assignment.id)) throw new Error('OFFLINE_CREDENTIAL_EXPIRED');
      const payload: Record<string, string> = origin === 'QR' ? { qrContent } : {
        invoiceDate: form.invoiceDate, invoiceTime: normalizeInvoiceTime(form.invoiceTime), invoiceNumber: form.invoiceNumber.trim(), issuerNit: form.issuerNit,
        buyerDocument: form.buyerDocument.trim(), amount: canonicalAmount(form.amount), vatAmount: canonicalAmount(form.vatAmount || '0'),
        otherTaxesAmount: canonicalAmount(form.otherTaxesAmount || '0'), totalAmount: canonicalAmount(form.totalAmount),
      };
      const attachedImage = origin === 'QR' ? qrImage : image;
      await offlineQueue.save({ subject: ticket.subject, thirdPartyId: ticket.thirdPartyId, origin,
        assignmentId: assignment.id, vehicleId: assignment.vehicleId, payload, ...(attachedImage ? { image: attachedImage } : {}) });
      if (correctingRecordId) { await offlineQueue.remove(correctingRecordId); setCorrectingRecordId(null); }
      if (origin === 'MANUAL') { setForm(initial); setImage(undefined); setNotice('Guardado localmente. Aún no está registrado en el servidor.'); }
      else { setQrDialogOpen(false); setQrImage(undefined); setQrContent(''); setQrPreview(null); setQrNotice(null); setNotice('Lectura QR guardada en este dispositivo. Aún no está registrada en el servidor.'); }
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === 'QuotaExceededError') setError('No hay espacio suficiente en el dispositivo. Libera espacio y vuelve a guardar; este registro no se sincronizó.');
      else if (cause instanceof Error && cause.message === 'OFFLINE_STORAGE_UNAVAILABLE') setError('El almacenamiento local no está disponible. No se guardó el registro; conéctate antes de volver a intentarlo.');
      else setError('La credencial venció o no pudo validarse. Conéctate e inicia sesión para renovar el acceso.');
    }
    finally { setSaving(false); }
  }

  function closeCamera() {
    cameraSession.current?.destroy(); cameraSession.current = null;
    setCamera(false); setTorchAvailable(false); setTorchEnabled(false);
  }

  function openQrCapture() {
    setError(null); setQrContent(''); setQrPreview(null); setQrNotice(null); setQrImage(undefined); setQrDialogOpen(true);
  }

  function closeQrCapture() {
    closeCamera(); setQrDialogOpen(false); setQrContent(''); setQrPreview(null); setQrNotice(null); setQrImage(undefined); setError(null);
  }

  function returnToManual() { closeQrCapture(); }

  function chooseInvoiceImage(file?: File) {
    if (imageTarget === 'manual') setImage(file); else setQrImage(file);
  }

  function requestInvoiceImage(target: 'manual' | 'qr') {
    setImageTarget(target);
    if (canSelectImageSource) setImageSourceOpen(true);
    else if (target === 'manual') manualFileInput.current?.click();
    else qrFileInput.current?.click();
  }

  function startCamera() { setQrDialogOpen(false); setError(null); setCamera(true); }

  async function toggleTorch() {
    const enabled = !torchEnabled;
    if (!cameraSession.current?.setTorch || !(await cameraSession.current.setTorch(enabled))) {
      setError('No se pudo cambiar la linterna. Comprueba que la cámara permita controlar el flash.'); return;
    }
    setTorchEnabled(enabled);
  }

  const compactAlertSx = { alignItems: 'center', py: 0.5, px: 1,
    '& .MuiAlert-icon': { py: 0, mr: 1, fontSize: '1.15rem' },
    '& .MuiAlert-message': { py: 0, fontSize: '0.82rem', lineHeight: 1.35 } };
  return <Container maxWidth="md" sx={{ py: { xs: 1.5, sm: 3 } }}>
    <Stack spacing={{ xs: 1.25, sm: 2 }}>
      <Typography variant="h4" component="h1" sx={{ fontSize: { xs: '1.55rem', sm: '2.125rem' }, lineHeight: 1.2 }}>Captura offline de facturas</Typography>
      <Alert severity="warning" sx={compactAlertSx}>Sin conexión: las facturas se guardan en este dispositivo y se sincronizan al recuperar conexión.</Alert>
      <Alert severity="info" sx={compactAlertSx}>Acceso hasta {new Date(ticket.expiresAt).toLocaleString('es-CO')}. Solo permite capturar con las asignaciones incluidas.</Alert>
      {error && <Alert severity="error" role="alert" sx={compactAlertSx}>{error}</Alert>}
      <Tabs value={section} onChange={(_, value: 'capture' | 'pending') => {
        setSection(value);
        if (value === 'pending') closeQrCapture();
      }} aria-label="Secciones de captura offline">
        <Tab value="capture" label="Captura" />
        {pendingRecords.length > 0 && <Tab value="pending" label={`Pendientes (${pendingRecords.length})`} />}
      </Tabs>
      {section === 'capture' && <>
      <InvoiceAssignmentSelect assignments={ticket.assignments} value={form.assignmentId} onChange={assignment => setForm(value => ({ ...value, assignmentId: assignment?.id ?? '' }))}
        label="Vehículo y asignación" />
      <InvoiceManualFields value={form} onChange={(key, value) => setForm(current => ({ ...current, [key]: value }))}
        onAmountChange={(key, event) => setForm(current => ({ ...current, [key]: formatAmountInput(event.target.value) }))}
        labels={{ amount: 'Valor de factura', totalAmount: 'Valor total' }} />
      <InvoiceAttachmentField label="Adjuntar imagen *" file={image} disabled={saving} onChange={setImage} onRequest={() => requestInvoiceImage('manual')} />
      {!image && <Typography role="alert" color="error" variant="body2">Adjunta la imagen de la factura para poder registrarla.</Typography>}
      <input ref={manualFileInput} hidden type="file" accept="image/jpeg,image/png" aria-label="Imagen de factura obligatoria"
        onChange={event => { chooseInvoiceImage(event.target.files?.[0]); event.currentTarget.value = ''; }} />
      <input ref={cameraImageInput} hidden type="file" accept="image/jpeg,image/png" capture="environment" aria-label="Tomar foto de factura"
        onChange={event => { chooseInvoiceImage(event.target.files?.[0]); event.currentTarget.value = ''; }} />
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
        <Button variant="outlined" disabled={saving} onClick={openQrCapture}>Registrar desde QR</Button>
        <Button variant="contained" disabled={saving || !assignment} onClick={() => void save('MANUAL')}>{saving ? 'Guardando…' : 'Guardar en este dispositivo'}</Button>
      </Stack>
      </>}
      <Dialog open={qrDialogOpen} onClose={closeQrCapture} fullWidth maxWidth="xs" aria-labelledby="offline-qr-title">
        <DialogTitle id="offline-qr-title">Registrar factura desde QR</DialogTitle>
        <DialogContent dividers>
          {!qrContent ? <Stack spacing={1.5} sx={{ pt: 1 }}>
            <Typography>Si la cámara no está disponible, selecciona una imagen. La lectura solo acepta imágenes JPEG o PNG de hasta 5 MiB y 20 megapíxeles.</Typography>
            <Button variant="contained" onClick={startCamera}>Abrir cámara</Button>
            <Button variant="outlined" component="label">Leer imagen local<input hidden type="file" accept="image/jpeg,image/png" aria-label="Imagen con código QR"
              onChange={event => { void decodeImage(event.target.files?.[0]); event.currentTarget.value = ''; }} /></Button>
            <Button variant="outlined" onClick={returnToManual}>Volver al registro manual</Button>
          </Stack> : <Stack spacing={1.5} sx={{ pt: 1 }}>
            <Typography variant="h6">Revisa los datos leídos</Typography>
            {qrNotice && <Alert severity={qrPreview ? 'info' : 'warning'}>{qrNotice}</Alert>}
            <InvoiceAssignmentSelect assignments={ticket.assignments} value={form.assignmentId}
              onChange={selected => setForm(current => ({ ...current, assignmentId: selected?.id ?? '' }))} label="Vehículo y asignación" />
            {qrPreview ? <InvoiceQrSummary fields={qrPreview} formatAmount={formatMoney} />
              : <Alert severity="warning">El código no pudo interpretarse localmente; el servidor lo revisará al sincronizar.</Alert>}
            <InvoiceAttachmentField label="Adjuntar imagen aparte (opcional)" optional file={qrImage} disabled={saving} onChange={setQrImage} onRequest={() => requestInvoiceImage('qr')} />
            <input ref={qrFileInput} hidden type="file" accept="image/jpeg,image/png" aria-label="Adjunto opcional de la factura"
              onChange={event => { chooseInvoiceImage(event.target.files?.[0]); event.currentTarget.value = ''; }} />
            <Button variant="text" disabled={saving} onClick={() => { setQrContent(''); setQrPreview(null); setQrNotice(null); setQrImage(undefined); }}>
              Descartar lectura y escanear otra
            </Button>
            <Button variant="text" disabled={saving} onClick={returnToManual}>Volver al registro manual</Button>
          </Stack>}
        </DialogContent>
        <DialogActions sx={{ flexDirection: { xs: 'column', sm: 'row' }, alignItems: 'stretch', '& > :not(style)': { width: { xs: '100%', sm: 'auto' }, ml: { xs: '0 !important', sm: undefined } } }}>
          <Button onClick={closeQrCapture} disabled={saving}>Cancelar</Button>
          {qrContent && <Button variant="contained" onClick={() => void save('QR')} disabled={saving || !assignment}>
            {saving ? 'Guardando…' : 'Guardar QR en este dispositivo'}
          </Button>}
        </DialogActions>
      </Dialog>
      <Dialog open={camera} onClose={() => { closeCamera(); setQrDialogOpen(true); }} fullScreen={mobile} fullWidth maxWidth="md" aria-labelledby="offline-qr-camera-title"
        slotProps={{ paper: { sx: mobile ? { height: '100dvh', maxHeight: '100dvh', display: 'flex', flexDirection: 'column' } : undefined } }}>
        <DialogTitle id="offline-qr-camera-title">Registrar factura desde QR</DialogTitle>
        <DialogContent dividers sx={mobile ? { flex: '1 1 auto', minHeight: 0, display: 'flex', flexDirection: 'column', p: 0, bgcolor: 'common.black' } : undefined}>
          <Box sx={mobile ? { position: 'relative', flex: '1 1 auto', minHeight: 0, bgcolor: 'common.black', overflow: 'hidden' }
            : { position: 'relative', height: 'min(60vh, 520px)', minHeight: 280, bgcolor: 'common.black', borderRadius: 1, overflow: 'hidden' }}>
            <Box component="video" ref={setVideoElement} autoPlay playsInline muted aria-label="Cámara para escanear factura"
              sx={{ position: mobile ? 'absolute' : 'relative', inset: mobile ? 0 : undefined, width: '100%', height: '100%', maxHeight: mobile ? undefined : 520, objectFit: 'contain' }} />
            {mobile && <Box sx={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' }}>
              <Box data-testid="qr-scan-frame" sx={{ width: 'min(66vw, 60dvh, 320px)', aspectRatio: '1', border: '3px solid', borderColor: 'warning.main', borderRadius: 2, boxShadow: '0 0 0 9999px rgba(0,0,0,.2)' }} />
            </Box>}
            <Typography role="status" sx={{ position: 'absolute', top: 2, left: 2, right: 2, boxSizing: 'border-box', maxWidth: '100%',
              display: 'flex', justifyContent: 'center', textAlign: 'center', whiteSpace: 'normal', overflowWrap: 'anywhere',
              px: 1.5, py: 1, fontSize: 'clamp(.9rem, 4.5vw, 1.15rem)', lineHeight: 1.3, color: 'common.white', bgcolor: 'rgba(0,0,0,.62)' }}>
              Encuadra el código QR dentro del marco.
            </Typography>
            {mobile && <Stack spacing={1} sx={{ position: 'absolute', bottom: 'calc(16px + env(safe-area-inset-bottom))', left: 2, right: 2 }}>
              {torchAvailable && <Button fullWidth variant="contained" aria-pressed={torchEnabled} onClick={() => void toggleTorch()}>{torchEnabled ? 'Apagar linterna' : 'Encender linterna'}</Button>}
              <Button fullWidth variant="contained" onClick={() => { closeCamera(); setQrDialogOpen(true); }}>Detener cámara</Button>
              <Button fullWidth variant="contained" onClick={returnToManual}>Volver al registro manual</Button>
            </Stack>}
          </Box>
        </DialogContent>
        {!mobile && <DialogActions>
          {torchAvailable && <Button variant="outlined" aria-pressed={torchEnabled} onClick={() => void toggleTorch()}>{torchEnabled ? 'Apagar linterna' : 'Encender linterna'}</Button>}
          <Button onClick={() => { closeCamera(); setQrDialogOpen(true); }}>Detener cámara</Button>
          <Button onClick={returnToManual}>Volver al registro manual</Button>
        </DialogActions>}
      </Dialog>
      <Snackbar open={Boolean(notice)} autoHideDuration={5000} onClose={() => setNotice(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
        sx={{ bottom: 'calc(24px + env(safe-area-inset-bottom))', '& .MuiAlert-root': { width: '100%' } }}>
        <Alert severity="success" role="status" sx={compactAlertSx}>{notice}</Alert>
      </Snackbar>
      <Dialog open={imageSourceOpen} onClose={() => setImageSourceOpen(false)} fullWidth maxWidth="xs" aria-labelledby="offline-image-source-title">
        <DialogTitle id="offline-image-source-title">Adjuntar imagen de factura</DialogTitle>
        <DialogContent><Typography>¿Cómo quieres agregar la imagen?</Typography></DialogContent>
        <DialogActions sx={{ flexDirection: { xs: 'column', sm: 'row' }, alignItems: 'stretch', '& > :not(style)': { width: { xs: '100%', sm: 'auto' }, ml: { xs: '0 !important', sm: undefined } } }}>
          <Button sx={{ width: { xs: '100%', sm: 'auto' } }} variant="outlined" onClick={() => { setImageSourceOpen(false); cameraImageInput.current?.click(); }}>Tomar foto</Button>
          <Button sx={{ width: { xs: '100%', sm: 'auto' } }} variant="outlined" onClick={() => { setImageSourceOpen(false); (imageTarget === 'manual' ? manualFileInput.current : qrFileInput.current)?.click(); }}>Seleccionar archivo</Button>
          <Button sx={{ width: { xs: '100%', sm: 'auto' } }} onClick={() => setImageSourceOpen(false)}>Cancelar</Button>
        </DialogActions>
      </Dialog>
      {section === 'pending' && <Stack spacing={1.5}>
      <Typography variant="h6">Pendientes de sincronización ({pendingRecords.length})</Typography>
      <DataTable>
        <DataTableSurface sx={{ display: { xs: 'none', md: 'block' } }}><Table size="small" aria-label="Facturas pendientes de sincronización" sx={{
          width: '100%', tableLayout: 'fixed', '& .MuiTableCell-root': { minWidth: 0, overflowWrap: 'anywhere' },
          '& th:last-of-type, & td:last-of-type': { width: 110 },
        }}>
          <TableHead><TableRow><TableCell>Factura</TableCell><TableCell>Asignación</TableCell><TableCell>Capturada</TableCell><TableCell>Estado</TableCell><TableCell>Datos</TableCell></TableRow></TableHead>
          <TableBody>{visibleRecords.map(record => {
            const summary = recordPreview(record), recordAssignment = ticket.assignments.find(value => value.id === record.assignmentId);
            return <TableRow key={record.id} hover>
              <TableCell>{offlineInvoiceLabel(record, summary)}</TableCell>
              <TableCell>{recordAssignment ? recordAssignment.vehiclePlate || 'Vehículo sin placa' : 'Asignación guardada'}</TableCell>
              <TableCell>{new Date(record.createdAt).toLocaleString('es-CO')}</TableCell>
              <TableCell><Chip size="small" color={tagColor(record.status)} label={tagLabels[record.status]} /></TableCell>
              <TableCell><Button size="small" onClick={() => setSelectedRecord(record)}>Ver datos</Button></TableCell>
            </TableRow>;
          })}</TableBody>
        </Table></DataTableSurface>
        <Stack spacing={1} sx={{ display: { xs: 'flex', md: 'none' } }} aria-label="Facturas pendientes de sincronización">
          {visibleRecords.map(record => {
            const summary = recordPreview(record), recordAssignment = ticket.assignments.find(value => value.id === record.assignmentId);
            return <Paper key={`mobile-${record.id}`} variant="outlined" sx={{ p: 1.25 }}>
              <Stack spacing={0.75}><Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between', alignItems: 'center', minWidth: 0 }}>
                <Typography sx={{ minWidth: 0, fontWeight: 700, overflowWrap: 'anywhere' }}>{offlineInvoiceLabel(record, summary)}</Typography>
                <Chip size="small" color={tagColor(record.status)} label={tagLabels[record.status]} />
              </Stack>
              <Typography variant="body2">{recordAssignment ? recordAssignment.vehiclePlate || 'Vehículo sin placa' : 'Asignación guardada'} · {new Date(record.createdAt).toLocaleString('es-CO')}</Typography>
              <Button size="small" sx={{ alignSelf: 'flex-start' }} onClick={() => setSelectedRecord(record)}>Ver datos</Button></Stack>
            </Paper>;
          })}
        </Stack>
        <DataPagination page={recordsPage} pageSize={recordsPageSize} total={pendingRecords.length} label="Páginas de facturas pendientes"
          onPageChange={setRecordsPage} onPageSizeChange={value => { setRecordsPageSize(value); setRecordsPage(1); }} />
      </DataTable>
      </Stack>}
      {localRejectedRecords.length > 0 && <Paper variant="outlined" sx={{ p: 1.5 }}><Stack spacing={1}>
        <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>Rechazos locales · solo este dispositivo</Typography>
        {localRejectedRecords.map(record => <Alert key={record.id} severity="error">{record.origin === 'QR' ? 'Factura QR' : `Factura ${record.payload.invoiceNumber ?? ''}`} · {record.message ?? 'Rechazada localmente; no fue recibida por el servidor.'}</Alert>)}
      </Stack></Paper>}
      <Dialog open={Boolean(selectedRecord)} onClose={() => setSelectedRecord(null)} fullWidth maxWidth="md">
        <DialogTitle>Datos de la captura offline</DialogTitle><DialogContent dividers><Stack spacing={1.25} sx={{ pt: 1 }}>
          {selectedRecord && (() => {
            const summary = recordPreview(selectedRecord);
            return <>
              <Typography variant="body2" color="text.secondary">{labels[selectedRecord.status]} · {new Date(selectedRecord.createdAt).toLocaleString('es-CO')}</Typography>
              {summary ? <InvoiceQrSummary fields={summary} formatAmount={formatMoney} /> : <Alert severity="warning">No fue posible extraer una vista previa; el servidor validará el contenido QR original al sincronizar.</Alert>}
              {selectedRecord.message && <Alert severity={selectedRecord.status === 'REQUIRES_CORRECTION' ? 'warning' : selectedRecord.status === 'REJECTED' ? 'error' : 'info'}>{selectedRecord.message}</Alert>}
              {selectedRecord.image && <Button size="small" sx={{ alignSelf: 'flex-start' }} onClick={() => { setSelectedImageUrl(URL.createObjectURL(selectedRecord.image!)); setSelectedImageOpen(true); }}>Ver imagen adjunta</Button>}
              {selectedRecord.status === 'REQUIRES_CORRECTION' && <Button size="small" sx={{ alignSelf: 'flex-start' }} onClick={() => {
                setCorrectingRecordId(selectedRecord.id); setForm({ ...initial, assignmentId: selectedRecord.assignmentId,
                  invoiceDate: selectedRecord.payload.invoiceDate ?? '', invoiceTime: selectedRecord.payload.invoiceTime ?? '', invoiceNumber: selectedRecord.payload.invoiceNumber ?? '',
                  issuerNit: selectedRecord.payload.issuerNit ?? '', buyerDocument: selectedRecord.payload.buyerDocument ?? '', amount: selectedRecord.payload.amount ?? '',
                  vatAmount: selectedRecord.payload.vatAmount ?? '0', otherTaxesAmount: selectedRecord.payload.otherTaxesAmount ?? '0', totalAmount: selectedRecord.payload.totalAmount ?? '' });
                const recordImage = selectedRecord.image ? new File([selectedRecord.image], `invoice-${selectedRecord.id}.${selectedRecord.image.type === 'image/png' ? 'png' : 'jpg'}`, { type: selectedRecord.image.type }) : undefined;
                setImage(selectedRecord.origin === 'MANUAL' ? recordImage : undefined); setQrImage(selectedRecord.origin === 'QR' ? recordImage : undefined);
                setQrContent(selectedRecord.payload.qrContent ?? ''); inspectQr(selectedRecord.payload.qrContent ?? '');
                setQrDialogOpen(selectedRecord.origin === 'QR'); setNotice(null); setError(null); setSelectedRecord(null);
              }}>Corregir con una nueva identidad</Button>}
            </>;
          })()}
        </Stack></DialogContent><DialogActions><Button onClick={() => setSelectedRecord(null)}>Cerrar</Button></DialogActions>
      </Dialog>
      <ImageViewerDialog open={selectedImageOpen} title="Imagen de la captura offline" src={selectedImageUrl} alt="Imagen adjunta a la factura offline"
        onClose={() => setSelectedImageOpen(false)} />
    </Stack>
  </Container>;
}
