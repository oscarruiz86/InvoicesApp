import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { test, expect } from '@playwright/test';

const evidence = path.resolve('..', '.artifacts', 'invoice-management');

async function emulateCoarsePointer(page: import('@playwright/test').Page) {
  await page.addInitScript(() => {
    const originalMatchMedia = window.matchMedia.bind(window);
    window.matchMedia = (query: string) => query === '(pointer: coarse)'
      ? { matches: true, media: query, onchange: null, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false } as MediaQueryList
      : originalMatchMedia(query);
  });
}

for (const width of [360, 1280]) test(`invoice screens fit ${width}px and support keyboard use`, async ({ page }) => {
  await mkdir(evidence, { recursive: true });
  await page.setViewportSize({ width, height: 900 });
  if (width <= 600) await emulateCoarsePointer(page);
  await page.goto('/tests/e2e/invoice-management-harness.html');
  await expect(page.getByRole('heading', { name: 'Facturas' })).toBeVisible();
  await expect(width <= 600 ? page.getByText('FAC-E2E-1').last() : page.getByText('FAC-E2E-1').first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: path.join(evidence, `invoices-${width}.png`), fullPage: true });
  if (width <= 600) {
    const invoiceCard = page.getByText('FAC-E2E-1').last().locator('xpath=ancestor::div[contains(@class,"MuiPaper-root")][1]');
    await expect(invoiceCard.getByText('Editable', { exact: true })).toBeVisible();
    const consultButton = invoiceCard.getByRole('button', { name: 'Consultar factura' });
    const [buttonWidth, availableWidth] = await consultButton.evaluate(element => {
      const parent = element.parentElement!, style = getComputedStyle(parent);
      return [element.getBoundingClientRect().width, parent.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)];
    });
    expect(Math.abs(buttonWidth! - availableWidth!)).toBeLessThan(2);
  }
  await page.getByRole('button', { name: 'Capturar factura' }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Registrar factura manual' });
  for (const name of ['Fecha de factura', 'Hora de factura', 'Número de factura', 'NIT del emisor', 'Documento del adquiriente', 'Valor de factura', 'IVA', 'Otros impuestos', 'Valor total']) {
    await expect(dialog.getByLabel(name)).toHaveAttribute('required', '');
  }
  await expect(dialog).toBeVisible();
  const attachButton = dialog.getByRole('button', { name: /Adjuntar imagen/ });
  await expect(attachButton).toBeVisible();
  if (width <= 600) {
    await attachButton.click();
    const sourceDialog = page.getByRole('dialog', { name: 'Adjuntar imagen de factura' });
    const cameraButton = sourceDialog.getByRole('button', { name: 'Tomar foto' });
    const fileButton = sourceDialog.getByRole('button', { name: 'Seleccionar archivo' });
    await expect(cameraButton).toBeVisible();
    await expect(fileButton).toBeVisible();
    const [cameraBox, fileBox] = await Promise.all([cameraButton.boundingBox(), fileButton.boundingBox()]);
    expect(cameraBox).not.toBeNull();
    expect(fileBox).not.toBeNull();
    expect(Math.abs(cameraBox!.x - fileBox!.x)).toBeLessThan(1);
    expect(Math.abs(cameraBox!.width - fileBox!.width)).toBeLessThan(1);
    await sourceDialog.getByRole('button', { name: 'Cancelar' }).click();
  } else {
    await expect(dialog.getByRole('button', { name: /Tomar foto|Elegir archivo/ })).toHaveCount(0);
  }
  await expect(dialog.getByRole('button', { name: 'Registrar desde QR' })).toBeVisible();
  const actions = await dialog.locator('.MuiDialogActions-root').getByRole('button').allTextContents();
  expect(actions.indexOf('Registrar desde QR')).toBeLessThan(actions.indexOf('Guardar factura'));
  expect(actions.at(-1)).toBe('Guardar factura');
  const footerActions = await dialog.locator('.MuiDialogActions-root').getByRole('button').allTextContents();
  expect(footerActions.indexOf('Registrar desde QR')).toBeLessThan(footerActions.indexOf('Guardar factura'));
  if (width <= 600) {
    for (const button of await dialog.locator('.MuiDialogActions-root').getByRole('button').all()) {
      const [buttonWidth, availableWidth] = await button.evaluate(element => {
        const parent = element.parentElement!, style = getComputedStyle(parent);
        return [element.getBoundingClientRect().width, parent.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)];
      });
      expect(Math.abs(buttonWidth! - availableWidth!)).toBeLessThan(2);
    }
  }
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.activeElement?.closest('[role="dialog"]') !== null)).toBe(true);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

