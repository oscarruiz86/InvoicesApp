import { expect, test } from '@playwright/test';

test('stores a manual invoice while offline and restores it from IndexedDB', async ({ page, context }) => {
  const apiRequests: string[] = [];
  page.on('request', request => { if (new URL(request.url()).pathname.startsWith('/api/')) apiRequests.push(request.url()); });
  await page.goto('/tests/e2e/offline-invoice-harness.html');
  await expect(page.getByRole('heading', { name: 'Captura offline de facturas' })).toBeVisible();
  await context.setOffline(true);
  await expect(page.evaluate(() => navigator.onLine)).resolves.toBe(false);

  await page.getByRole('combobox', { name: 'Vehículo y asignación' }).click();
  await page.getByRole('option', { name: /ABC123/ }).click();
  await page.getByLabel('Fecha de factura').fill('2026-11-20');
  await page.getByLabel('Hora').fill('12:30');
  await page.getByLabel('Número de factura').fill('FAC-OFFLINE-E2E');
  await page.getByLabel('NIT del emisor').fill('900123456');
  await page.getByLabel('Documento del adquiriente').fill('900654321');
  await page.getByLabel('Valor de factura').fill('100');
  await page.getByLabel('Valor total').fill('119');
  const fileChooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Adjuntar imagen *' }).click();
  await (await fileChooser).setFiles({ name: 'invoice.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('test image') });
  await page.getByRole('button', { name: 'Guardar en este dispositivo' }).click();
  await expect(page.getByRole('status')).toContainText('Aún no está registrado en el servidor.');
  expect(apiRequests).toEqual([]);

  await context.setOffline(false);
  await page.reload();
  await page.getByRole('tab', { name: /Pendientes/ }).click();
  await expect(page.getByRole('cell', { name: 'FAC-OFFLINE-E2E' })).toBeVisible();
  await expect(page.getByRole('table', { name: 'Facturas pendientes de sincronización' }).getByText('Pendiente', { exact: true })).toBeVisible();
});

test('shows image source choices only for mobile offline capture', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.addInitScript(() => {
    const original = window.matchMedia.bind(window);
    window.matchMedia = (query: string) => query === '(pointer: coarse)'
      ? { matches: true, media: query, onchange: null, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false } as MediaQueryList
      : original(query);
  });
  await page.goto('/tests/e2e/offline-invoice-harness.html');
  const attachButton = page.getByRole('button', { name: 'Adjuntar imagen *' });
  const [buttonWidth, availableWidth] = await attachButton.evaluate(element => {
    const parent = element.parentElement!;
    const style = getComputedStyle(parent);
    return [element.getBoundingClientRect().width, parent.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)];
  });
  expect(Math.abs(buttonWidth! - availableWidth!)).toBeLessThan(2);
  await attachButton.click();
  const source = page.getByRole('dialog', { name: 'Adjuntar imagen de factura' });
  await expect(source.getByRole('button', { name: 'Tomar foto' })).toBeVisible();
  const selectFile = source.getByRole('button', { name: 'Seleccionar archivo' });
  await expect(selectFile).toBeVisible();
  const fileChooser = page.waitForEvent('filechooser');
  await selectFile.click();
  await (await fileChooser).setFiles([]);
});

test('captures a QR offline without claiming local authenticity and preserves its raw content', async ({ page, context }) => {
  await page.goto('/tests/e2e/offline-invoice-harness.html');
  await page.setViewportSize({ width: 360, height: 800 });
  await context.setOffline(true);
  await page.getByRole('combobox', { name: 'Vehículo y asignación' }).click();
  await page.getByRole('option', { name: /ABC123/ }).click();
  await page.getByRole('button', { name: 'Registrar desde QR' }).click();
  const qrDialog = page.locator('[aria-labelledby="offline-qr-title"]');
  await expect(qrDialog.getByRole('button', { name: 'Abrir cámara' })).toBeVisible();
  await qrDialog.getByRole('button', { name: 'Abrir cámara' }).click();
  const camera = page.locator('[aria-labelledby="offline-qr-camera-title"]');
  await expect(camera).toHaveClass(/MuiDialog-paperFullScreen/);
  const instruction = camera.getByRole('status');
  await expect(instruction).toHaveCSS('white-space', 'normal');
  const [instructionWidth, instructionScrollWidth] = await instruction.evaluate(element => [element.clientWidth, element.scrollWidth]);
  expect(instructionScrollWidth).toBeLessThanOrEqual(instructionWidth + 1);
  const torch = camera.getByRole('button', { name: 'Encender linterna' });
  await expect(torch).toBeVisible();
  await torch.click();
  await expect(camera.getByRole('button', { name: 'Apagar linterna' })).toHaveAttribute('aria-pressed', 'true');
  await expect(camera).toBeHidden();
  await expect(qrDialog).toBeVisible();
  await expect(page.getByText(/se conservará sin validar localmente/)).toBeVisible();
  await page.getByRole('button', { name: 'Guardar QR en este dispositivo' }).click();
  await expect(page.getByRole('status')).toContainText('Aún no está registrada en el servidor.');

  await context.setOffline(false);
  await page.reload();
  await page.getByRole('tab', { name: /Pendientes/ }).click();
  const pendingCards = page.locator('[aria-label="Facturas pendientes de sincronización"]');
  await expect(pendingCards.getByText('Factura QR', { exact: true }).last()).toBeVisible();
  await expect(pendingCards.getByText('Pendiente', { exact: true }).last()).toBeVisible();
});
