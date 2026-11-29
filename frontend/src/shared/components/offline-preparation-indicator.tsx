import { Box, Chip, SvgIcon, Tooltip } from '@mui/material';
import type { OfflinePreparationSnapshot } from '@/modules/invoices/application/offline-preparation';

export function OfflinePreparationIndicator({ snapshot, onRetry }: { readonly snapshot: OfflinePreparationSnapshot; readonly onRetry: () => void }) {
  if (snapshot.state === 'idle') return null;
  const label = snapshot.state === 'preparing' ? 'Preparando captura offline…' : snapshot.state === 'ready' ? 'Captura offline lista'
    : snapshot.state === 'expired' ? 'Credencial offline vencida' : 'Captura offline no disponible';
  const reason = snapshot.reason === 'NO_ACTIVE_ASSIGNMENTS' ? 'No hay asignaciones activas disponibles.'
    : snapshot.reason === 'NETWORK' ? 'La conexión no está disponible; puedes reintentar cuando se recupere.'
      : snapshot.reason === 'TIMEOUT' ? 'El servicio tardó demasiado en responder; puedes reintentar.'
        : snapshot.reason === 'UNAVAILABLE' ? 'El servicio no está disponible temporalmente; puedes reintentar.'
          : snapshot.reason === 'PREPARATION_FAILED' ? 'No se pudo preparar la captura offline.' : null;
  const details = [snapshot.state === 'ready' ? 'Sincronización offline disponible.' : label, reason,
    `${snapshot.assignments} asignaciones disponibles`, snapshot.expiresAt ? `Válida hasta ${new Date(snapshot.expiresAt).toLocaleString('es-CO')}` : null,
    `${snapshot.pending} pendientes de sincronización`, snapshot.persistent === false ? 'Almacenamiento no persistente' : snapshot.persistent === true ? 'Almacenamiento persistente' : null]
    .filter(Boolean).join(' · ');
  const color = snapshot.state === 'ready' ? 'success' : snapshot.state === 'preparing' ? 'info' : snapshot.state === 'expired' || snapshot.state === 'degraded' ? 'warning' : 'default';
  const retryable = snapshot.state !== 'ready';
  return <Box sx={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 1, mb: 1 }}>
    <Tooltip title={details} arrow describeChild><span><Chip size="small" color={color} label={label} role={retryable ? 'button' : 'status'} aria-label={retryable ? `${label}. Reintentar preparación offline` : label}
      onClick={retryable ? onRetry : undefined} onDelete={retryable ? onRetry : undefined}
      deleteIcon={retryable ? <SvgIcon fontSize="small" titleAccess="Actualizar captura offline"><path d="M17.65 6.35A7.95 7.95 0 0 0 12 4a8 8 0 1 0 7.93 9h-2.02A6 6 0 1 1 12 6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35Z" /></SvgIcon> : undefined}
      sx={{ fontWeight: 600, cursor: retryable ? 'pointer' : 'default' }} /></span></Tooltip>
  </Box>;
}
