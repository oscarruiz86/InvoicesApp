import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ImageViewerDialog } from '@/shared/components/image-viewer-dialog';

describe('ImageViewerDialog', () => {
  it('zooms within bounds, resets, and closes on browser back', () => {
    const onClose = vi.fn();
    render(<ImageViewerDialog open title="Imagen" src="blob:test" alt="Factura" onClose={onClose} />);
    expect(screen.getByRole('img', { name: 'Factura' })).toBeVisible();
    const zoomIn = screen.getByRole('button', { name: 'Acercar' });
    fireEvent.click(zoomIn);
    expect(screen.getByText('125%')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Restablecer' }));
    expect(screen.getByText('100%')).toBeVisible();
    fireEvent(window, new PopStateEvent('popstate'));
    expect(onClose).toHaveBeenCalledOnce();
  });
});
