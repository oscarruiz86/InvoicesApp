import { useCallback, useEffect, useRef, useState } from 'react';
import { useStore } from 'zustand';
import { Alert, Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Stack, TextField, Typography, useMediaQuery, useTheme } from '@mui/material';
import type { ContextStore } from '@/modules/organization-context/presentation/context-store';
import type { AssignmentApi } from '@/modules/fleet/application/fleet-api';
import type { InvoiceApi, InvoiceQrPreview } from '../application/invoice-api';
import type { QrCameraSession, QrDecoderLoader } from '../application/qr-decoder';
import { RequestError } from '@/shared/application/request-error';
import { ApplicationError } from '@/shared/application/application-error';
import { InvoiceQrError, parseInvoiceQr } from '@shared/invoice-qr';
import type { OfflineCredentialPublicJwk, OfflineCredentialVerifier, OfflineInvoiceQueuePort } from '../application/offline-invoice-ports';

type Assignment = Awaited<ReturnType<AssignmentApi['listAssignments']>>['items'][number];
function message(error: unknown): string {
  if (error instanceof InvoiceQrError) return ({ QR_INCOMPLETE: 'El QR no incluye todos los campos obligatorios. Escanea otro código; no puedes completar campos manualmente. ',
    QR_INVALID: 'El QR tiene datos inválidos. Comprueba la factura y vuelve a intentarlo.', QR_UNSUPPORTED: 'Este formato QR no está soportado. Puedes intentar otra lectura o registrar la factura manualmente.' } as const)[error.code];
  if (error instanceof RequestError) {
    if (error.businessCode === 'INVALID_REQUEST' && error.fields.includes('invoiceTime')) return 'La hora de factura debe tener el formato HH:mm:ss.';
    if (error.businessCode === 'INVALID_REQUEST' && error.fields.includes('qrContent')) return 'El contenido del código QR no tiene un formato válido. Escanea otro código.';
    return ({ QR_INCOMPLETE: 'El QR no incluye todos los campos obligatorios. Escanea otro código; no puedes completar campos manualmente. ',
    QR_INVALID: 'El QR tiene datos inválidos. Comprueba la factura y vuelve a intentarlo.', QR_UNSUPPORTED: 'Este formato QR no está soportado. Puedes intentar otra lectura o registrar la factura manualmente.',
    INVOICE_DUPLICATE: 'Ya existe una factura con ese NIT y número.', IDEMPOTENCY_CONFLICT: 'La solicitud cambió durante el reintento. Revisa el contexto antes de continuar.',
    ASSIGNMENT_NOT_ELIGIBLE: 'La asignación dejó de estar disponible. Actualiza la lista y vuelve a seleccionar.', IMAGE_TOO_LARGE: 'El adjunto supera el máximo de 5 MiB.',
    IMAGE_TYPE_UNSUPPORTED: 'El adjunto debe ser JPEG o PNG.', IMAGE_INVALID: 'El adjunto no es una imagen válida.' } as Record<string, string>)[error.businessCode]
      ?? 'No se pudo completar la operación. Inténtalo de nuevo.';
  }
  if (error instanceof Error && error.message === 'QR_IMAGE_UNSUPPORTED') return 'Selecciona una imagen JPEG o PNG de hasta 5 MiB.';
  if (error instanceof Error && error.message === 'QR_IMAGE_TOO_LARGE') return 'La imagen supera el límite de 20 megapíxeles.';
  if (error instanceof Error && error.message === 'QR_IMAGE_INVALID') return 'El archivo seleccionado no es una imagen válida.';
  if (error instanceof Error && error.message === 'QR_NOT_FOUND') return 'No encontramos un QR legible en la imagen. Prueba otra imagen.';
  if (error instanceof DOMException && ['NotAllowedError', 'SecurityError'].includes(error.name)) return 'El navegador no concedió acceso a la cámara. Revisa el permiso y usa HTTPS o selecciona una imagen.';
  if (error instanceof DOMException && error.name === 'NotFoundError') return 'Este dispositivo no tiene una cámara disponible. Selecciona una imagen local.';
  if (error instanceof DOMException && error.name === 'NotReadableError') return 'La cámara está ocupada por otra aplicación. Libérala o selecciona una imagen.';
  return 'No se pudo leer el QR. Comprueba la cámara o selecciona una imagen local.';
}