for (const width of [360, 1280]) test(`QR capture review and confirmation fit ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 900 });
  if (width <= 600) await emulateCoarsePointer(page);
  await page.goto('/tests/e2e/invoice-management-harness.html');
  await page.getByRole('button', { name: 'Capturar factura' }).first().click();
  const manualDialog = page.getByRole('dialog', { name: 'Registrar factura manual' });
  await manualDialog.getByRole('button', { name: 'Registrar desde QR' }).click();
  const dialog = page.getByRole('dialog', { name: 'Registrar factura desde QR' });
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.activeElement?.closest('[role="dialog"]') !== null)).toBe(true);
  await page.getByRole('button', { name: 'Abrir cámara' }).click();
  await expect(dialog.getByRole('button', { name: 'Leer imagen local' })).toHaveCount(0);
  if (width <= 600) await expect(dialog).toHaveClass(/MuiDialog-paperFullScreen/);
  else await expect(dialog).not.toHaveClass(/MuiDialog-paperFullScreen/);
  await expect(dialog.getByRole('textbox', { name: 'Número de factura' })).toHaveValue('QR-E2E-1');
  await expect(dialog.getByText(/no acredita autenticidad fiscal/i)).toHaveCount(0);
  await dialog.getByLabel('Vehículo y asignación').click();
  await page.getByRole('option', { name: /ABC123/ }).click();
  await expect(dialog.getByRole('textbox', { name: 'Número de factura' })).toHaveAttribute('readonly');
  if (width <= 600) {
    await dialog.getByRole('button', { name: 'Adjuntar imagen aparte (opcional)' }).click();
    const attachmentSource = page.getByRole('dialog', { name: 'Adjuntar imagen aparte' });
    await expect(attachmentSource.getByRole('button', { name: 'Tomar foto' })).toBeVisible();
    await expect(attachmentSource.getByRole('button', { name: 'Seleccionar archivo' })).toBeVisible();
    await attachmentSource.getByRole('button', { name: 'Seleccionar archivo' }).click();
  }
  await dialog.getByLabel('Adjunto opcional de la factura').setInputFiles({ name: 'adjunto.png', mimeType: 'image/png', buffer: Buffer.from('separate attachment') });
  if (width <= 600) {
    for (const button of await dialog.locator('.MuiDialogActions-root').getByRole('button').all()) {
      const [buttonWidth, availableWidth] = await button.evaluate(element => {
        const parent = element.parentElement!, style = getComputedStyle(parent);
        return [element.getBoundingClientRect().width, parent.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)];
      });
      expect(Math.abs(buttonWidth! - availableWidth!)).toBeLessThan(2);
    }
  }
  await dialog.getByRole('button', { name: 'Confirmar registro' }).dblclick();
  await expect(dialog).toBeHidden();
  await expect(page.getByText('Factura registrada desde QR.')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

for (const width of [360, 1280]) test(`manual draft returns from QR and invoice image zoom works at ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 900 });
  await page.goto('/tests/e2e/invoice-management-harness.html');
  await page.getByRole('button', { name: 'Capturar factura' }).first().click();
  const manual = page.getByRole('dialog', { name: 'Registrar factura manual' });
  await manual.getByLabel('Número de factura').fill('BORRADOR-1');
  await manual.getByRole('button', { name: 'Registrar desde QR' }).click();
  const qr = page.getByRole('dialog', { name: 'Registrar factura desde QR' });
  const qrActions = await qr.getByRole('button').allTextContents();
  expect(qrActions.indexOf('Leer imagen local')).toBeLessThan(qrActions.indexOf('Volver al registro manual'));
  expect(await qr.getByRole('button', { name: 'Volver al registro manual' }).getAttribute('class')).toContain('MuiButton-outlined');
  await qr.getByRole('button', { name: 'Volver al registro manual' }).click();
  await expect(manual.getByLabel('Número de factura')).toHaveValue('BORRADOR-1');
  await manual.getByRole('button', { name: 'Cancelar' }).click();
  await page.getByRole('button', { name: 'Consultar factura' }).first().click();
  const detail = page.getByRole('dialog', { name: 'Detalle de factura' });
  const imageButton = detail.getByRole('button', { name: 'Ver' });
  await imageButton.click();
  const viewer = page.getByRole('dialog', { name: 'Imagen de la factura' });
  await expect(viewer).toBeVisible();
  await viewer.getByRole('button', { name: 'Acercar' }).click();
  await expect(viewer.getByText('125%')).toBeVisible();
  await viewer.getByRole('button', { name: 'Restablecer' }).click();
  await expect(viewer.getByText('100%')).toBeVisible();
  await viewer.getByRole('button', { name: 'Cerrar' }).click();
  await expect(imageButton).toBeFocused();
});

