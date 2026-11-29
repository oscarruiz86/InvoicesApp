import { useEffect, useRef, useState } from 'react';
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, Typography } from '@mui/material';

const MIN = 1, MAX = 5;
export function ImageViewerDialog({ open, title, src, alt, loading = false, error = false, onClose }: {
  readonly open: boolean; readonly title: string; readonly src?: string | null; readonly alt: string;
  readonly loading?: boolean; readonly error?: boolean; readonly onClose: () => void;
}) {
  const [zoom, setZoom] = useState(1), [offset, setOffset] = useState({ x: 0, y: 0 });
  const pointers = useRef(new Map<number, { x: number; y: number }>()), pinchDistance = useRef(0), pushedHistory = useRef(false), onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; }, [onClose]);
  useEffect(() => { if (!open) { setZoom(1); setOffset({ x: 0, y: 0 }); pointers.current.clear(); return; }
    const previousState = window.history.state;
    window.history.pushState({ ...(previousState && typeof previousState === 'object' ? previousState : {}), invoiceImageViewer: true }, '');
    pushedHistory.current = true;
    const back = () => { pushedHistory.current = false; onCloseRef.current(); }; window.addEventListener('popstate', back);
    return () => { window.removeEventListener('popstate', back); };
  }, [open]);
  const close = () => { if (pushedHistory.current) { pushedHistory.current = false; window.history.back(); } onCloseRef.current(); };
  const changeZoom = (next: number) => setZoom(Math.max(MIN, Math.min(MAX, next)));
  return <Dialog open={open} onClose={close} fullScreen aria-labelledby="invoice-image-viewer-title" onKeyDown={event => {
    if (event.key === '+' || event.key === '=') changeZoom(zoom + 0.25);
    if (event.key === '-') changeZoom(zoom - 0.25);
    if (event.key === '0') { changeZoom(1); setOffset({ x: 0, y: 0 }); }
  }}>
    <DialogTitle id="invoice-image-viewer-title">{title}</DialogTitle>
    <DialogContent dividers sx={{ minHeight: 0, bgcolor: 'grey.900', display: 'grid', placeItems: 'center', overflow: 'hidden', p: 1 }}
      onWheel={event => { event.preventDefault(); changeZoom(zoom + (event.deltaY < 0 ? 0.2 : -0.2)); }}>
      {src && <Box component="img" src={src} alt={alt} draggable={false} onPointerDown={event => {
        event.currentTarget.setPointerCapture(event.pointerId); pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
        if (pointers.current.size === 2) { const [a, b] = [...pointers.current.values()]; pinchDistance.current = Math.hypot(a.x-b.x, a.y-b.y); }
      }} onPointerMove={event => {
        if (!pointers.current.has(event.pointerId)) return;
        const prior = pointers.current.get(event.pointerId)!; pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
        if (pointers.current.size === 1 && zoom > 1) setOffset(value => ({ x: value.x + event.clientX-prior.x, y: value.y + event.clientY-prior.y }));
        if (pointers.current.size === 2) { const [a,b] = [...pointers.current.values()]; const distance = Math.hypot(a.x-b.x,a.y-b.y); if (pinchDistance.current) changeZoom(zoom + (distance-pinchDistance.current)/250); pinchDistance.current = distance; }
      }} onPointerUp={event => { pointers.current.delete(event.pointerId); pinchDistance.current = 0; }} onPointerCancel={event => { pointers.current.delete(event.pointerId); pinchDistance.current = 0; }}
        sx={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain', touchAction: 'none', transform: `translate(${offset.x}px, ${offset.y}px) scale(${zoom})`, transformOrigin: 'center' }} />}
      {loading && <Typography color="white">Cargando imagen…</Typography>}
      {error && <Alert severity="error">No se pudo cargar la imagen.</Alert>}
    </DialogContent>
    <DialogActions sx={{ justifyContent: 'space-between', px: 2 }}>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
        <Button onClick={() => changeZoom(zoom - 0.25)} disabled={zoom <= MIN}>Alejar</Button>
        <Typography aria-live="polite">{Math.round(zoom * 100)}%</Typography>
        <Button onClick={() => changeZoom(zoom + 0.25)} disabled={zoom >= MAX}>Acercar</Button>
        <Button onClick={() => { changeZoom(1); setOffset({ x: 0, y: 0 }); }}>Restablecer</Button>
      </Stack>
      <Button onClick={close}>Cerrar</Button>
    </DialogActions>
  </Dialog>;
}