export function InvoiceQrCapture({ open, api, loadDecoder, assignments, context, onClose, onBackToManual, onSaved, offlineCredentialPublicJwks, offlineQueue, verifyCredential, initialAssignment }: {
  readonly open: boolean; readonly api: InvoiceApi; readonly loadDecoder: QrDecoderLoader; readonly assignments: readonly Assignment[];
  readonly context: ContextStore; readonly onClose: () => void; readonly onBackToManual?: () => void; readonly onSaved: () => void; readonly offlineCredentialPublicJwks?: readonly OfflineCredentialPublicJwk[];
  readonly offlineQueue: OfflineInvoiceQueuePort; readonly verifyCredential: OfflineCredentialVerifier;
  readonly initialAssignment?: { readonly assignmentId: string; readonly vehicleId: string };
}) {
  useStore(context);
  const video = useRef<HTMLVideoElement>(null), session = useRef<QrCameraSession | null>(null), operation = useRef<AbortController | null>(null), cameraGeneration = useRef(0);
  const attachmentCameraInput = useRef<HTMLInputElement | null>(null), attachmentFileInput = useRef<HTMLInputElement | null>(null);
  const theme = useTheme(), mobile = useMediaQuery(theme.breakpoints.down('sm'));
  const decoderPromise = useRef<ReturnType<QrDecoderLoader> | null>(null);
  const serial = useRef(0), idempotency = useRef<string | null>(null), decoded = useRef(false);
  const [cameraRequested, setCameraRequested] = useState(false), [busy, setBusy] = useState(false);
  const [torchAvailable, setTorchAvailable] = useState(false), [torchEnabled, setTorchEnabled] = useState(false);
  const [attachmentSourceOpen, setAttachmentSourceOpen] = useState(false);
  const [error, setError] = useState<string | null>(null), [preview, setPreview] = useState<InvoiceQrPreview | null>(null);
  const [qrContent, setQrContent] = useState(''), [assignmentId, setAssignmentId] = useState(''), [vehicleId, setVehicleId] = useState('');
  const [attachment, setAttachment] = useState<File | undefined>();
  const decoder = useCallback(() => decoderPromise.current ??= loadDecoder(), [loadDecoder]);

  const closeCamera = useCallback(() => { ++cameraGeneration.current; operation.current?.abort(); session.current?.destroy(); session.current = null; setCameraRequested(false); setBusy(false); setTorchAvailable(false); setTorchEnabled(false); }, []);
  const reset = useCallback(() => {
    ++serial.current; operation.current?.abort(); operation.current = null; closeCamera(); idempotency.current = null; decoded.current = false;
    setBusy(false); setError(null); setPreview(null); setQrContent(''); setAssignmentId(''); setVehicleId(''); setAttachment(undefined);
  }, [closeCamera]);
  useEffect(() => { if (!open) reset(); return () => { operation.current?.abort(); closeCamera(); }; }, [open, reset, closeCamera]);
  useEffect(() => { if (open && initialAssignment) { setAssignmentId(initialAssignment.assignmentId); setVehicleId(initialAssignment.vehicleId); } }, [initialAssignment, open]);

  const reviewContent = useCallback(async (content: string) => {
    ++serial.current; const request = serial.current; operation.current?.abort();
    setError(null); setPreview(null); setQrContent(''); setBusy(true);
    try {
      const { canonicalContent: _canonicalContent, ...result } = parseInvoiceQr(content);
      void _canonicalContent;
      if (request === serial.current) { setQrContent(content); setPreview(result); idempotency.current = null; }
    } catch (cause) {
      if (request === serial.current) { setQrContent(content); setPreview(null); idempotency.current = null; setError(`${message(cause)} El contenido se conserva sin validar y el servidor lo revisará al sincronizar.`); }
    } finally {
      if (request === serial.current) setBusy(false);
    }
  }, []);

  useEffect(() => {
    if (!open || !cameraRequested || !video.current) return;
    const element = video.current, controller = new AbortController(), generation = ++cameraGeneration.current; operation.current?.abort(); operation.current = controller;
    let active = true;
    setError(null); setBusy(true); decoded.current = false;
    void decoder().then(adapter => adapter.openCamera(element, content => {
      if (!active || generation !== cameraGeneration.current || controller.signal.aborted || decoded.current) return;
      decoded.current = true; session.current?.stop(); setCameraRequested(false); setBusy(false); void reviewContent(content);
    }, cause => { if (active && !controller.signal.aborted) { setError(message(cause)); setCameraRequested(false); setBusy(false); } }))
      .then(value => { if (!active || generation !== cameraGeneration.current || controller.signal.aborted) value.destroy(); else { session.current = value; setTorchAvailable(value.supportsTorch?.() ?? false); setTorchEnabled(false); setBusy(false); } })
      .catch(cause => { if (active && !controller.signal.aborted) { setError(message(cause)); setCameraRequested(false); setBusy(false); } });
    return () => { active = false; controller.abort(); session.current?.destroy(); session.current = null; };
  }, [cameraRequested, decoder, open, reviewContent]);

  async function chooseImage(file?: File) {
    if (!file) return;
    closeCamera();
    const controller = new AbortController(); operation.current?.abort(); operation.current = controller;
    const request = ++serial.current; setBusy(true); setError(null); setPreview(null); setQrContent('');
    try {
      const content = await (await decoder()).decodeImage(file, controller.signal);
      if (request === serial.current && !controller.signal.aborted) await reviewContent(content);
    } catch (cause) { if (request === serial.current && !controller.signal.aborted) setError(message(cause)); }
    finally { if (request === serial.current) setBusy(false); }
  }

  async function save() {
    if (!qrContent || !assignmentId || !vehicleId || busy) return;
    let capture: ReturnType<ContextStore['capture']>;
    try { capture = context.capture(); } catch { setError('El contexto ya no está disponible. Vuelve a seleccionarlo.'); return; }
    const controller = new AbortController(); operation.current?.abort(); operation.current = controller;
    const request = ++serial.current; setBusy(true); setError(null); idempotency.current ??= crypto.randomUUID();
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      const subject = context.getState().activeContext?.authorization.subject;
      const thirdPartyId = capture.scope.thirdPartyId;
      if (!subject || !thirdPartyId || !offlineCredentialPublicJwks?.length) { setError('Necesitas una credencial offline válida y contexto previamente cargado. Conéctate para habilitar la captura.'); capture.release(); setBusy(false); return; }
      try {
        const ticket = await offlineQueue.getCredential(subject, thirdPartyId);
        const verified = ticket ? await verifyCredential(ticket, offlineCredentialPublicJwks) : null;
        if (!verified || !verified.assignmentIds.includes(assignmentId)) throw new Error('OFFLINE_CREDENTIAL_REQUIRED');
        await offlineQueue.save({ subject, thirdPartyId, origin: 'QR', assignmentId, vehicleId, idempotencyKey: idempotency.current!,
          payload: { qrContent }, ...(attachment ? { image: attachment } : {}) });
        if (request === serial.current && capture.isCurrent() && !controller.signal.aborted) { onSaved(); onClose(); reset(); }
      } catch { if (request === serial.current) setError('No se pudo guardar el QR en este dispositivo.'); }
      finally { capture.release(); if (request === serial.current) setBusy(false); }
      return;
    }
    try {
      await api.createQr(capture.scope, { qrContent, assignmentId, vehicleId, ...(attachment ? { image: attachment } : {}) }, idempotency.current,
        AbortSignal.any([capture.signal, controller.signal]));
      if (request === serial.current && capture.isCurrent() && !controller.signal.aborted) { onSaved(); onClose(); reset(); }
    } catch (cause) {
      if (request === serial.current && capture.isCurrent() && !controller.signal.aborted) {
        const transient = !navigator.onLine || cause instanceof ApplicationError && ['NETWORK', 'TIMEOUT'].includes(cause.code);
        if (transient) {
          try {
            const subject = context.getState().activeContext?.authorization.subject, thirdPartyId = capture.scope.thirdPartyId;
            const ticket = subject && thirdPartyId ? await offlineQueue.getCredential(subject, thirdPartyId) : null;
            const verified = ticket && offlineCredentialPublicJwks?.length ? await verifyCredential(ticket, offlineCredentialPublicJwks) : null;
            if (!subject || !thirdPartyId || !verified || !verified.assignmentIds.includes(assignmentId)) setError('La conexión falló y no se pudo guardar una copia offline segura. Mantén la lectura abierta y vuelve a intentarlo.');
            else {
              await offlineQueue.save({ subject, thirdPartyId, origin: 'QR', assignmentId, vehicleId, idempotencyKey: idempotency.current!,
                payload: { qrContent }, ...(attachment ? { image: attachment } : {}) });
              onSaved(); onClose(); reset();
            }
          } catch { setError('La conexión falló y no se pudo guardar una copia offline segura. Mantén la lectura abierta y vuelve a intentarlo.'); }
        } else setError(message(cause));
      }
    }
    finally { capture.release(); if (request === serial.current) setBusy(false); }
  }

  async function toggleTorch() {
    const next = !torchEnabled;
    if (!session.current?.setTorch || !(await session.current.setTorch(next))) {
      setError('No se pudo cambiar la linterna. Comprueba que la cámara permita controlar el flash.');
      return;
    }
    setTorchEnabled(next);
  }

  const selected = assignments.find(item => item.id === assignmentId);
  const cameraUnavailableText = typeof window !== 'undefined' && window.isSecureContext ? 'Si la cámara no está disponible, selecciona una imagen.'
    : 'La cámara requiere HTTPS (o localhost en desarrollo). Puedes seleccionar una imagen local.';
  const money = (value: string) => new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', minimumFractionDigits: 2 }).format(Number(value));
  const field = (label: string, value: string) => <TextField key={label} label={label} value={value} fullWidth slotProps={{ input: { readOnly: true } }} />;

  return <Dialog open={open} onClose={() => { reset(); onClose(); }} fullScreen={mobile && cameraRequested} fullWidth maxWidth="md" aria-labelledby="invoice-qr-title"
    slotProps={{ paper: { sx: mobile && cameraRequested ? { height: '100dvh', maxHeight: '100dvh', display: 'flex', flexDirection: 'column' } : undefined } }}
    sx={mobile && cameraRequested ? { '& .MuiDialogTitle-root': { pt: 'calc(16px + env(safe-area-inset-top))' }, '& .MuiDialogContent-root': { flex: '1 1 auto', minHeight: 0, display: 'flex', flexDirection: 'column', p: 0 }, '& .MuiDialogActions-root': { display: 'none' } } : undefined}>
    <DialogTitle id="invoice-qr-title">Registrar factura desde QR</DialogTitle>
    <DialogContent dividers sx={mobile && cameraRequested ? { display: 'flex', flexDirection: 'column', overflow: 'hidden' } : undefined}>
      <Stack spacing={2} sx={mobile && cameraRequested ? { flex: '1 1 auto', minHeight: 0, height: '100%', pt: 0 } : { pt: 1 }}>
        {error && <Alert severity="error" role="alert">{error}</Alert>}
        {!preview && <>
          {!cameraRequested && <Typography>{cameraUnavailableText} La lectura solo acepta imágenes JPEG o PNG de hasta 5 MiB y 20 megapíxeles.</Typography>}
          {cameraRequested && mobile && <Box sx={{ bgcolor: 'common.black', position: 'relative', overflow: 'hidden', borderRadius: 0, flex: '1 1 auto', minHeight: 0, width: '100%' }}>
            <Box component="video" ref={video} autoPlay playsInline muted aria-label="Vista de la cámara para leer el QR" sx={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain' }} />
            <Box sx={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' }}>
              <Box data-testid="qr-scan-frame" sx={{ width: 'min(66vw, 60dvh, 320px)', aspectRatio: '1', border: '3px solid', borderColor: 'warning.main', borderRadius: 2, boxShadow: '0 0 0 9999px rgba(0,0,0,.2)' }} />
            </Box>
            <Typography role="status" sx={{ position: 'absolute', top: 2, left: 2, right: 2, boxSizing: 'border-box', maxWidth: '100%', textAlign: 'center', whiteSpace: 'normal', overflowWrap: 'anywhere', px: 1.5, py: 1, fontSize: 'clamp(.9rem, 4.5vw, 1.15rem)', lineHeight: 1.3, color: 'common.white', bgcolor: 'rgba(0,0,0,.62)' }}>
              Encuadra el código QR dentro del marco.
            </Typography>
            <Stack spacing={1} sx={{ position: 'absolute', bottom: 'calc(16px + env(safe-area-inset-bottom))', left: 2, right: 2 }}>
              {torchAvailable && <Button fullWidth variant="contained" color="inherit" aria-pressed={torchEnabled} onClick={() => void toggleTorch()}>{torchEnabled ? 'Apagar linterna' : 'Encender linterna'}</Button>}
              <Button fullWidth variant="contained" onClick={closeCamera}>Detener cámara</Button>
              {onBackToManual && <Button fullWidth variant="contained" onClick={() => { reset(); onBackToManual(); }}>Volver al registro manual</Button>}
            </Stack>
          </Box>}
          {cameraRequested && !mobile && <Box sx={{ bgcolor: 'common.black', borderRadius: 1, overflow: 'hidden', maxHeight: 360 }}>
            <Box component="video" ref={video} autoPlay playsInline muted aria-label="Vista de la cámara para leer el QR" sx={{ width: '100%', maxHeight: 360, objectFit: 'contain' }} />
          </Box>}
          {cameraRequested && !mobile && <Typography role="status">Encuadra el código QR dentro de la cámara.</Typography>}
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={mobile && cameraRequested ? { display: 'none' } : undefined}>
            {!cameraRequested && <Button variant="contained" onClick={() => setCameraRequested(true)} disabled={busy}>Abrir cámara</Button>}
            {cameraRequested && !mobile && <Button variant="outlined" onClick={closeCamera}>Detener cámara</Button>}
            {cameraRequested && !mobile && torchAvailable && <Button variant="outlined" aria-pressed={torchEnabled} onClick={() => void toggleTorch()}>{torchEnabled ? 'Apagar linterna' : 'Encender linterna'}</Button>}
            {!cameraRequested && <Button component="label" variant="outlined" disabled={busy}>Leer imagen local<input hidden type="file" accept="image/jpeg,image/png" aria-label="Imagen con código QR" onChange={event => { void chooseImage(event.target.files?.[0]); event.currentTarget.value = ''; }} /></Button>}
            {onBackToManual && !cameraRequested && <Button variant="outlined" color="primary" onClick={() => { reset(); onBackToManual(); }}>Volver al registro manual</Button>}
          </Stack>
          {busy && !cameraRequested && <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}><CircularProgress size={20} /><Typography>Procesando lectura…</Typography></Stack>}
        </>}
        {qrContent && <>
        <Typography variant="h6">Revisa los datos leídos</Typography>
        {!preview && <Alert severity="warning">El código no pudo interpretarse localmente. Puedes conservarlo para que el servidor lo revise al sincronizar.</Alert>}
        {preview && <>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>{field('Número de factura', preview.invoiceNumber)}{field('NIT del emisor', preview.issuerNit)}</Stack>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>{field('Documento del adquiriente', preview.buyerDocument)}{field('Fecha', preview.invoiceDate)}{field('Hora', preview.invoiceTime)}</Stack>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>{field('Valor de factura', money(preview.amount))}{field('IVA', money(preview.vatAmount))}{field('Otros impuestos', money(preview.otherTaxesAmount))}</Stack>
          {field('Total', money(preview.totalAmount))}
          {preview.metadata.cufe && field('CUFE', preview.metadata.cufe)}
          {preview.metadata.sourceUrl && field('URL incluida en el QR (no se abre)', preview.metadata.sourceUrl)}
        </>}
          <TextField select required label="Vehículo y asignación" value={assignmentId} disabled={busy || assignments.length === 0}
            onChange={event => { const assignment = assignments.find(item => item.id === event.target.value); setAssignmentId(event.target.value); setVehicleId(assignment?.vehicleId ?? ''); }}>
            {assignments.map(item => <MenuItem key={item.id} value={item.id}>{item.vehiclePlate ?? item.vehicleId} · {item.driver.name}</MenuItem>)}
          </TextField>
          {selected && <Typography variant="body2">Asignación seleccionada: {selected.status.toLowerCase()} desde {selected.startedAt.slice(0, 10)}.</Typography>}
          <Stack spacing={1}>
            <Button fullWidth variant="outlined" disabled={busy} onClick={() => mobile ? setAttachmentSourceOpen(true) : attachmentFileInput.current?.click()}>Adjuntar imagen aparte (opcional)</Button>
            <input ref={attachmentCameraInput} hidden type="file" accept="image/jpeg,image/png" capture="environment" aria-label="Tomar foto adjunta de factura" onChange={event => { setAttachment(event.target.files?.[0]); event.currentTarget.value = ''; }} />
            <input ref={attachmentFileInput} hidden type="file" accept="image/jpeg,image/png" aria-label="Adjunto opcional de la factura" onChange={event => { setAttachment(event.target.files?.[0]); event.currentTarget.value = ''; }} />
          </Stack>
          {attachment && <Typography variant="body2">Adjunto seleccionado: {attachment.name}. La imagen leída no se adjuntó.</Typography>}
          <Button variant="text" disabled={busy} onClick={() => { reset(); }}>Descartar lectura y escanear otra</Button>
        </>}
      </Stack>
    </DialogContent>
    <DialogActions sx={{ px: 3, pb: 2, flexDirection: { xs: 'column', sm: 'row' }, alignItems: 'stretch', '& > :not(style)': { width: { xs: '100%', sm: 'auto' }, ml: { xs: '0 !important', sm: undefined } } }}>
      <Button onClick={() => { reset(); onClose(); }}>Cancelar</Button>
      {qrContent && <Button variant="contained" onClick={() => void save()} disabled={busy || !assignmentId}>{busy ? 'Registrando…' : 'Confirmar registro'}</Button>}
    </DialogActions>
    <Dialog open={attachmentSourceOpen} onClose={() => setAttachmentSourceOpen(false)} fullWidth maxWidth="xs" aria-labelledby="qr-attachment-source-title">
      <DialogTitle id="qr-attachment-source-title">Adjuntar imagen aparte</DialogTitle>
      <DialogContent><Typography>¿Cómo quieres agregar la imagen?</Typography></DialogContent>
      <DialogActions sx={{ flexDirection: { xs: 'column', sm: 'row' }, alignItems: 'stretch', '& > :not(style)': { width: { xs: '100%', sm: 'auto' }, ml: { xs: '0 !important', sm: undefined } } }}>
        <Button fullWidth variant="outlined" onClick={() => { setAttachmentSourceOpen(false); attachmentCameraInput.current?.click(); }}>Tomar foto</Button>
        <Button fullWidth variant="outlined" onClick={() => { setAttachmentSourceOpen(false); attachmentFileInput.current?.click(); }}>Seleccionar archivo</Button>
        <Button fullWidth onClick={() => setAttachmentSourceOpen(false)}>Cancelar</Button>
      </DialogActions>
    </Dialog>
  </Dialog>;
}