test('third-party admin links a duplicate with an explicit reason', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/tests/e2e/invoice-management-harness.html?admin=duplicate');
  await page.getByRole('button', { name: 'Abrir bandeja de revisión' }).click();
  await expect(page.getByText('Causas: Factura duplicada')).toBeVisible();
  await page.getByRole('button', { name: /Vincular con FAC-E2E-1/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Resolver conflicto' });
  await dialog.getByLabel('Motivo de la decisión').fill('La factura ya estaba registrada.');
  await dialog.getByRole('button', { name: 'Vincular factura' }).click();
  await expect(page.getByText('Decisión registrada con auditoría.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Abrir bandeja de revisión' })).toHaveCount(0);
});

test('third-party admin approves a closed assignment after reviewing its image', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/tests/e2e/invoice-management-harness.html?admin=1');
  await page.getByRole('button', { name: 'Abrir bandeja de revisión' }).click();
  await expect(page.getByText('Causas: Asignación cerrada')).toBeVisible();
  await page.getByRole('button', { name: 'Revisar imagen' }).click();
  await expect(page.getByRole('dialog', { name: 'Imagen del registro en conflicto' })).toBeVisible();
  await page.getByRole('button', { name: 'Cerrar' }).last().click();
  await page.getByRole('button', { name: 'Abrir bandeja de revisión' }).click();
  await page.getByRole('button', { name: 'Aprobar asignación cerrada' }).click();
  const dialog = page.getByRole('dialog', { name: 'Resolver conflicto' });
  await dialog.getByLabel('Motivo de la decisión').fill('Revisé la factura, imagen e intervalo histórico.');
  await dialog.getByRole('button', { name: 'Aprobar excepción' }).click();
  await expect(page.getByText('Decisión registrada con auditoría.')).toBeVisible();
});

test('third-party admin can reject a conflict and stale decisions require refresh', async ({ page }) => {
  await page.goto('/tests/e2e/invoice-management-harness.html?admin=reject');
  await page.getByRole('button', { name: 'Abrir bandeja de revisión' }).click();
  await page.getByRole('button', { name: 'Rechazar', exact: true }).click();
  let dialog = page.getByRole('dialog', { name: 'Resolver conflicto' });
  await dialog.getByLabel('Motivo de la decisión').fill('No corresponde al tercero.');
  await dialog.getByRole('button', { name: 'Rechazar registro' }).click();
  await expect(page.getByText('Decisión registrada con auditoría.')).toBeVisible();

  await page.goto('/tests/e2e/invoice-management-harness.html?admin=stale');
  await page.getByRole('button', { name: 'Abrir bandeja de revisión' }).click();
  await page.getByRole('button', { name: 'Aprobar asignación cerrada' }).click();
  dialog = page.getByRole('dialog', { name: 'Resolver conflicto' });
  await dialog.getByLabel('Motivo de la decisión').fill('Intento con versión obsoleta.');
  await dialog.getByRole('button', { name: 'Aprobar excepción' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'El conflicto cambió mientras lo revisabas.' })).toBeVisible();
});
