import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { OfflinePreparationIndicator } from '@/shared/components/offline-preparation-indicator';

describe('OfflinePreparationIndicator', () => {
  it('keeps readiness compact and reveals the former status details in a tooltip', async () => {
    render(<OfflinePreparationIndicator snapshot={{ state: 'ready', assignments: 2, expiresAt: '2026-12-01T15:00:00.000Z',
      persistent: false, reason: 'STORAGE_NOT_PERSISTENT', pending: 3 }} onRetry={vi.fn()} />);
    const indicator = screen.getByRole('status', { name: 'Captura offline lista' });
    expect(indicator).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    fireEvent.mouseOver(indicator);
    const tooltip = await screen.findByRole('tooltip');
    expect(tooltip).toHaveTextContent('2 asignaciones disponibles');
    expect(tooltip).toHaveTextContent('Válida hasta');
    expect(tooltip).toHaveTextContent('3 pendientes de sincronización');
    expect(tooltip).toHaveTextContent('Almacenamiento no persistente');
  });

  it('retries from the compact chip and its refresh icon', () => {
    const onRetry = vi.fn();
    render(<OfflinePreparationIndicator snapshot={{ state: 'degraded', assignments: 0, expiresAt: null,
      persistent: null, reason: 'PREPARATION_FAILED', pending: 0 }} onRetry={onRetry} />);
    const chip = screen.getByRole('button', { name: /Captura offline no disponible/ });
    fireEvent.click(chip);
    expect(onRetry).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByTitle('Actualizar captura offline'));
    expect(onRetry).toHaveBeenCalledTimes(2);
    expect(screen.queryByText('Reintentar')).not.toBeInTheDocument();
  });
});
